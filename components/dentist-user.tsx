"use client"

import Link from "next/link"
import { useEffect } from "react"
import { LogOutIcon, UserRoundIcon } from "lucide-react"
import { UseAuthStore } from "@/app/state/use-auth-store"
import { useInitials } from "@/hooks/use-initials"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export function NavUser() {
  const { auth, handleGetSession, handleSignOut } = UseAuthStore()
  const getInitials = useInitials()

  useEffect(() => {
    void handleGetSession()
  }, [handleGetSession])

  const profileHref = auth?.role === "patient" ? "/patient/profile" : "/dentist/profile"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="Open account menu" className="flex items-center gap-2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Avatar className="size-9">
            {auth?.image ? <AvatarImage src={auth.image} alt={auth.name} /> : null}
            <AvatarFallback>{getInitials(auth?.name)}</AvatarFallback>
          </Avatar>
          <span className="hidden max-w-40 truncate text-sm font-medium sm:block">{auth?.name}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <span className="block truncate text-sm font-medium">{auth?.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{auth?.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={profileHref}><UserRoundIcon />Profile</Link>
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={handleSignOut}>
          <LogOutIcon />Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
