import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, CheckCircle2, Scissors, ShieldAlert, Store, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { vnd } from "@/lib/format";
import { REPORT_VIEW_ROLES } from "@/lib/permissions";

export default function OverviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return (
    <div className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
      <Suspense fallback={null}>
        <Notices searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-16 w-72" />}>
        <Greeting />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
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

async function Greeting() {
  const user = await getCurrentUser();
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Xin chào, {user.fullName} 👋</h1>
      {REPORT_VIEW_ROLES.includes(user.role) && (
        <Link href="/reports" className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline">
          Xem doanh thu ở trang Báo cáo <ArrowRight className="size-4" />
        </Link>
      )}
    </div>
  );
}

async function Overview() {
  await connection();
  await getCurrentUser();
  const [branchCount, staffCount, services] = await Promise.all([
    prisma.branch.count({ where: { isActive: true } }),
    prisma.user.count({ where: { isActive: true, role: { not: "ADMIN" } } }),
    prisma.service.findMany({ where: { isActive: true }, orderBy: [{ category: "asc" }, { createdAt: "asc" }] }),
  ]);

  const stats = [
    { label: "Chi nhánh", value: branchCount, icon: Store },
    { label: "Nhân viên đang làm", value: staffCount, icon: Users, href: "/staff" },
    { label: "Dịch vụ", value: services.length, icon: Scissors, href: "/services" },
  ];

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardDescription>{s.label}</CardDescription>
              <s.icon className="size-4 text-primary" />
            </CardHeader>
            <CardContent className="flex items-end justify-between">
              <span className="text-3xl font-semibold tabular-nums">{s.value}</span>
              {s.href && (
                <Link href={s.href} className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
                  Xem <ArrowRight className="size-3.5" />
                </Link>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Bảng giá dịch vụ</CardTitle>
          <CardDescription>Giá chung cả chuỗi</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {services.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-4 py-2.5">
                <span>
                  {s.name}
                  <span className="ml-2 text-sm text-muted-foreground">{s.durationMinutes} phút</span>
                </span>
                <span className="font-medium tabular-nums">{s.isPriceFrom && "từ "}{vnd.format(s.price)}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
