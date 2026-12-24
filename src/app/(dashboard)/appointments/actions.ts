"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { bookingWarnings, MAX_AHEAD, slots, type Booking, type Worker } from "@/lib/appointments";
import { addDays, dayMonth, fromDb, isDate, longDay, toDb, vnDate, vnDateTime } from "@/lib/dates";
import { issueNumber } from "@/lib/issue-number";
import { normalizePhone } from "@/lib/phone";
import { getRoster } from "@/lib/pos-access";
import { canServe } from "@/lib/queue";
import { fieldErrorsOf, FORM_ERROR, type ActionResult } from "@/lib/validation";
import { getBookingAccess, visibleTo } from "./data";

const DENIED = "Hôm nay chi nhánh có quản lý, thu ngân hoặc lễ tân đặt lịch cho khách.";
const NOT_FOUND = { ok: false, error: "Không tìm thấy lịch hẹn này." } as const;
const CHANGED = { ok: false, error: "Lịch hẹn này vừa có người đổi. Danh sách đã được tải lại." } as const;
const ACTIVE = { status: { in: ["BOOKED" as const, "ARRIVED" as const] } };

const refresh = () => {
  revalidatePath("/appointments");
  revalidatePath("/queue");
};
const workersOn = async (branchId: string, date: string): Promise<Worker[]> =>
  (await getRoster(branchId, date)).filter((p) => canServe(p.position)).map(({ id, name, start, end }) => ({ id, name, start, end }));

async function open(branchId: string) {
  const user = await getCurrentUser();
  const { branch, canAct } = await getBookingAccess(user, branchId);
  return branch?.id === branchId ? { user, canAct } : null;
}

export type BookingDay = { workers: Worker[]; bookings: Booking[] };
/** Thợ có ca và giờ đã có khách của một ngày, để người đặt nhìn trước */
export async function getBookingDay(branchId: string, date: string): Promise<BookingDay | null> {
  if (!isDate(date) || !(await open(branchId))?.canAct) return null;
  const [workers, rows] = await Promise.all([
    workersOn(branchId, date),
    prisma.appointment.findMany({ where: { branchId, date: toDb(date), ...ACTIVE }, orderBy: { time: "asc" }, select: { id: true, time: true, minutes: true, wantedStaffId: true } }),
  ]);
  return { workers, bookings: rows.map(({ wantedStaffId, ...b }) => ({ ...b, staffId: wantedStaffId })) };
}

const schema = z.object({
  branchId: z.string(),
  date: z.string().refine(isDate, "Chọn ngày"),
  time: z.string().regex(/^\d\d:\d\d$/, "Chọn giờ"),
  minutes: z.number({ error: "Nhập số phút" }).int().min(5, "Ít nhất 5 phút").max(600, "Tối đa 600 phút"),
  name: z.string().trim().max(80, "Tên quá dài"),
  phone: z.string().trim(),
  wantedStaffId: z.string().nullable(),
  serviceIds: z.array(z.string()).max(20),
  note: z.string().trim().max(200, "Quá dài"),
  /** Các điều nhắc người đặt đã đọc và vẫn muốn lưu */
  accepted: z.array(z.string()).max(20),
});
export type AppointmentInput = z.input<typeof schema>;
export type SaveResult = ActionResult | { ok: false; warnings: string[] };

export async function saveAppointment(id: string | null, input: AppointmentInput): Promise<SaveResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  const fail = (path: string, message: string) => ({ ok: false, error: FORM_ERROR, fieldErrors: { [path]: message } }) as const;
  const access = await open(d.branchId);
  if (!access) return { ok: false, error: "Bạn không đặt lịch được ở chi nhánh này." };
  const { user, canAct } = access;
  if (!canAct) return { ok: false, error: DENIED };

  const old = id ? await prisma.appointment.findFirst({ where: { id, branchId: d.branchId, ...visibleTo(user) } }) : null;
  if (id && !old) return NOT_FOUND;
  if (old && old.status !== "BOOKED") return { ok: false, error: "Chỉ sửa được lịch hẹn khách chưa tới." };

  const today = vnDate();
  const sameTime = old && fromDb(old.date) === d.date && old.time === d.time;
  if (d.date < today) return fail("date", "Ngày này đã qua");
  if (d.date > addDays(today, MAX_AHEAD)) return fail("date", `Chỉ đặt trước tối đa ${MAX_AHEAD} ngày`);
  const branch = await prisma.branch.findUniqueOrThrow({ where: { id: d.branchId }, select: { openTime: true, closeTime: true } });
  if (!sameTime) {
    if (!slots(branch.openTime, branch.closeTime).includes(d.time)) return fail("time", "Chọn giờ trong giờ mở cửa");
    if (vnDateTime(d.date, d.time) < new Date()) return fail("time", "Giờ này đã qua");
  }
  const phone = d.phone ? normalizePhone(d.phone) : null;
  if (d.phone && !phone) return fail("phone", "Số điện thoại chưa đúng");
  const known = phone && !d.name ? await prisma.customer.findUnique({ where: { phone }, select: { fullName: true } }) : null;
  const customerName = d.name || known?.fullName;
  if (!customerName) return fail("name", "Nhập tên khách");

  const [workers, services, same, missed] = await Promise.all([
    workersOn(d.branchId, d.date),
    prisma.service.findMany({ where: { id: { in: d.serviceIds } }, select: { id: true } }),
    phone ? prisma.appointment.findFirst({ where: { phone, date: toDb(d.date), status: "BOOKED", id: { not: id ?? "" } }, select: { time: true } }) : null,
    phone ? prisma.appointment.count({ where: { phone, status: "NO_SHOW" } }) : 0,
  ]);
  if (d.wantedStaffId && !workers.some((w) => w.id === d.wantedStaffId)) return fail("wantedStaffId", "Thợ này nghỉ hoặc làm nơi khác hôm đó");

  const data = { date: toDb(d.date), time: d.time, minutes: d.minutes, customerName, phone, wantedStaffId: d.wantedStaffId, note: d.note || null };
  const result = await prisma.$transaction(async (tx): Promise<SaveResult | null> => {
    // Hai người cùng đặt một giờ thì xếp hàng, người sau thấy được khách của người trước
    await tx.$queryRaw`SELECT "id" FROM "Branch" WHERE "id" = ${d.branchId} FOR UPDATE`;
    const others = await tx.appointment.findMany({ where: { branchId: d.branchId, date: data.date, ...ACTIVE }, select: { id: true, time: true, minutes: true, wantedStaffId: true } });
    const warnings = bookingWarnings(
      { id: id ?? "", time: d.time, minutes: d.minutes, staffId: d.wantedStaffId },
      workers,
      others.map(({ wantedStaffId, ...o }) => ({ ...o, staffId: wantedStaffId })),
    );
    if (same) warnings.push(`Số điện thoại này đã có lịch lúc ${same.time} cùng ngày.`);
    if (missed) warnings.push(`Khách này từng hẹn mà không tới ${missed} lần.`);
    if (warnings.some((w) => !d.accepted.includes(w))) return { ok: false, warnings };

    if (id) {
      const { count } = await tx.appointment.updateMany({ where: { id, status: "BOOKED" }, data });
      if (!count) return CHANGED;
      await tx.appointment.update({ where: { id }, data: { services: { set: services } } });
    } else await tx.appointment.create({ data: { ...data, branchId: d.branchId, createdById: user.id, services: { connect: services } } });
    return null;
  });
  if (result) return result;
  refresh();
  return { ok: true, message: `Đã ${id ? "lưu lịch" : "đặt lịch cho"} ${customerName}: ${d.time}, ${longDay(d.date)}.` };
}

/** Lịch hẹn mà người này được bấm nút */
async function find(id: string) {
  const user = await getCurrentUser();
  const row = await prisma.appointment.findFirst({ where: { id, ...visibleTo(user) }, include: { services: { orderBy: { createdAt: "asc" }, select: { name: true } } } });
  if (!row) return null;
  const { branch, canAct } = await getBookingAccess(user, row.branchId);
  return branch?.id === row.branchId ? { user, row, canAct, date: fromDb(row.date) } : null;
}

export type ArriveResult = { ok: true; ticketId: string; message: string } | { ok: false; error: string };

/** Khách tới: cấp số thứ tự, chép tên, thợ, dịch vụ sang hàng chờ */
export async function arrive(id: string): Promise<ArriveResult> {
  const found = await find(id);
  if (!found) return NOT_FOUND;
  const { user, row, canAct, date } = found;
  if (!canAct) return { ok: false, error: DENIED };
  if (date !== vnDate()) return { ok: false, error: `Lịch này hẹn ngày ${dayMonth(date)}, không phải hôm nay.` };
  if (row.wantedStaffId && !(await workersOn(row.branchId, date)).some((w) => w.id === row.wantedStaffId)) {
    return { ok: false, error: "Thợ khách hẹn hôm nay không có ca ở đây. Bấm Sửa để đổi thợ trước." };
  }
  const note = [row.services.map((s) => s.name).join(", "), row.note].filter(Boolean).join(". ") || null;
  const ticket = await prisma.$transaction(async (tx) => {
    const { count } = await tx.appointment.updateMany({ where: { id, status: "BOOKED" }, data: { status: "ARRIVED" } });
    if (!count) return null;
    const t = await issueNumber(tx, row.branchId, { customerName: row.customerName, phone: row.phone, wantedStaffId: row.wantedStaffId, note, createdById: user.id });
    await tx.appointment.update({ where: { id }, data: { ticketId: t.id } });
    return t;
  });
  refresh();
  return ticket ? { ok: true, ticketId: ticket.id, message: `${row.customerName} đã vào hàng chờ, số ${ticket.number}.` } : CHANGED;
}

const MOVES = {
  cancel: { from: ["BOOKED"], to: "CANCELLED", text: "Đã hủy lịch của" },
  noShow: { from: ["BOOKED"], to: "NO_SHOW", text: "Đã ghi không tới:" },
  restore: { from: ["CANCELLED", "NO_SHOW"], to: "BOOKED", text: "Đã đặt lại lịch của" },
} as const;
export type AppointmentMove = keyof typeof MOVES;

export async function moveAppointment(id: string, move: AppointmentMove): Promise<ActionResult> {
  const step = Object.hasOwn(MOVES, move) ? MOVES[move] : null;
  const found = step && (await find(id));
  if (!found) return NOT_FOUND;
  if (!found.canAct) return { ok: false, error: DENIED };
  if (move === "restore" && found.date < vnDate()) return { ok: false, error: "Ngày hẹn đã qua." };
  if (move === "noShow" && vnDateTime(found.date, found.row.time) > new Date()) return { ok: false, error: "Chưa tới giờ hẹn." };
  const { count } = await prisma.appointment.updateMany({ where: { id, status: { in: [...step.from] } }, data: { status: step.to } });
  refresh();
  return count ? { ok: true, message: `${step.text} ${found.row.customerName}.` } : CHANGED;
}
