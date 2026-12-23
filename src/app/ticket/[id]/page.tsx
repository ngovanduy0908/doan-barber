import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PrintBar } from "@/components/print-bar";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { BRAND_NAME } from "@/lib/brand";
import { toDb, vnDate } from "@/lib/dates";
import { formatDateTime } from "@/lib/format";
import { getQueueAccess } from "@/lib/pos-access";
import { getShopSetting } from "@/lib/shop-setting";

export const metadata: Metadata = { title: "Số thứ tự – Đoàn Barber" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

// Phiếu số thứ tự đưa cho khách, in ra máy in nhiệt cùng khổ giấy với phiếu tính tiền
export default function TicketPage(props: Props) {
  return (
    <Suspense fallback={null}>
      <TicketPaper {...props} />
    </Suspense>
  );
}

async function TicketPaper({ params, searchParams }: Props) {
  await connection();
  const [{ id }, sp, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  const { branches } = await getQueueAccess(user);
  const day = { branchId: { in: branches.map((b) => b.id) }, businessDate: toDb(vnDate()) };
  const [ticket, setting] = await Promise.all([
    prisma.queueTicket.findFirst({ where: { id, ...day }, include: { branch: { select: { name: true } }, wantedStaff: { select: { fullName: true } } } }),
    getShopSetting(),
  ]);
  if (!ticket) notFound();
  const ahead = await prisma.queueTicket.count({ where: { branchId: ticket.branchId, businessDate: ticket.businessDate, status: "WAITING", number: { lt: ticket.number } } });
  const width = setting.receiptWidth;

  return (
    <div className="min-h-svh bg-stone-200 py-6 print:min-h-0 print:bg-white print:py-0">
      <style>{`@media print { html, body { background: #fff } nextjs-portal { display: none } }`}</style>
      <PrintBar auto={sp.print === "1"} width={width} label="In số" />
      <main style={{ width: `${width}mm` }} className={`mx-auto bg-white text-center text-black shadow-lg print:shadow-none ${width === 58 ? "p-[3mm] text-[12px]" : "p-[4mm] text-[15px]"} leading-snug`}>
        <h1 className="text-[1.4em] font-bold">{BRAND_NAME}</h1>
        <p>{ticket.branch.name}</p>
        <div className="my-2 border-y border-dashed border-black py-2">
          <p className="font-bold">SỐ THỨ TỰ</p>
          <p className="text-[6em] leading-none font-bold tabular-nums">{ticket.number}</p>
          {ticket.customerName && <p className="mt-1 break-words">{ticket.customerName}</p>}
          {ticket.wantedStaff && <p>Thợ: {ticket.wantedStaff.fullName}</p>}
        </div>
        {ticket.status === "WAITING" && <p className="font-bold">{ahead ? `Còn ${ahead} khách chờ trước` : "Không có ai chờ trước"}</p>}
        <p>Lấy số lúc {formatDateTime(ticket.createdAt)}</p>
        <p className="mt-1">Quý khách vui lòng chờ gọi số</p>
      </main>
    </div>
  );
}
