"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { SimpleSelect } from "@/components/ui/simple-select";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/pos", label: "Lên phiếu" },
  { href: "/pos/bills", label: "Danh sách phiếu" },
  { href: "/pos/close", label: "Chốt ca" },
];

type Props = {
  canClose: boolean;
  branches: { id: string; name: string }[];
  branchId: string | null;
  /** Cho xem gộp mọi chi nhánh */
  allowAll?: boolean;
  /** Tham số khác cần giữ khi đổi chi nhánh, vd ngày đang xem */
  extra?: string;
};

// Tiêu đề chung của ba trang thu ngân: chuyển trang và chọn chi nhánh
export function PosHeader({ canClose, branches, branchId, allowAll, extra = "" }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const query = branches.length > 1 && branchId ? `?branch=${branchId}` : "";
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Thu ngân</h1>
      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
        {branches.length > 1 ? (
          <SimpleSelect
            value={branchId ?? "all"}
            onValueChange={(v) => router.push(`${pathname}?branch=${v}${extra}`)}
            className="h-9 w-full sm:w-64"
            options={[...(allowAll ? [{ value: "all", label: "Tất cả chi nhánh" }] : []), ...branches.map((b) => ({ value: b.id, label: b.name }))]}
          />
        ) : (
          <p className="text-sm text-muted-foreground">{branches[0]?.name}</p>
        )}
        <nav className="flex w-full rounded-lg bg-muted p-1 sm:w-auto">
          {TABS.filter((t) => canClose || t.href !== "/pos/close").map((t) => (
            <Link
              key={t.href}
              href={t.href + query}
              aria-current={pathname === t.href ? "page" : undefined}
              className={cn("flex-1 rounded-md px-3 py-1.5 text-center text-sm font-medium whitespace-nowrap text-muted-foreground", pathname === t.href && "bg-card text-foreground shadow-xs")}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
