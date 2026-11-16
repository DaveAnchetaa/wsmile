"use client"

import * as React from "react"
import { useTheme } from "next-themes"

import { NavMain } from "@/components/nav-main"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarRail,
} from "@/components/ui/sidebar"
import {
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  ChevronRight,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Monitor,
  Moon,
  Sun,
  Syringe,
  Users2,
} from "lucide-react"
import { UseAuthStore } from "@/app/state/use-auth-store"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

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
  const { setTheme, theme } = useTheme()
  const currentTheme = theme ?? "dark"
  const ThemeIcon =
    currentTheme === "light" ? Sun : currentTheme === "system" ? Monitor : Moon
  const themeLabel =
    currentTheme.charAt(0).toUpperCase() + currentTheme.slice(1)

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="px-4 pb-5 pt-7">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              className="h-12 cursor-default px-0 hover:bg-transparent active:bg-transparent"
            >
              <span className="min-w-0 flex-1 truncate text-[21px] font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
                WhiteSmile<span className="text-primary">.</span>
              </span>
              <span className="sr-only">WhiteSmile Admin</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroupLabel className="mb-2 h-7 px-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/55">
          Workspace
        </SidebarGroupLabel>
        <NavMain items={data.navMain} />
      </SidebarContent>
      <SidebarFooter className="gap-2 p-4">
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  aria-label={`Appearance: ${themeLabel}`}
                  className="h-12 rounded-xl border border-sidebar-border bg-transparent px-3 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                >
                  <ThemeIcon className="size-4" />
                  <span className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
                    Appearance
                  </span>
                  <span className="text-xs text-sidebar-foreground/80 group-data-[collapsible=icon]:hidden">
                    {themeLabel}
                  </span>
                  <ChevronRight className="size-4 group-data-[collapsible=icon]:hidden" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-48">
                <DropdownMenuItem onClick={() => setTheme("light")}>
                  <Sun className="size-4" />
                  <span className="flex-1">Light</span>
                  {currentTheme === "light" && <Check className="size-4" />}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme("dark")}>
                  <Moon className="size-4" />
                  <span className="flex-1">Dark</span>
                  {currentTheme === "dark" && <Check className="size-4" />}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme("system")}>
                  <Monitor className="size-4" />
                  <span className="flex-1">System</span>
                  {currentTheme === "system" && <Check className="size-4" />}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={handleSignOut}
              className="h-11 rounded-xl px-3 text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <LogOut className="size-4" />
              <span className="group-data-[collapsible=icon]:hidden">Sign out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
