"use client"

import * as React from "react"
import { useTheme } from "@/components/theme-provider"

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
import {
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  Mail,
  LogOut,
  Moon,
  Sun,
  Syringe,
  ShieldCheck,
  Users2,
} from "lucide-react"
import { UseAuthStore } from "@/app/state/use-auth-store"
import { BrandMark } from "@/components/brand-mark"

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
      title: "Account approvals",
      url: "/admin/users",
      icon: <ShieldCheck />,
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
      title: "Email reminders",
      url: "/admin/reminders",
      icon: <Mail />,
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

const subscribeToNothing = () => () => {}
const getClientMountedSnapshot = () => true
const getServerMountedSnapshot = () => false

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { handleSignOut } = UseAuthStore()
  const { resolvedTheme, setTheme, theme } = useTheme()
  const isMounted = React.useSyncExternalStore(
    subscribeToNothing,
    getClientMountedSnapshot,
    getServerMountedSnapshot
  )
  const isDark = isMounted
    ? resolvedTheme === "dark" || (!resolvedTheme && theme !== "light")
    : true
  const ThemeIcon = isDark ? Moon : Sun
  const themeLabel = isDark ? "Dark" : "Light"

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="px-4 pb-5 pt-7">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              className="h-12 cursor-default gap-3 px-0 hover:bg-transparent active:bg-transparent"
            >
              <BrandMark className="size-8 rounded-lg" />
              <span className="min-w-0 flex-1 truncate text-[21px] font-semibold tracking-tight group-data-[collapsible=icon]:hidden">
                WhiteSmile
              </span>
              <span className="sr-only">WhiteSmile Admin</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={data.navMain} />
      </SidebarContent>
      <SidebarFooter className="gap-1 p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
              aria-pressed={isDark}
              onClick={() => setTheme(isDark ? "light" : "dark")}
              className="h-11 rounded-xl border border-sidebar-border bg-transparent px-3 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <ThemeIcon className="size-4" />
              <span className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
                Appearance
              </span>
              <span className="text-xs text-sidebar-foreground/80 group-data-[collapsible=icon]:hidden">
                {themeLabel}
              </span>
            </SidebarMenuButton>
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
