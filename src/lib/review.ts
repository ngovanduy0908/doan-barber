import "server-only";
// Việc về tiền Admin nên xem lại: phiếu bị hủy, giảm giá nhiều, chốt ca lệch tiền, tiền chi từ quầy
import { prisma } from "@/lib/prisma";
import { billCode, earlierGaps, PAYMENT_LABEL } from "@/lib/billing";
import { fromDb } from "@/lib/dates";
import { formatDateTime, vnd } from "@/lib/format";
import { BIG_DISCOUNT, type ReviewItem } from "@/lib/review-types";

const MINUTE = 60_000;
const name = { select: { id: true, fullName: true } } as const;
const branch = { select: { id: true, name: true } } as const;

/** Mới nhất trước. seenAt: mốc Admin bấm "Đã xem" */
export async function getReview(viewerId: string, seenAt: Date | null, at: { gt?: Date; gte?: Date; lt?: Date }) {
  const [cancelled, discounted, closes] = await Promise.all([
    prisma.bill.findMany({
      where: { status: "CANCELLED", cancelledAt: at },
      include: { branch, createdBy: name, cancelledBy: name, cancelAskedBy: name, reopenedTicket: { select: { bill: { select: { status: true, total: true } } } } },
    }),
    prisma.bill.findMany({ where: { status: "PAID", discount: { gt: 0 }, createdAt: at }, include: { branch, createdBy: name } }),
    prisma.cashClose.findMany({ where: { closedAt: at, OR: [{ expense: { gt: 0 } }, { counts: { some: { NOT: { counted: { equals: prisma.cashCount.fields.expected } } } } }, { NOT: { countedCash: { equals: prisma.cashClose.fields.expectedCash } } }] }, include: { branch, closedBy: name, counts: { orderBy: { at: "asc" }, select: { counted: true, expected: true } } } }),
  ]);
  const base = (when: Date, who: { id: string; fullName: string }, b: { id: string; name: string }) => ({
    at: when.toISOString(),
    who: who.fullName,
    whoId: who.id,
    branchId: b.id,
    branch: b.name,
    // Việc do chính mình làm thì không cần báo mình
    fresh: who.id !== viewerId && (!seenAt || when > seenAt),
  });

  const before = (counts: { counted: number; expected: number }[]) => {
    const gaps = earlierGaps(counts);
    return gaps.length ? [`Đếm lại, trước đó ${gaps.map((g) => `${g > 0 ? "thừa" : "thiếu"} ${vnd.format(Math.abs(g))}`).join(", ")}`] : [];
  };

  const items: ReviewItem[] = [
    ...cancelled.map((b): ReviewItem => {
      const again = b.reopenedTicket?.bill?.status === "PAID" ? b.reopenedTicket.bill.total : null;
      const minutes = Math.max(0, Math.round((b.cancelledAt!.getTime() - b.createdAt.getTime()) / MINUTE));
      const date = fromDb(b.businessDate);
      const self = b.cancelledById === b.createdById;
      return {
        ...base(b.cancelledAt!, b.cancelledBy ?? b.createdBy, b.branch),
        id: b.id,
        kind: "CANCEL",
        title: `Hủy phiếu ${billCode(date, b.number)}`,
        amount: b.total,
        reason: b.cancelReason,
        detail: [
          PAYMENT_LABEL[b.paymentMethod],
          self ? `hủy sau khi lên phiếu ${minutes < 120 ? `${minutes} phút` : `${Math.round(minutes / 60)} giờ`}` : `${b.createdBy.fullName} lên phiếu`,
          ...(b.cancelAskedBy ? [`${b.cancelAskedBy.fullName} báo sai: ${b.cancelAskReason}`] : []),
          again === null ? "chưa thấy lên phiếu lại" : `đã lên phiếu lại ${vnd.format(again)}`,
        ].join(", "),
        flag: self && (again === null || again < b.total) ? "Tự thu tiền, tự hủy" : null,
        href: `/pos/bills?date=${date}&branch=${b.branchId}`,
      };
    }),
    ...discounted
      .filter((b) => b.discount >= BIG_DISCOUNT.amount || b.discount * 100 >= b.subtotal * BIG_DISCOUNT.percent)
      .map((b): ReviewItem => {
        const date = fromDb(b.businessDate);
        return {
          ...base(b.createdAt, b.createdBy, b.branch),
          id: b.id,
          kind: "DISCOUNT",
          title: `Giảm giá ${Math.round((b.discount * 100) / b.subtotal)}% phiếu ${billCode(date, b.number)}`,
          amount: b.discount,
          reason: b.discountReason,
          detail: `Phiếu ${vnd.format(b.subtotal)}, khách trả ${vnd.format(b.total)}`,
          flag: null,
          href: `/pos/bills?date=${date}&branch=${b.branchId}`,
        };
      }),
    ...closes.filter((c) => c.countedCash !== c.expectedCash).map((c): ReviewItem => {
      const diff = c.countedCash - c.expectedCash;
      return {
        ...base(c.closedAt, c.closedBy, c.branch),
        id: c.id,
        kind: "GAP",
        title: diff < 0 ? "Chốt ca thiếu tiền" : "Chốt ca thừa tiền",
        amount: diff,
        reason: c.note,
        detail: [`Đếm được ${vnd.format(c.countedCash)}, phải có ${vnd.format(c.expectedCash)}`, ...before(c.counts)].join(". "),
        flag: null,
        href: `/pos/close?branch=${c.branchId}`,
      };
    }),
    // Chốt khớp nhưng trước đó có lần đếm lệch: có thể đếm nhầm, cũng có thể sửa số cho khớp
    ...closes
      .filter((c) => c.countedCash === c.expectedCash && earlierGaps(c.counts).length > 0)
      .map((c): ReviewItem => ({
        ...base(c.closedAt, c.closedBy, c.branch),
        id: `${c.id}-recount`,
        kind: "RECOUNT",
        title: "Đếm lại mới khớp tiền",
        amount: earlierGaps(c.counts)[0],
        reason: c.note,
        detail: before(c.counts)[0],
        flag: null,
        href: `/pos/close?branch=${c.branchId}`,
      })),
    ...closes
      .filter((c) => c.expense > 0)
      .map((c): ReviewItem => ({
        ...base(c.closedAt, c.closedBy, c.branch),
        id: `${c.id}-expense`,
        kind: "EXPENSE",
        title: "Chi tiền từ quầy",
        amount: c.expense,
        reason: c.note,
        detail: `Lấy ra lúc chốt ca, tiền mặt thu từ phiếu là ${vnd.format(c.cashIn)}`,
        flag: null,
        href: `/pos/close?branch=${c.branchId}`,
      })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return {
    items: items.map((i) => ({ ...i, when: formatDateTime(i.at) })),
    /** Mọi lần giảm giá, kể cả giảm ít, để cộng theo người */
    discounts: discounted.map((b) => ({ whoId: b.createdBy.id, who: b.createdBy.fullName, branchId: b.branchId, amount: b.discount })),
  };
}
