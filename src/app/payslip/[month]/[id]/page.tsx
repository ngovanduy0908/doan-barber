import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getSlip } from "@/app/(dashboard)/payroll/data";
import { getCurrentUser } from "@/lib/auth";
import { BRAND_NAME } from "@/lib/brand";
import { vnd } from "@/lib/format";
import { POSITION_LABEL } from "@/lib/labels";
import { isMonth, monthLabel, slipLines } from "@/lib/payroll";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Phiếu lương – Đoàn Barber" };

type Props = { params: Promise<{ month: string; id: string }> };

// Phiếu lương in ra giấy A4 hoặc A5
export default function PayslipPage(props: Props) {
  return (
    <Suspense fallback={null}>
      <Payslip {...props} />
    </Suspense>
  );
}

async function Payslip({ params }: Props) {
  await connection();
  const user = await getCurrentUser();
  const { month, id } = await params;
  // Mỗi người chỉ xem được phiếu của mình
  if (user.role !== "ADMIN" && user.id !== id) redirect("/?denied=1");
  if (!isMonth(month)) notFound();
  const { locked, slip: s } = await getSlip(month, id);
  if (!s || (!locked && user.role !== "ADMIN")) notFound();

  return (
    <div className="min-h-svh bg-stone-200 px-4 py-6 print:min-h-0 print:bg-white print:p-0">
      <style>{`@media print { html, body { background: #fff } nextjs-portal { display: none } @page { margin: 12mm } }`}</style>
      <PrintButton />
      <main className="mx-auto max-w-xl bg-white p-6 text-black shadow-lg sm:p-8 print:max-w-none print:p-0 print:shadow-none">
        <header className="text-center">
          <p className="text-lg font-bold">{BRAND_NAME}</p>
          {s.branch && <p className="text-sm">{s.branch}</p>}
          <h1 className="mt-3 text-xl font-bold">PHIẾU LƯƠNG {monthLabel(month).toUpperCase()}</h1>
          {!locked && <p className="font-medium">Tạm tính, chưa chốt</p>}
        </header>
        <p className="mt-5">
          <b>{s.name}</b>
          {s.position && `, ${POSITION_LABEL[s.position]}`}
        </p>
        <table className="mt-3 w-full border-t border-black">
          <tbody>
            {slipLines(s).map((l) => (
              <tr key={l.key} className="border-b border-stone-300">
                <th scope="row" className="py-2 pr-4 text-left font-normal">
                  {l.label}
                  {l.detail && <span className="block text-sm">{l.detail}</span>}
                </th>
                <td className="py-2 text-right align-top whitespace-nowrap tabular-nums">{vnd.format(l.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="text-lg font-bold">
              <th scope="row" className="py-3 text-left">
                Thực nhận
              </th>
              <td className="py-3 text-right tabular-nums">{vnd.format(s.net)}</td>
            </tr>
          </tfoot>
        </table>
        <div className="mt-8 grid break-inside-avoid grid-cols-2 pb-16 text-center">
          <p>Người trả lương</p>
          <p>Người nhận</p>
        </div>
      </main>
    </div>
  );
}
