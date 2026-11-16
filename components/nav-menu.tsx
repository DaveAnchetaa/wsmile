"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import {
    NavigationMenu,
    NavigationMenuItem,
    NavigationMenuLink,
    NavigationMenuList,
} from "@/components/ui/navigation-menu"
import { Menu, Search } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { UseAuthStore } from "@/app/state/use-auth-store"
import { cn } from "@/lib/utils"
import { NavUser } from "./dentist-user"
import { ScheduleNotificationBell } from "@/components/schedule-notifications"
import { Button } from "@/components/ui/button"
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"

type PatientSearchResult = { id: string; name: string; email: string; image: string | null }

const navMain = [
    { title: "Dashboard", url: "/dentist/dashboard" },
    { title: "Patients", url: "/dentist/patients" },
    { title: "Schedule", url: "/dentist/schedule" },
    { title: "Chat", url: "/dentist/chat" },
]

export function AppNavbar() {
    const { auth } = UseAuthStore()
    const pathname = usePathname()
    const [patientQuery, setPatientQuery] = useState("")
    const [patientResults, setPatientResults] = useState<PatientSearchResult[]>([])
    const [patientSearchOpen, setPatientSearchOpen] = useState(false)
    const [patientSearchLoading, setPatientSearchLoading] = useState(false)
    const [patientSearchError, setPatientSearchError] = useState("")
    const searchRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const query = patientQuery.trim()
        if (!query) {
            setPatientResults([])
            setPatientSearchLoading(false)
            setPatientSearchError("")
            return
        }

        const controller = new AbortController()
        const timer = window.setTimeout(async () => {
            setPatientSearchLoading(true)
            setPatientSearchError("")
            try {
                const params = new URLSearchParams({ search: query, page: "1", limit: "6" })
                const response = await fetch(`/api/dentist/patients?${params}`, { signal: controller.signal })
                const data = await response.json()
                if (!response.ok) throw new Error(data.error ?? "Unable to search patients")
                setPatientResults(data.patients ?? [])
            } catch (error) {
                if (!controller.signal.aborted) {
                    setPatientResults([])
                    setPatientSearchError(error instanceof Error ? error.message : "Unable to search patients")
                }
            } finally {
                if (!controller.signal.aborted) setPatientSearchLoading(false)
            }
        }, 250)

        return () => {
            window.clearTimeout(timer)
            controller.abort()
        }
    }, [patientQuery])

    useEffect(() => {
        function closeOnOutsideClick(event: MouseEvent) {
            if (!searchRef.current?.contains(event.target as Node)) setPatientSearchOpen(false)
        }
        document.addEventListener("mousedown", closeOnOutsideClick)
        return () => document.removeEventListener("mousedown", closeOnOutsideClick)
    }, [])

    return (
        <div className="w-full border-b bg-white">
            <div className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 lg:h-16 lg:flex-nowrap lg:gap-6 lg:px-6 lg:py-0">
                <div className="flex shrink-0 items-center gap-2">
                    <Sheet>
                        <SheetTrigger asChild>
                            <Button variant="outline" size="icon" className="lg:hidden" aria-label="Open dentist navigation">
                                <Menu className="size-4" />
                            </Button>
                        </SheetTrigger>
                        <SheetContent side="left" className="w-72 bg-white p-0">
                            <SheetHeader className="border-b px-5 py-5">
                                <SheetTitle className="text-left text-red-600">Dentist Menu</SheetTitle>
                            </SheetHeader>
                            <nav aria-label="Dentist navigation" className="flex flex-col gap-1 p-3">
                                {navMain.map((item) => <SheetClose asChild key={item.url}>
                                    <Link href={item.url} className={cn("rounded-lg px-3 py-3 text-sm font-medium transition-colors", pathname?.startsWith(item.url) ? "bg-red-100 text-red-700" : "text-gray-700 hover:bg-gray-100")}>{item.title}</Link>
                                </SheetClose>)}
                            </nav>
                        </SheetContent>
                    </Sheet>

                    <Link href="/admin/dashboard" className="text-xl font-bold text-red-600">
                        White Smile
                    </Link>
                </div>

                <NavigationMenu viewport={false} className="hidden max-w-none lg:block">
                    <NavigationMenuList className="gap-1">
                        {navMain.map((item) => {
                            const isActive = pathname?.startsWith(item.url)
                            return (
                                <NavigationMenuItem key={item.title}>
                                    <NavigationMenuLink asChild active={isActive}>
                                        <Link
                                            href={item.url}
                                            className={cn(
                                                "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                                                isActive
                                                    ? "dark:bg-destructive/20 dark:text-destructive bg-red-200 text-red-700"
                                                    : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                                            )}
                                        >
                                            {item.title}
                                        </Link>
                                    </NavigationMenuLink>
                                </NavigationMenuItem>
                            )
                        })}
                    </NavigationMenuList>
                </NavigationMenu>

                <div ref={searchRef} className="relative order-4 ml-0 w-full max-w-none lg:order-none lg:ml-2 lg:max-w-xs lg:flex-1">
                    <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
                    <input
                        type="text"
                        value={patientQuery}
                        onChange={(event) => { setPatientQuery(event.target.value); setPatientSearchOpen(true) }}
                        onFocus={() => setPatientSearchOpen(true)}
                        onKeyDown={(event) => { if (event.key === "Escape") setPatientSearchOpen(false) }}
            
                        aria-label="Search patients"
                        aria-expanded={patientSearchOpen && Boolean(patientQuery.trim())}
                        aria-controls="patient-search-results"
                        aria-autocomplete="list"
                        placeholder="Search patients..."
                        className="w-full rounded-lg bg-gray-100 py-2 pl-9 pr-3 text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-gray-300"
                    />
                    {patientSearchOpen && patientQuery.trim() ? (
                        <div id="patient-search-results" role="listbox" className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-lg border bg-white shadow-lg">
                            {patientSearchLoading ? <p className="px-4 py-3 text-sm text-gray-500">Searching patients...</p> : null}
                            {!patientSearchLoading && patientSearchError ? <p role="alert" className="px-4 py-3 text-sm text-red-600">{patientSearchError}</p> : null}
                            {!patientSearchLoading && !patientSearchError && patientResults.length === 0 ? <p className="px-4 py-3 text-sm text-gray-500">No matching patients.</p> : null}
                            {!patientSearchLoading && !patientSearchError ? patientResults.map((patient) => (
                                <Link
                                    key={patient.id}
                                    href={`/dentist/patients/${encodeURIComponent(patient.id)}`}
                                    role="option"
                                    aria-selected="false"
                                    onClick={() => { setPatientSearchOpen(false); setPatientQuery("") }}
                                    className="flex items-center gap-3 border-b px-4 py-3 last:border-0 hover:bg-gray-50 focus:bg-gray-50 focus:outline-none"
                                >
                                    <Avatar className="size-9 shrink-0">
                                        {patient.image ? <AvatarImage src={patient.image} alt="" /> : null}
                                        <AvatarFallback className="bg-gray-100 text-xs text-gray-600">
                                            {patient.name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase()}
                                        </AvatarFallback>
                                    </Avatar>
                                    <span className="min-w-0">
                                        <span className="block truncate text-sm font-medium text-gray-900">{patient.name}</span>
                                        <span className="block truncate text-xs text-gray-500">{patient.email}</span>
                                    </span>
                                </Link>
                            )) : null}
                        </div>
                    ) : null}
                </div>

                <div className="ml-auto flex shrink-0 items-center gap-2 lg:gap-4">
                    <ScheduleNotificationBell />
                    <div className="h-8 w-px bg-gray-200" />

                    <div className="flex items-center gap-3">
                        <NavUser />
                    </div>
                </div>
            </div>
        </div>
    )
}
