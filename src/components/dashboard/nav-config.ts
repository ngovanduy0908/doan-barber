import {
  BarChart3,
  CalendarClock,
  CalendarOff,
  CalendarRange,
  ClipboardCheck,
  Hourglass,
  IdCard,
  LayoutDashboard,
  Package,
  Receipt,
  Scissors,
  Settings,
  ShieldCheck,
  Store,
  UserRound,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/generated/prisma/enums";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Chưa làm thì hiện nhãn "Sắp có" và không bấm được */
  soon?: boolean;
  /** Chỉ hiện cho các quyền này (bỏ trống = ai cũng thấy) */
  roles?: Role[];
};

export type NavGroup = { label: string; items: NavItem[] };

// Menu bên trái, chia nhóm theo nghiệp vụ của tiệm
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Vận hành",
    items: [
      { title: "Tổng quan", href: "/", icon: LayoutDashboard },
      { title: "Lịch hẹn", href: "/appointments", icon: CalendarClock },
      { title: "Hàng chờ", href: "/queue", icon: UsersRound },
      { title: "Thu ngân", href: "/pos", icon: Receipt },
      { title: "Khách hàng", href: "/customers", icon: UserRound, roles: ["ADMIN", "MANAGER", "CASHIER"] },
    ],
  },
  {
    label: "Nhân sự",
    items: [
      { title: "Lịch & thu nhập", href: "/me", icon: IdCard, roles: ["MANAGER", "CASHIER", "STAFF"] },
      { title: "Nhân viên", href: "/staff", icon: Users, roles: ["ADMIN", "MANAGER"] },
      { title: "Ca làm & điều động", href: "/shifts", icon: CalendarRange, roles: ["ADMIN", "MANAGER"] },
      { title: "Chấm công", href: "/attendance", icon: ClipboardCheck, roles: ["ADMIN", "MANAGER"] },
      { title: "Xin nghỉ", href: "/leave", icon: CalendarOff },
      { title: "Duyệt ngoài giờ", href: "/overtime", icon: Hourglass, roles: ["ADMIN", "MANAGER"] },
      { title: "Bảng lương", href: "/payroll", icon: Wallet, roles: ["ADMIN"] },
    ],
  },
  {
    label: "Cửa hàng",
    items: [
      { title: "Dịch vụ & giá", href: "/services", icon: Scissors, roles: ["ADMIN", "MANAGER"] },
      { title: "Sản phẩm & kho", href: "/products", icon: Package, roles: ["ADMIN", "MANAGER"] },
      { title: "Chi nhánh", href: "/branches", icon: Store, roles: ["ADMIN", "MANAGER"] },
      { title: "Báo cáo", href: "/reports", icon: BarChart3, roles: ["ADMIN", "MANAGER"] },
      { title: "Cần xem lại", href: "/review", icon: ShieldCheck, roles: ["ADMIN"] },
      { title: "Cài đặt", href: "/settings", icon: Settings, roles: ["ADMIN"] },
    ],
  },
];

export function findNavItem(pathname: string): NavItem | undefined {
  const all = NAV_GROUPS.flatMap((g) => g.items);
  return (
    all.find((i) => i.href === pathname) ??
    all.filter((i) => i.href !== "/" && pathname.startsWith(i.href)).sort((a, b) => b.href.length - a.href.length)[0]
  );
}
