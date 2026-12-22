"use client"
import { useBranches } from "@/app/lib/branch-provider"

import { useEffect, useMemo, useState } from "react"
import { CalendarClock, Check, Clock3, MailCheck, RefreshCw, Send } from "lucide-react"
import { toast } from "sonner"
import { ReminderEditor } from "./reminder-editor"
import { AppSidebar } from "@/components/app-sidebar"
import { NavUser } from "@/components/nav-user"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import { getAdminBranch, persistAdminBranch, type AdminBranch } from "@/app/lib/admin-branch"

type ReminderAppointment = {
  id: string
  treatment: string
  appointment_date: string
  status: string
  patient: { id: string; name: string; email: string | null; photoUrl: string | null }
  dentist: { name: string } | null
}

const timeFormatter = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" })
const dateFormatter = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", weekday: "long", month: "long", day: "numeric" })

export default function RemindersPage() {
  const [branch, setBranch] = useState<AdminBranch>(() => getAdminBranch())
  useEffect(() => {
    const onStorage = (event: StorageEvent) => { if (event.key === "branch") setBranch(getAdminBranch()) }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [])

  return <BranchReminders key={branch} branch={branch} onChange={value => {
    persistAdminBranch(value)
    setBranch(value)
  }} />
}

function BranchReminders({ branch, onChange }: { branch: string; onChange: (value: string) => void }) {
  const branches = useBranches()
  const [appointments, setAppointments] = useState<ReminderAppointment[]>([])
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [sentCount, setSentCount] = useState<number | null>(null)
  const [skippedCount, setSkippedCount] = useState(0)
  const [failedCount, setFailedCount] = useState(0)

  const [refreshKey, setRefreshKey] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function loadAppointments() {
      try {
        const response = await fetch(`/api/admin/reminders?branch=${branch}`, { cache: "no-store", signal })
        const result = await response.json()
        if (signal.aborted) return
        if (!response.ok) throw new Error(result.error || "Could not load reminders.")
        setAppointments(result.appointments)
        setSentCount(null)
        setSkippedCount(0)
        setFailedCount(0)
      } catch (error) {
        if (signal.aborted) return
        console.error("Appointment reminders request failed", error)
        setAppointments([])
        setSentCount(null)
        setSkippedCount(0)
        setFailedCount(0)
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }
    void loadAppointments()
    return () => controller.abort()
  }, [branch, refreshKey])

  const appointmentDate = useMemo(() => appointments[0] ? dateFormatter.format(new Date(appointments[0].appointment_date)) : "Tomorrow", [appointments])

  const sendReminder = async () => {
    setSending(true)
    try {
      const response = await fetch("/api/admin/reminders", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ branch }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Unable to send reminder.")
      setSentCount(result.sent)
      setSkippedCount(result.skipped)
      setFailedCount(result.failed.length)
      if (result.failed.length) toast.error(`${result.failed.length} patient email${result.failed.length === 1 ? "" : "s"} could not be sent`)
      else toast.success(`${result.sent} patient reminder${result.sent === 1 ? "" : "s"} sent`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to send reminder.")
    } finally {
      setSending(false)
    }
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="bg-muted/50">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b bg-card px-4">
          <SidebarTrigger className="-ml-1" />
          <NavUser />
        </header>
        <main className="mx-auto w-full max-w-6xl space-y-7 p-5 sm:p-8">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div className="max-w-xl">
              <h1 className="text-3xl font-semibold tracking-tight text-foreground">Email reminders</h1>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">Send each patient a personal reminder for tomorrow’s visit. You can send them right away or let the daily email run automatically.</p>
            </div>
            <ReminderEditor disabled={sending} branch={branch} label={branches.find(item => item.value === branch)?.label ?? branch} />
            <div className="flex flex-col gap-2 sm:items-end">
              <label htmlFor="reminder-branch" className="text-xs font-medium text-muted-foreground">Clinic branch</label>
              <Select value={branch} onValueChange={onChange} disabled={sending}>
                <SelectTrigger id="reminder-branch" className="h-10 min-w-44 bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {branches.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <section className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
            <Card className="overflow-hidden border-[#6b1f35]/15 bg-[#6b1f35] p-0 text-white shadow-sm dark:border-rose-100/10">
              <div className="flex h-full flex-col justify-between gap-8 p-6 sm:p-8">
                <div>
                  <div className="flex items-center gap-2 text-sm text-rose-100"><CalendarClock className="size-4" /> Patient reminders for</div>
                  <div className="mt-6 flex items-end gap-3"><span className="text-6xl font-semibold leading-none tracking-tight">{loading ? "—" : appointments.length}</span><span className="pb-1 text-rose-100">{appointments.length === 1 ? "appointment" : "appointments"}</span></div>
                  <p className="mt-3 text-lg font-medium">{appointmentDate}</p>
                </div>
                <div className="flex flex-col gap-3 border-t border-white/15 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 text-sm text-rose-100"><span className="block text-xs text-rose-200/80">Recipients</span><span className="block truncate font-medium text-white">Patients with an email address</span></div>
                  <Button onClick={sendReminder} disabled={loading || sending || appointments.every((appointment) => !appointment.patient.email?.trim())} className="h-11 shrink-0 gap-2 rounded-xl bg-white px-5 text-[#6b1f35] hover:bg-rose-50">
                    {sentCount !== null ? <Check className="size-4" /> : sending ? <RefreshCw className="size-4 animate-spin" /> : <Send className="size-4" />}
                    {sending ? "Sending…" : sentCount !== null ? "Sent successfully" : "Email patients now"}
                  </Button>
                </div>
              </div>
            </Card>
            <Card className="flex flex-col justify-between gap-7 p-6 sm:p-7">
              <div>
              <div className="flex size-10 items-center justify-center rounded-xl bg-rose-50 text-[#6b1f35] dark:bg-rose-950/60 dark:text-rose-300"><Clock3 className="size-5" /></div>
                <h2 className="mt-5 text-lg font-semibold">Daily, at 7:00 AM</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">Each patient with an email address gets a personal reminder on the morning before their appointment.</p>
              </div>
              <div className="flex items-start gap-2 border-t pt-4 text-xs leading-5 text-muted-foreground"><MailCheck className="mt-0.5 size-4 shrink-0 text-[#7a2941] dark:text-rose-300" /><span>Each email includes only that patient’s treatment, dentist, and appointment time.</span></div>
            </Card>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div><h2 className="text-lg font-semibold">Tomorrow’s appointments</h2><p className="mt-1 text-sm text-muted-foreground">Cancelled, completed, and missed visits are excluded.</p></div>
              <Button variant="outline" size="sm" onClick={() => { setLoading(true); setRefreshKey(current => current + 1) }} disabled={loading} className="gap-2"><RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />Refresh</Button>
            </div>
            <Card className="overflow-hidden p-0">
              {loading ? <div className="space-y-3 p-6"><div className="h-5 w-48 animate-pulse rounded bg-muted" /><div className="h-14 animate-pulse rounded-lg bg-muted/70" /><div className="h-14 animate-pulse rounded-lg bg-muted/70" /></div> : appointments.length === 0 ? (
                <div className="flex flex-col items-center px-6 py-14 text-center"><div className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground"><CalendarClock className="size-5" /></div><h3 className="mt-4 font-semibold">A clear day ahead</h3><p className="mt-1 max-w-sm text-sm text-muted-foreground">There are no upcoming appointments at this branch tomorrow. We’ll email you when there’s a schedule to review.</p></div>
              ) : <div className="divide-y">
                {appointments.map((appointment) => <article key={appointment.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div className="flex min-w-0 items-center gap-3"><Avatar className="size-10 shrink-0"><AvatarImage src={appointment.patient.photoUrl ?? undefined} alt={appointment.patient.name} /><AvatarFallback className="bg-rose-50 font-medium text-[#7a2941] dark:bg-rose-950 dark:text-rose-300">{appointment.patient.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "P"}</AvatarFallback></Avatar><div className="min-w-0"><p className="truncate font-medium">{appointment.patient.name}</p><p className="mt-0.5 truncate text-sm text-muted-foreground">{appointment.treatment}{appointment.dentist ? ` · ${appointment.dentist.name}` : ""}</p><p className="mt-0.5 truncate text-xs text-muted-foreground">{appointment.patient.email || "No email address on file"}</p></div></div>
                  <div className="flex items-center gap-2 pl-[52px] sm:pl-0"><Badge variant={appointment.patient.email ? "secondary" : "outline"} className="font-normal">{appointment.patient.email ? "Email ready" : "No email"}</Badge><span className="rounded-lg bg-muted px-3 py-1.5 text-sm font-medium tabular-nums">{timeFormatter.format(new Date(appointment.appointment_date))}</span></div>
                </article>)}
              </div>}
            </Card>
            {sentCount !== null && <p className="mt-3 flex items-center gap-2 text-sm text-[#7a2941] dark:text-rose-300"><Check className="size-4" />{sentCount} patient {sentCount === 1 ? "reminder sent" : "reminders sent"}{skippedCount ? ` · ${skippedCount} skipped because no email is on file` : ""}{failedCount ? ` · ${failedCount} email${failedCount === 1 ? "" : "s"} failed` : ""}.</p>}
          </section>
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
