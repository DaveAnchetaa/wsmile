"use client"

import { useEffect, useMemo, useState } from "react"
import { addDays, addWeeks, format, getHours, getMinutes, isSameDay, isToday, startOfWeek } from "date-fns"
import { CalendarDays, ChevronLeft, ChevronRight, LayoutGrid, MapPin, Video, Plus } from "lucide-react"
import { PatientNavbar } from "@/components/patient-navbar"
import { Calendar } from "@/components/ui/calendar"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Skeleton } from "@/components/ui/skeleton"
import { cn, formatStatus } from "@/lib/utils"
import { getAppointmentFee } from "@/app/lib/appointment-pricing"

type Appointment = { id: string; appointmentDate: string; branch: string; method: string | null; status: string; treatment: string | null; priority?: string; dentist: { id: string; name: string; image: string | null } | null }
const emptySymptoms = { painLevel: 0, painDuration: "not applicable", swelling: false, fever: false, bleeding: false, injury: false, brokenTooth: false, breathingOrSwallowingDifficulty: false, description: "" }
type AppointmentStyle = "checkup" | "surgery" | "ortho" | "consult"
type SelectedSlot = { appointments: Appointment[]; date: Date; time: string }

const feeFormatter = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 })
const treatmentTypes = [
  { label: "Checkup / Clean", color: "bg-blue-500" },
  { label: "Surgery / Implant", color: "bg-red-500" },
  { label: "Orthodontics", color: "bg-amber-400" },
  { label: "Consultation", color: "bg-emerald-500" },
]
const times = ["07:00 AM", "07:30 AM", "08:00 AM", "08:30 AM", "09:00 AM", "09:30 AM", "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM", "12:00 PM", "12:30 PM", "01:00 PM", "01:30 PM", "02:00 PM", "02:30 PM", "03:00 PM", "03:30 PM", "04:00 PM", "04:30 PM", "05:00 PM", "05:30 PM", "06:00 PM", "06:30 PM", "07:00 PM"]
const treatmentStyles: Record<AppointmentStyle, { bg: string; border: string; text: string; sub: string }> = {
  checkup: { bg: "bg-blue-50", border: "border-l-blue-500", text: "text-blue-900", sub: "text-blue-500" },
  surgery: { bg: "bg-red-50", border: "border-l-red-500", text: "text-red-900", sub: "text-red-500" },
  ortho: { bg: "bg-amber-50", border: "border-l-amber-400", text: "text-amber-900", sub: "text-amber-600" },
  consult: { bg: "bg-emerald-50", border: "border-l-emerald-500", text: "text-emerald-900", sub: "text-emerald-600" },
}
const statusClass: Record<string, string> = { confirmed: "bg-emerald-50 text-emerald-700", completed: "bg-gray-100 text-gray-700", pending: "bg-amber-50 text-amber-700", cancelled: "bg-red-50 text-red-700", no_show: "bg-gray-100 text-gray-600", rescheduled: "bg-blue-50 text-blue-700" }

function getTreatmentStyle(treatment: string | null): AppointmentStyle {
  const value = treatment?.toLowerCase() ?? ""
  if (value.includes("surg") || value.includes("implant") || value.includes("extract")) return "surgery"
  if (value.includes("ortho") || value.includes("brac")) return "ortho"
  if (value.includes("consult")) return "consult"
  return "checkup"
}

function manilaDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date)
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ""
  return `${part("year")}-${part("month")}-${part("day")}`
}

export default function PatientSchedulePage() {
  const [selectedDate, setSelectedDate] = useState(new Date())
  const [month, setMonth] = useState(new Date())
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [showFullDay, setShowFullDay] = useState(false)
  const [view, setView] = useState<"calendar" | "grid">("calendar")
  const [selectedSlot, setSelectedSlot] = useState<SelectedSlot | null>(null)
  const [booking, setBooking] = useState<Appointment | null | false>(false)
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null)
  const [saving, setSaving] = useState(false)
  const [bookingError, setBookingError] = useState("")
  const [bookingDate, setBookingDate] = useState("")
  const [bookingTime, setBookingTime] = useState("09:00")
  const [bookingBranch, setBookingBranch] = useState("sm")
  const [bookingTreatment, setBookingTreatment] = useState("Consultation")
  const [bookingMethod, setBookingMethod] = useState("in-person")
  const [symptoms, setSymptoms] = useState(emptySymptoms)
  const [canBook, setCanBook] = useState(true)
  const [pendingAppointmentDate, setPendingAppointmentDate] = useState<string | null>(null)
  const weekStart = useMemo(() => startOfWeek(selectedDate, { weekStartsOn: 1 }), [selectedDate])
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)), [weekStart])
  const weekEnd = weekDays[6]
  const bookingFee = getAppointmentFee(bookingTreatment)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError("")
    const params = new URLSearchParams({ start: weekStart.toISOString(), end: addDays(weekStart, 7).toISOString() })
    fetch(`/api/patient/schedule?${params}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Unable to load schedule"); setAppointments(data.appointments ?? []); setCanBook(data.canBook ?? true); setPendingAppointmentDate(data.pendingAppointmentDate ?? null) })
      .catch((reason) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Unable to load schedule") })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [weekStart])

  function appointmentsForSlot(date: Date, timeIndex: number) {
    const slotMinutes = 7 * 60 + timeIndex * 30
    return appointments.filter((appointment) => {
      const visit = new Date(appointment.appointmentDate)
      const visitMinutes = getHours(visit) * 60 + getMinutes(visit)
      return isSameDay(visit, date) && visitMinutes >= slotMinutes && visitMinutes < slotMinutes + 30
    })
  }
  function appointmentsForDay(date: Date) {
    return appointments.filter((appointment) => isSameDay(new Date(appointment.appointmentDate), date)).sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate))
  }
  function goToToday() { const today = new Date(); setSelectedDate(today); setMonth(today) }
  function shiftWeek(direction: 1 | -1) { const next = addWeeks(selectedDate, direction); setSelectedDate(next); setMonth(next) }

  function openBooking(appointment: Appointment | null = null) {
    if (!appointment && !canBook) return
    setSelectedSlot(null)
    setBookingError("")
    setBooking(appointment ?? null)
    const date = appointment ? new Date(appointment.appointmentDate) : addDays(new Date(), 1)
    setBookingDate(format(date, "yyyy-MM-dd"))
    setBookingTime(appointment ? format(date, "HH:mm") : "09:00")
    setBookingBranch(appointment?.branch ?? "sm")
    setBookingTreatment(appointment?.treatment ?? "Consultation")
    setBookingMethod(appointment?.method ?? "in-person")
    setSymptoms(emptySymptoms)
  }

  async function saveBooking(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true); setBookingError("")
    try {
      const date = new Date(`${bookingDate}T${bookingTime}:00`)
      const existingForDay = appointments.find((item) => (!booking || item.id !== booking.id) && !["cancelled", "completed", "no_show"].includes(item.status) && manilaDateKey(new Date(item.appointmentDate)) === manilaDateKey(date))
      if (existingForDay) throw new Error("You already have an appointment on this day. Choose a different date.")
      const response = await fetch("/api/patient/schedule", { method: booking ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(booking ? { id: booking.id } : {}), appointmentDate: date.toISOString(), branch: bookingBranch, treatment: bookingTreatment, method: bookingMethod, ...(!booking ? { symptoms } : {}) }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? "Unable to save appointment")
      setBooking(false)
      setSelectedDate(date); setMonth(date)
      const start = startOfWeek(date, { weekStartsOn: 1 })
      const params = new URLSearchParams({ start: start.toISOString(), end: addDays(start, 7).toISOString() })
      const refreshed = await fetch(`/api/patient/schedule?${params}`, { cache: "no-store" }).then((res) => res.json())
      setAppointments(refreshed.appointments ?? [])
      setCanBook(refreshed.canBook ?? true)
      setPendingAppointmentDate(refreshed.pendingAppointmentDate ?? null)
    } catch (reason) { setBookingError(reason instanceof Error ? reason.message : "Unable to save appointment") }
    finally { setSaving(false) }
  }

  async function cancelBooking() {
    if (!cancelTarget) return
    setBookingError("")
    const response = await fetch("/api/patient/schedule", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: cancelTarget.id, action: "cancel" }) })
    const result = await response.json()
    if (!response.ok) { setBookingError(result.error ?? "Unable to cancel appointment"); return }
    const cancelledId = cancelTarget.id
    setCancelTarget(null)
    setSelectedSlot(null)
    setAppointments((items) => items.map((item) => item.id === cancelledId ? { ...item, status: "cancelled" } : item))
    const schedule = await fetch(`/api/patient/schedule?${new URLSearchParams({ start: weekStart.toISOString(), end: addDays(weekStart, 7).toISOString() })}`, { cache: "no-store" }).then((res) => res.json())
    setCanBook(schedule.canBook ?? true)
    setPendingAppointmentDate(schedule.pendingAppointmentDate ?? null)
  }

  return <div className="min-h-screen bg-gray-100">
    <PatientNavbar />
    <main className="flex flex-col items-stretch gap-3 p-3 sm:gap-6 sm:p-6 lg:flex-row lg:items-start">
      <aside className="flex w-full shrink-0 flex-col gap-3 sm:gap-6 lg:w-[300px]">
        <Card className="border-none p-4 shadow-none"><Calendar mode="single" selected={selectedDate} onSelect={(date) => { if (date) { setSelectedDate(date); setMonth(date) } }} month={month} onMonthChange={setMonth} showOutsideDays modifiers={{ appointment: appointments.map((item) => new Date(item.appointmentDate)) }} modifiersClassNames={{ appointment: "font-semibold underline decoration-red-500 decoration-2 underline-offset-4" }} className="w-full" /></Card>
        <Card className="border-none p-6 shadow-none"><h2 className="mb-4 text-sm font-bold tracking-wide text-gray-500">TREATMENT TYPES</h2><div className="flex flex-col gap-3">{treatmentTypes.map((treatment) => <div key={treatment.label} className="flex items-center gap-2.5 text-sm text-gray-700"><span className={cn("size-2.5 shrink-0 rounded-full", treatment.color)} />{treatment.label}</div>)}</div></Card>
      </aside>

      <Card className="min-w-0 flex-1 overflow-hidden border-none p-0 shadow-none">
        <div className="flex flex-col items-end gap-2 px-6 pt-5">{!canBook && <p className="text-right text-sm text-amber-800">You have a pending appointment{pendingAppointmentDate ? ` on ${format(new Date(pendingAppointmentDate), "PPP")}` : ""}. Wait for the clinic to review it before booking another.</p>}<Button type="button" disabled={!canBook} onClick={() => openBooking()} className="gap-2 bg-red-600 text-white hover:bg-red-700"><Plus className="size-4" />Book appointment</Button></div>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b px-6 py-5"><div className="flex flex-wrap items-center gap-4"><Button onClick={goToToday} className="bg-red-600 font-semibold text-white hover:bg-red-700">Today</Button><div className="flex items-center gap-1"><Button variant="ghost" size="icon" aria-label="Previous week" className="size-8 text-gray-500" onClick={() => shiftWeek(-1)}><ChevronLeft className="size-4" /></Button><Button variant="ghost" size="icon" aria-label="Next week" className="size-8 text-gray-500" onClick={() => shiftWeek(1)}><ChevronRight className="size-4" /></Button></div><span className="font-semibold text-gray-900">{format(weekStart, "MMM d")} - {format(weekEnd, "MMM d, yyyy")}</span></div><div className="flex rounded-lg bg-gray-100 p-1"><Button type="button" size="sm" variant={view === "calendar" ? "secondary" : "ghost"} className={cn("h-8 gap-2", view === "calendar" && "bg-white shadow-sm")} onClick={() => setView("calendar")}><CalendarDays className="size-4" />Calendar</Button><Button type="button" size="sm" variant={view === "grid" ? "secondary" : "ghost"} className={cn("h-8 gap-2", view === "grid" && "bg-white shadow-sm")} onClick={() => setView("grid")}><LayoutGrid className="size-4" />Grid</Button></div></div>
        {loading ? <div className="overflow-x-auto"><div className="min-w-[900px]"><div className="grid grid-cols-[80px_repeat(7,1fr)] border-b bg-gray-50"><div />{weekDays.map((date) => <div key={date.toISOString()} className="space-y-2 py-4"><Skeleton className="mx-auto h-3 w-10" /><Skeleton className="mx-auto size-6 rounded-full" /></div>)}</div>{times.slice(0, showFullDay ? times.length : 8).map((time) => <div key={time} className="grid grid-cols-[80px_repeat(7,1fr)] border-b"><div className="px-4 py-4 text-xs text-gray-400">{time}</div>{weekDays.map((date) => <div key={date.toISOString()} className="min-h-16 border-l p-2"><Skeleton className="h-full min-h-10 w-full opacity-40" /></div>)}</div>)}</div></div> : error ? <div role="alert" className="p-6 text-red-600">{error}</div> : view === "grid" ? <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">{weekDays.map((date) => { const dayAppointments = appointmentsForDay(date); return <section key={date.toISOString()} className={cn("min-h-56 rounded-xl border bg-gray-50/70 p-3", isSameDay(date, selectedDate) && "border-red-200 bg-red-50/30")}><button type="button" onClick={() => setSelectedDate(date)} className="mb-3 flex w-full items-center justify-between border-b pb-2 text-left"><span className="text-sm font-semibold text-gray-700">{format(date, "EEE, MMM d")}</span><span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", isToday(date) ? "bg-red-600 text-white" : "bg-gray-200 text-gray-600")}>{dayAppointments.length}</span></button><div className="space-y-2">{dayAppointments.length ? dayAppointments.map((appointment) => { const style = treatmentStyles[getTreatmentStyle(appointment.treatment)]; return <button key={appointment.id} type="button" onClick={() => setSelectedSlot({ appointments: [appointment], date, time: format(new Date(appointment.appointmentDate), "hh:mm a") })} className={cn("w-full rounded-lg border-l-4 p-3 text-left shadow-sm transition hover:shadow", style.bg, style.border)}><p className={cn("text-xs font-semibold", style.text)}>{format(new Date(appointment.appointmentDate), "h:mm a")}</p><p className={cn("mt-1 truncate text-sm font-medium capitalize", style.text)}>{appointment.treatment || "Dental appointment"}</p><p className={cn("mt-1 truncate text-xs capitalize", style.sub)}>{appointment.dentist?.name ? `Dr. ${appointment.dentist.name}` : (appointment.status === "cancelled" ? "" : "Your appointment is pending confirmation")}</p></button> }) : <p className="py-3 text-center text-xs text-gray-400">No appointments</p>}</div></section>})}</div> : <div className="overflow-x-auto"><div className="min-w-[900px]">
          <div className="grid grid-cols-[80px_repeat(7,1fr)] border-b bg-gray-50"><div />{weekDays.map((date) => <div key={date.toISOString()} className="py-4 text-center"><p className="text-xs font-semibold tracking-wide text-gray-400">{format(date, "EEE").toUpperCase()}</p><p className={cn("text-lg font-bold", isToday(date) ? "text-red-600" : "text-gray-900")}>{format(date, "d")}</p></div>)}</div>
          {times.slice(0, showFullDay ? times.length : 8).map((time, timeIndex) => <div key={time} className="grid grid-cols-[80px_repeat(7,1fr)] border-b last:border-b-0"><div className="px-4 py-4 text-xs font-medium text-gray-400">{time}</div>{weekDays.map((date) => {
            const slotAppointments = appointmentsForSlot(date, timeIndex)
            const firstAppointment = slotAppointments[0]
            const style = firstAppointment ? treatmentStyles[getTreatmentStyle(firstAppointment.treatment)] : null
            const treatments = [...new Set(slotAppointments.map((appointment) => appointment.treatment || "Dental appointment"))]
            return <div key={date.toISOString()} className={cn("min-h-16 border-l p-1.5", isSameDay(date, selectedDate) && "bg-red-50/30")}>{firstAppointment && style ? <button type="button" onClick={() => setSelectedSlot({ appointments: slotAppointments, date, time })} className={cn("h-full w-full rounded-md border-l-4 px-2.5 py-1.5 text-left transition-all hover:brightness-95", style.bg, style.border)}><p className={cn("text-xs font-semibold", style.text)}>{slotAppointments.length === 1 ? "Appointment" : `${slotAppointments.length} Appointments`}</p><p className={cn("mt-0.5 truncate text-[11px] capitalize", style.sub)} title={treatments.join(", ")}>{treatments.length > 1 ? `${treatments[0]} + ${treatments.length - 1} more` : treatments[0]}</p></button> : null}</div>
          })}</div>)}
          <div className="flex justify-center border-t bg-gray-50 p-3"><Button type="button" variant="outline" onClick={() => setShowFullDay((expanded) => !expanded)}>{showFullDay ? "Show Less" : "Show Full Day"}</Button></div>
        </div></div>}
      </Card>
    </main>
    {selectedSlot ? <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation" onClick={() => setSelectedSlot(null)}><div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl" role="dialog" aria-modal="true" aria-labelledby="appointment-list-title" onClick={(event) => event.stopPropagation()}><div className="flex items-start justify-between gap-4"><div><h2 id="appointment-list-title" className="text-lg font-bold text-gray-900">Appointments at {selectedSlot.time}</h2><p className="mt-1 text-sm text-muted-foreground">{format(selectedSlot.date, "EEEE, MMMM d, yyyy")} Â· {selectedSlot.appointments.length} {selectedSlot.appointments.length === 1 ? "visit" : "visits"}</p></div><Button variant="ghost" size="sm" onClick={() => setSelectedSlot(null)}>Close</Button></div><div className="mt-5 flex flex-col gap-3">{selectedSlot.appointments.map((appointment) => { const style = treatmentStyles[getTreatmentStyle(appointment.treatment)]; return <article key={appointment.id} className={cn("rounded-lg border-l-4 border p-4", style.bg, style.border)}><div className="flex items-center justify-between gap-3"><p className="font-semibold text-gray-900">{appointment.treatment || "Dental appointment"}</p><Badge className={statusClass[appointment.status] ?? "bg-gray-100 text-gray-700"}>{formatStatus(appointment.status)}</Badge></div><p className="mt-1 text-sm text-muted-foreground">{appointment.dentist?.name ? `Dr. ${appointment.dentist.name}` : (appointment.status === "cancelled" ? "" : "Your appointment is pending confirmation")}</p><p className="mt-1 text-xs text-muted-foreground">{format(new Date(appointment.appointmentDate), "hh:mm a")}</p><div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 border-t border-gray-200/70 pt-3 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" />{appointment.branch}</span>{appointment.method ? <span className="inline-flex items-center gap-1.5">{appointment.method.toLowerCase().includes("video") ? <Video className="size-3.5" /> : <CalendarDays className="size-3.5" />}{appointment.method}</span> : null}</div></article> })}</div>{selectedSlot.appointments.length === 1 && selectedSlot.appointments[0].status !== "cancelled" && selectedSlot.appointments[0].status !== "completed" && selectedSlot.appointments[0].status !== "confirmed" && new Date(selectedSlot.appointments[0].appointmentDate) > new Date() ? <div className="mt-4 flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => openBooking(selectedSlot.appointments[0])}>Change appointment</Button><Button type="button" variant="destructive" onClick={() => setCancelTarget(selectedSlot.appointments[0])}>Cancel</Button></div> : null}</div></div> : null}
    {booking !== false ? <Dialog open onOpenChange={(open) => !open && !saving && setBooking(false)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{booking ? "Change appointment" : "Book an appointment"}</DialogTitle>
          <DialogDescription>Choose your appointment details. The clinic team will assign a dentist after reviewing your request.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={saveBooking}>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5 text-sm font-medium">Date
              <Popover>
                <PopoverTrigger asChild><Button type="button" variant="outline" className="w-full justify-start text-left font-normal"><CalendarDays className="mr-2 size-4" />{bookingDate ? format(new Date(`${bookingDate}T12:00:00`), "PPP") : "Choose a date"}</Button></PopoverTrigger>
                <PopoverContent align="start" className="w-auto p-0"><Calendar mode="single" selected={bookingDate ? new Date(`${bookingDate}T12:00:00`) : undefined} onSelect={(date) => date && setBookingDate(format(date, "yyyy-MM-dd"))} disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0)) || appointments.some((item) => (!booking || item.id !== booking.id) && !["cancelled", "completed", "no_show"].includes(item.status) && manilaDateKey(new Date(item.appointmentDate)) === manilaDateKey(date))} /></PopoverContent>
              </Popover>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Time
              <Select required value={bookingTime} onValueChange={setBookingTime}><SelectTrigger className="w-full"><SelectValue placeholder="Choose a time" /></SelectTrigger><SelectContent>{times.map((time) => { const [clock] = time.split(" "); const [hour, minute] = clock.split(":"); const value = `${String((Number(hour) % 12) + (time.includes("PM") ? 12 : 0)).padStart(2, "0")}:${minute}`; return <SelectItem key={time} value={value}>{time}</SelectItem> })}</SelectContent></Select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5 text-sm font-medium">Branch
              <Select value={bookingBranch} onValueChange={setBookingBranch}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="sm">SM</SelectItem><SelectItem value="gateway">Gateway</SelectItem></SelectContent></Select>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">Appointment type
              <Select value={bookingTreatment} onValueChange={setBookingTreatment}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{["Consultation", "Panoramic X-ray", "Checkup / Clean", "Dental concern"].map((value) => { const fee = getAppointmentFee(value); return <SelectItem key={value} value={value}>{fee === null ? value : `${value} — ${feeFormatter.format(fee)}`}</SelectItem> })}</SelectContent></Select>
            </label>
          </div>
          {bookingFee !== null ? <div aria-live="polite" className="flex items-center justify-between rounded-lg border bg-gray-50 px-3 py-2 text-sm"><span className="text-gray-600">Service fee</span><span className="font-semibold tabular-nums text-gray-900">{feeFormatter.format(bookingFee)}</span></div> : null}
          <label className="grid gap-1.5 text-sm font-medium">Visit method
            <Select value={bookingMethod} onValueChange={setBookingMethod}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="in-person">In person</SelectItem><SelectItem value="video">Video consultation</SelectItem></SelectContent></Select>
          </label>
          {!booking ? <section className="max-h-64 space-y-3 overflow-y-auto rounded-lg border p-3" aria-label="Symptom information">
            <div><h3 className="text-sm font-semibold">Tell us about your symptoms</h3><p className="text-xs text-muted-foreground">This helps clinic staff review urgency. It is not a diagnosis.</p></div>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1.5 text-xs font-medium">Pain level (0–10)<Select value={String(symptoms.painLevel)} onValueChange={(value) => setSymptoms({ ...symptoms, painLevel: Number(value) })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{Array.from({ length: 11 }, (_, i) => <SelectItem key={i} value={String(i)}>{i}</SelectItem>)}</SelectContent></Select></label>
              <label className="grid gap-1.5 text-xs font-medium">Pain duration<Select value={symptoms.painDuration} onValueChange={(value) => setSymptoms({ ...symptoms, painDuration: value })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{["not applicable", "today", "1-2 days", "3-7 days", "more than a week"].map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select></label>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">{([["swelling", "Face or gum swelling"], ["fever", "Fever"], ["bleeding", "Ongoing bleeding"], ["injury", "Recent mouth or tooth injury"], ["brokenTooth", "Broken or chipped tooth"], ["breathingOrSwallowingDifficulty", "Difficulty breathing or swallowing"]] as const).map(([key, label]) => <label key={key} className="flex items-start gap-2"><Checkbox checked={symptoms[key]} onCheckedChange={(checked) => setSymptoms({ ...symptoms, [key]: checked === true })} /><span>{label}</span></label>)}</div>
            <label className="grid gap-1.5 text-xs font-medium">Anything else you want the clinic to know<Textarea maxLength={1000} rows={2} className="text-sm font-normal" value={symptoms.description} onChange={(e) => setSymptoms({ ...symptoms, description: e.target.value })} /></label>
            {(symptoms.breathingOrSwallowingDifficulty || (symptoms.swelling && symptoms.fever) || (symptoms.injury && symptoms.bleeding)) && <p className="rounded bg-red-50 p-2 text-xs font-medium text-red-800">These symptoms may need immediate attention. Contact the clinic urgently or seek emergency care; do not wait for an appointment response.</p>}
          </section> : null}
          {bookingError ? <p role="alert" className="text-sm text-red-600">{bookingError}</p> : null}
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={() => setBooking(false)}>Close</Button><Button type="submit" disabled={saving} className="bg-red-600 text-white hover:bg-red-700">{saving ? "Saving…" : booking ? "Save changes" : "Request appointment"}</Button></div>
        </form>
      </DialogContent>
    </Dialog> : null}
    <Dialog open={cancelTarget !== null} onOpenChange={(open) => !open && setCancelTarget(null)}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Cancel this appointment?</DialogTitle>
          <DialogDescription>This appointment will be marked as cancelled. You can request another time afterward.</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setCancelTarget(null)}>Keep appointment</Button><Button type="button" variant="destructive" onClick={() => void cancelBooking()}>Cancel appointment</Button></div>
      </DialogContent>
    </Dialog>
  </div>
}
