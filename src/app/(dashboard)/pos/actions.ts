"use server";

// Lên phiếu, hủy phiếu, chốt ca. Giá, hoa hồng, tổng tiền luôn do server tự tính lại.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { afterHoursRates, billCode, canHaveHelper, canPerform, commissionOf, extraFor, rateOf, splitDiscount, transferRefOf } from "@/lib/billing";
import { priceAt } from "@/lib/catalog";
import { fromDb, monthOf, toDb, vnDate, vnDateTime, vnTime } from "@/lib/dates";
import { vnd } from "@/lib/format";
import { canAdjustBills, canUseBranch, CLOSE_ROLES } from "@/lib/permissions";
import { normalizePhone } from "@/lib/phone";
import { askCancelScope, CANCEL_PENDING, getBillingAccess, getRoster } from "@/lib/pos-access";
import { getShopSetting } from "@/lib/shop-setting";
import { plainText } from "@/lib/text";
import { fieldErrorsOf, FORM_ERROR, type ActionResult } from "@/lib/validation";
import { PaymentMethod } from "@/generated/prisma/enums";
import type { CustomerHint } from "./types";

const MONEY_MAX = 100_000_000;
const money = z.number({ error: "Nhập số tiền" }).int().min(0, "Không được âm").max(MONEY_MAX, "Số tiền quá lớn");
const text = (max: number) => z.string().trim().max(max, "Quá dài").transform((s) => s || null);

const billSchema = z.object({
  clientKey: z.uuid(),
  branchId: z.string(),
  /** Số thứ tự đang làm mà phiếu này thanh toán */
  ticketId: z.string().nullable(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Nhập giờ bắt đầu"),
  phone: z.string().trim(),
  customerName: z.string().trim().max(80, "Tên quá dài"),
  lines: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("SERVICE"), id: z.string(), staffId: z.string(), helperId: z.string().nullable(), asked: z.boolean(), price: money.nullable() }),
        z.object({ kind: z.literal("PRODUCT"), id: z.string(), staffId: z.string().nullable(), quantity: z.number().int().min(1).max(100) }),
      ]),
    )
    .min(1, "Chọn ít nhất một dịch vụ hoặc sản phẩm")
    .max(50),
  discount: money,
  discountReason: text(120),
  paymentMethod: z.enum(PaymentMethod),
  tip: money.max(5_000_000, "Tip quá lớn, kiểm tra lại"),
  tipUserId: z.string().nullable(),
  note: text(200),
  expectedTotal: z.number().int(),
});
export type BillInput = z.input<typeof billSchema>;
export type BillResult = { ok: true; id: string; code: string; total: number; overtime: boolean } | { ok: false; error: string; fieldErrors?: Record<string, string> };

// Lỗi có thể nói thẳng cho người dùng, ném ra để hủy toàn bộ giao dịch
class UserError extends Error {}
type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
// Mọi thao tác tiền của một chi nhánh xếp hàng lần lượt: số phiếu không trùng, chốt ca không sót phiếu
const lockBranch = (tx: Tx, branchId: string) => tx.$queryRaw`SELECT "id" FROM "Branch" WHERE "id" = ${branchId} FOR UPDATE`;

export async function createBill(input: BillInput): Promise<BillResult> {
  const user = await getCurrentUser();
  const parsed = billSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.path[0] === "lines" ? parsed.error.issues[0].message : FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  const bad = (field: string, message: string): BillResult => ({ ok: false, error: FORM_ERROR, fieldErrors: { [field]: message } });

  const access = await getBillingAccess(user);
  if (!access.branches.some((b) => b.id === d.branchId)) return { ok: false, error: access.reason ?? "Bạn không lên phiếu được ở chi nhánh này." };

  const phone = d.phone ? normalizePhone(d.phone) : null;
  if (d.phone && !phone) return bad("phone", "Số điện thoại chưa đúng");
  if (!phone && d.customerName) return bad("phone", "Nhập số điện thoại để lưu tên khách");
  if (d.discount > 0 && !canAdjustBills(user)) return bad("discount", "Chỉ Quản lý hoặc Admin được giảm giá");
  if (d.discount > 0 && !d.discountReason) return bad("discountReason", "Ghi lý do giảm giá");
  if (d.tip > 0 && d.paymentMethod !== "TRANSFER") return bad("tip", "Tip tiền mặt thợ cầm luôn, không cần ghi");
  const today = vnDate();
  const now = new Date();
  let startedAt = vnDateTime(today, d.startTime);
  // Giờ bắt đầu quyết định mức hoa hồng ngoài giờ: thợ tự lên phiếu theo số thì lấy giờ đã bấm, không cho sửa
  const ticket = d.ticketId ? await prisma.queueTicket.findUnique({ where: { id: d.ticketId }, select: { startedAt: true } }) : null;
  const pressedAt = ticket?.startedAt ? vnDateTime(vnDate(ticket.startedAt), vnTime(ticket.startedAt)) : null;
  if (user.role === "STAFF" && pressedAt) startedAt = pressedAt;
  if (startedAt > now) return bad("startTime", "Giờ bắt đầu chưa tới");

  const ids = (kind: "SERVICE" | "PRODUCT") => [...new Set(d.lines.filter((l) => l.kind === kind).map((l) => l.id))];
  const branchPrices = { where: { branchId: d.branchId }, select: { branchId: true, price: true } };
  const [roster, services, products, { afterHours: rule }] = await Promise.all([
    getRoster(d.branchId),
    prisma.service.findMany({ where: { id: { in: ids("SERVICE") }, isActive: true }, include: { commissions: true, levelExtras: true, branchPrices } }),
    prisma.product.findMany({ where: { id: { in: ids("PRODUCT") }, isActive: true }, include: { branchPrices } }),
    getShopSetting(),
  ]);
  const isLate = rule.percent > 0 && vnTime(startedAt) >= rule.from;
  // Tự khai giờ (không theo số thứ tự) mà chính mình hưởng hoa hồng thì tạm tính mức thường, chờ duyệt
  const gains = d.lines.some((l) => l.staffId === user.id || (l.kind === "SERVICE" && l.helperId === user.id));
  const mustAsk = isLate && gains && startedAt.getTime() !== pressedAt?.getTime();
  let asks = false;

  // Tính từng dòng
  type Draft = {
    serviceId?: string;
    productId?: string;
    name: string;
    quantity: number;
    unitPrice: number;
    levelExtra: number;
    customerAsked: boolean;
    staff: { userId: string; position: (typeof roster)[number]["position"]; ratePercent: number; regularRate?: number; overtimeRate?: number }[];
  };
  const drafts: Draft[] = [];
  for (const line of d.lines) {
    const person = roster.find((p) => p.id === line.staffId);
    if (line.staffId && !person) return { ok: false, error: "Có thợ không có ca ở chi nhánh hôm nay. Tải lại trang rồi chọn lại." };
    if (line.kind === "SERVICE") {
      const s = services.find((x) => x.id === line.id);
      if (!s) return { ok: false, error: "Có dịch vụ vừa ngưng. Tải lại trang rồi chọn lại." };
      if (!person || !canPerform(s.commissions, person.position)) return { ok: false, error: `Chọn thợ làm ${s.name}.` };
      const extra = extraFor(s.levelExtras, person, line.asked);
      const base = priceAt(s, d.branchId) + extra;
      const unitPrice = s.isPriceFrom ? (line.price ?? base) : base;
      if (unitPrice < base) return { ok: false, error: `${s.name}: giá thấp nhất là ${vnd.format(base)}.` };
      const staff: Draft["staff"] = [{ userId: person.id, position: person.position, ratePercent: rateOf(s.commissions, person.position) }];
      if (line.helperId) {
        const helper = roster.find((p) => p.id === line.helperId);
        if (helper?.position !== "ASSISTANT_BARBER" || !canHaveHelper(s.category, s.commissions, person.position)) return { ok: false, error: `${s.name}: chọn lại thợ phụ.` };
        staff.push({ userId: helper.id, position: helper.position, ratePercent: rateOf(s.commissions, "ASSISTANT_BARBER") });
      }
      if (isLate) {
        afterHoursRates(staff.map((x) => x.ratePercent), rule.percent).forEach((rate, i) => {
          if (!mustAsk) staff[i].ratePercent = rate;
          else {
            if (rate !== staff[i].ratePercent) asks = true;
            Object.assign(staff[i], { regularRate: staff[i].ratePercent, overtimeRate: rate });
          }
        });
      }
      drafts.push({ serviceId: s.id, name: s.name, quantity: 1, unitPrice, levelExtra: extra, customerAsked: line.asked, staff });
    } else {
      const p = products.find((x) => x.id === line.id);
      if (!p) return { ok: false, error: "Có sản phẩm vừa ngưng bán. Tải lại trang rồi chọn lại." };
      drafts.push({
        productId: p.id,
        name: p.name,
        quantity: line.quantity,
        unitPrice: priceAt(p, d.branchId),
        levelExtra: 0,
        customerAsked: false,
        staff: person ? [{ userId: person.id, position: person.position, ratePercent: p.commissionPercent }] : [],
      });
    }
  }

  const involved = new Set(drafts.flatMap((l) => l.staff.map((s) => s.userId)));
  if (user.role === "STAFF" && !involved.has(user.id)) return { ok: false, error: "Bạn chỉ lên được phiếu mình có làm. Chọn tên bạn ở ít nhất một dòng." };
  if (d.tip > 0 && (!d.tipUserId || !involved.has(d.tipUserId))) return bad("tip", "Chọn thợ nhận tip");

  const gross = drafts.map((l) => l.unitPrice * l.quantity);
  const subtotal = gross.reduce((a, b) => a + b, 0);
  if (d.discount > subtotal) return bad("discount", "Giảm nhiều hơn tiền phiếu");
  const total = subtotal - d.discount;
  if (subtotal > MONEY_MAX) return { ok: false, error: "Tổng tiền quá lớn, kiểm tra lại số lượng." };
  if (total !== d.expectedTotal) return { ok: false, error: `Giá vừa được cập nhật, tổng đúng là ${vnd.format(total)}. Tải lại trang rồi lên phiếu lại.` };
  const discounts = splitDiscount(gross, d.discount);

  try {
    const bill = await prisma.$transaction(async (tx) => {
      await lockBranch(tx, d.branchId);
      const saved = await tx.bill.findUnique({ where: { clientKey: d.clientKey }, select: { id: true, number: true, total: true, businessDate: true, createdById: true, overtime: true } });
      if (saved) {
        if (saved.createdById !== user.id) throw new UserError("Phiếu bị trùng mã. Tải lại trang rồi thử lại.");
        return saved; // bấm hai lần hoặc gửi lại do mạng chậm
      }

      const last = await tx.bill.aggregate({ where: { branchId: d.branchId, businessDate: toDb(today) }, _max: { number: true } });
      const number = (last._max.number ?? 0) + 1;

      let customerId: string | null = null;
      if (phone) {
        const old = await tx.customer.findUnique({ where: { phone }, select: { id: true } });
        const name = d.customerName || `Khách ${phone.slice(-4)}`;
        const c = old
          ? await tx.customer.update({ where: { id: old.id }, data: { lastVisitAt: now }, select: { id: true } })
          : await tx.customer.create({ data: { fullName: name, searchName: plainText(name), phone, branchId: d.branchId, lastVisitAt: now }, select: { id: true } });
        customerId = c.id;
      }

      const created = await tx.bill.create({
        data: {
          clientKey: d.clientKey,
          branchId: d.branchId,
          businessDate: toDb(today),
          number,
          customerId,
          subtotal,
          discount: d.discount,
          discountReason: d.discount ? d.discountReason : null,
          total,
          paymentMethod: d.paymentMethod,
          transferRef: d.paymentMethod === "TRANSFER" ? transferRefOf(d.clientKey) : null,
          tip: d.tip,
          tipUserId: d.tip ? d.tipUserId : null,
          startedAt,
          afterHours: isLate && !asks,
          overtime: asks ? "PENDING" : null,
          note: d.note,
          createdById: user.id,
          lines: {
            create: drafts.map(({ staff, ...l }, i) => {
              const amount = gross[i] - discounts[i];
              return { ...l, sort: i, discount: discounts[i], amount, staff: { create: staff.map((s) => ({ ...s, amount: commissionOf(amount, s.ratePercent) })) } };
            }),
          },
        },
        select: { id: true, number: true, total: true, businessDate: true, overtime: true },
      });
      if (d.ticketId) {
        const { count } = await tx.queueTicket.updateMany({
          where: { id: d.ticketId, branchId: d.branchId, businessDate: toDb(today), status: "SERVING", ...(user.role === "STAFF" && { staffId: user.id }) },
          data: { status: "DONE", billId: created.id },
        });
        if (!count) throw new UserError("Số thứ tự này vừa được thanh toán, trả về hàng chờ, hoặc là khách của thợ khác. Mở lại từ trang Hàng chờ.");
      }
      await moveStock(tx, d.branchId, drafts, -1, `Phiếu ${billCode(today, number)}`, user.id);
      return created;
    });
    revalidatePath("/", "layout");
    return { ok: true, id: bill.id, code: billCode(fromDb(bill.businessDate), bill.number), total: bill.total, overtime: bill.overtime === "PENDING" };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    throw e;
  }
}

// Trừ kho khi bán (sign = -1), trả lại kho khi hủy phiếu (sign = 1)
async function moveStock(tx: Tx, branchId: string, lines: { productId?: string | null; name: string; quantity: number }[], sign: 1 | -1, note: string, userId: string) {
  const wanted = new Map<string, { name: string; quantity: number }>();
  for (const l of lines) if (l.productId) wanted.set(l.productId, { name: l.name, quantity: (wanted.get(l.productId)?.quantity ?? 0) + l.quantity });
  // Luôn khóa theo cùng thứ tự để hai giao dịch không chờ nhau mãi
  for (const [productId, { name, quantity }] of [...wanted].sort(([a], [b]) => a.localeCompare(b))) {
    const [row] = await tx.$queryRaw<{ quantity: number }[]>`
      SELECT "quantity" FROM "ProductStock" WHERE "productId" = ${productId} AND "branchId" = ${branchId} FOR UPDATE`;
    const balance = (row?.quantity ?? 0) + sign * quantity;
    if (balance < 0) throw new UserError(row ? `${name} trong kho chỉ còn ${row.quantity} cái.` : `${name} chưa nhập kho ở chi nhánh này. Quản lý hoặc Admin nhập số lượng ở trang Sản phẩm & kho.`);
    await tx.productStock.upsert({ where: { productId_branchId: { productId, branchId } }, create: { productId, branchId, quantity: balance }, update: { quantity: balance } });
    await tx.stockMovement.create({ data: { productId, branchId, type: "SALE", change: sign * quantity, balance, note, createdById: userId } });
  }
}

export async function cancelBill(id: string, reason: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const why = z.string().trim().min(3, "Ghi lý do hủy phiếu").max(200, "Lý do quá dài").safeParse(reason);
  if (!why.success) return { ok: false, error: why.error.issues[0].message };
  const found = await prisma.bill.findUnique({ where: { id }, select: { branchId: true } });
  if (!found) return { ok: false, error: "Không tìm thấy phiếu." };
  if (!canAdjustBills(user) || !canUseBranch(user, found.branchId)) return { ok: false, error: "Chỉ Quản lý chi nhánh hoặc Admin được hủy phiếu." };

  try {
    const { code, ticket } = await prisma.$transaction(async (tx) => {
      await lockBranch(tx, found.branchId);
      const bill = await tx.bill.findUniqueOrThrow({ where: { id }, include: { lines: true } });
      const name = billCode(fromDb(bill.businessDate), bill.number);
      if (bill.status === "CANCELLED") throw new UserError(`Phiếu ${name} đã hủy trước đó.`);
      if (bill.cashCloseId) throw new UserError(`Phiếu ${name} đã chốt ca nên không hủy được.`);
      const month = monthOf(fromDb(bill.businessDate));
      if (await tx.payrollLock.findUnique({ where: { month } })) throw new UserError(`Tháng ${Number(month.slice(5))} đã chốt lương nên không hủy phiếu ${name} được.`);
      await tx.bill.update({ where: { id }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelledById: user.id, cancelReason: why.data } });
      await moveStock(tx, bill.branchId, bill.lines, 1, `Hủy phiếu ${name}`, user.id);
      if (bill.customerId) {
        const last = await tx.bill.findFirst({ where: { customerId: bill.customerId, status: "PAID" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
        await tx.customer.update({ where: { id: bill.customerId }, data: { lastVisitAt: last?.createdAt ?? null } });
      }
      // Phiếu hủy trong ngày: khách quay lại mục Đang làm để lên phiếu lại, vẫn giữ giờ bắt đầu thật
      const ticket = await tx.queueTicket.findUnique({ where: { billId: id }, select: { id: true, number: true, businessDate: true } });
      const reopen = ticket && fromDb(ticket.businessDate) === vnDate();
      if (reopen) {
        await tx.queueTicket.update({ where: { id: ticket.id }, data: { status: "SERVING", billId: null } });
        await tx.bill.update({ where: { id }, data: { reopenedTicketId: ticket.id } });
      }
      return { code: name, ticket: reopen ? ticket.number : null };
    });
    revalidatePath("/", "layout");
    return { ok: true, message: `Đã hủy phiếu ${code}. Nhớ trả lại tiền cho khách nếu đã thu.${ticket ? ` Số ${ticket} quay lại mục Đang làm ở trang Hàng chờ.` : ""}` };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    throw e;
  }
}

/** Thu ngân, thợ báo phiếu lên sai. Quản lý hoặc Admin xem rồi mới hủy */
export async function askCancel(id: string, reason: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const why = z.string().trim().min(3, "Ghi phiếu sai ở đâu").max(200, "Lý do quá dài").safeParse(reason);
  if (!why.success) return { ok: false, error: why.error.issues[0].message };
  const scope = askCancelScope(user, (await getBillingAccess(user)).branches);
  const bill = await prisma.bill.findFirst({ where: { id, ...scope }, select: { branchId: true } });
  if (!bill) return { ok: false, error: "Bạn không báo sai phiếu này được." };
  // Khóa chi nhánh để không chen vào lúc đang chốt ca
  const { count } = await prisma.$transaction(async (tx) => {
    await lockBranch(tx, bill.branchId);
    return tx.bill.updateMany({
      where: { id, status: "PAID", cashCloseId: null, OR: [{ cancelAskedAt: null }, { cancelRefusedAt: { not: null } }] },
      data: { cancelAskedAt: new Date(), cancelAskedById: user.id, cancelAskReason: why.data, cancelRefusedAt: null, cancelRefusedById: null, cancelRefusedNote: null },
    });
  });
  if (!count) return { ok: false, error: "Phiếu này đã chốt ca, đã hủy, hoặc có người báo rồi. Tải lại trang để xem." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Đã báo quản lý. Lên lại phiếu đúng ngay cũng được, có kết quả thì web báo ở Tổng quan." };
}

export async function refuseCancel(id: string, note: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  const why = z.string().trim().min(3, "Ghi lý do không hủy").max(200, "Lý do quá dài").safeParse(note);
  if (!why.success) return { ok: false, error: why.error.issues[0].message };
  const bill = await prisma.bill.findUnique({ where: { id }, select: { branchId: true } });
  if (!bill || !canAdjustBills(user) || !canUseBranch(user, bill.branchId)) return { ok: false, error: "Chỉ Quản lý chi nhánh hoặc Admin xử lý được." };
  const { count } = await prisma.bill.updateMany({ where: { id, status: "PAID", ...CANCEL_PENDING }, data: { cancelRefusedAt: new Date(), cancelRefusedById: user.id, cancelRefusedNote: why.data } });
  if (!count) return { ok: false, error: "Phiếu này vừa được người khác xử lý. Tải lại trang để xem." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Đã giữ phiếu và báo lại cho người gửi." };
}

/** Gõ đủ số điện thoại thì hiện khách quen: lần trước làm gì, ai làm */
export async function lookupCustomer(input: string): Promise<CustomerHint | null> {
  const user = await getCurrentUser();
  const phone = normalizePhone(input);
  if (!phone || !(await getBillingAccess(user)).branches.length) return null;
  const c = await prisma.customer.findUnique({
    where: { phone },
    select: {
      fullName: true,
      note: true,
      _count: { select: { bills: { where: { status: "PAID" } } } },
      bills: {
        where: { status: "PAID" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { businessDate: true, lines: { where: { serviceId: { not: null } }, orderBy: { sort: "asc" }, select: { name: true, staff: { select: { user: { select: { fullName: true } } } } } } },
      },
    },
  });
  if (!c) return null;
  const last = c.bills[0];
  const work = last?.lines.map((l) => [l.name, l.staff[0]?.user.fullName].filter(Boolean).join(" – ")).join(", ");
  return { name: c.fullName, note: c.note, visits: c._count.bills, lastVisit: last ? fromDb(last.businessDate) : null, lastWork: work || null };
}

// ───────────────────────── Chốt ca ─────────────────────────

const countSchema = z.object({
  branchId: z.string(),
  openingCash: money,
  expense: money,
  countedCash: money,
  leftInDrawer: money,
  tipUserIds: z.array(z.string()).max(200),
});
const closeSchema = countSchema.extend({
  note: text(300),
  /** Số phải có mà lần Kiểm tra vừa báo: có phiếu mới chen vào thì bắt đếm lại */
  expectedCash: z.number().int(),
});
export type CountInput = z.input<typeof countSchema>;
export type CloseInput = z.input<typeof closeSchema>;
export type CountResult = { ok: true; openingCash: number; cashIn: number; tipPaid: number; expense: number; transferIn: number; expectedCash: number } | { ok: false; error: string; fieldErrors?: Record<string, string> };

async function closeError(d: z.output<typeof countSchema>): Promise<{ ok: false; error: string; fieldErrors?: Record<string, string> } | null> {
  const user = await getCurrentUser();
  const access = await getBillingAccess(user);
  if (!CLOSE_ROLES.includes(user.role) || !access.branches.some((b) => b.id === d.branchId)) return { ok: false, error: "Bạn không chốt ca được ở chi nhánh này." };
  if (d.leftInDrawer > d.countedCash) return { ok: false, error: FORM_ERROR, fieldErrors: { leftInDrawer: "Không thể để lại nhiều hơn số đếm được" } };
  return null;
}

/** Tiền quầy phải có, tính từ lần chốt trước. Gọi sau lockBranch */
async function drawerOf(tx: Tx, d: z.output<typeof countSchema>) {
  const last = await tx.cashClose.findFirst({ where: { branchId: d.branchId }, orderBy: { closedAt: "desc" }, select: { leftInDrawer: true } });
  const openingCash = last?.leftInDrawer ?? d.openingCash;
  const open = { branchId: d.branchId, cashCloseId: null, status: "PAID" as const };
  const owed = { branchId: d.branchId, status: "PAID" as const, tip: { gt: 0 }, tipCloseId: null, tipUserId: { in: d.tipUserIds } };
  const asked = await tx.bill.count({ where: { ...open, ...CANCEL_PENDING } });
  if (asked) throw new UserError(`Còn ${asked} phiếu báo sai chờ quản lý xử lý. Chốt rồi thì không hủy được nữa, nên nhờ quản lý xử lý trước.`);
  const count = await tx.bill.count({ where: open });
  const sums = await tx.bill.groupBy({ by: ["paymentMethod"], where: open, _sum: { total: true, tip: true } });
  const tips = await tx.bill.aggregate({ where: owed, _sum: { tip: true } });
  const transfer = sums.find((s) => s.paymentMethod === "TRANSFER")?._sum;
  const cashIn = sums.find((s) => s.paymentMethod === "CASH")?._sum.total ?? 0;
  const tipPaid = tips._sum.tip ?? 0;
  const expectedCash = openingCash + cashIn - tipPaid - d.expense;
  if (!count && !tipPaid && !d.expense) throw new UserError("Chưa có phiếu nào từ lần chốt trước.");
  if (expectedCash < 0) throw new UserError("Quầy không đủ tiền mặt để trả hết tip và khoản chi. Bỏ chọn bớt tip, phần còn lại trả lần sau.");
  return { open, owed, openingCash, cashIn, tipPaid, expectedCash, transferIn: (transfer?.total ?? 0) + (transfer?.tip ?? 0) };
}

/** Đếm xong mới cho biết quầy phải có bao nhiêu. Lần đếm nào cũng được ghi lại */
export async function checkCash(input: CountInput): Promise<CountResult> {
  const user = await getCurrentUser();
  const parsed = countSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  const bad = await closeError(d);
  if (bad) return bad;
  try {
    return await prisma.$transaction(async (tx) => {
      await lockBranch(tx, d.branchId);
      const { openingCash, cashIn, tipPaid, expectedCash, transferIn } = await drawerOf(tx, d);
      const last = await tx.cashCount.findFirst({ where: { branchId: d.branchId, closeId: null }, orderBy: { at: "desc" } });
      if (!last || last.userId !== user.id || last.counted !== d.countedCash || last.expected !== expectedCash) {
        await tx.cashCount.create({ data: { branchId: d.branchId, userId: user.id, counted: d.countedCash, expected: expectedCash } });
      }
      return { ok: true as const, openingCash, cashIn, tipPaid, expense: d.expense, transferIn, expectedCash };
    });
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function closeCash(input: CloseInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  const parsed = closeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: FORM_ERROR, fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  const bad = await closeError(d);
  if (bad) return bad;

  try {
    const diff = await prisma.$transaction(async (tx) => {
      await lockBranch(tx, d.branchId);
      const { open, owed, openingCash, cashIn, tipPaid, expectedCash } = await drawerOf(tx, d);
      const attempts = { branchId: d.branchId, closeId: null };
      const checked = await tx.cashCount.findFirst({ where: { ...attempts, userId: user.id, counted: d.countedCash, expected: expectedCash } });
      if (expectedCash !== d.expectedCash || !checked) throw new UserError("Vừa có phiếu mới hoặc phiếu bị hủy. Bấm Đếm lại rồi kiểm tra lần nữa.");
      if (d.countedCash !== expectedCash && !d.note) throw new UserError("Tiền đếm được bị lệch. Ghi lý do vào ô ghi chú.");
      if (d.expense > 0 && !d.note) throw new UserError("Ghi rõ khoản chi khác vào ô ghi chú.");
      const close = await tx.cashClose.create({
        data: { branchId: d.branchId, closedById: user.id, openingCash, cashIn, tipPaid, expense: d.expense, expectedCash, countedCash: d.countedCash, leftInDrawer: d.leftInDrawer, note: d.note },
        select: { id: true },
      });
      await tx.bill.updateMany({ where: owed, data: { tipCloseId: close.id } });
      await tx.bill.updateMany({ where: open, data: { cashCloseId: close.id } });
      await tx.cashCount.updateMany({ where: attempts, data: { closeId: close.id } });
      return d.countedCash - expectedCash;
    });
    revalidatePath("/", "layout");
    return { ok: true, message: diff === 0 ? "Đã chốt ca, tiền khớp." : `Đã chốt ca, ${diff > 0 ? "thừa" : "thiếu"} ${vnd.format(Math.abs(diff))}.` };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    throw e;
  }
}
