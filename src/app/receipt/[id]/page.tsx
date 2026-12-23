import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PrintBar } from "@/components/print-bar";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { billCode, PAYMENT_LABEL } from "@/lib/billing";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";
import { fromDb } from "@/lib/dates";
import { fullAddress } from "@/lib/divisions";
import { formatDateTime, formatPhone } from "@/lib/format";
import { billScope, getBillingAccess } from "@/lib/pos-access";
import { getShopSetting } from "@/lib/shop-setting";

export const metadata: Metadata = { title: "Phiếu tính tiền – Đoàn Barber" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

// Trang riêng, không có menu, để in ra máy in nhiệt khổ 58 / 80 mm
export default function ReceiptPage(props: Props) {
  return (
    <Suspense fallback={null}>
      <Receipt {...props} />
    </Suspense>
  );
}

const num = (n: number) => n.toLocaleString("vi-VN");

async function Receipt({ params, searchParams }: Props) {
  await connection();
  const [{ id }, sp, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  const { branches } = await getBillingAccess(user);
  const [bill, owner, setting] = await Promise.all([
    prisma.bill.findFirst({
      where: { id, AND: billScope(user, branches) },
      include: {
        branch: { include: { homeStaff: { where: { role: "MANAGER", isActive: true, phone: { not: null } }, orderBy: { createdAt: "asc" }, take: 1, select: { phone: true } } } },
        customer: { select: { fullName: true } },
        lines: { orderBy: { sort: "asc" }, include: { staff: { orderBy: { ratePercent: "desc" }, include: { user: { select: { fullName: true } } } } } },
      },
    }),
    prisma.user.findFirst({ where: { isSystemAdmin: true }, select: { phone: true } }),
    getShopSetting(),
  ]);
  if (!bill) notFound();

  const width = setting.receiptWidth;
  const phone = bill.branch.homeStaff[0]?.phone ?? owner?.phone;
  const address = fullAddress(bill.branch);

  return (
    <div className="min-h-svh bg-stone-200 py-6 print:min-h-0 print:bg-white print:py-0">
      <style>{`@media print { html, body { background: #fff } nextjs-portal { display: none } }`}</style>
      <PrintBar auto={sp.print === "1"} width={width} />
      <main style={{ width: `${width}mm` }} className={`mx-auto bg-white text-black shadow-lg print:shadow-none ${width === 58 ? "p-[3mm] text-[11px]" : "p-[4mm] text-[13px]"} leading-snug`}>
        <header className="text-center">
          <h1 className="text-[1.5em] font-bold">{BRAND_NAME}</h1>
          <p>{BRAND_TAGLINE}</p>
          {address && <p>{address}</p>}
          {phone && <p>ĐT: {formatPhone(phone)}</p>}
        </header>

        <div className="my-2 border-y border-dashed border-black py-1.5">
          <h2 className="text-center text-[1.15em] font-bold">PHIẾU TÍNH TIỀN</h2>
          <Row label="Số phiếu" value={billCode(fromDb(bill.businessDate), bill.number)} />
          <Row label="Thời gian" value={formatDateTime(bill.createdAt)} />
          {bill.customer && <Row label="Khách" value={bill.customer.fullName} />}
        </div>

        {bill.status === "CANCELLED" && <p className="my-2 border-2 border-black py-1 text-center text-[1.2em] font-bold">PHIẾU ĐÃ HỦY</p>}

        <ul className="space-y-1.5">
          {bill.lines.map((l) => (
            <li key={l.id} className="break-inside-avoid">
              <Row label={<b>{l.name}</b>} value={<b>{num(l.unitPrice * l.quantity)}</b>} />
              {l.quantity > 1 && (
                <p>
                  {l.quantity} x {num(l.unitPrice)}
                </p>
              )}
              {l.serviceId && l.staff.length > 0 && <p>Thợ: {l.staff.map((s) => s.user.fullName).join(", ")}</p>}
            </li>
          ))}
        </ul>

        <div className="mt-2 border-t border-dashed border-black pt-1.5">
          {bill.discount > 0 && (
            <>
              <Row label="Tạm tính" value={num(bill.subtotal)} />
              <Row label="Giảm giá" value={`-${num(bill.discount)}`} />
            </>
          )}
          <div className="flex justify-between gap-2 text-[1.3em] font-bold">
            <span>TỔNG CỘNG</span>
            <span className="tabular-nums">{num(bill.total)}đ</span>
          </div>
          {bill.tip > 0 && <Row label="Tip cho thợ" value={num(bill.tip)} />}
          <Row label="Thanh toán" value={PAYMENT_LABEL[bill.paymentMethod]} />
          {bill.tip > 0 && <Row label="Đã chuyển" value={num(bill.total + bill.tip)} />}
        </div>

        {setting.receiptNote && <p className="mt-3 border-t border-dashed border-black pt-2 text-center whitespace-pre-line">{setting.receiptNote}</p>}
      </main>
    </div>
  );
}

function Row({ label, value }: { label: React.ReactNode; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 text-right tabular-nums">{value}</span>
    </div>
  );
}
