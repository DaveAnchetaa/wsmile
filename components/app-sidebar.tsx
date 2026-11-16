"use client"

import * as React from "react"

import { NavMain } from "@/components/nav-main"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarRail,
} from "@/components/ui/sidebar"
import { MessageCircle, LogOut, LayoutDashboard, Users2, CalendarDays, CreditCard, ChartNoAxesCombined, Syringe, ClipboardList } from "lucide-react"
import { UseAuthStore } from "@/app/state/use-auth-store"

const data = {
  navMain: [
    {
      title: "Dashboard",
      url: "/admin/dashboard",
      icon: (
        <LayoutDashboard
        />
      ),
    },
    {
      title: "Patients",
      url: "/admin/patients",
      icon: (
        <Users2
        />
      ),
    },
    {
      title: "Chats",
      url: "/admin/chat",
      icon: <MessageCircle />,
    },
    {
      title: "Schedule",
      url: "/admin/schedule",
      icon: (
        <CalendarDays
        />
      ),
    },
    {
      title: "Audit",
      url: "/admin/audit",
      icon: (
        <ClipboardList />
      ),
    },
    {
      title: "Billing",
      url: "/admin/billing",
      icon: (
        <CreditCard
        />
      ),
    },
    {
      title: "Analytics",
      url: "/admin/analytics",
      icon: (
        <ChartNoAxesCombined
        />
      ),
    },
    {
      title: "Inventory",
      url: "/admin/inventory",
      icon: (
        <Syringe
        />
      ),
    },
  ],
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { handleSignOut } = UseAuthStore()
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" className="h-14 cursor-default px-2 hover:bg-transparent active:bg-transparent">
              <span className="grid min-w-0 flex-1 gap-0.5 text-left leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate text-sm font-semibold">White Smile</span>
                <span className="truncate text-xs text-sidebar-foreground/60">Clinical Admin</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={data.navMain} />
      </SidebarContent>
      <hr />
      <SidebarFooter className="flex flex-col items-start w-full py-10">
        <SidebarMenuButton className="flex flex-row items-center gap-2 w-full justify-start py-6 cursor-pointer" onClick={handleSignOut}>
          <LogOut />
          Logout
        </SidebarMenuButton>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
