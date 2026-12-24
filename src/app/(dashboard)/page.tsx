import { Suspense } from "react";
import { connection } from "next/server";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { ManagerOverview } from "@/components/overview/manager-overview";
import { StaffOverview } from "@/components/overview/staff-overview";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth";
import { longDay, vnDate } from "@/lib/dates";
import { REPORT_VIEW_ROLES } from "@/lib/permissions";
import { AutoRefresh } from "@/components/overview/auto-refresh";

export default function OverviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return (
    <div className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
      <Suspense fallback={null}>
        <Notices searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Overview />
      </Suspense>
    </div>
  );
}

// Thông báo ngắn sau khi chuyển trang (?pwchanged=1, ?denied=1)
async function Notices({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  if (sp.pwchanged)
    return (
      <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
        <CheckCircle2 className="size-4" /> Đã đổi mật khẩu thành công. Các thiết bị khác đã bị đăng xuất.
      </div>
    );
  if (sp.denied)
    return (
      <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <ShieldAlert className="size-4" /> Bạn không có quyền vào trang đó. Liên hệ quản lý nếu cần.
      </div>
    );
  return null;
}

async function Overview() {
  await connection();
  const user = await getCurrentUser();
  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Xin chào, {user.fullName}</h1>
        <p className="text-muted-foreground">{longDay(vnDate())}</p>
      </div>
      {REPORT_VIEW_ROLES.includes(user.role) ? <ManagerOverview user={user} /> : <StaffOverview user={user} />}
      <AutoRefresh />
    </>
  );
}
