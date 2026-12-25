import { Card } from "@/components/ui/card";
import { fromDb, toDb, vnDate, vnTime } from "@/lib/dates";
import { getPlanOf } from "@/lib/pos-access";
import { prisma } from "@/lib/prisma";
import { shortBranch } from "@/lib/schedule";
import { ClockButton } from "./clock-button";

// Thẻ chấm công của chính người đang đăng nhập, ở đầu trang Tổng quan
export async function CheckIn({ userId }: { userId: string }) {
  const date = vnDate();
  const [plan, row] = await Promise.all([getPlanOf(userId, date), prisma.attendance.findUnique({ where: { userId_date: { userId, date: toDb(date) } } })]);
  if (plan?.kind !== "WORK") return null;
  const branch = await prisma.branch.findUnique({ where: { id: plan.branchId }, select: { name: true } });
  const inAt = row && fromDb(row.date) === date ? vnTime(row.inAt) : null;
  const outAt = row?.outAt ? vnTime(row.outAt) : null;

  return (
    <Card className="gap-3 p-4">
      <div>
        <h2 className="font-semibold">Chấm công hôm nay</h2>
        <p className="text-muted-foreground">
          Ca {plan.start} đến {plan.end} ở {branch && shortBranch(branch.name)}
        </p>
      </div>
      {inAt && (
        <dl className="flex gap-8 tabular-nums">
          <div>
            <dt className="text-sm text-muted-foreground">Vào ca</dt>
            <dd className="text-xl font-semibold">{inAt}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Ra ca</dt>
            <dd className="text-xl font-semibold">{outAt ?? "Chưa ra"}</dd>
          </div>
        </dl>
      )}
      {!!row?.lateMinutes && <p className="text-sm text-red-700">Hôm nay bạn vào ca trễ {row.lateMinutes} phút. Nếu có lý do, báo quản lý.</p>}
      <ClockButton kind={inAt ? "OUT" : "IN"} again={!!outAt} end={plan.end} />
    </Card>
  );
}
