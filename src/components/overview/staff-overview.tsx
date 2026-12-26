import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { CheckIn } from "@/components/attendance/check-in";
import { News } from "./news";
import { Card } from "@/components/ui/card";
import type { CurrentUser } from "@/lib/auth";
import { priceAt } from "@/lib/catalog";
import { dayMonth, fromDb, toDb, vnDate } from "@/lib/dates";
import { vnd } from "@/lib/format";
import { CLOSE_ROLES } from "@/lib/permissions";
import { planOf, planSelect } from "@/lib/pos-access";
import { prisma } from "@/lib/prisma";
import { runsQueue } from "@/lib/queue";
import { DAY_OFF, shortBranch } from "@/lib/schedule";
import { getWorkRules } from "@/lib/work-rules";

// Thu ngân, thợ: lịch hôm nay, khách đang chờ và bảng giá để tra. Không có doanh thu
export async function StaffOverview({ user }: { user: CurrentUser }) {
  const today = vnDate();
  const [rules, row] = await Promise.all([
    getWorkRules(),
    prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { homeBranchId: true, ...planSelect(today) } }),
  ]);
  const plan = planOf(row, rules);
  // Giá ở chi nhánh làm hôm nay, ngày nghỉ thì theo chi nhánh gốc
  const priceBranch = (plan?.kind === "WORK" ? plan.branchId : row.homeBranchId) ?? "";
  const services = await prisma.service.findMany({
    where: { isActive: true },
    orderBy: [{ category: "asc" }, { createdAt: "asc" }],
    include: { branchPrices: { where: { branchId: priceBranch }, select: { branchId: true, price: true } } },
  });
  const [branch, tickets, booked, unclosed] =
    plan?.kind === "WORK"
      ? await Promise.all([
          prisma.branch.findUnique({ where: { id: plan.branchId }, select: { name: true } }),
          prisma.queueTicket.findMany({ where: { branchId: plan.branchId, businessDate: toDb(today), status: { in: ["WAITING", "SERVING"] } }, select: { status: true, wantedStaffId: true, staffId: true } }),
          prisma.appointment.findMany({ where: { branchId: plan.branchId, date: toDb(today), status: "BOOKED", ...(!runsQueue(user) && { wantedStaffId: user.id }) }, orderBy: { time: "asc" }, select: { time: true } }),
          CLOSE_ROLES.includes(user.role)
            ? prisma.bill.groupBy({ by: ["businessDate"], where: { branchId: plan.branchId, status: "PAID", cashCloseId: null }, orderBy: { businessDate: "asc" }, _count: true })
            : [],
        ])
      : [null, [], [], []];
  const oldDays = unclosed.map((u) => fromDb(u.businessDate)).filter((d) => d < today);
  const unclosedCount = unclosed.reduce((n, u) => n + u._count, 0);
  const all = runsQueue(user);
  const waiting = tickets.filter((t) => t.status === "WAITING" && (all || !t.wantedStaffId || t.wantedStaffId === user.id)).length;
  const serving = tickets.filter((t) => t.status === "SERVING" && (all || t.staffId === user.id)).length;

  return (
    <>
      <CheckIn userId={user.id} />
      <News user={user} />

      <Card className="gap-0 overflow-hidden p-0">
        <div className="border-b px-4 py-3">
          <h2 className="font-semibold">Lịch của bạn hôm nay</h2>
          <p className="text-muted-foreground">
            {plan?.kind === "WORK" ? `${plan.start} đến ${plan.end} ở ${branch ? shortBranch(branch.name) : "chi nhánh"}` : plan?.kind === "OFF" ? DAY_OFF[plan.type].label : "Bạn chưa được xếp vào chi nhánh nào"}
          </p>
        </div>
        {plan?.kind === "WORK" && (
          <Link href="/queue" className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50">
            <span>
              <span className="block font-medium">{waiting ? `${waiting} khách đang chờ${all ? "" : " bạn nhận được"}` : "Chưa có khách chờ"}</span>
              <span className="block text-sm text-muted-foreground">{serving ? `${all ? "Đang làm" : "Bạn đang làm"} ${serving} khách` : "Mở hàng chờ"}</span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </Link>
        )}
        {plan?.kind === "WORK" && (
          <Link href="/appointments" className="flex items-center justify-between gap-3 border-t px-4 py-3 hover:bg-muted/50">
            <span>
              <span className="block font-medium">{booked.length ? `${booked.length} khách hẹn${all ? "" : " bạn"} hôm nay` : `Hôm nay chưa có khách hẹn${all ? "" : " bạn"}`}</span>
              <span className="block text-sm text-muted-foreground">{booked.length ? booked.slice(0, 6).map((a) => a.time).join(", ") : "Mở lịch hẹn"}</span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </Link>
        )}
        {unclosedCount > 0 && (
          <Link href="/pos/close" className="flex items-center justify-between gap-3 border-t px-4 py-3 hover:bg-muted/50">
            <span>
              <span className="block font-medium">{unclosedCount} phiếu chưa chốt ca</span>
              <span className={oldDays.length ? "block text-sm font-medium text-red-700" : "block text-sm text-muted-foreground"}>
                {oldDays.length ? `Có phiếu từ ngày ${oldDays.map(dayMonth).join(", ")}, đếm tiền và chốt sớm` : "Hết ca thì đếm tiền và chốt"}
              </span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </Link>
        )}
        <Link href="/me" className="flex items-center justify-between gap-3 border-t px-4 py-3 hover:bg-muted/50">
          <span>
            <span className="block font-medium">Lịch & thu nhập</span>
            <span className="block text-sm text-muted-foreground">Lịch sắp tới, hoa hồng từng ngày và phiếu lương</span>
          </span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </Link>
        <Link href="/leave" className="flex items-center justify-between gap-3 border-t px-4 py-3 hover:bg-muted/50">
          <span>
            <span className="block font-medium">Xin nghỉ</span>
            <span className="block text-sm text-muted-foreground">Gửi đơn và xem đơn đã được duyệt chưa</span>
          </span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </Link>
      </Card>

      <Card className="gap-0 overflow-hidden p-0">
        <div className="border-b px-4 py-3">
          <h2 className="font-semibold">Bảng giá dịch vụ</h2>
          <p className="text-sm text-muted-foreground">Giá ở chi nhánh bạn làm hôm nay, chưa gồm phụ thu chọn thợ.</p>
        </div>
        <ul className="divide-y">
          {services.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-4 px-4 py-2.5">
              <span>
                {s.name} <span className="text-sm text-muted-foreground">{s.durationMinutes} phút</span>
              </span>
              <span className="font-medium tabular-nums">
                {s.isPriceFrom && "từ "}
                {vnd.format(priceAt(s, priceBranch))}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
