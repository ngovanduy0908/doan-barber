import "server-only";
// Tin cho nhân viên: người khác vừa quyết định hay đổi gì liên quan tới mình. Lấy thẳng từ dữ liệu gốc nên không bao giờ lệch
import type { CurrentUser } from "@/lib/auth";
import { billCode } from "@/lib/billing";
import { dateRange, diffDays, fromDb, longDay, monthOf, toDb, vnDate, vnTime } from "@/lib/dates";
import { formatDateTime, vnd } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { DAY_OFF, shortBranch } from "@/lib/schedule";

export type NewsItem = { key: string; tone: "good" | "bad" | "info"; title: string; detail: string | null; href: string; at: Date; when: string };

const DAYS = 14; // chưa bấm Đã xem lần nào thì chỉ báo việc trong hai tuần

const span = (from: string, to: string) => (from === to ? longDay(from) : `${longDay(from)} đến ${longDay(to)}`);

/** Gộp các ngày liền nhau có cùng nội dung thành một tin */
function groupDays<T extends { date: string; same: string; at: Date }>(rows: T[]) {
  const groups: { first: T; to: string; at: Date }[] = [];
  for (const r of [...rows].sort((a, b) => a.date.localeCompare(b.date))) {
    const last = groups.at(-1);
    if (last && last.first.same === r.same && diffDays(last.to, r.date) === 1) {
      last.to = r.date;
      if (r.at > last.at) last.at = r.at;
    } else groups.push({ first: r, to: r.date, at: r.at });
  }
  return groups;
}

export async function getNews(user: CurrentUser): Promise<NewsItem[]> {
  const now = new Date();
  const today = toDb(vnDate(now));
  const { newsSeenAt } = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { newsSeenAt: true } });
  const floor = new Date(now.getTime() - DAYS * 86_400_000);
  const after = { gt: newsSeenAt && newsSeenAt > floor ? newsSeenAt : floor };
  // Việc do chính mình làm thì không cần báo
  const byOther = { NOT: { createdById: user.id } };

  const [leaves, bills, shifts, off, approved, wrong, cancelled] = await Promise.all([
    prisma.leaveRequest.findMany({ where: { userId: user.id, status: { in: ["APPROVED", "REJECTED"] }, decidedAt: after } }),
    prisma.bill.findMany({
      where: { status: "PAID", overtime: { in: ["APPROVED", "REJECTED"] }, overtimeAt: after, NOT: { overtimeById: user.id }, lines: { some: { staff: { some: { userId: user.id, overtimeRate: { not: null } } } } } },
      select: { id: true, number: true, businessDate: true, overtime: true, overtimeAt: true, overtimeNote: true, lines: { select: { staff: { where: { userId: user.id }, select: { amount: true } } } } },
    }),
    prisma.workShift.findMany({ where: { userId: user.id, workDate: { gte: today }, createdAt: after, ...byOther }, include: { branch: { select: { name: true } } } }),
    prisma.dayOff.findMany({ where: { userId: user.id, offDate: { gte: today }, createdAt: after, ...byOther } }),
    // Ngày nghỉ theo đơn đã duyệt thì tin về đơn đã nói rồi
    prisma.leaveRequest.findMany({ where: { userId: user.id, status: "APPROVED", toDate: { gte: today } }, select: { fromDate: true, toDate: true } }),
    prisma.bill.findMany({
      where: { cancelAskedById: user.id, OR: [{ status: "CANCELLED", cancelledAt: after, NOT: { cancelledById: user.id } }, { status: "PAID", cancelRefusedAt: after }] },
      select: { id: true, number: true, businessDate: true, status: true, cancelledAt: true, cancelRefusedAt: true, cancelRefusedNote: true },
    }),
    prisma.transferCancel.findMany({ where: { userId: user.id, workDate: { gte: today }, createdAt: after } }),
  ]);
  const asked = new Set(approved.flatMap((r) => dateRange(fromDb(r.fromDate), fromDb(r.toDate))));

  const items: Omit<NewsItem, "when">[] = [
    ...leaves.map((r) => ({
      key: `leave-${r.id}`,
      tone: r.status === "APPROVED" ? ("good" as const) : ("bad" as const),
      title: `${r.status === "APPROVED" ? "Đã duyệt" : "Không duyệt"} đơn nghỉ ${span(fromDb(r.fromDate), fromDb(r.toDate))}`,
      detail: r.reply,
      href: "/leave",
      at: r.decidedAt!,
    })),
    ...bills.map((b) => {
      const date = fromDb(b.businessDate);
      const mine = b.lines.flatMap((l) => l.staff).reduce((n, s) => n + s.amount, 0);
      const ok = b.overtime === "APPROVED";
      return {
        key: `bill-${b.id}`,
        tone: ok ? ("good" as const) : ("bad" as const),
        title: `${ok ? "Đã duyệt" : "Không duyệt"} ngoài giờ phiếu ${billCode(date, b.number)}`,
        detail: [`Bạn được ${vnd.format(mine)}`, !ok && b.overtimeNote].filter(Boolean).join(". Lý do: "),
        href: `/me/commission?month=${monthOf(date)}`,
        at: b.overtimeAt!,
      };
    }),
    ...wrong.map((b) => {
      const date = fromDb(b.businessDate);
      const cancelled = b.status === "CANCELLED";
      return {
        key: `wrong-${b.id}`,
        tone: cancelled ? ("good" as const) : ("bad" as const),
        title: `${cancelled ? "Đã hủy" : "Không hủy"} phiếu ${billCode(date, b.number)} bạn báo sai`,
        detail: cancelled ? "Chưa lên lại phiếu đúng thì lên ngay" : b.cancelRefusedNote,
        href: `/pos/bills?date=${date}&bill=${b.id}`,
        at: (cancelled ? b.cancelledAt : b.cancelRefusedAt)!,
      };
    }),
    ...groupDays(
      shifts.map((s) => {
        const hours = `${vnTime(s.startAt)}–${vnTime(s.endAt)}`;
        const away = s.branchId !== user.homeBranchId;
        return { id: s.id, date: fromDb(s.workDate), at: s.createdAt, away, hours, branch: shortBranch(s.branch.name), note: s.note, same: [s.branchId, hours, s.note].join("|") };
      }),
    ).map(({ first: s, to, at }) => ({
      key: `shift-${s.id}`,
      tone: "info" as const,
      title: s.away ? `Bạn làm ở ${s.branch} ${span(s.date, to)}` : `Đổi giờ làm ${span(s.date, to)}`,
      detail: [s.hours, s.note].filter(Boolean).join(", "),
      href: `/me`,
      at,
    })),
    ...groupDays(cancelled.map((c) => ({ id: c.id, date: fromDb(c.workDate), at: c.createdAt, branch: shortBranch(c.branchName), same: c.branchName }))).map(({ first: c, to, at }) => ({
      key: `transfer-cancel-${c.id}`,
      tone: "info" as const,
      title: `Không còn điều động sang ${c.branch} ${span(c.date, to)}`,
      detail: user.homeBranch && `Bạn làm ở ${shortBranch(user.homeBranch.name)}`,
      href: "/me",
      at,
    })),
    ...groupDays(off.filter((d) => !asked.has(fromDb(d.offDate))).map((d) => ({ id: d.id, date: fromDb(d.offDate), at: d.createdAt, label: DAY_OFF[d.type].label, note: d.note, same: [d.type, d.note].join("|") }))).map(({ first: d, to, at }) => ({
      key: `off-${d.id}`,
      tone: "info" as const,
      title: `Bạn được xếp nghỉ ${span(d.date, to)}`,
      detail: [d.label, d.note].filter(Boolean).join(", "),
      href: "/me",
      at,
    })),
  ];
  return items.sort((a, b) => +b.at - +a.at).map((i) => ({ ...i, when: formatDateTime(i.at) }));
}
