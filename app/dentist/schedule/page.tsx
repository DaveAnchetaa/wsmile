"use client"

import { useEffect, useMemo, useState } from "react"
import { addDays, addWeeks, format, getHours, getMinutes, isSameDay, isToday, startOfWeek } from "date-fns"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { CalendarDays, ChevronLeft, ChevronRight, LayoutGrid } from "lucide-react"
import { AppNavbar } from "@/components/nav-menu"
import { UseDentistStore, type DentistAppointment } from "@/app/state/use-dentist-store"
import { cn, formatStatus } from "@/lib/utils"

const treatmentTypes = [
  { label: "Checkup / Clean", color: "bg-blue-500" },
  { label: "Surgery / Implant", color: "bg-red-500" },
  { label: "Orthodontics", color: "bg-amber-400" },
  { label: "Consultation", color: "bg-emerald-500" },
]

const times = ["07:00 AM", "07:30 AM", "08:00 AM", "08:30 AM", "09:00 AM", "09:30 AM", "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM", "12:00 PM", "12:30 PM", "01:00 PM", "01:30 PM", "02:00 PM", "02:30 PM", "03:00 PM", "03:30 PM", "04:00 PM", "04:30 PM", "05:00 PM", "05:30 PM", "06:00 PM", "06:30 PM", "07:00 PM"]

const treatmentStyles = {
  checkup: { bg: "bg-blue-50", border: "border-l-blue-500", text: "text-blue-900", sub: "text-blue-500" },
  surgery: { bg: "bg-red-50", border: "border-l-red-500", text: "text-red-900", sub: "text-red-500" },
  ortho: { bg: "bg-amber-50", border: "border-l-amber-400", text: "text-amber-900", sub: "text-amber-600" },
  consult: { bg: "bg-emerald-50", border: "border-l-emerald-500", text: "text-emerald-900", sub: "text-emerald-600" },
} as const

type AppointmentStyle = keyof typeof treatmentStyles
type SelectedSlot = { appointments: DentistAppointment[]; date: Date; time: string }

function getTreatmentStyle(treatment: string | null): AppointmentStyle {
  const value = treatment?.toLowerCase() ?? ""
  if (value.includes("surg") || value.includes("implant") || value.includes("extract")) return "surgery"
  if (value.includes("ortho") || value.includes("brac")) return "ortho"
  if (value.includes("consult")) return "consult"
  return "checkup"
}

export default function SchedulePage() {
  const [selectedDate, setSelectedDate] = useState(new Date())
  const [month, setMonth] = useState(new Date())
  const [selectedSlot, setSelectedSlot] = useState<SelectedSlot | null>(null)
  const [showFullDay, setShowFullDay] = useState(false)
  const [view, setView] = useState<"calendar" | "grid">("calendar")
  const { handleGetSchedule, isFetchingSchedule, schedule, scheduleError } = UseDentistStore()
  const weekStart = useMemo(() => startOfWeek(selectedDate, { weekStartsOn: 1 }), [selectedDate])
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)), [weekStart])
  const weekEnd = weekDays[6]

  useEffect(() => {
    void handleGetSchedule(weekStart.toISOString(), addDays(weekStart, 7).toISOString())
  }, [handleGetSchedule, weekStart])

  function appointmentsForSlot(date: Date, timeIndex: number) {
    const slotMinutes = 7 * 60 + timeIndex * 30
    return schedule.filter((appointment) => {
      const visit = new Date(appointment.appointmentDate)
      const visitMinutes = getHours(visit) * 60 + getMinutes(visit)
      return isSameDay(visit, date) && visitMinutes >= slotMinutes && visitMinutes < slotMinutes + 30
    })
  }
  function appointmentsForDay(date: Date) {
    return schedule.filter((appointment) => isSameDay(new Date(appointment.appointmentDate), date)).sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate))
  }

  function goToToday() { const today = new Date(); setSelectedDate(today); setMonth(today) }
  function shiftWeek(direction: 1 | -1) { const next = addWeeks(selectedDate, direction); setSelectedDate(next); setMonth(next) }

  return <div className="min-h-screen bg-gray-100">
    <AppNavbar />
    <div className="flex flex-col items-stretch gap-3 p-3 sm:gap-6 sm:p-6 lg:flex-row lg:items-start">
      <div className="flex w-full shrink-0 flex-col gap-3 sm:gap-6 lg:w-[300px]">
        <Card className="border-none p-4 shadow-none"><Calendar mode="single" selected={selectedDate} onSelect={(date) => date && setSelectedDate(date)} month={month} onMonthChange={setMonth} showOutsideDays className="w-full" /></Card>
        <Card className="border-none p-6 shadow-none"><h3 className="mb-4 text-sm font-bold tracking-wide text-gray-500">TREATMENT TYPES</h3><div className="flex flex-col gap-3">{treatmentTypes.map((treatment) => <div key={treatment.label} className="flex items-center gap-2.5 text-sm text-gray-700"><span className={cn("size-2.5 shrink-0 rounded-full", treatment.color)} />{treatment.label}</div>)}</div></Card>
      </div>

      <Card className="min-w-0 flex-1 overflow-hidden border-none p-0 shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b px-6 py-5"><div className="flex flex-wrap items-center gap-4"><Button onClick={goToToday} className="bg-red-600 font-semibold text-white hover:bg-red-700">Today</Button><div className="flex items-center gap-1"><Button variant="ghost" size="icon" aria-label="Previous week" className="size-8 text-gray-500" onClick={() => shiftWeek(-1)}><ChevronLeft className="size-4" /></Button><Button variant="ghost" size="icon" aria-label="Next week" className="size-8 text-gray-500" onClick={() => shiftWeek(1)}><ChevronRight className="size-4" /></Button></div><span className="font-semibold text-gray-900">{format(weekStart, "MMM d")} - {format(weekEnd, "MMM d, yyyy")}</span></div><div className="flex rounded-lg bg-gray-100 p-1"><Button type="button" size="sm" variant={view === "calendar" ? "secondary" : "ghost"} className={cn("h-8 gap-2", view === "calendar" && "bg-white shadow-sm")} onClick={() => setView("calendar")}><CalendarDays className="size-4" />Calendar</Button><Button type="button" size="sm" variant={view === "grid" ? "secondary" : "ghost"} className={cn("h-8 gap-2", view === "grid" && "bg-white shadow-sm")} onClick={() => setView("grid")}><LayoutGrid className="size-4" />Grid</Button></div></div>
        {isFetchingSchedule ? <div className="overflow-x-auto"><div className="min-w-[900px]"><div className="grid grid-cols-[80px_repeat(7,1fr)] border-b bg-gray-50"><div />{weekDays.map((date) => <div key={date.toISOString()} className="space-y-2 py-4"><Skeleton className="mx-auto h-3 w-10" /><Skeleton className="mx-auto size-6 rounded-full" /></div>)}</div>{times.slice(0, showFullDay ? times.length : 8).map((time) => <div key={time} className="grid grid-cols-[80px_repeat(7,1fr)] border-b"><div className="px-4 py-4 text-xs text-gray-400">{time}</div>{weekDays.map((date) => <div key={date.toISOString()} className="min-h-16 border-l p-2"><Skeleton className="h-full min-h-10 w-full opacity-40" /></div>)}</div>)}</div></div> : scheduleError ? <div className="p-6 text-red-600">{scheduleError}</div> : view === "grid" ? <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">{weekDays.map((date) => { const dayAppointments = appointmentsForDay(date); return <section key={date.toISOString()} className={cn("min-h-56 rounded-xl border bg-gray-50/70 p-3", isSameDay(date, selectedDate) && "border-red-200 bg-red-50/30")}><button type="button" onClick={() => setSelectedDate(date)} className="mb-3 flex w-full items-center justify-between border-b pb-2 text-left"><span className="text-sm font-semibold text-gray-700">{format(date, "EEE, MMM d")}</span><span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", isToday(date) ? "bg-red-600 text-white" : "bg-gray-200 text-gray-600")}>{dayAppointments.length}</span></button><div className="space-y-2">{dayAppointments.length ? dayAppointments.map((appointment) => { const style = treatmentStyles[getTreatmentStyle(appointment.treatment)]; return <button key={appointment.id} type="button" onClick={() => setSelectedSlot({ appointments: [appointment], date, time: format(new Date(appointment.appointmentDate), "hh:mm a") })} className={cn("w-full rounded-lg border-l-4 p-3 text-left shadow-sm transition hover:shadow capitalize", style.bg, style.border)}><p className={cn("text-xs font-semibold", style.text)}>{format(new Date(appointment.appointmentDate), "h:mm a")}</p><p className={cn("mt-1 truncate text-sm font-medium", style.text)}>{appointment.patient.name}</p><p className={cn("mt-1 truncate text-xs", style.sub)}>{appointment.treatment || "Appointment"}</p></button> }) : <p className="py-3 text-center text-xs text-gray-400">No appointments</p>}</div></section>})}</div> : <div className="overflow-x-auto"><div className="min-w-[900px]">
          <div className="grid grid-cols-[80px_repeat(7,1fr)] border-b bg-gray-50"><div />{weekDays.map((date) => <div key={date.toISOString()} className="py-4 text-center"><p className="text-xs font-semibold tracking-wide text-gray-400">{format(date, "EEE").toUpperCase()}</p><p className={cn("text-lg font-bold", isToday(date) ? "text-red-600" : "text-gray-900")}>{format(date, "d")}</p></div>)}</div>
          {times.slice(0, showFullDay ? times.length : 8).map((time, timeIndex) => <div key={time} className="grid grid-cols-[80px_repeat(7,1fr)] border-b last:border-b-0"><div className="px-4 py-4 text-xs font-medium text-gray-400">{time}</div>{weekDays.map((date) => {
            const appointments = appointmentsForSlot(date, timeIndex)
            const firstAppointment = appointments[0]
            const style = firstAppointment ? treatmentStyles[getTreatmentStyle(firstAppointment.treatment)] : null
            const treatments = [...new Set(appointments.map((appointment) => appointment.treatment || "Appointment"))]
            return <div key={date.toISOString()} className={cn("min-h-16 border-l p-1.5", isSameDay(date, selectedDate) && "bg-red-50/30")}>{firstAppointment && style ? <button type="button" onClick={() => setSelectedSlot({ appointments, date, time })} className={cn("h-full w-full rounded-md border-l-4 px-2.5 py-1.5 text-left transition-all hover:brightness-95", style.bg, style.border)}><p className={cn("text-xs font-semibold", style.text)}>{appointments.length} {appointments.length === 1 ? "Appointment" : "Appointments"}</p><p className={cn("mt-0.5 truncate text-[11px] capitalize", style.sub)} title={treatments.join(", ")}>{treatments.length > 1 ? `${treatments[0]} + ${treatments.length - 1} more` : treatments[0]}</p></button> : null}</div>
          })}</div>)}
          <div className="flex justify-center border-t bg-gray-50 p-3"><Button type="button" variant="outline" onClick={() => setShowFullDay((expanded) => !expanded)}>{showFullDay ? "Show Less" : "Show Full Day"}</Button></div>
        </div></div>}
      </Card>
    </div>
    <Dialog open={selectedSlot !== null} onOpenChange={(open) => !open && setSelectedSlot(null)}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        {selectedSlot && <>
          <DialogHeader>
            <DialogTitle>Appointments at {selectedSlot.time}</DialogTitle>
            <DialogDescription>{format(selectedSlot.date, "EEEE, MMMM d, yyyy")} · {selectedSlot.appointments.length} {selectedSlot.appointments.length === 1 ? "patient" : "patients"}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">{selectedSlot.appointments.map((appointment) => { const style = treatmentStyles[getTreatmentStyle(appointment.treatment)]; return <div key={appointment.id} className={cn("rounded-lg border-l-4 border p-4", style.bg, style.border)}><div className="flex items-center justify-between gap-3"><p className="font-semibold text-gray-900">{appointment.patient.name}</p><Badge variant="secondary" className="capitalize">{formatStatus(appointment.status)}</Badge></div><p className="mt-1 text-sm capitalize text-muted-foreground">{appointment.treatment || "Appointment"}</p><p className="mt-1 text-xs text-muted-foreground">{format(new Date(appointment.appointmentDate), "hh:mm a")}</p></div> })}</div>
        </>}
      </DialogContent>
    </Dialog>
  </div>
}
