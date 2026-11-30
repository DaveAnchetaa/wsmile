"use client"

import { useEffect, useMemo, useState, type FormEvent } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import { format, startOfDay } from "date-fns"
import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  Mail,
  MapPin,
  Phone,
  UserRound,
  Pencil,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import { AppSidebar } from "@/components/app-sidebar"
import { NavUser } from "@/components/nav-user"
import { PatientDentalChart } from "@/components/admin/patients/patient-dental-chart"
import { PatientMedicalRecords } from "@/components/admin/patients/patient-medical-records"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Card } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { ADMIN_BRANCHES, ADMIN_BRANCH_KEY, DEFAULT_ADMIN_BRANCH, getAdminBranch, type AdminBranch } from "@/app/lib/admin-branch"
import { formatStatus } from "@/lib/utils"

type PatientProfile = {
  id: string
  name: string
  email: string | null
  phone: string | null
  birthdate: string | null
  sex: string | null
  occupation: string | null
  civil_status: string | null
  branch: string
  photo_url: string | null
  created_at: string
}

type DentistOption = {
  id: string
  name: string
  image: string | null
}

type PatientAppointment = {
  id: string
  appointment_date: string | null
  treatment: string | null
  method: string | null
  status: string
  priority: string
  branch: string
  dentist: { id: string; name: string } | null
}

const treatments = ["Checkup / Clean", "Consultation", "Orthodontics", "Surgery / Implant"]
const appointmentStatusOptions = ["pending", "confirmed", "in_progress", "completed", "cancelled", "rescheduled", "no_show"]
const appointmentTimes = Array.from({ length: 25 }, (_, index) => {
  const minutes = 7 * 60 + index * 30
  const hours = Math.floor(minutes / 60)
  const minute = minutes % 60
  const hour12 = hours % 12 || 12
  return {
    value: `${String(hours).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    label: `${hour12}:${String(minute).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`,
  }
})

const statusClass: Record<string, string> = {
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  confirmed: "border-emerald-200 bg-emerald-50 text-emerald-800",
  in_progress: "border-blue-200 bg-blue-50 text-blue-800",
  completed: "border-slate-200 bg-slate-100 text-slate-700",
  cancelled: "border-rose-200 bg-rose-50 text-rose-800",
  rescheduled: "border-violet-200 bg-violet-50 text-violet-800",
  no_show: "border-slate-200 bg-slate-100 text-slate-700",
}

function branchLabel(value: string) {
  return ADMIN_BRANCHES.find((branch) => branch.value === value)?.label ?? value
}

function isAdminBranch(value: string): value is AdminBranch {
  return ADMIN_BRANCHES.some((branch) => branch.value === value)
}

function dateValue(value: string) {
  const [year, month, day] = value.split("-").map(Number)
  return year && month && day ? new Date(year, month - 1, day) : undefined
}

function getInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "D"
}

export default function StandalonePatientProfilePage() {
  const { id } = useParams<{ id: string }>()
  const [patient, setPatient] = useState<PatientProfile | null>(null)
  const [appointments, setAppointments] = useState<PatientAppointment[]>([])
  const [dentists, setDentists] = useState<DentistOption[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [isBooking, setIsBooking] = useState(false)
  const [updatingAppointmentId, setUpdatingAppointmentId] = useState<string | null>(null)
  const [appointmentToDelete, setAppointmentToDelete] = useState<PatientAppointment | null>(null)
  const [isDeletingAppointment, setIsDeletingAppointment] = useState(false)
  const [appointmentDate, setAppointmentDate] = useState("")
  const [appointmentTime, setAppointmentTime] = useState("09:00")
  const [appointmentDentist, setAppointmentDentist] = useState("")
  const [appointmentBranch, setAppointmentBranch] = useState<AdminBranch>(() => getAdminBranch())
  const [appointmentTreatment, setAppointmentTreatment] = useState(treatments[0])
  const [datePickerOpen, setDatePickerOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [editBirthdatePickerOpen, setEditBirthdatePickerOpen] = useState(false)
  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [editForm, setEditForm] = useState({ name: "", email: "", phone: "", birthdate: "", sex: "female", occupation: "", civil_status: "", branch: DEFAULT_ADMIN_BRANCH })

  useEffect(() => {
    let active = true

    async function loadProfile() {
      try {
        const profileResponse = await fetch(`/api/admin/patient/${encodeURIComponent(id)}`, { cache: "no-store" })
        const profileResult = await profileResponse.json()

        if (!profileResponse.ok || !profileResult.data) {
          throw new Error(profileResult.error || "Unable to load patient profile.")
        }
        if (!active) return
        setPatient(profileResult.data)
        setEditForm({
          name: profileResult.data.name ?? "", email: profileResult.data.email ?? "", phone: profileResult.data.phone ?? "",
          birthdate: profileResult.data.birthdate ?? "", sex: profileResult.data.sex ?? "female",
          occupation: profileResult.data.occupation ?? "", civil_status: profileResult.data.civil_status ?? "",
          branch: isAdminBranch(profileResult.data.branch) ? profileResult.data.branch : DEFAULT_ADMIN_BRANCH,
        })
        const scheduleResponse = await fetch(`/api/admin/patient/${encodeURIComponent(id)}/appointments`, { cache: "no-store" })
        const scheduleResult = await scheduleResponse.json()
        if (!scheduleResponse.ok) throw new Error(scheduleResult.error || "Unable to load patient appointments.")
        if (!active) return
        const realDentists = (scheduleResult.dentists ?? []).map((dentist: { id: string; name: string }) => ({ ...dentist, image: null }))
        setDentists(realDentists)
        setAppointments(scheduleResult.appointments ?? [])
        setAppointmentDentist(realDentists[0]?.id ?? "")
      } catch (error) {
        if (!active) return
        const message = error instanceof Error ? error.message : "Unable to load patient profile."
        setLoadError(message)
        toast.error(message)
      } finally {
        if (active) setIsLoading(false)
      }
    }

    void loadProfile()
    return () => {
      active = false
    }
  }, [id])

  useEffect(() => {
    const handleBranchStorage = (event: StorageEvent) => {
      if (event.key === ADMIN_BRANCH_KEY) setAppointmentBranch(getAdminBranch())
    }
    window.addEventListener("storage", handleBranchStorage)
    return () => window.removeEventListener("storage", handleBranchStorage)
  }, [])

  const upcomingAppointments = useMemo(() => {
    const now = new Date()
    return appointments.filter((appointment) => (
      appointment.appointment_date
      && new Date(appointment.appointment_date) >= now
      && !["cancelled", "completed", "no_show"].includes(appointment.status)
    ))
  }, [appointments])

  const handleBookAppointment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isBooking) return
    if (!appointmentDate || !appointmentDentist || !appointmentTreatment.trim()) {
      toast.error("Choose a date, dentist, and treatment.")
      return
    }

    const localDateTime = new Date(`${appointmentDate}T${appointmentTime}:00`)
    if (Number.isNaN(localDateTime.valueOf()) || localDateTime < new Date()) {
      toast.error("Choose a future appointment date and time.")
      return
    }

    setIsBooking(true)
    try {
      const response = await fetch(`/api/admin/patient/${encodeURIComponent(id)}/appointments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentDate: localDateTime.toISOString(), dentistId: appointmentDentist, treatment: appointmentTreatment, branch: appointmentBranch }),
      })
      const result = await response.json()
      if (!response.ok || !result.appointment) throw new Error(result.error || "Unable to schedule appointment.")
      setAppointments((current) => [result.appointment, ...current])
      setAppointmentDate("")
      toast.success("Appointment scheduled.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to schedule appointment.")
    } finally {
      setIsBooking(false)
    }
  }

  async function savePatientProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!patient || isSavingProfile) return
    if (!editForm.birthdate) {
      toast.error("Choose the patient's date of birth.")
      return
    }
    setIsSavingProfile(true)
    const formData = new FormData()
    Object.entries(editForm).forEach(([key, value]) => formData.set(key, value))
    if (photoFile) formData.set("photo", photoFile)
    try {
      const response = await fetch(`/api/admin/patient/${encodeURIComponent(patient.id)}`, { method: "PATCH", body: formData })
      const result = await response.json()
      if (!response.ok || !result.data) throw new Error(result.error || "Unable to update patient profile.")
      setPatient(result.data)
      setEditForm({ name: result.data.name, email: result.data.email ?? "", phone: result.data.phone ?? "", birthdate: result.data.birthdate ?? "", sex: result.data.sex ?? "female", occupation: result.data.occupation ?? "", civil_status: result.data.civil_status ?? "", branch: result.data.branch })
      setPhotoFile(null)
      setEditOpen(false)
      toast.success("Patient profile updated.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update patient profile.")
    } finally {
      setIsSavingProfile(false)
    }
  }

  async function updateAppointmentStatus(appointmentId: string, status: string) {
    if (updatingAppointmentId) return
    setUpdatingAppointmentId(appointmentId)
    try {
      const response = await fetch(`/api/admin/patient/${encodeURIComponent(id)}/appointments`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId, status }),
      })
      const result = await response.json()
      if (!response.ok || !result.appointment) throw new Error(result.error || "Unable to update appointment status.")
      setAppointments((current) => current.map((appointment) => appointment.id === appointmentId ? result.appointment : appointment))
      toast.success("Appointment status updated.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update appointment status.")
    } finally {
      setUpdatingAppointmentId(null)
    }
  }

  async function deleteAppointment() {
    if (!appointmentToDelete || isDeletingAppointment) return
    setIsDeletingAppointment(true)
    try {
      const response = await fetch(`/api/admin/patient/${encodeURIComponent(id)}/appointments`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId: appointmentToDelete.id }),
      })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(result.error || "Unable to delete appointment.")
      setAppointments((current) => current.filter((appointment) => appointment.id !== appointmentToDelete.id))
      setAppointmentToDelete(null)
      toast.success("Appointment deleted.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to delete appointment.")
    } finally {
      setIsDeletingAppointment(false)
    }
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="bg-background">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-2">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
          </div>
          <div className="flex justify-end px-4">
            <NavUser />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1500px] space-y-6 p-3 pt-6 sm:p-6 sm:pt-8">
          <Link
            href="/admin/patients"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            Patient directory
          </Link>

          {isLoading ? (
            <div className="space-y-5">
              <Card className="h-48 animate-pulse rounded-lg bg-card" />
              <Card className="h-[480px] animate-pulse rounded-lg bg-card" />
            </div>
          ) : loadError || !patient ? (
            <Card className="rounded-lg border-border p-8 text-center">
              <p className="font-semibold text-foreground">Patient profile unavailable</p>
              <p className="mt-2 text-sm text-muted-foreground">{loadError || "Patient not found."}</p>
              <Button asChild variant="outline" className="mt-5">
                <Link href="/admin/patients">Return to patients</Link>
              </Button>
            </Card>
          ) : (
            <>
              <Card className="overflow-hidden rounded-lg border-border bg-card p-0 shadow-sm">
                <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted sm:size-20">
                      {patient.photo_url ? (
                        <Image
                          src={patient.photo_url}
                          alt={`${patient.name} patient photo`}
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      ) : (
                        <UserRound className="size-7 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="rounded-md">
                          Clinic patient
                        </Badge>
                        <Badge variant="outline" className="rounded-md">
                          <MapPin className="size-3.5" />
                          {branchLabel(patient.branch)}
                        </Badge>
                      </div>
                      <h1 className="mt-2 truncate text-2xl font-semibold text-foreground">
                        {patient.name}
                      </h1>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Added {format(new Date(patient.created_at), "MMMM yyyy")}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col gap-3 sm:items-end">
                  <Button variant="outline" onClick={() => setEditOpen(true)}><Pencil className="size-4" /> Edit profile</Button>
                  <div className="grid gap-2 text-sm text-muted-foreground sm:min-w-64">
                    <span className="inline-flex items-center gap-2">
                      <Mail className="size-4" /> {patient.email || "Email not provided"}
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <Phone className="size-4" /> {patient.phone || "Phone not provided"}
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <CalendarDays className="size-4" />
                      {patient.birthdate
                        ? format(new Date(`${patient.birthdate}T12:00:00`), "MMM d, yyyy")
                        : "Birthdate not provided"}
                      {patient.sex ? ` · ${patient.sex === "female" ? "Female" : "Male"}` : ""}
                    </span>
                    <span className="inline-flex items-center gap-2"><UserRound className="size-4" />{patient.occupation || "Occupation not provided"}</span>
                    <span className="inline-flex items-center gap-2"><UserRound className="size-4" />{patient.civil_status ? patient.civil_status.charAt(0).toUpperCase() + patient.civil_status.slice(1) : "Civil status not provided"}</span>
                  </div>
                  </div>
                </div>
              </Card>

              <Dialog open={editOpen} onOpenChange={setEditOpen}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                  <DialogHeader>
                    <DialogTitle>Edit patient profile</DialogTitle>
                    <DialogDescription>Update this patient’s contact and profile information.</DialogDescription>
                  </DialogHeader>
                  <form className="space-y-4" onSubmit={savePatientProfile}>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {([
                        ["name", "Full name", "text"], ["email", "Email", "email"], ["phone", "Phone number", "tel"], ["occupation", "Occupation", "text"],
                      ] as const).map(([key, label, type]) => <div key={key} className="space-y-2">
                        <Label htmlFor={`edit-patient-${key}`}>{label}</Label>
                        <Input id={`edit-patient-${key}`} type={type} placeholder={key === "name" ? "e.g. Alex Santos" : key === "email" ? "name@example.com" : key === "phone" ? "e.g. 09171234567" : key === "occupation" ? "e.g. Teacher" : undefined} value={editForm[key]} onChange={(event) => setEditForm((current) => ({ ...current, [key]: event.target.value }))} required={key !== "occupation"} maxLength={key === "occupation" ? 120 : undefined} />
                      </div>)}
                      <div className="space-y-2">
                        <Label htmlFor="edit-patient-birthdate">Date of birth</Label>
                        <Popover open={editBirthdatePickerOpen} onOpenChange={setEditBirthdatePickerOpen}>
                          <PopoverTrigger asChild>
                            <Button id="edit-patient-birthdate" type="button" variant="outline" aria-required="true" className="w-full justify-start text-left font-normal">
                              <CalendarDays className="size-4" />
                              {editForm.birthdate
                                ? format(new Date(`${editForm.birthdate}T12:00:00`), "PPP")
                                : <span className="text-muted-foreground">Choose a date of birth</span>}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent align="start" className="w-auto p-0">
                            <Calendar
                              mode="single"
                              selected={editForm.birthdate ? new Date(`${editForm.birthdate}T12:00:00`) : undefined}
                              disabled={{ after: new Date() }}
                              captionLayout="dropdown"
                              startMonth={new Date(new Date().getFullYear() - 120, 0)}
                              endMonth={new Date()}
                              onSelect={(date) => {
                                if (date) setEditForm((current) => ({ ...current, birthdate: format(date, "yyyy-MM-dd") }))
                                setEditBirthdatePickerOpen(false)
                              }}
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="edit-patient-civil-status">Civil status</Label>
                        <Select value={editForm.civil_status} onValueChange={(civil_status) => setEditForm((current) => ({ ...current, civil_status }))}>
                          <SelectTrigger id="edit-patient-civil-status" className="w-full"><SelectValue placeholder="Choose civil status" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="single">Single</SelectItem><SelectItem value="married">Married</SelectItem><SelectItem value="widowed">Widowed</SelectItem><SelectItem value="divorced">Divorced</SelectItem><SelectItem value="separated">Separated</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="edit-patient-sex">Sex</Label>
                        <Select value={editForm.sex} onValueChange={(sex) => setEditForm((current) => ({ ...current, sex }))}>
                          <SelectTrigger id="edit-patient-sex" className="w-full"><SelectValue placeholder="Choose sex" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="female">Female</SelectItem>
                            <SelectItem value="male">Male</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="edit-patient-branch">Clinic branch</Label>
                        <Select value={editForm.branch} onValueChange={(branch) => setEditForm((current) => ({ ...current, branch }))}>
                          <SelectTrigger id="edit-patient-branch" className="w-full"><SelectValue placeholder="Choose clinic branch" /></SelectTrigger>
                          <SelectContent>
                            {ADMIN_BRANCHES.map((branch) => <SelectItem key={branch.value} value={branch.value}>{branch.label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="edit-patient-photo">Profile photo</Label>
                      <Input id="edit-patient-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhotoFile(event.target.files?.[0] ?? null)} />
                      <p className="text-xs text-muted-foreground">JPEG, PNG, or WebP, up to 5 MB. Leave empty to keep the current photo.</p>
                    </div>
                    <DialogFooter>
                      <Button type="button" variant="outline" onClick={() => setEditOpen(false)} disabled={isSavingProfile}>Cancel</Button>
                      <Button type="submit" disabled={isSavingProfile}>{isSavingProfile ? "Saving…" : "Save changes"}</Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>

              <div className="grid gap-4 sm:grid-cols-3">
                <Card className="rounded-lg border-border p-5 shadow-sm">
                  <p className="text-sm font-medium text-muted-foreground">Visits on record</p>
                  <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">{appointments.length}</p>
                  <p className="mt-1 text-sm text-muted-foreground">All scheduled clinic visits</p>
                </Card>
                <Card className="rounded-lg border-border p-5 shadow-sm">
                  <p className="text-sm font-medium text-muted-foreground">Next visit</p>
                  <p className="mt-2 text-lg font-semibold text-foreground">
                    {upcomingAppointments[0]?.appointment_date
                      ? format(new Date(upcomingAppointments[0].appointment_date), "MMM d, yyyy")
                      : "Not scheduled"}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {upcomingAppointments[0]?.appointment_date
                      ? format(new Date(upcomingAppointments[0].appointment_date), "h:mm a")
                      : "Book a visit below"}
                  </p>
                </Card>
                <Card className="rounded-lg border-border p-5 shadow-sm">
                  <p className="text-sm font-medium text-muted-foreground">Dental record</p>
                  <p className="mt-2 text-lg font-semibold text-foreground">Tooth-by-tooth</p>
                  <p className="mt-1 text-sm text-muted-foreground">Clinical findings and surface notes</p>
                </Card>
              </div>

              <PatientDentalChart patientId={id} />

              <PatientMedicalRecords patientId={id} />

              <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(360px,0.85fr)]">
                <Card className="gap-0 overflow-hidden rounded-lg border-border bg-card p-0 shadow-sm">
                  <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-5 sm:px-7">
                    <div>
                      <h2 className="text-lg font-semibold text-foreground">Patient schedule</h2>
                      <p className="mt-1 text-sm text-muted-foreground">Visits and follow-up</p>
                    </div>
                    <Badge variant="secondary" className="rounded-md">
                      {upcomingAppointments.length} upcoming
                    </Badge>
                  </div>
                  <div className="space-y-3 p-5 sm:p-7">
                    {appointments.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-border px-5 py-10 text-center">
                        <CalendarDays className="mx-auto size-7 text-muted-foreground/60" />
                        <p className="mt-3 font-medium text-foreground">No visits scheduled</p>
                        <p className="mt-1 text-sm text-muted-foreground">Use the booking panel to plan this patient’s next visit.</p>
                      </div>
                    ) : appointments.map((appointment) => (
                      <article key={appointment.id} className="rounded-xl border border-border bg-background p-4 sm:p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-foreground">{appointment.treatment || "Dental appointment"}</p>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {appointment.dentist?.name ? `Dr. ${appointment.dentist.name}` : "Dentist not assigned"}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Select value={appointment.status} onValueChange={(status) => void updateAppointmentStatus(appointment.id, status)} disabled={updatingAppointmentId !== null}>
                              <SelectTrigger className={`h-8 w-40 rounded-full ${statusClass[appointment.status] ?? ""}`} aria-label={`Update status for ${appointment.treatment || "appointment"}`}>
                                <SelectValue>{formatStatus(appointment.status)}</SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                {appointmentStatusOptions.map((status) => (
                                  <SelectItem key={status} value={status}>{formatStatus(status)}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete ${appointment.treatment || "appointment"}`} onClick={() => setAppointmentToDelete(appointment)}>
                              <Trash2 className="size-4 text-destructive" />
                            </Button>
                          </div>
                        </div>
                        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-3 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarDays className="size-3.5" />
                            {appointment.appointment_date
                              ? format(new Date(appointment.appointment_date), "EEE, MMM d, yyyy")
                              : "Date not set"}
                          </span>
                          {appointment.appointment_date ? (
                            <span className="inline-flex items-center gap-1.5">
                              <Clock3 className="size-3.5" />
                              {format(new Date(appointment.appointment_date), "h:mm a")}
                            </span>
                          ) : null}
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="size-3.5" />
                            {branchLabel(appointment.branch)}
                          </span>
                        </div>
                      </article>
                    ))}
                  </div>
                </Card>

                <Dialog open={appointmentToDelete !== null} onOpenChange={(open) => { if (!open && !isDeletingAppointment) setAppointmentToDelete(null) }}>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Delete appointment?</DialogTitle>
                      <DialogDescription>
                        This will permanently delete {appointmentToDelete?.treatment || "this appointment"} from this patient’s schedule.
                      </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                      <Button type="button" variant="outline" onClick={() => setAppointmentToDelete(null)} disabled={isDeletingAppointment}>Cancel</Button>
                      <Button type="button" variant="destructive" onClick={() => void deleteAppointment()} disabled={isDeletingAppointment}>
                        {isDeletingAppointment ? "Deleting…" : "Delete appointment"}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>

                <Card className="gap-0 overflow-hidden rounded-lg border-border bg-card p-0 shadow-sm">
                  <div className="border-b border-border px-5 py-5 sm:px-7">
                    <h2 className="text-lg font-semibold text-foreground">New appointment</h2>
                    <p className="mt-1 text-xs text-muted-foreground">New appointments are saved to the patient’s record.</p>
                    <p className="mt-3 text-sm text-muted-foreground">
                      Booking for <span className="font-medium text-foreground">{patient.name}</span>
                    </p>
                  </div>
                  <form onSubmit={handleBookAppointment} className="space-y-4 p-5 sm:p-7">
                    <div className="space-y-2">
                      <Label htmlFor="appointment-dentist">Dentist</Label>
                      <Select value={appointmentDentist} onValueChange={setAppointmentDentist} required>
                        <SelectTrigger id="appointment-dentist" className="w-full" disabled={dentists.length === 0}>
                          <SelectValue placeholder={dentists.length ? "Choose a dentist" : "No dentist accounts available"} />
                        </SelectTrigger>
                        <SelectContent>
                          {dentists.map((dentist) => (
                            <SelectItem key={dentist.id} value={dentist.id}>
                              <Avatar className="size-7">
                                <AvatarImage src={dentist.image ?? undefined} alt={dentist.name} />
                                <AvatarFallback>{getInitials(dentist.name)}</AvatarFallback>
                              </Avatar>
                              <span>{dentist.name}</span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {dentists.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          Add a dentist account or change a user’s role in{" "}
                          <Link href="/admin/users" className="underline underline-offset-4 hover:text-foreground">
                            Admin → Users
                          </Link>
                          .
                        </p>
                      ) : null}
                    </div>

                    <div className="grid gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="appointment-treatment">Treatment</Label>
                        <Input
                          id="appointment-treatment"
                          value={appointmentTreatment}
                          onChange={(event) => setAppointmentTreatment(event.target.value)}
                          placeholder="Type treatment"
                          maxLength={120}
                          required
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label>Appointment date</Label>
                        <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                          <PopoverTrigger asChild>
                            <Button type="button" variant="outline" className="w-full justify-start text-left font-normal">
                              <CalendarDays className="size-4" />
                              {appointmentDate
                                ? format(new Date(`${appointmentDate}T12:00:00`), "MMM d, yyyy")
                                : <span className="text-muted-foreground">Choose date</span>}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent align="start" className="w-auto p-0">
                            <Calendar
                              mode="single"
                              selected={dateValue(appointmentDate)}
                              disabled={{ before: startOfDay(new Date()) }}
                              onSelect={(date) => {
                                if (date) setAppointmentDate(format(date, "yyyy-MM-dd"))
                                setDatePickerOpen(false)
                              }}
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="appointment-time">Start time</Label>
                        <Select value={appointmentTime} onValueChange={setAppointmentTime}>
                          <SelectTrigger id="appointment-time" className="w-full"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {appointmentTimes.map((time) => (
                              <SelectItem key={time.value} value={time.value}>{time.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <Input type="hidden" name="patientId" value={patient.id} readOnly />
                    <Button type="submit" className="w-full" disabled={isBooking || dentists.length === 0}>
                      {isBooking ? "Scheduling…" : "Schedule appointment"}
                    </Button>
                    <p className="text-center text-xs text-muted-foreground">
                      Clinic hours: 7:00 AM–7:00 PM
                    </p>
                  </form>
                </Card>
              </div>
            </>
          )}
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
