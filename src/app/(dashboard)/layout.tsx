import { Suspense } from "react";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { AppSidebar } from "@/components/dashboard/app-sidebar";
import { NavUser } from "@/components/dashboard/nav-user";
import { SidebarNav } from "@/components/dashboard/sidebar-nav";
import { SiteHeader } from "@/components/dashboard/site-header";
import { getCurrentUser } from "@/lib/auth";
import { formatPhone } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/labels";

// Khung chung cho mọi trang quản lý: sidebar + thanh trên
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar
        nav={
          <Suspense fallback={<SidebarNav />}>
            <RoleNav />
          </Suspense>
        }
        footer={
          <Suspense fallback={<Skeleton className="h-12 w-full bg-sidebar-accent" />}>
            <SidebarUser />
          </Suspense>
        }
      />
      <SidebarInset className="min-w-0">
        <SiteHeader />
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}

async function RoleNav() {
  const user = await getCurrentUser();
  return <SidebarNav role={user.role} />;
}

async function SidebarUser() {
  const user = await getCurrentUser();
  return (
    <NavUser
      user={{
        fullName: user.fullName,
        roleLabel: user.homeBranch ? `${ROLE_LABEL[user.role]} · ${user.homeBranch.name}` : ROLE_LABEL[user.role],
        contact: user.email ?? formatPhone(user.phone),
        isSystemAdmin: user.isSystemAdmin,
      }}
    />
  );
}
