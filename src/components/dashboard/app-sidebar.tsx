"use client";

import Link from "next/link";
import { Scissors } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";

export function AppSidebar({ nav, footer }: { nav: React.ReactNode; footer: React.ReactNode }) {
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

      <SidebarContent>{nav}</SidebarContent>

      <SidebarFooter>{footer}</SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
