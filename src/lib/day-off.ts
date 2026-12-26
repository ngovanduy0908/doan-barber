import "server-only";
// Luật ngày nghỉ, dùng chung cho xếp lịch (Ca làm) và duyệt đơn xin nghỉ
import { prisma } from "@/lib/prisma";
import { addDays, dayMonth, diffDays, fromDb, isWeekend, longDay, monthBounds, monthOf, toDb, vnDate } from "@/lib/dates";
import { DAY_OFF, type WorkRules } from "@/lib/schedule";
import type { DayOffType } from "@/generated/prisma/enums";

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

// Hết ngày nghỉ tháng / phép năm thì không cho ghi thêm loại đó
export async function overQuota(tx: Tx, userId: string, type: DayOffType, dates: string[], rules: WorkRules) {
  if (type !== "MONTHLY" && type !== "ANNUAL") return null;
  const periodOf = type === "MONTHLY" ? monthOf : (x: string) => x.slice(0, 4);
  const limit = type === "MONTHLY" ? rules.monthlyOffDays : rules.annualLeaveDays;
  for (const period of new Set(dates.map(periodOf))) {
    const b = type === "MONTHLY" ? monthBounds(period) : { from: `${period}-01-01`, to: `${period}-12-31` };
    const adding = dates.filter((x) => periodOf(x) === period).length;
    // Không đếm các ngày sắp bị ghi đè
    const used = await tx.dayOff.count({
      where: { userId, type, offDate: { gte: toDb(b.from), lte: toDb(b.to) }, NOT: { offDate: { gte: toDb(dates[0]), lte: toDb(dates[dates.length - 1]) } } },
    });
    if (used + adding <= limit) continue;
    const left = Math.max(0, limit - used);
    const name = type === "MONTHLY" ? `Tháng ${Number(period.slice(5))}` : `Năm ${period}`;
    return `${name} đã dùng ${used}/${limit} ngày ${DAY_OFF[type].label.toLowerCase()}, ${left ? `chỉ còn ${left} ngày` : "đã hết"}. Hãy chọn loại nghỉ khác cho ngày thêm.`;
  }
  return null;
}

// Các điều nên cân nhắc trước khi lưu (không cấm)
export async function warningsFor(
  userId: string,
  home: string,
  isMain: boolean,
  dates: string[],
  d: { mode: "WORK"; branchId: string } | { mode: "OFF"; type: DayOffType },
  rules: WorkRules,
) {
  const leaving = d.mode === "OFF" || d.branchId !== home;
  if (!leaving) return [];
  const from = dates[0];
  const to = dates[dates.length - 1];
  const range = { gte: toDb(from), lte: toDb(to) };
  const today = vnDate();
  const out: string[] = [];

  const [staff, shifts, ownOff] = await Promise.all([
    prisma.user.findMany({
      where: { homeBranchId: home, isActive: true, role: { not: "ADMIN" }, id: { not: userId } },
      select: { id: true, position: true, daysOff: { where: { offDate: range }, select: { offDate: true } } },
    }),
    prisma.workShift.findMany({
      where: { workDate: range, userId: { not: userId }, user: { isActive: true } },
      select: { userId: true, branchId: true, workDate: true, user: { select: { position: true } } },
    }),
    prisma.dayOff.findMany({
      where: { userId, offDate: { gte: toDb(addDays(from, -31)), lte: toDb(addDays(to, 31)) } },
      select: { offDate: true },
    }),
  ]);
  const upcoming = dates.filter((x) => x >= today);
  const list = (days: string[]) => (days.length > 3 ? `${days.slice(0, 3).map(dayMonth).join(", ")}…` : days.map(dayMonth).join(", "));

  if (isMain) {
    const empty = upcoming.filter((x) => {
      const dayShifts = shifts.filter((s) => fromDb(s.workDate) === x);
      const stays = staff.some(
        (s) => s.position === "MAIN_BARBER" && !s.daysOff.some((o) => fromDb(o.offDate) === x) && (dayShifts.find((w) => w.userId === s.id)?.branchId ?? home) === home,
      );
      return !stays && !dayShifts.some((s) => s.branchId === home && s.user.position === "MAIN_BARBER");
    });
    if (empty.length) out.push(`Chi nhánh sẽ không còn thợ chính nào ngày ${list(empty)}.`);
  }
  const booked = await prisma.appointment.findMany({
    where: { wantedStaffId: userId, status: "BOOKED", date: range, ...(d.mode === "WORK" && { branchId: { not: d.branchId } }) },
    select: { date: true },
  });
  const bookedDays = upcoming.filter((x) => booked.some((b) => fromDb(b.date) === x));
  if (bookedDays.length) out.push(`Đã có khách hẹn đúng người này ngày ${list(bookedDays)}. Nhớ đổi thợ ở trang Lịch hẹn hoặc gọi lại cho khách.`);
  if (d.mode === "WORK") return out;

  const crowded = upcoming.filter((x) => staff.filter((s) => s.daysOff.some((o) => fromDb(o.offDate) === x)).length + 1 > rules.maxOffPerBranch);
  if (crowded.length) out.push(`Quá ${rules.maxOffPerBranch} người của chi nhánh nghỉ cùng ngày ${list(crowded)}.`);

  // Hai mục dưới không áp dụng cho nghỉ không báo
  if (d.type === "ABSENT") return out;
  const offs = new Set([...ownOff.map((o) => fromDb(o.offDate)), ...dates]);
  let run = dates.length;
  for (let x = addDays(from, -1); offs.has(x); x = addDays(x, -1)) run++;
  for (let x = addDays(to, 1); offs.has(x); x = addDays(x, 1)) run++;
  if (run > rules.maxOffInRow) out.push(`Nghỉ liền ${run} ngày, quy định tối đa ${rules.maxOffInRow} ngày.`);

  if (d.type === "UNPAID") return out;
  const weekend = upcoming.filter(isWeekend);
  if (rules.avoidWeekend && weekend.length) out.push(`Ngày ${list(weekend)} là cuối tuần, thường đông khách.`);
  if (upcoming.length && diffDays(today, upcoming[0]) < rules.noticeDays) out.push(`Báo trước chưa đủ ${rules.noticeDays} ngày.`);
  return out;
}

/** Ngày đang được Admin điều sang chi nhánh khác thì Quản lý không đổi được */
export async function movedAway(tx: Tx, userId: string, home: string, dates: string[]) {
  const range = { gte: toDb(dates[0]), lte: toDb(dates[dates.length - 1]) };
  const moved = await tx.workShift.findFirst({ where: { userId, workDate: range, branchId: { not: home } }, select: { workDate: true } });
  return moved && `${longDay(fromDb(moved.workDate))} đang được Admin điều động sang chi nhánh khác. Liên hệ Admin để đổi.`;
}

/** Ghi các ngày nghỉ, thay cho lịch cũ. Trả về lỗi nếu hết ngày nghỉ. Nhớ khóa dòng User trước khi gọi */
export async function writeOff(tx: Tx, d: { userId: string; dates: string[]; type: DayOffType; note: string | null; actorId: string; rules: WorkRules }) {
  const over = await overQuota(tx, d.userId, d.type, d.dates, d.rules);
  if (over) return over;
  const range = { gte: toDb(d.dates[0]), lte: toDb(d.dates[d.dates.length - 1]) };
  await tx.dayOff.deleteMany({ where: { userId: d.userId, offDate: range } });
  await tx.workShift.deleteMany({ where: { userId: d.userId, workDate: range } });
  await tx.transferCancel.deleteMany({ where: { userId: d.userId, workDate: range } }); // tin xếp nghỉ thay cho tin hủy điều động
  // Đã nghỉ thì không còn là đi muộn
  await tx.payEntry.deleteMany({ where: { userId: d.userId, type: "LATE", date: range } });
  await tx.dayOff.createMany({ data: d.dates.map((x) => ({ userId: d.userId, offDate: toDb(x), type: d.type, note: d.note, createdById: d.actorId })) });
  return null;
}
