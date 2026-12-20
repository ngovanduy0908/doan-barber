"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Scissors } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";
import { NAV_GROUPS } from "./nav-config";

export function AppSidebar({ footer }: { footer: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/" />} tooltip={BRAND_NAME}>
              <div className="relative grid aspect-square size-8 place-items-center overflow-hidden rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <Scissors className="size-4" />
                <span className="barber-stripes absolute inset-x-0 bottom-0 h-1" />
              </div>
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate font-semibold">{BRAND_NAME}</span>
                <span className="truncate text-xs tracking-widest text-sidebar-primary uppercase">{BRAND_TAGLINE}</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {NAV_GROUPS.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="text-sidebar-foreground/45 uppercase tracking-wider">{group.label}</SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map((item) => {
                const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      isActive={active}
                      tooltip={item.soon ? `${item.title} (sắp có)` : item.title}
                      aria-disabled={item.soon}
                      render={item.soon ? undefined : <Link href={item.href} />}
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
        ))}
      </SidebarContent>

      <SidebarFooter>{footer}</SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
