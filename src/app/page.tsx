import { Suspense } from "react";
import { connection } from "next/server";
import { LogOut } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { BRAND_NAME } from "@/lib/brand";
import { ROLE_LABEL } from "@/lib/labels";
import { logout } from "@/app/login/actions";

const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });


export default function Home() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 p-4 sm:p-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{BRAND_NAME}</h1>
          <p className="text-muted-foreground">Trang tổng quan (tạm thời)</p>
        </div>
        <Suspense fallback={<div className="h-10 w-40 animate-pulse rounded-lg bg-muted" />}>
          <UserBar />
        </Suspense>
      </header>
      <Suspense fallback={<p className="text-muted-foreground">Đang tải…</p>}>
        <BranchList />
      </Suspense>
    </main>
  );
}

async function UserBar() {
  const user = await getCurrentUser();
  return (
    <div className="flex items-center gap-3">
      <div className="text-right">
        <p className="font-medium">{user.fullName}</p>
        <p className="text-sm text-muted-foreground">{ROLE_LABEL[user.role]}</p>
      </div>
      <form action={logout}>
        <button
          type="submit"
          className="inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm transition hover:bg-muted"
        >
          <LogOut className="size-4" /> Đăng xuất
        </button>
      </form>
    </div>
  );
}

async function BranchList() {
  // Chỉ người đã đăng nhập mới xem được; luôn đọc dữ liệu mới
  await connection();
  await getCurrentUser();
  const branches = await prisma.branch.findMany({
    include: { services: { where: { isActive: true }, orderBy: { price: "asc" } } },
    orderBy: { createdAt: "asc" },
  });

  return (
    <>
      {branches.map((b) => (
        <section key={b.id} className="mb-6 rounded-xl border p-4 sm:p-6">
          <h2 className="text-lg font-semibold">{b.name}</h2>
          {b.address && <p className="text-sm text-muted-foreground">{b.address}</p>}

          <ul className="mt-4 divide-y">
            {b.services.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-4 py-2">
                <span>
                  {s.name}
                  <span className="ml-2 text-sm text-muted-foreground">{s.durationMinutes} phút</span>
                </span>
                <span className="font-medium tabular-nums">{vnd.format(s.price)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
