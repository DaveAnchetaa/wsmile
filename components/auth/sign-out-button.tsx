"use client"

import { LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { UseAuthStore } from "@/app/state/use-auth-store"

export function SignOutButton() {
  const { handleSignOut } = UseAuthStore()

  return (
    <Button type="button" variant="outline" onClick={handleSignOut} className="h-11 rounded-xl border-[#eadfe2] text-[#6b1f35] hover:bg-[#fbf7f8]">
      <LogOut className="mr-2 size-4" />
      Sign out
    </Button>
  )
}
