"use client"

import Link from "next/link"
import { useEffect } from "react"
import { BadgeCheckIcon, LogOutIcon } from "lucide-react"

import { UseAuthStore } from "@/app/state/use-auth-store"
import { useInitials } from "@/hooks/use-initials"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

export function NavUser() {
  const { auth, handleGetSession, handleSignOut } = UseAuthStore()
  const getInitials = useInitials()

  useEffect(() => {
    void handleGetSession()
  }, [handleGetSession])

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <div className="grid flex-1 text-right text-sm leading-tight">
                <span className="truncate font-medium">{auth?.name}</span>
                <span className="truncate text-xs">{auth?.email}</span>
              </div>
              <Avatar className="size-8 rounded-lg">
                {auth?.image ? (
                  <AvatarImage src={auth.image} alt={auth.name} />
                ) : null}
                <AvatarFallback className="rounded-lg">
                  {getInitials(auth?.name)}
                </AvatarFallback>
              </Avatar>
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-56"
            side="bottom"
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-sm">
                <Avatar className="size-8 rounded-lg">
                  {auth?.image ? (
                    <AvatarImage src={auth.image} alt={auth.name} />
                  ) : null}
                  <AvatarFallback className="rounded-lg">
                    {getInitials(auth?.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">{auth?.name}</span>
                  <span className="truncate text-xs">{auth?.email}</span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {auth?.role === "admin" ? (
              <>
                <DropdownMenuItem asChild>
                  <Link href="/admin/users">User roles</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            ) : null}
            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Link href="/admin/profile">
                  <BadgeCheckIcon />
                  Account
                </Link>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={handleSignOut}>
              <LogOutIcon />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
