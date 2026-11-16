"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { NavigationMenu, NavigationMenuItem, NavigationMenuLink, NavigationMenuList } from "@/components/ui/navigation-menu"
import { cn } from "@/lib/utils"
import { NavUser } from "@/components/dentist-user"
import { ScheduleNotificationBell } from "@/components/schedule-notifications"
import { Menu } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { useState } from "react"

const links = [
  { title: "Dashboard", url: "/patient/dashboard" },
  { title: "Schedule", url: "/patient/schedule" },
  { title: "Chat", url: "/patient/chat" },
  { title: "Profile", url: "/patient/profile" },
]

export function PatientNavbar() {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  return <div className="w-full border-b bg-white"><div className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 lg:h-16 lg:flex-nowrap lg:gap-6 lg:px-6 lg:py-0">
    <div className="flex shrink-0 items-center gap-2">
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetTrigger asChild>
          <Button variant="outline" size="icon" className="lg:hidden" aria-label="Open patient navigation"><Menu className="size-4" /></Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-72 bg-white p-0">
          <SheetHeader className="border-b px-5 py-5">
            <SheetTitle className="text-left text-red-600">Patient Menu</SheetTitle>
          </SheetHeader>
          <nav aria-label="Patient navigation" className="flex flex-col gap-1 p-3">
            {links.map((link) => <SheetClose asChild key={link.url}>
              <Link href={link.url} className={cn("rounded-lg px-3 py-3 text-sm font-medium transition-colors", pathname?.startsWith(link.url) ? "bg-red-100 text-red-700" : "text-gray-700 hover:bg-gray-100")}>{link.title}</Link>
            </SheetClose>)}
          </nav>
        </SheetContent>
      </Sheet>
      <Link href="/patient/dashboard" className="text-xl font-bold text-red-600">White Smile</Link>
    </div>
    <NavigationMenu viewport={false} className="hidden max-w-none lg:block"><NavigationMenuList className="gap-1">
      {links.map((link) => <NavigationMenuItem key={link.url}><NavigationMenuLink asChild active={pathname?.startsWith(link.url)}>
        <Link href={link.url} className={cn("rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors", pathname?.startsWith(link.url) ? "bg-red-100 text-red-700" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900")}>{link.title}</Link>
      </NavigationMenuLink></NavigationMenuItem>)}
    </NavigationMenuList></NavigationMenu>
    <div className="ml-auto flex items-center gap-3"><ScheduleNotificationBell /><NavUser /></div>
  </div></div>
}
