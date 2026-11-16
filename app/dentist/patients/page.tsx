"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { formatDistanceToNow } from "date-fns"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  CalendarCheck,
  Users,
  AlertTriangle,
  MessageSquare,
  Phone,
  Search,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { AppNavbar } from "@/components/nav-menu"
import { UseDentistStore, type DentistPatientPriority } from "@/app/state/use-dentist-store"

const priorities = [
  { key: "urgent", label: "Urgent", color: "bg-red-500" },
  { key: "critical", label: "Critical", color: "bg-amber-400" },
  { key: "moderate", label: "Moderate", color: "bg-emerald-500" },
  { key: "routine", label: "Routine", color: "bg-gray-400" },
] as const

const priorityDot: Record<DentistPatientPriority, string> = {
  urgent: "bg-red-500",
  critical: "bg-amber-400",
  moderate: "bg-emerald-500",
  routine: "bg-gray-400",
}

function initials(name: string) {
  return name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase()
}

export default function PatientsGridPage() {
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [activeFilter, setActiveFilter] = useState<DentistPatientPriority | null>(null)
  const [page, setPage] = useState(1)
  const { handleGetPatients, isFetchingPatients, patientsError, patientsList } = UseDentistStore()

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearch(search.trim()), 300)
    return () => clearTimeout(timeout)
  }, [search])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, activeFilter])

  useEffect(() => {
    void handleGetPatients({
      page,
      search: debouncedSearch,
      priority: activeFilter,
    })
  }, [activeFilter, debouncedSearch, handleGetPatients, page])

  const summaryStats = [
    {
      label: "TODAY'S VISITS",
      value: String(patientsList.summary.todayVisits),
      icon: CalendarCheck,
      iconBg: "bg-red-100",
      iconColor: "text-red-500",
    },
    {
      label: "ACTIVE PATIENTS",
      value: String(patientsList.summary.activePatients),
      icon: Users,
      iconBg: "bg-blue-100",
      iconColor: "text-blue-500",
    },
    {
      label: "HIGH PRIORITY",
      value: String(patientsList.summary.highPriority),
      icon: AlertTriangle,
      iconBg: "bg-red-100",
      iconColor: "text-red-500",
    },
  ]

  const totalPages = patientsList.pagination.totalPages
  const totalPatients = patientsList.pagination.total
  const pageSize = patientsList.pagination.limit
  const firstResult = totalPatients === 0 ? 0 : (page - 1) * pageSize + 1
  const lastResult = Math.min(page * pageSize, totalPatients)
  const pageStart = Math.max(1, Math.min(page - 2, totalPages - 4))
  const pageEnd = Math.min(totalPages, Math.max(5, page + 2))
  const pageNumbers = Array.from({ length: Math.max(0, pageEnd - pageStart + 1) }, (_, index) => pageStart + index)

  return (
    <div className="min-h-screen bg-[#f7f8fa]">
      <AppNavbar />

      <div className="p-8">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {summaryStats.map((stat) => (
            <Card key={stat.label} className="flex-row items-center gap-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm ring-0">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-gray-50 text-gray-600 ring-1 ring-gray-200">
                <stat.icon className="size-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold tracking-[0.12em] text-gray-500">{stat.label}</p>
              {isFetchingPatients ? <Skeleton className="mt-2 h-7 w-20" /> : <p className="mt-1 text-2xl font-semibold tabular-nums text-gray-950">{stat.value}</p>}
              </div>
            </Card>
          ))}
        </div>

        <div className="flex items-center justify-between flex-wrap gap-4 mt-10 mb-5">
          <h2 className="text-xl font-semibold tracking-tight text-gray-950">Patient list</h2>

          <div className="flex items-center gap-4 flex-wrap">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-gray-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search patients..."
                className="w-56 border-gray-300 bg-white pl-9 shadow-sm focus-visible:ring-red-600/20"
              />
            </div>

            <div className="flex items-center gap-1">
              {priorities.map((p) => (
                <button
                  key={p.key}
                  onClick={() => setActiveFilter((prev) => (prev === p.key ? null : p.key))}
                  aria-pressed={activeFilter === p.key}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                    activeFilter === p.key
                      ? "border-red-200 bg-red-50 text-red-800"
                      : "border-transparent text-gray-600 hover:border-gray-200 hover:bg-white"
                  )}
                >
                  <span className={cn("size-2 rounded-full", p.color)} />
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {isFetchingPatients ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }, (_, index) => <Card key={index} className="border-none p-5 shadow-sm"><div className="mb-4 flex items-start justify-between"><div className="flex items-center gap-3"><Skeleton className="size-12 rounded-lg" /><div className="space-y-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-24" /></div></div><Skeleton className="size-2.5 rounded-full" /></div><div className="flex gap-2"><Skeleton className="size-8 rounded-md" /><Skeleton className="size-8 rounded-md" /><Skeleton className="h-8 flex-1 rounded-md" /></div></Card>)}</div>
        ) : patientsError ? (
          <Card className="rounded-xl border border-red-200 bg-white p-12 text-center text-red-700 shadow-sm ring-0">
            {patientsError}
          </Card>
        ) : patientsList.patients.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {patientsList.patients.map((patient) => (
              <Card key={patient.id} className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm ring-0 transition-all hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <Avatar className="size-12 rounded-lg">
                      {patient.image ? <AvatarImage src={patient.image} alt={patient.name} /> : null}
                      <AvatarFallback className="rounded-lg bg-gray-100 font-semibold text-gray-600">{initials(patient.name)}</AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="font-semibold capitalize text-gray-950">{patient.name}</p>
                      <p className="mt-1 text-xs text-gray-500">
                        Last Visit: {patient.lastVisit
                          ? formatDistanceToNow(new Date(patient.lastVisit), { addSuffix: true })
                          : "No appointment date"}
                      </p>
                    </div>
                  </div>
                  <span className={cn("size-2.5 rounded-full mt-1 shrink-0", priorityDot[patient.priority])} />
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild variant="secondary" className="h-8 flex-1 bg-gray-100 text-xs font-semibold text-gray-800 hover:bg-gray-200">
                    <Link href={`/dentist/patients/${patient.id}`}>VIEW</Link>
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="rounded-xl border border-gray-200 bg-white p-12 text-center text-gray-500 shadow-sm ring-0">
            No patients match your search or filter.
          </Card>
        )}

        {totalPatients > 0 ? <nav aria-label="Patient list pagination" className="mt-8 flex flex-col gap-4 rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-sm text-gray-500">Showing <span className="font-semibold text-gray-900">{firstResult}–{lastResult}</span> of <span className="font-semibold text-gray-900">{totalPatients}</span> patients</p>
          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || isFetchingPatients} aria-label="Go to previous page">
              <ChevronLeft className="size-4" /><span className="hidden sm:inline">Previous</span>
            </Button>
            <span className="whitespace-nowrap text-sm text-gray-600 sm:hidden">Page {page} of {totalPages}</span>
            <div className="hidden items-center gap-1 sm:flex" aria-label={`Page ${page} of ${totalPages}`}>
              {pageStart > 1 ? <><Button variant={page === 1 ? "default" : "outline"} size="icon" className={cn("size-8", page === 1 && "bg-red-600 hover:bg-red-700")} aria-current={page === 1 ? "page" : undefined} onClick={() => setPage(1)} disabled={isFetchingPatients}>1</Button><span className="px-1 text-sm text-gray-400" aria-hidden="true">…</span></> : null}
              {pageNumbers.map((number) => <Button key={number} variant={page === number ? "default" : "outline"} size="icon" className={cn("size-8", page === number && "bg-red-600 hover:bg-red-700")} aria-current={page === number ? "page" : undefined} onClick={() => setPage(number)} disabled={isFetchingPatients}>{number}</Button>)}
              {pageEnd < totalPages ? <><span className="px-1 text-sm text-gray-400" aria-hidden="true">…</span><Button variant={page === totalPages ? "default" : "outline"} size="icon" className={cn("size-8", page === totalPages && "bg-red-600 hover:bg-red-700")} aria-current={page === totalPages ? "page" : undefined} onClick={() => setPage(totalPages)} disabled={isFetchingPatients}>{totalPages}</Button></> : null}
            </div>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={page >= totalPages || isFetchingPatients} aria-label="Go to next page">
              <span className="hidden sm:inline">Next</span><ChevronRight className="size-4" />
            </Button>
          </div>
        </nav> : null}
      </div>
    </div>
  )
}
