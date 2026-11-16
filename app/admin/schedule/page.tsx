"use client"
import { AppSidebar } from "@/components/app-sidebar"
import { NavUser } from "@/components/nav-user"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { useEffect, useMemo, useState, type FormEvent } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Calendar } from "@/components/ui/calendar"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { CalendarDays, ChevronLeft, ChevronRight, LayoutGrid, Plus } from "lucide-react"
import { cn, formatStatus } from "@/lib/utils"
import { toast } from "sonner"
import {
  addDays,
  addWeeks,
  format,
  getHours,
  isSameDay,
  isToday,
  startOfWeek,
} from "date-fns"
import { UseAdminStore } from "@/app/state/use-admin-store"
import { getAdminBranch } from "@/app/lib/admin-branch"
import { ScheduleNotificationBell } from "@/components/schedule-notifications"

const treatmentTypes = [
  { label: "Checkup / Clean", color: "bg-blue-500" },
  { label: "Surgery / Implant", color: "bg-primary" },
  { label: "Orthodontics", color: "bg-amber-400" },
  { label: "Consultation", color: "bg-emerald-500" },
]

const waitlist = [
  { name: "Esther Howard", detail: "Checkup â€¢ 30 min", placeholder: true },
  { name: "Cameron Williamson", detail: "Braces Adj. â€¢ 45 min" },
  { name: "Jane Cooper", detail: "Extraction â€¢ 90 min" },
]

const times = [
  "07:00 AM",
  "07:30 AM",
  "08:00 AM",
  "08:30 AM",
  "09:00 AM",
  "09:30 AM",
  "10:00 AM",
  "10:30 AM",
  "11:00 AM",
  "11:30 AM",
  "12:00 PM",
  "12:30 PM",
  "01:00 PM",
  "01:30 PM",
  "02:00 PM",
  "02:30 PM",
  "03:00 PM",
  "03:30 PM",
  "04:00 PM",
  "04:30 PM",
  "05:00 PM",
  "05:30 PM",
  "06:00 PM",
  "06:30 PM",
  "07:00 PM",
]

const treatmentStyles = {
  checkup: {
    bg: "bg-blue-50 dark:bg-blue-950/40",
    border: "border-l-blue-500",
    text: "text-blue-900 dark:text-blue-200",
    sub: "text-blue-500 dark:text-blue-300",
  },
  surgery: {
    bg: "bg-destructive/10",
    border: "border-l-red-500",
    text: "text-primary",
    sub: "text-primary",
  },
  ortho: {
    bg: "bg-amber-50 dark:bg-amber-950/40",
    border: "border-l-amber-400",
    text: "text-amber-900 dark:text-amber-200",
    sub: "text-amber-600 dark:text-amber-300",
  },
  consult: {
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
    border: "border-l-emerald-500",
    text: "text-emerald-900 dark:text-emerald-200",
    sub: "text-emerald-600 dark:text-emerald-300",
  },
} as const

type Appt = {
  id: string
  patient: string
  treatment: string
  type: keyof typeof treatmentStyles
  status: string
  scheduledTime: string
  priority: string
  symptoms: { painLevel: number; painDuration: string; swelling: boolean; fever: boolean; bleeding: boolean; injury: boolean; brokenTooth: boolean; breathingOrSwallowingDifficulty: boolean; description: string } | null
}

type SelectedSlot = {
  date: Date
  time: string
  appointments: Appt[]
}

type PatientOption = {
  id: string
  name: string
  email: string | null
}

type DentistOption = {
  id: string
  name: string
}

const CURRENT_YEAR = new Date().getFullYear()

export default function SchedulePage() {
  const { handleGetAllAppointments, appointment, isFetching } = UseAdminStore()
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date())
  const [month, setMonth] = useState<Date>(() => new Date())
  const [selectedSlot, setSelectedSlot] = useState<SelectedSlot | null>(null)
  const [showFullDay, setShowFullDay] = useState(false)
  const [view, setView] = useState<"calendar" | "grid">("calendar")
  const [bookingDialogOpen, setBookingDialogOpen] = useState(false)
  const [patientOptions, setPatientOptions] = useState<PatientOption[]>([])
  const [dentistOptions, setDentistOptions] = useState<DentistOption[]>([])
  const [isLoadingOptions, setIsLoadingOptions] = useState(false)
  const [isSavingAppointment, setIsSavingAppointment] = useState(false)
  const [clinicPatientId, setClinicPatientId] = useState("")
  const [doctorId, setDoctorId] = useState("")
  const [treatment, setTreatment] = useState("")
  const [method, setMethod] = useState("in-person")
  const [priority, setPriority] = useState("routine")
  const [appointmentDateTime, setAppointmentDateTime] = useState("")

  // Week always starts Monday, computed live from whatever date is selected.
  const weekStart = useMemo(() => startOfWeek(selectedDate, { weekStartsOn: 1 }), [selectedDate])
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  )
  const weekEnd = weekDays[6]

  useEffect(() => {
    const branch = getAdminBranch()

    const start = new Date(weekStart)
    start.setHours(0, 0, 0, 0)
    const end = new Date(weekEnd)
    end.setDate(end.getDate() + 1)
    end.setHours(0, 0, 0, 0)

    void handleGetAllAppointments(branch, start.toISOString(), end.toISOString())
  }, [handleGetAllAppointments, weekStart, weekEnd])

  const openBookingDialog = async () => {
    setBookingDialogOpen(true)
    setClinicPatientId("")
    setDoctorId("")
    setTreatment("")
    setMethod("in-person")
    setPriority("routine")
    setPatientOptions([])
    setDentistOptions([])
    const appointmentDate = new Date(selectedDate)
    appointmentDate.setHours(9, 0, 0, 0)
    setAppointmentDateTime(format(appointmentDate, "yyyy-MM-dd'T'HH:mm"))
    setIsLoadingOptions(true)

    try {
      const [patientsResponse, dentistsResponse] = await Promise.all([
        fetch("/api/admin/patient?limit=1000"),
        fetch("/api/admin/user?role=dentist"),
      ])
      const [patientsResult, dentistsResult] = await Promise.all([
        patientsResponse.json(),
        dentistsResponse.json(),
      ])
      if (!patientsResponse.ok || !Array.isArray(patientsResult.data)) {
        throw new Error(patientsResult.error || "Unable to load patients.")
      }
      if (!dentistsResponse.ok || !Array.isArray(dentistsResult.data)) {
        throw new Error(dentistsResult.error || "Unable to load dentists.")
      }
      setPatientOptions(patientsResult.data)
      setDentistOptions(dentistsResult.data)
    } catch (error) {
      console.error("Unable to load appointment options", error)
      toast.error(error instanceof Error ? error.message : "Unable to load appointment options.")
    } finally {
      setIsLoadingOptions(false)
    }
  }

  const handleCreateAppointment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const branch = getAdminBranch()
    setIsSavingAppointment(true)

    try {
      const response = await fetch("/api/admin/appointment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinic_patient_id: clinicPatientId,
          doctor: doctorId,
          branch,
          treatment,
          method,
          priority,
          appointment_date: new Date(appointmentDateTime).toISOString(),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Unable to schedule appointment.")

      toast.success("Appointment scheduled.")
      setBookingDialogOpen(false)
      const start = new Date(weekStart)
      start.setHours(0, 0, 0, 0)
      const end = new Date(weekEnd)
      end.setDate(end.getDate() + 1)
      end.setHours(0, 0, 0, 0)
      await handleGetAllAppointments(branch, start.toISOString(), end.toISOString())
    } catch (error) {
      console.error("Unable to schedule appointment", error)
      toast.error(error instanceof Error ? error.message : "Unable to schedule appointment.")
    } finally {
      setIsSavingAppointment(false)
    }
  }

  const appointmentsForSlot = (date: Date, timeIndex: number): Appt[] => {
    const slotHour = 8 + Math.floor(timeIndex / 2)
    const slotMinute = (timeIndex % 2) * 30

    return appointment.filter((item) => {
      if (!item.appointment_date) return false
      const visit = new Date(item.appointment_date)
      const visitMinutes = getHours(visit) * 60 + visit.getMinutes()
      const slotStart = slotHour * 60 + slotMinute
      return isSameDay(visit, date) && visitMinutes >= slotStart && visitMinutes < slotStart + 30
    }).map((matchingAppointment) => {
      const treatment = matchingAppointment.treatment?.toLowerCase() ?? ""
      const type = treatment.includes("surg") || treatment.includes("implant")
        ? "surgery"
        : treatment.includes("ortho") || treatment.includes("brac")
          ? "ortho"
          : treatment.includes("consult")
            ? "consult"
            : "checkup"

      return {
        id: matchingAppointment.id,
        patient: matchingAppointment.patient.name,
        treatment: matchingAppointment.treatment ?? "Appointment",
        type,
        status: matchingAppointment.status,
        scheduledTime: format(new Date(matchingAppointment.appointment_date), "hh:mm a"),
        priority: matchingAppointment.priority || "routine",
        symptoms: matchingAppointment.symptoms ?? null,
      }
    })
  }

  const appointmentsForDay = (date: Date): Appt[] => appointment.filter((item) => item.appointment_date && isSameDay(new Date(item.appointment_date), date)).map((item) => {
    const treatment = item.treatment?.toLowerCase() ?? ""
    const type: Appt["type"] = treatment.includes("surg") || treatment.includes("implant") ? "surgery" : treatment.includes("ortho") || treatment.includes("brac") ? "ortho" : treatment.includes("consult") ? "consult" : "checkup"
    return { id: item.id, patient: item.patient.name, treatment: item.treatment ?? "Appointment", type, status: item.status, scheduledTime: format(new Date(item.appointment_date!), "hh:mm a"), priority: item.priority || "routine", symptoms: item.symptoms ?? null }
  }).sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime))

  const goToToday = () => {
    const today = new Date()
    setSelectedDate(today)
    setMonth(today)
  }

  const shiftWeek = (dir: 1 | -1) => {
    const next = addWeeks(selectedDate, dir)
    setSelectedDate(next)
    setMonth(next)
  }

  const handleCalendarSelect = (date: Date | undefined) => {
    if (!date) return
    setSelectedDate(date)
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="bg-muted">
        <header className="sticky top-0 z-20 bg-card border-b flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 justify-between">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
          </div>
          <div className="flex items-center justify-end gap-3 px-4">
            <ScheduleNotificationBell />
            <NavUser />
          </div>
        </header>

        <div className="flex flex-col items-stretch gap-3 p-3 z-1 sm:gap-6 sm:p-6 lg:flex-row lg:items-start">
          <div className="flex w-full shrink-0 flex-col gap-3 z-1 sm:gap-6 lg:w-95">
            <Card className="rounded-xl border border-border bg-card p-3 shadow-sm dark:bg-black sm:p-4">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={handleCalendarSelect}
                month={month}
                onMonthChange={setMonth}
                showOutsideDays
                captionLayout="dropdown"
                startMonth={new Date(CURRENT_YEAR, 0)}
                endMonth={new Date(CURRENT_YEAR + 5, 11)}
                className="w-full"
              />
            </Card>

            <Card className="p-6 border-none shadow-none z-1">
              <h3 className="font-bold text-sm tracking-wide text-muted-foreground mb-4">
                TREATMENT TYPES
              </h3>
              <div className="flex flex-col gap-3">
                {treatmentTypes.map((t) => (
                  <div key={t.label} className="flex items-center gap-2.5 text-sm text-foreground">
                    <span className={cn("size-2.5 rounded-full shrink-0", t.color)} />
                    {t.label}
                  </div>
                ))}
              </div>
            </Card>
          </div>

        
          <Card className="flex-1 min-w-0 overflow-hidden border-none shadow-none p-0 gap-0 z-1">
            <div className="flex items-center justify-between gap-4 px-6 py-5 border-b flex-wrap">
              <div className="flex items-center gap-4 flex-wrap">
              <Button
                onClick={goToToday}
                className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
              >
                Today
              </Button>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 text-muted-foreground"
                  onClick={() => shiftWeek(-1)}
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 text-muted-foreground"
                  onClick={() => shiftWeek(1)}
                >
                  <ChevronRight className="size-4" />
                </Button>
              </div>
              <span className="font-semibold text-foreground">
                {format(weekStart, "MMM d")} - {format(weekEnd, "MMM d, yyyy")}
              </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" onClick={() => void openBookingDialog()}>
                  <Plus className="size-4" />
                  Schedule Appointment
                </Button>
                <div className="flex rounded-lg bg-muted p-1">
                <Button type="button" size="sm" variant={view === "calendar" ? "secondary" : "ghost"} className={cn("h-8 gap-2", view === "calendar" && "bg-card shadow-sm")} onClick={() => setView("calendar")}><CalendarDays className="size-4" />Calendar</Button>
                <Button type="button" size="sm" variant={view === "grid" ? "secondary" : "ghost"} className={cn("h-8 gap-2", view === "grid" && "bg-card shadow-sm")} onClick={() => setView("grid")}><LayoutGrid className="size-4" />Grid</Button>
                </div>
              </div>
            </div>

            {view === "grid" ? (
              <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
                {weekDays.map((date) => {
                  const dayAppointments = appointmentsForDay(date)
                  return <section key={date.toISOString()} className={cn("min-h-56 rounded-xl border bg-muted/50 p-3", isSameDay(date, selectedDate) && "border-primary/20 bg-primary/5")}>
                    <button type="button" onClick={() => setSelectedDate(date)} className="mb-3 flex w-full items-center justify-between border-b pb-2 text-left"><span className="text-sm font-semibold text-foreground">{format(date, "EEE, MMM d")}</span><span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", isToday(date) ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{dayAppointments.length}</span></button>
                    <div className="space-y-2">{isFetching ? <Skeleton className="h-16 w-full" /> : dayAppointments.length ? dayAppointments.map((appt) => <button key={appt.id} type="button" onClick={() => setSelectedSlot({ date, time: appt.scheduledTime, appointments: [appt] })} className={cn("w-full rounded-lg border-l-4 p-3 text-left shadow-sm transition hover:shadow", treatmentStyles[appt.type].bg, treatmentStyles[appt.type].border)}><p className={cn("text-xs font-semibold", treatmentStyles[appt.type].text)}>{appt.scheduledTime}</p><p className={cn("mt-1 truncate text-sm font-medium capitalize", treatmentStyles[appt.type].text)}>{appt.patient}</p><p className={cn("mt-1 truncate text-xs capitalize", treatmentStyles[appt.type].sub)}>{appt.treatment}</p></button>) : <p className="py-3 text-center text-xs text-muted-foreground">No appointments</p>}</div>
                  </section>
                })}
              </div>
            ) : <div className="overflow-x-auto">
              <div className="min-w-225">
                <div className="grid grid-cols-[80px_repeat(7,1fr)] border-b bg-muted/50">
                  <div />
                  {weekDays.map((date) => (
                    <div key={date.toISOString()} className="text-center py-4">
                      <p className="text-xs font-semibold text-muted-foreground tracking-wide">
                        {format(date, "EEE").toUpperCase()}
                      </p>
                      <p
                        className={cn(
                          "text-lg font-bold",
                          isToday(date) ? "text-primary" : "text-foreground"
                        )}
                      >
                        {format(date, "d")}
                      </p>
                    </div>
                  ))}
                </div>

                {times.slice(0, showFullDay ? times.length : 8).map((time, timeIndex) => (
                  <div
                    key={time}
                    className="grid grid-cols-[80px_repeat(7,1fr)] border-b last:border-b-0"
                  >
                    <div className="text-xs font-medium text-muted-foreground px-4 py-4">
                      {time}
                    </div>
                    {weekDays.map((date) => {
                      const dateKey = format(date, "yyyy-MM-dd")
                      const appointments = appointmentsForSlot(date, timeIndex)
                      const firstAppointment = appointments[0]
                      const style = firstAppointment ? treatmentStyles[firstAppointment.type] : null
                      const treatments = [...new Set(appointments.map((appt) => appt.treatment))]
                      const treatmentSummary = treatments.length > 1
                        ? `${treatments[0]} + ${treatments.length - 1} more`
                        : treatments[0]

                      return (
                        <div
                          key={dateKey}
                          className={cn(
                            "border-l p-1.5 min-h-16",
                            isSameDay(date, selectedDate) && "bg-primary/5"
                          )}
                        >
                          {isFetching ? <Skeleton className="min-h-10 w-full opacity-50" /> : firstAppointment && style && (
                            <button
                              type="button"
                              onClick={() => setSelectedSlot({ date, time, appointments })}
                              className={cn(
                                "w-full h-full text-left rounded-md border-l-4 px-2.5 py-1.5 hover:brightness-95 transition-all",
                                style.bg,
                                style.border
                              )}
                            >
                              <p className={cn("text-xs font-semibold", style.text)}>
                                {appointments.length} {appointments.length === 1 ? "Appointment" : "Appointments"}
                              </p>
                              {treatmentSummary && (
                                <p className={cn("mt-0.5 truncate text-[11px] capitalize", style.sub)} title={treatments.join(", ")}>
                                  {treatmentSummary}
                                </p>
                              )}
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ))}
                <div className="flex justify-center border-t bg-muted/50 p-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowFullDay((isExpanded) => !isExpanded)}
                  >
                    {showFullDay ? "Show Less" : "Show Full Day"}
                  </Button>
                </div>
              </div>
            </div>}
          </Card>
        </div>

        <Dialog open={bookingDialogOpen} onOpenChange={setBookingDialogOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
            <form onSubmit={handleCreateAppointment} className="space-y-5">
              <DialogHeader>
                <DialogTitle>Schedule Appointment</DialogTitle>
                <DialogDescription>
                  Book a visit for a standalone clinic patient record.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="schedule-patient">Patient</Label>
                  <Select value={clinicPatientId} onValueChange={setClinicPatientId} required>
                    <SelectTrigger id="schedule-patient">
                      <SelectValue placeholder={isLoadingOptions ? "Loading patients..." : "Select patient"} />
                    </SelectTrigger>
                    <SelectContent>
                      {patientOptions.map((patient) => (
                        <SelectItem key={patient.id} value={patient.id}>
                          {patient.name}
                        </SelectItem>
                      ))}
                      {!isLoadingOptions && patientOptions.length === 0 && (
                        <SelectItem value="no-patients" disabled>
                          Add a patient record first
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="schedule-dentist">Dentist</Label>
                  <Select value={doctorId} onValueChange={setDoctorId} required>
                    <SelectTrigger id="schedule-dentist">
                      <SelectValue placeholder={isLoadingOptions ? "Loading dentists..." : "Select dentist"} />
                    </SelectTrigger>
                    <SelectContent>
                      {dentistOptions.map((dentist) => (
                        <SelectItem key={dentist.id} value={dentist.id}>
                          {dentist.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="schedule-treatment">Treatment</Label>
                  <Input
                    id="schedule-treatment"
                    value={treatment}
                    onChange={(event) => setTreatment(event.target.value)}
                    required
                    maxLength={120}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="schedule-date">Date and time</Label>
                    <Input
                      id="schedule-date"
                      type="datetime-local"
                      value={appointmentDateTime}
                      onChange={(event) => setAppointmentDateTime(event.target.value)}
                      min={format(new Date(), "yyyy-MM-dd'T'HH:mm")}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="schedule-method">Method</Label>
                    <Select value={method} onValueChange={setMethod}>
                      <SelectTrigger id="schedule-method">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="in-person">In person</SelectItem>
                        <SelectItem value="online">Online</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="schedule-priority">Priority</Label>
                  <Select value={priority} onValueChange={setPriority}>
                    <SelectTrigger id="schedule-priority">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="routine">Routine</SelectItem>
                      <SelectItem value="moderate">Moderate</SelectItem>
                      <SelectItem value="urgent">Urgent</SelectItem>
                      <SelectItem value="critical">Critical</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setBookingDialogOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingAppointment || isLoadingOptions || patientOptions.length === 0 || dentistOptions.length === 0}
                >
                  {isSavingAppointment ? "Scheduling..." : "Schedule"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        <Dialog open={selectedSlot !== null} onOpenChange={(open) => !open && setSelectedSlot(null)}>
          <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
            {selectedSlot && <>
              <DialogHeader>
                <DialogTitle>Appointments at {selectedSlot.time}</DialogTitle>
                <DialogDescription>
                  {format(selectedSlot.date, "EEEE, MMMM d, yyyy")} · {selectedSlot.appointments.length} {selectedSlot.appointments.length === 1 ? "patient" : "patients"}
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-3">
                {selectedSlot.appointments.map((appt) => (
                  <div
                    key={appt.id}
                    className={cn(
                      "rounded-lg border-l-4 border p-4",
                      treatmentStyles[appt.type].bg,
                      treatmentStyles[appt.type].border
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-semibold text-foreground capitalize">{appt.patient}</p>
                      <Badge variant="secondary">{formatStatus(appt.status)}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground capitalize">{appt.treatment}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{appt.scheduledTime}</p>
                    <p className="mt-2 text-xs font-semibold capitalize">Priority: {appt.priority} <span className="font-normal text-muted-foreground">(review suggested)</span></p>
                    {appt.symptoms ? <div className="mt-2 rounded bg-card/70 p-2 text-xs text-foreground"><p>Pain: {appt.symptoms.painLevel}/10 · {appt.symptoms.painDuration}</p><p className="mt-1">{[appt.symptoms.swelling && "swelling", appt.symptoms.fever && "fever", appt.symptoms.bleeding && "bleeding", appt.symptoms.injury && "injury", appt.symptoms.brokenTooth && "broken tooth", appt.symptoms.breathingOrSwallowingDifficulty && "breathing/swallowing difficulty"].filter(Boolean).join(", ") || "No listed warning symptoms"}</p>{appt.symptoms.description ? <p className="mt-1">{appt.symptoms.description}</p> : null}</div> : null}
                  </div>
                ))}
              </div>
            </>}
          </DialogContent>
        </Dialog>
      </SidebarInset>
    </SidebarProvider>
  )
}
