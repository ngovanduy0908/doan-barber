import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ArrowDown, ArrowUp } from "lucide-react";
import { ListPageSkeleton } from "@/components/dashboard/list-page-skeleton";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { vnDate } from "@/lib/dates";
import { vnd } from "@/lib/format";
import { POSITION_LABEL } from "@/lib/labels";
import { REPORT_VIEW_ROLES } from "@/lib/permissions";
import { presets, rangeLabel, readRange } from "@/lib/report-range";
import { shortBranch } from "@/lib/schedule";
import { ColumnChart } from "./column-chart";
import { getReport, type ItemRow, type Report } from "./data";
import { ReportFilters } from "./report-filters";

export const metadata: Metadata = { title: "Báo cáo – Đoàn Barber" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default function ReportsPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <ReportData searchParams={searchParams} />
    </Suspense>
  );
}

async function ReportData({ searchParams }: { searchParams: Search }) {
  await connection();
  const user = await requireRole(REPORT_VIEW_ROLES);
  const sp = await searchParams;
  const isAdmin = user.role === "ADMIN";
  // Quản lý chỉ xem chi nhánh mình, sửa địa chỉ trang cũng không đổi được
  const branches = await prisma.branch.findMany({ where: isAdmin ? {} : { id: user.homeBranchId ?? "" }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } });
  const branch = isAdmin ? branches.find((b) => b.id === sp.branch) : branches[0];
  const today = vnDate();
  const range = readRange(sp.from, sp.to, today);
  const report = await getReport({ range, branchId: isAdmin ? (branch?.id ?? null) : (user.homeBranchId ?? "") });

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Báo cáo</h1>
        <p className="text-sm text-muted-foreground">
          {branch?.name ?? "Tất cả chi nhánh"}, {rangeLabel(range)}
        </p>
      </div>
      <ReportFilters key={`${range.from}${range.to}`} range={range} today={today} options={presets(today)} branches={branches} branchId={isAdmin ? (branch?.id ?? null) : null} />
      <Summary report={report} />
      {report.totals.bills === 0 ? (
        <p className="rounded-xl border border-dashed px-4 py-14 text-center text-muted-foreground">Chưa có phiếu nào trong thời gian này. Chọn khoảng ngày khác ở trên.</p>
      ) : (
        <Details report={report} showBranches={!branch && branches.length > 1} showProfit={isAdmin} />
      )}
      <Watch report={report} />
    </div>
  );
}

const count = (n: number) => n.toLocaleString("vi-VN");

function Summary({ report: r }: { report: Report }) {
  const { totals: t, before: b } = r;
  const average = (x: typeof t) => (x.bills ? Math.round(x.revenue / x.bills) : 0);
  const commission = r.staff.reduce((n, s) => n + s.commission, 0);
  const tiles = [
    { label: "Doanh thu", value: vnd.format(t.revenue), now: t.revenue, was: b.revenue },
    { label: "Số phiếu", value: count(t.bills), now: t.bills, was: b.bills },
    { label: "Trung bình mỗi phiếu", value: vnd.format(average(t)), now: average(t), was: average(b) },
    { label: "Hoa hồng thợ", value: vnd.format(commission), note: t.revenue ? `${Math.round((commission / t.revenue) * 100)}% doanh thu` : undefined },
  ];
  return (
    <section className="space-y-2">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((x) => (
          <div key={x.label} className="rounded-xl border bg-card px-4 py-3 shadow-xs">
            <dt className="text-sm text-muted-foreground">{x.label}</dt>
            <dd className="text-xl font-semibold sm:text-2xl">{x.value}</dd>
            <dd className="text-sm text-muted-foreground">{x.now === undefined ? x.note : <Change now={x.now} was={x.was} />}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        So với {rangeLabel(r.previous)}
        {r.sameHour && ", tính tới cùng giờ này"}. Doanh thu đã trừ giảm giá, không gồm tip.
      </p>
    </section>
  );
}

function Change({ now, was }: { now: number; was: number }) {
  if (!was) return <>Kỳ trước chưa có phiếu</>;
  const percent = Math.round(((now - was) / was) * 100);
  if (!percent) return <>Bằng kỳ trước</>;
  const Icon = percent > 0 ? ArrowUp : ArrowDown;
  return (
    <span className={percent > 0 ? "text-emerald-700" : "text-red-700"}>
      <Icon className="mb-0.5 inline size-3.5" aria-hidden /> {percent > 0 ? "Tăng" : "Giảm"} {count(Math.abs(percent))}%
    </span>
  );
}

function Panel({ title, note, children, className }: { title: string; note?: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={`gap-4 p-4 sm:p-5 ${className ?? ""}`}>
      <div>
        <h2 className="font-semibold">{title}</h2>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
      </div>
      {children}
    </Card>
  );
}

function Details({ report: r, showBranches, showProfit }: { report: Report; showBranches: boolean; showProfit: boolean }) {
  const { totals: t } = r;
  const transfer = t.revenue - t.cash;
  const share = (n: number) => (t.revenue ? Math.round((n / t.revenue) * 100) : 0);
  const pay = [
    { label: "Tiền mặt", value: t.cash, color: "bg-[#a87420]" },
    { label: "Chuyển khoản", value: transfer, color: "bg-[#2a78d6]" },
  ];
  return (
    <>
      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title="Doanh thu theo thời gian" className="lg:col-span-2">
          <ColumnChart name="Doanh thu theo thời gian" unit="money" columns={r.trend.map((c) => ({ label: c.label, title: c.title, value: c.value, note: `${c.bills} phiếu` }))} />
        </Panel>
        <Panel title="Khách trả bằng">
          <div className="flex h-3 gap-0.5" aria-hidden>
            {pay.map((p) => p.value > 0 && <span key={p.label} className={`rounded-full ${p.color}`} style={{ flexGrow: p.value, flexBasis: 0 }} />)}
          </div>
          <dl className="space-y-3">
            {pay.map((p) => (
              <div key={p.label} className="flex items-center gap-2">
                <span className={`size-3 shrink-0 rounded-sm ${p.color}`} aria-hidden />
                <dt className="flex-1">{p.label}</dt>
                <dd className="text-right tabular-nums">
                  <b className="font-semibold">{vnd.format(p.value)}</b>
                  <span className="block text-sm text-muted-foreground">{share(p.value)}%</span>
                </dd>
              </div>
            ))}
          </dl>
          {t.tip > 0 && <p className="border-t pt-3 text-sm text-muted-foreground">Khách chuyển thêm {vnd.format(t.tip)} tip cho thợ, không tính vào đây.</p>}
        </Panel>
      </div>

      {showBranches && (
        <Panel title="So sánh chi nhánh">
          <Bars rows={r.byBranch.map((b) => ({ id: b.id, name: shortBranch(b.name), value: b.revenue, note: `${count(b.bills)} phiếu, trung bình ${vnd.format(Math.round(b.revenue / b.bills))}` }))} />
        </Panel>
      )}

      <Panel title="Từng thợ" note="Dịch vụ có thợ phụ thì doanh thu tính cho thợ chính, hoa hồng ai nhận phần nấy.">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Thợ</TableHead>
              <TableHead className="text-right">Khách</TableHead>
              <TableHead className="text-right">Hoa hồng</TableHead>
              <TableHead className="text-right">Khách chọn tên</TableHead>
              <TableHead className="text-right">Dịch vụ</TableHead>
              <TableHead className="text-right">Bán hàng</TableHead>
              <TableHead className="text-right">Tip chuyển khoản</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {r.staff.map((s) => (
              <TableRow key={s.id} className="tabular-nums">
                <TableCell>
                  <span className="font-medium">{s.name}</span>
                  {s.position && <span className="block text-xs text-muted-foreground">{POSITION_LABEL[s.position]}</span>}
                </TableCell>
                <TableCell className="text-right">{count(s.customers)}</TableCell>
                <TableCell className="text-right font-medium">{vnd.format(s.commission)}</TableCell>
                <TableCell className="text-right">{count(s.asked)}</TableCell>
                <TableCell className="text-right">{vnd.format(s.services)}</TableCell>
                <TableCell className="text-right">{vnd.format(s.products)}</TableCell>
                <TableCell className="text-right">{vnd.format(s.tip)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Dịch vụ">
          {r.services.length ? <Bars rows={r.services.map((s) => ({ id: s.id, name: s.name, value: s.revenue, note: `${count(s.quantity)} lượt` }))} /> : <Empty>Chưa làm dịch vụ nào.</Empty>}
        </Panel>
        <Panel title="Sản phẩm" note={showProfit && r.products.length ? "Lãi tính theo giá nhập đang ghi ở trang Sản phẩm & kho, chưa trừ hoa hồng." : undefined}>
          {r.products.length ? (
            <Bars rows={r.products.map((p) => ({ id: p.id, name: p.name, value: p.revenue, note: `${count(p.quantity)} cái${showProfit ? `, ${profit(p)}` : ""}` }))} />
          ) : (
            <Empty>Chưa bán sản phẩm nào.</Empty>
          )}
        </Panel>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel title="Giờ đông khách" note="Số khách bắt đầu làm trong từng khung giờ, cộng cả kỳ.">
          <ColumnChart name="Khách theo giờ" unit="customers" height="h-40" columns={r.hours} />
        </Panel>
        {r.weekdays ? (
          <Panel title="Ngày đông khách" note="Trung bình số khách mỗi ngày, chỉ tính ngày có khách.">
            <ColumnChart name="Khách theo thứ" unit="customers" height="h-40" columns={r.weekdays.map((w) => ({ ...w, note: `${w.days} ngày` }))} />
          </Panel>
        ) : (
          <Panel title="Ngày đông khách">
            <Empty>Cần ít nhất 14 ngày có khách để so sánh các thứ trong tuần. Chọn khoảng ngày dài hơn.</Empty>
          </Panel>
        )}
      </div>
    </>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-4 text-sm text-muted-foreground">{children}</p>;
const profit = (p: ItemRow) => (p.costPrice === null ? "chưa có giá nhập" : `lãi ${vnd.format(p.revenue - p.costPrice * p.quantity)}`);

/** Danh sách xếp hạng kèm thanh ngang, mọi số đều ghi sẵn nên không cần chú thích khi rê chuột */
function Bars({ rows }: { rows: { id: string; name: string; value: number; note: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-4">
      {rows.map((r) => (
        <li key={r.id}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 font-medium">{r.name}</span>
            <span className="shrink-0 font-semibold tabular-nums">{vnd.format(r.value)}</span>
          </div>
          <div className="my-1.5 h-2" aria-hidden>
            <div className="h-full rounded-r-sm bg-[#a87420]" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
          <p className="text-sm text-muted-foreground">{r.note}</p>
        </li>
      ))}
    </ul>
  );
}

// Những con số chủ tiệm nên liếc qua: mất tiền hoặc mất khách
function Watch({ report: r }: { report: Report }) {
  const rows = [
    { label: "Khách chờ trung bình", value: r.wait.minutes === null ? "Chưa có số liệu" : `${Math.round(r.wait.minutes)} phút`, note: r.wait.tickets ? `${count(r.wait.late)} trong ${count(r.wait.tickets)} khách chờ từ 30 phút` : "Tính từ lúc lấy số tới lúc bắt đầu làm" },
    { label: "Khách bỏ về", value: count(r.wait.left), note: "Đã lấy số nhưng về, không làm" },
    { label: "Phiếu dịch vụ không lấy số", value: count(r.unticketed), note: "Giờ bắt đầu làm do web đoán hoặc nhập tay" },
    { label: "Giảm giá", value: vnd.format(r.totals.discount), note: `${count(r.totals.discounted)} phiếu` },
    { label: "Phiếu đã hủy", value: count(r.cancelled.count), note: r.cancelled.count ? `Tổng ${vnd.format(r.cancelled.amount)}` : "Không có phiếu nào bị hủy" },
    {
      label: "Chốt ca bị lệch",
      value: `${count(r.closes.wrong)} / ${count(r.closes.count)} lần`,
      note: r.closes.wrong ? [r.closes.short && `thiếu ${vnd.format(-r.closes.short)}`, r.closes.over && `thừa ${vnd.format(r.closes.over)}`].filter(Boolean).join(", ") : r.closes.count ? "Tiền khớp hết" : "Chưa chốt ca lần nào",
    },
  ];
  return (
    <Panel title="Nên để ý">
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((x) => (
          <div key={x.label}>
            <dt className="text-sm text-muted-foreground">{x.label}</dt>
            <dd className="text-lg font-semibold">{x.value}</dd>
            <dd className="text-sm text-muted-foreground">{x.note}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
