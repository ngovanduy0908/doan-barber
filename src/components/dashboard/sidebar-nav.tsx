"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import type { Role } from "@/generated/prisma/enums";
import { NAV_GROUPS } from "./nav-config";

// Menu bên trái; mục nào giới hạn quyền thì chỉ hiện khi biết người dùng có quyền
export function SidebarNav({ role }: { role?: Role }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();

  return NAV_GROUPS.map((group) => {
    const items = group.items.filter((item) => !item.roles || (role && item.roles.includes(role)));
    if (!items.length) return null;
    return (
      <SidebarGroup key={group.label}>
        <SidebarGroupLabel className="text-sidebar-foreground/45 uppercase tracking-wider">{group.label}</SidebarGroupLabel>
        <SidebarMenu>
          {items.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  isActive={active}
                  tooltip={item.soon ? `${item.title} (sắp có)` : item.title}
                  aria-disabled={item.soon}
                  render={item.soon ? undefined : <Link href={item.href} onClick={() => setOpenMobile(false)} />}
                  className="data-active:bg-sidebar-primary/15 data-active:text-sidebar-primary data-active:[&_svg]:text-sidebar-primary"
                >
                  <item.icon />
                  <span>{item.title}</span>
                </SidebarMenuButton>
                {item.soon && (
                  <SidebarMenuBadge className="rounded-full border border-sidebar-foreground/15 px-1.5 text-[10px] text-sidebar-foreground/50">
                    Sắp có
                  </SidebarMenuBadge>
                )}
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroup>
    );
  });
}
