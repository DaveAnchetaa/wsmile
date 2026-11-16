"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { format, isToday } from "date-fns"
import { CalendarDays, Clock3, MessageCircle, Stethoscope } from "lucide-react"
import { toast } from "sonner"
import { PatientNavbar } from "@/components/patient-navbar"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { formatStatus } from "@/lib/utils"

type Dentist = { id: string; name: string; image: string | null } | null
type Appointment = { id: string; appointmentDate: string | null; branch: string; method: string | null; status: string; treatment: string | null; dentist: Dentist }
type Dashboard = { summary: { total: number; upcoming: number; completed: number }; nextAppointment: Appointment | null; appointments: Appointment[]; hasMedicalAlerts: boolean }
const empty: Dashboard = { summary: { total: 0, upcoming: 0, completed: 0 }, nextAppointment: null, appointments: [], hasMedicalAlerts: true }

function statusStyle(status: string) {
  if (["confirmed", "completed"].includes(status)) return "bg-emerald-50 text-emerald-700"
  if (status === "cancelled" || status === "no_show") return "bg-gray-100 text-gray-600"
  return "bg-amber-50 text-amber-700"
}

export default function PatientDashboardPage() {
  const router = useRouter()
  const [dashboard, setDashboard] = useState(empty)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  useEffect(() => {
    const controller = new AbortController()
    fetch("/api/patient/dashboard", { cache: "no-store", signal: controller.signal }).then(async (response) => {
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Unable to load dashboard")
      setDashboard(data)
      if (!data.hasMedicalAlerts) {
        toast("Medical information not recorded", {
          description: "Add relevant conditions, allergies, medications, or pregnancy details to your profile.",
          descriptionClassName: "!text-slate-700",
          action: { label: "Update profile", onClick: () => router.push("/patient/profile") },
          actionButtonStyle: { backgroundColor: "#b91c1c", color: "#fff" },
          closeButton: true,
          classNames: {
            closeButton: "!top-2 !right-2 !left-auto !h-7 !w-7 !transform-none !rounded-md !border-0 !bg-transparent !text-slate-500 hover:!bg-slate-100 hover:!text-slate-900",
          },
          id: "patient-medical-alert-reminder",
          duration: 10000,
        })
      }
    }).catch((reason) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Unable to load dashboard") }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [router])
  const next = dashboard.nextAppointment
  return <div className="min-h-screen bg-[#f6f7f9]"><PatientNavbar /><main className="space-y-8 p-4 sm:p-8">
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-gray-200 pb-6"><div><p className="text-sm text-gray-500">{format(new Date(), "EEEE, MMMM d, yyyy")}</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-gray-950">Your dental care</h1><p className="mt-1 text-sm text-gray-500">A clear view of your visits and care team.</p></div><Button asChild variant="outline" className="rounded-lg"><Link href="/patient/schedule"><CalendarDays className="mr-2 size-4" />View schedule</Link></Button></header>
    {error ? <Card role="alert" className="border-red-200 p-5 text-sm text-red-700">{error}</Card> : null}
    <section className="grid gap-4 sm:grid-cols-3" aria-label="Appointment summary">
      {[{ label: "Upcoming visits", value: dashboard.summary.upcoming }, { label: "Completed visits", value: dashboard.summary.completed }, { label: "All appointments", value: dashboard.summary.total }].map((item) => <Card key={item.label} className="border-gray-200 p-5 shadow-sm"><p className="text-sm text-gray-500">{item.label}</p>{loading ? <Skeleton className="mt-2 h-9 w-14" /> : <p className="mt-2 text-3xl font-semibold tabular-nums text-gray-950">{item.value}</p>}</Card>)}
    </section>
    <section className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
      <Card className="border-gray-200 p-6 shadow-sm"><div className="flex items-center gap-2 text-sm font-medium text-gray-500"><Clock3 className="size-4" />Next appointment</div>
        {loading ? <div className="mt-5 space-y-3"><Skeleton className="h-6 w-52" /><Skeleton className="h-4 w-72" /><Skeleton className="h-4 w-40" /></div> : next ? <div className="mt-5"><p className="text-xl font-semibold text-gray-950">{next.appointmentDate && isToday(new Date(next.appointmentDate)) ? "Today" : format(new Date(next.appointmentDate!), "EEEE, MMMM d")}</p><p className="mt-1 text-sm text-gray-600">{format(new Date(next.appointmentDate!), "h:mm a")} · {next.treatment || "Dental appointment"}</p><div className="mt-4 flex flex-wrap items-center gap-2"><Badge className={statusStyle(next.status)}>{formatStatus(next.status)}</Badge><span className="text-sm text-gray-500">{next.dentist?.name ? `Dr. ${next.dentist.name}` : "Your appointment is pending confirmation"}</span></div><p className="mt-3 text-sm text-gray-500 capitalize">{next.branch}{next.method ? ` · ${next.method}` : ""}</p></div> : <div className="mt-5"><p className="font-medium text-gray-900">No upcoming visits</p><p className="mt-1 text-sm text-gray-500">Your scheduled appointments will appear here.</p></div>}
      </Card>
      <Card className="flex flex-col justify-between border-gray-200 p-6 shadow-sm"><div><div className="flex items-center gap-2 text-sm font-medium text-gray-500"><Stethoscope className="size-4" />Your care team</div><p className="mt-4 text-lg font-semibold text-gray-950">Need to ask a question?</p><p className="mt-1 text-sm leading-6 text-gray-500">Send a message to a dentist connected to one of your appointments.</p></div><Button asChild className="mt-6 w-fit rounded-lg bg-red-600 hover:bg-red-700"><Link href="/patient/chat"><MessageCircle className="mr-2 size-4" />Open chat</Link></Button></Card>
    </section>
    <section><div className="mb-4 flex items-center justify-between"><div><h2 className="text-lg font-semibold text-gray-950">Recent appointments</h2><p className="mt-1 text-sm text-gray-500">Your latest scheduled visits</p></div><Link href="/patient/schedule" className="text-sm font-medium text-red-700 hover:underline">Full schedule</Link></div>
      {loading ? <div className="space-y-3">{[0, 1, 2].map((item) => <Card key={item} className="flex items-center justify-between p-4"><Skeleton className="h-5 w-1/3" /><Skeleton className="h-5 w-20" /></Card>)}</div> : dashboard.appointments.length ? <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">{dashboard.appointments.map((appointment) => <div key={appointment.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div><p className="font-medium text-gray-900 capitalize">{appointment.treatment || "Dental appointment"}</p><p className="mt-1 text-sm text-gray-500">{appointment.appointmentDate ? format(new Date(appointment.appointmentDate), "MMM d, yyyy · h:mm a") : "Date pending"}{appointment.dentist?.name ? ` · Dr. ${appointment.dentist.name}` : ""}</p></div><Badge className={statusStyle(appointment.status)}>{formatStatus(appointment.status)}</Badge></div>)}</div> : <Card className="border-gray-200 p-6 text-sm text-gray-500">No appointments to show yet.</Card>}
    </section>
  </main></div>
}
