"use client"

import { useEffect } from "react"
import { format, formatDistanceToNow } from "date-fns"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { AppNavbar } from "@/components/nav-menu"
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { UseAuthStore } from "@/app/state/use-auth-store"
import { UseDentistStore } from "@/app/state/use-dentist-store"

function initials(name: string) {
  return name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase()
}

function capitalizeName(name: string) {
  return name.toLocaleLowerCase().replace(/(^|[\s'-])\p{L}/gu, (letter) => letter.toLocaleUpperCase())
}

function formatStatus(status: string) {
  return status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
}

const statusClasses: Record<string, string> = {
  cancelled: "bg-red-100 text-red-700 hover:bg-red-100",
  completed: "bg-emerald-100 text-emerald-700 hover:bg-emerald-100",
  confirmed: "bg-blue-100 text-blue-700 hover:bg-blue-100",
  in_progress: "bg-violet-100 text-violet-700 hover:bg-violet-100",
  no_show: "bg-gray-200 text-gray-700 hover:bg-gray-200",
  pending: "bg-amber-100 text-amber-700 hover:bg-amber-100",
  rescheduled: "bg-orange-100 text-orange-700 hover:bg-orange-100",
}

export default function DoctorDashboardPage() {
  const { auth, handleGetSession } = UseAuthStore()
  const { dashboard, dashboardError, handleGetDashboard, isFetchingDashboard } = UseDentistStore()

  useEffect(() => { void handleGetSession() }, [handleGetSession])

  useEffect(() => { void handleGetDashboard() }, [handleGetDashboard])

  const summaryStats = [
    { label: "Today's visits", value: dashboard.summary.todayVisits },
    { label: "Active patients", value: dashboard.summary.activePatients },
    { label: "Pending patients", value: dashboard.summary.pendingPatients },
  ]

  return <div className="min-h-screen bg-[#f5f6f7]">
    <AppNavbar />
    <main className="mx-auto max-w-[1440px] space-y-8 px-5 py-8 sm:px-8">
      <header className="border-b border-gray-200 pb-6">
        <p className="text-sm font-medium text-gray-500">{format(new Date(), "EEEE, MMMM d, yyyy")}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-gray-900">Good day, {auth?.name ?? "Doctor"}</h1>
        <p className="mt-1 text-sm text-gray-500">You have {dashboard.summary.todayVisits} appointment{dashboard.summary.todayVisits === 1 ? "" : "s"} scheduled today.</p>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {summaryStats.map((stat) => <Card key={stat.label} className="rounded-lg border border-gray-200 bg-white px-5 py-4 shadow-sm">
          <p className="text-sm text-gray-500">{stat.label}</p>{isFetchingDashboard ? <Skeleton className="mt-2 h-9 w-24" /> : <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-gray-900">{stat.value}</p>}
        </Card>)}
      </div>

      <h2 className="mb-4 text-lg font-semibold text-gray-900">Current patient list</h2>
      {isFetchingDashboard ? <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }, (_, index) => <Card key={index} className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm"><div className="flex items-center gap-3"><Skeleton className="size-12 rounded-lg" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/2" /></div></div></Card>)}</div>
        : dashboardError ? <Card className="rounded-lg border border-red-200 bg-white p-6 text-red-600 shadow-sm">{dashboardError}</Card>
          : dashboard.patients.length === 0 ? <Card className="rounded-lg border border-gray-200 bg-white p-6 text-muted-foreground shadow-sm">No patients are currently assigned to you.</Card>
            : <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{dashboard.patients.map((patient) => <Card key={patient.id} className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-3"><Avatar className="size-12 rounded-lg">{patient.image ? <AvatarImage src={patient.image} alt={capitalizeName(patient.name)} /> : null}<AvatarFallback className="rounded-lg bg-gray-200 rounded-full">{initials(patient.name)}</AvatarFallback></Avatar>
                <div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><p className="truncate font-semibold text-gray-900">{capitalizeName(patient.name)}</p><Badge className={`shrink-0 text-[10px] ${statusClasses[patient.status] ?? "bg-gray-100 text-gray-700 hover:bg-gray-100"}`}>{formatStatus(patient.status)}</Badge></div><p className="text-xs text-muted-foreground">{patient.lastVisit ? `Latest appointment: ${formatDistanceToNow(new Date(patient.lastVisit), { addSuffix: true })}` : "No appointment date"}</p></div>
              </div>
            </Card>)}</div>}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm"><h3 className="mb-1 text-base font-semibold text-gray-900">Appointments this week</h3><p className="mb-5 text-sm text-gray-500">Patient visits by day</p>
          <div className="h-[220px]">{isFetchingDashboard ? <Skeleton className="h-full w-full" /> : <ResponsiveContainer width="100%" height="100%"><LineChart data={dashboard.trend} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}><CartesianGrid vertical={false} stroke="#f0f0f0" /><XAxis dataKey="date" tickFormatter={(value) => format(new Date(value), "EEE")} axisLine={false} tickLine={false} tick={{ fill: "#9CA3AF", fontSize: 12 }} /><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "#9CA3AF", fontSize: 12 }} /><Tooltip labelFormatter={(value) => format(new Date(String(value)), "MMM d, yyyy")} contentStyle={{ borderRadius: 12, border: "1px solid #e5e7eb", fontSize: 12 }} /><Line type="monotone" dataKey="patients" stroke="#dc2626" strokeWidth={2.5} dot={{ r: 4, fill: "#dc2626", strokeWidth: 0 }} /></LineChart></ResponsiveContainer>}</div>
          <div className="mt-6 grid grid-cols-2 gap-4"><div className="rounded-lg bg-gray-50 p-4"><p className="text-xs font-semibold tracking-wide text-gray-400">COMPLETED</p>{isFetchingDashboard ? <Skeleton className="mt-2 h-8 w-16" /> : <p className="mt-1 text-2xl font-bold text-gray-900">{dashboard.summary.completedAppointments}</p>}</div><div className="rounded-lg bg-gray-50 p-4"><p className="text-xs font-semibold tracking-wide text-gray-400">PENDING PATIENTS</p>{isFetchingDashboard ? <Skeleton className="mt-2 h-8 w-16" /> : <p className="mt-1 text-2xl font-bold text-gray-900">{dashboard.summary.pendingPatients}</p>}</div></div>
        </Card>
        <Card className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm"><h3 className="mb-1 text-base font-semibold text-gray-900">Recent activity</h3><p className="mb-5 text-sm text-gray-500">Updates from your patient list</p>
          {isFetchingDashboard ? <div className="space-y-5">{Array.from({ length: 4 }, (_, index) => <div key={index} className="flex items-start gap-3"><Skeleton className="mt-1 size-3 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-2/5" /></div></div>)}</div>
            : dashboard.recentActivity.length === 0 ? <p className="text-sm text-muted-foreground">No recent activity for your assigned patients.</p>
              : <div className="flex flex-col gap-6">{dashboard.recentActivity.map((item, index) => <div key={`${item.created_at}-${index}`} className="flex items-start gap-3"><span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-red-600" /><div><p className="font-semibold text-gray-900 c">{item.action}{item.patient?.name ? ` — ${capitalizeName(item.patient.name)}` : ""}</p><p className="mt-0.5 text-sm text-muted-foreground">{formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}</p></div></div>)}</div>}
        </Card>
      </div>
    </main>
  </div>
}
