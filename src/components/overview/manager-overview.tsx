import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronRight } from "lucide-react";
import { Change } from "@/components/dashboard/change";
import { CheckIn } from "@/components/attendance/check-in";
import { Card } from "@/components/ui/card";
import type { CurrentUser } from "@/lib/auth";
import { dayMonth } from "@/lib/dates";
import { vnd } from "@/lib/format";
import { POSITION_LABEL } from "@/lib/labels";
import { DAY_OFF, shortBranch } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import { Attendance } from "./attendance";
import { MoneyReview } from "./money-review";
import { News } from "./news";
import { getOverview, LONG_WAIT } from "./data";

const GRID = "md:grid-cols-[minmax(0,1fr)_8rem_5rem_5rem_5rem_5rem_9rem]";
const MAX_LOW = 6;

export async function ManagerOverview({ user }: { user: CurrentUser }) {
  const o = await getOverview(user);
  const isAdmin = user.role === "ADMIN";

  const requests = [
    ...o.wrong.map((b) => ({ key: `wrong-${b.id}`, href: `/pos/bills?date=${b.date}&branch=${b.branchId}&bill=${b.id}`, title: `${b.by} báo phiếu ${b.code} sai`, detail: b.reason })),
    ...(o.leaves ? [{ key: "leave", href: "/leave", title: `${o.leaves} đơn xin nghỉ chờ duyệt`, detail: "Bấm để xem và duyệt" }] : []),
    ...(o.overtime ? [{ key: "overtime", href: "/overtime", title: `${o.overtime} phiếu ngoài giờ chờ duyệt`, detail: "Thợ tự khai giờ làm, duyệt thì mới hưởng mức ngoài giờ" }] : []),
  ];
  const todo = [...requests, ...o.branches.flatMap((b) => [
    ...(b.oldOpen.length
      ? [{ key: `old-${b.id}`, href: `/pos/close?branch=${b.id}`, title: `${shortBranch(b.name)} chưa chốt ca`, detail: `Còn ${b.oldOpen.reduce((n, x) => n + x.bills, 0)} phiếu của ngày ${b.oldOpen.map((x) => dayMonth(x.date)).join(", ")}` }]
      : []),
    ...(o.closed && b.todayOpen && !b.waiting && !b.serving
      ? [{ key: `today-${b.id}`, href: `/pos/close?branch=${b.id}`, title: `${shortBranch(b.name)} chưa chốt ca hôm nay`, detail: `Đã hết giờ làm, còn ${b.todayOpen} phiếu chưa chốt` }]
      : []),
    ...(isAdmin && b.lateToday.length ? [{ key: `muon-${b.id}`, href: "/attendance", title: `Đi muộn hôm nay ở ${shortBranch(b.name)}`, detail: b.lateToday.join(", ") }] : []),
    ...(b.missing.length ? [{ key: `clock-${b.id}`, href: "/attendance", title: `${b.missing.length} người chưa vào ca ở ${shortBranch(b.name)}`, detail: b.missing.join(", ") }] : []),
    ...(b.longest >= LONG_WAIT ? [{ key: `wait-${b.id}`, href: `/queue?branch=${b.id}`, title: `Khách chờ lâu ở ${shortBranch(b.name)}`, detail: `Lâu nhất đã ${b.longest} phút, đang có ${b.waiting} khách chờ` }] : []),
    ...o.orphaned.filter((a) => a.branchId === b.id).map((a) => ({ key: `off-${a.id}`, href: `/appointments?branch=${b.id}&date=${a.date}`, title: `${a.name} hẹn ${a.without} nhưng thợ không có ca`, detail: `${a.time} ngày ${dayMonth(a.date)} ở ${shortBranch(b.name)}. Đổi thợ hoặc gọi lại cho khách` })),
    ...o.lateAppointments.filter((a) => a.branchId === b.id).map((a) => ({ key: `late-${a.id}`, href: `/appointments?branch=${b.id}`, title: `${a.name} trễ hẹn ${a.late} phút`, detail: `Hẹn ${a.time} ở ${shortBranch(b.name)}` })),
  ])];

  const tiles = [
    { label: "Doanh thu", value: vnd.format(o.revenue.now), note: <Change {...o.revenue} /> },
    { label: "Số phiếu", value: o.bills.now, note: <Change {...o.bills} /> },
    { label: "Đang chờ", value: o.queue.waiting, note: o.queue.waiting ? `Lâu nhất ${o.queue.longest} phút` : "Không có ai chờ" },
    { label: "Đang làm", value: o.queue.serving, note: "Khách đang ngồi ghế" },
  ];

  return (
    <>
      {!isAdmin && <CheckIn userId={user.id} />}
      {!isAdmin && <News user={user} />}
      <section className="space-y-2">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-xl border bg-card px-4 py-3 shadow-xs">
              <dt className="text-sm text-muted-foreground">{t.label}</dt>
              <dd className="text-xl font-semibold sm:text-2xl">{t.value}</dd>
              <dd className="text-sm text-muted-foreground">{t.note}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-muted-foreground">
          Tăng giảm là so với cùng ngày tuần trước, tính tới giờ này.{" "}
          <Link href={`/reports?from=${o.today}&to=${o.today}`} className="font-medium text-foreground underline underline-offset-4">
            Xem báo cáo hôm nay
          </Link>
          {" · "}
          <Link href="/appointments" className="font-medium text-foreground underline underline-offset-4">
            {o.bookedToday ? `Còn ${o.bookedToday} khách hẹn hôm nay` : "Xem lịch hẹn"}
          </Link>
        </p>
      </section>

      <Card className="gap-0 overflow-hidden p-0">
        <h2 className="border-b px-4 py-3 font-semibold">Cần xử lý</h2>
        {todo.length === 0 ? (
          <p className="flex items-center gap-2 px-4 py-3 text-muted-foreground">
            <CheckCircle2 className="size-4 text-emerald-700" /> Không có gì cần làm ngay.
          </p>
        ) : (
          <ul className="divide-y">
            {todo.map((t) => (
              <li key={t.key}>
                <Link href={t.href} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
                  <AlertTriangle className="size-4 shrink-0 text-amber-700" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{t.title}</span>
                    <span className="block text-sm text-muted-foreground">{t.detail}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {isAdmin && <MoneyReview user={user} />}

      <Card className="gap-0 overflow-hidden p-0">
        <h2 className="border-b px-4 py-3 font-semibold">{isAdmin ? "Từng chi nhánh hôm nay" : "Chi nhánh của bạn hôm nay"}</h2>
        <div className={cn("hidden gap-x-4 border-b bg-muted/30 px-4 py-2 text-sm text-muted-foreground md:grid", GRID)}>
          <span>Chi nhánh</span>
          {["Doanh thu", "Phiếu", "Đang chờ", "Đang làm", "Người làm", "Chốt ca"].map((h) => (
            <span key={h} className="text-right">
              {h}
            </span>
          ))}
        </div>
        <ul className="divide-y">
          {o.branches.map((b) => {
            const unclosed = b.todayOpen + b.oldOpen.reduce((n, x) => n + x.bills, 0);
            const close = unclosed ? `${unclosed} phiếu chưa chốt` : b.bills ? "Đã chốt" : "Chưa có phiếu";
            return (
              <li key={b.id}>
                <Link href={`/queue?branch=${b.id}`} className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3 tabular-nums hover:bg-muted/50", GRID)}>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{shortBranch(b.name)}</span>
                    {!b.isActive && <span className="block text-sm text-muted-foreground">Tạm đóng</span>}
                    <span className="block text-sm text-muted-foreground md:hidden">
                      {b.working} người làm, {b.waiting} khách chờ, {b.serving} đang làm
                    </span>
                    <span className="block text-sm text-muted-foreground md:hidden">{close}</span>
                  </span>
                  <span className="text-right font-semibold">{vnd.format(b.revenue)}</span>
                  {[b.bills, b.waiting, b.serving, b.working].map((n, i) => (
                    <span key={i} className="hidden text-right md:block">
                      {n}
                    </span>
                  ))}
                  <span className="hidden text-right text-sm text-muted-foreground md:block">{close}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        {o.branches.length === 0 && <p className="px-4 py-3 text-muted-foreground">Chưa có chi nhánh nào đang hoạt động.</p>}
      </Card>

      {!isAdmin && <Attendance date={o.today} people={o.working} />}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card className="gap-0 overflow-hidden p-0">
          <Head title="Nghỉ, điều động hôm nay" href="/shifts" link="Xem lịch" />
          {o.off.length + o.moved.length === 0 && <p className="px-4 py-3 text-muted-foreground">Không ai nghỉ hay đi chi nhánh khác.</p>}
          <ul className="divide-y">
            {o.off.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">{[p.position && POSITION_LABEL[p.position], isAdmin && shortBranch(p.branch)].filter(Boolean).join(" · ")}</span>
                </span>
                <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", DAY_OFF[p.type].badge)}>{DAY_OFF[p.type].short}</span>
              </li>
            ))}
            {o.moved.map((p) => (
              <li key={p.id} className="px-4 py-3">
                <span className="font-medium">{p.name}</span> <span className="text-muted-foreground">làm ở {shortBranch(p.to)} hôm nay</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="gap-0 overflow-hidden p-0">
          <Head title="Sản phẩm sắp hết" href="/products?status=low" link={o.lowStock.length > MAX_LOW ? `Xem cả ${o.lowStock.length}` : "Xem kho"} />
          {o.lowStock.length === 0 && <p className="px-4 py-3 text-muted-foreground">Không có sản phẩm nào sắp hết. Sản phẩm chưa nhập kho lần nào thì không tính.</p>}
          <ul className="divide-y">
            {o.lowStock.slice(0, MAX_LOW).map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{s.name}</span>
                  {isAdmin && <span className="block truncate text-sm text-muted-foreground">{shortBranch(s.branch)}</span>}
                </span>
                <span className={cn("shrink-0 text-sm font-medium tabular-nums", s.quantity <= 0 ? "text-red-700" : "text-amber-800")}>{s.quantity <= 0 ? "Hết hàng" : `Còn ${s.quantity}`}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

function Head({ title, href, link }: { title: string; href: string; link: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
      <h2 className="font-semibold">{title}</h2>
      <Link href={href} className="text-sm font-medium underline underline-offset-4">
        {link}
      </Link>
    </div>
  );
}
