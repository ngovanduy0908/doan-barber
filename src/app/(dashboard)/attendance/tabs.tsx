import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "day", href: "/attendance", label: "Theo ngày" },
  { key: "month", href: "/attendance/month", label: "Theo tháng" },
] as const;

export function AttendanceTabs({ active }: { active: (typeof TABS)[number]["key"] }) {
  return (
    <nav className="flex w-full rounded-lg bg-muted p-1 sm:w-auto">
      {TABS.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === active ? "page" : undefined}
          className={cn("flex-1 rounded-md px-3 py-1.5 text-center text-sm font-medium whitespace-nowrap text-muted-foreground", t.key === active && "bg-card text-foreground shadow-xs")}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
