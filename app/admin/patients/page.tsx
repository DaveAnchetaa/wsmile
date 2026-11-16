"use client"
import { AppSidebar } from "@/components/app-sidebar"
import { NavUser } from "@/components/nav-user"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { useEffect, useState } from "react"
import { getAdminBranch } from "@/app/lib/admin-branch"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  ListFilter,
  Search,
  ChevronDown,
  Pencil,
  Plus,
  UserPlus,
  CalendarCheck,
  CheckCircle2,
} from "lucide-react"
import { cn, formatStatus } from "@/lib/utils"
import { UseAdminStore } from "../../state/use-admin-store"
import { useInitials } from "@/hooks/use-initials"
import { format, isToday } from "date-fns"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { FormEvent } from "react"
import { supabase } from "@/utils/supabase/client"
import { TableSkeletonRows } from "@/components/admin/table-skeleton-rows"

const status = [
  { label: "All", value: "all" },
  { label: "Pending", value: "pending" },
  { label: "Confirmed", value: "confirmed" },
  { label: "In Progress", value: "in_progress" },
  { label: "Completed", value: "completed" },
  { label: "Cancelled", value: "cancelled" },
  { label: "Rescheduled", value: "rescheduled" },
  { label: "No Show", value: "no_show" },
]

const priorities = [
  { label: "Urgent", value: "urgent" },
  { label: "Critical", value: "critical" },
  { label: "Moderate", value: "moderate" },
  { label: "Routine", value: "routine" },
]

const priorityClasses: Record<string, string> = {
  urgent: "bg-destructive/10 text-primary",
  critical: "bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300",
  moderate: "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300",
  routine: "bg-muted text-foreground",
}

export default function PatientsPage() {
  const {
    handleGetAllPatient,
    handleGetPatientMetrics,
    handleGetUsers,
    handleAddPatientAppointment,
    handleUpdateAppointment,
    isFetching,
    appointment,
    count,
    dataCount,
    newPatients,
    appointmentsToday,
    retentionRate,
    patients,
    dentists,
  } = UseAdminStore()
  const getInitial = useInitials()
  const [page, setPage] = useState(1)
  const [filterStatus, setFilterStatus] = useState<string>("all")
  const [patientQuery, setPatientQuery] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editingAppointment, setEditingAppointment] = useState<typeof appointment[number] | null>(null)
  const [patientId, setPatientId] = useState("")
  const [doctorId, setDoctorId] = useState("")
  const [patientSearch, setPatientSearch] = useState("")
  const [dentistSearch, setDentistSearch] = useState("")
  const [patientInputFocused, setPatientInputFocused] = useState(false)
  const [dentistInputFocused, setDentistInputFocused] = useState(false)
  const [treatment, setTreatment] = useState("")
  const [method, setMethod] = useState("")
  const [priority, setPriority] = useState("routine")
  const [nextVisitDate, setNextVisitDate] = useState<Date>()
  const [nextVisitTime, setNextVisitTime] = useState("09:00")
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState("")
  const [editDentistId, setEditDentistId] = useState("")
  const [editTreatment, setEditTreatment] = useState("")
  const [editDentistSearch, setEditDentistSearch] = useState("")
  const [editDentistFocused, setEditDentistFocused] = useState(false)
  const [editAppointmentDate, setEditAppointmentDate] = useState<Date>()
  const [editAppointmentTime, setEditAppointmentTime] = useState("09:00")
  const [editStatus, setEditStatus] = useState("pending")
  const [editMethod, setEditMethod] = useState("in-person")
  const [editPriority, setEditPriority] = useState("routine")
  const [isEditing, setIsEditing] = useState(false)
  const [editError, setEditError] = useState("")

  useEffect(() => {
    const savedBranch = getAdminBranch()

    if (!savedBranch) return

    void handleGetAllPatient(page, savedBranch)
    void handleGetPatientMetrics(savedBranch)

    const channel = supabase
      .channel("public:patients")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "appointment"
      },
        async () => {
          await handleGetAllPatient(page, savedBranch as string)
          await handleGetPatientMetrics(savedBranch as string)
        })
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [handleGetAllPatient, handleGetPatientMetrics, page])

  useEffect(() => {
    void handleGetUsers()
  }, [handleGetUsers])

  const resetForm = () => {
    setPatientId("")
    setDoctorId("")
    setPatientSearch("")
    setDentistSearch("")
    setTreatment("")
    setMethod("")
    setPriority("routine")
    setNextVisitDate(undefined)
    setNextVisitTime("09:00")
    setFormError("")
  }

  const matchingPatients = patients.filter((patient) =>
    patient.name.toLowerCase().includes(patientSearch.trim().toLowerCase())
  )
  const matchingDentists = dentists.filter((dentist) =>
    dentist.name.toLowerCase().includes(dentistSearch.trim().toLowerCase())
  )
  const selectedPatient = patients.find((patient) => patient.id === patientId)
  const selectedDentist = dentists.find((dentist) => dentist.id === doctorId)
  const editDentistMatches = dentists.filter((dentist) =>
    dentist.name.toLowerCase().includes(editDentistSearch.trim().toLowerCase())
  )
  const selectedEditDentist = dentists.find((dentist) => dentist.id === editDentistId)
  const normalizedPatientQuery = patientQuery.trim().toLowerCase().replace(/^#/, "")
  const filteredAppointments = appointment.filter((item) => {
    const matchesSearch =
      !normalizedPatientQuery ||
      item.patient.name.toLowerCase().includes(normalizedPatientQuery) ||
      item.id.toLowerCase().replace(/^#/, "").includes(normalizedPatientQuery)
    const matchesStatus = filterStatus === "all" || item.status === filterStatus

    return matchesSearch && matchesStatus
  })

  const handleAddPatient = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const branch = getAdminBranch()

    setIsSaving(true)
    setFormError("")

    try {
      await handleAddPatientAppointment({
        page,
        patient_id: patientId,
        doctor: doctorId,
        branch,
        treatment,
        method,
        priority,
        appointment_date: (() => {
          const visit = new Date(nextVisitDate as Date)
          const [hours, minutes] = nextVisitTime.split(":").map(Number)
          visit.setHours(hours, minutes, 0, 0)
          return visit.toISOString()
        })(),
      })

      setDialogOpen(false)
      resetForm()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to add patient.")
    } finally {
      setIsSaving(false)
    }
  }

  const openEditAppointment = (item: typeof appointment[number]) => {
    const appointmentDate = new Date(item.appointment_date)
    setEditingAppointment(item)
    setEditDentistId(item.doctor?.id ?? "")
    setEditTreatment(item.treatment)
    setEditDentistSearch("")
    setEditAppointmentDate(appointmentDate)
    setEditAppointmentTime(format(appointmentDate, "HH:mm"))
    setEditStatus(item.status)
    setEditMethod(item.method || "in-person")
    setEditPriority(item.priority || "routine")
    setEditError("")
    setEditDialogOpen(true)
  }

  const handleEditAppointment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const branch = getAdminBranch()

    if (!editingAppointment || !editAppointmentDate) {
      setEditError("Appointment date and branch are required.")
      return
    }

    setIsEditing(true)
    setEditError("")

    try {
      const appointmentDate = new Date(editAppointmentDate)
      const [hours, minutes] = editAppointmentTime.split(":").map(Number)
      appointmentDate.setHours(hours, minutes, 0, 0)

      await handleUpdateAppointment({
        id: editingAppointment.id,
        doctor: editDentistId,
        treatment: editTreatment,
        branch,
        appointment_date: appointmentDate.toISOString(),
        status: editStatus,
        method: editMethod,
        priority: editPriority,
        page,
      })
      setEditDialogOpen(false)
    } catch (error) {
      setEditError(error instanceof Error ? error.message : "Unable to update appointment.")
    } finally {
      setIsEditing(false)
    }
  }

  const summaryStats = [
    {
      label: "NEW PATIENTS",
      value: newPatients.toString(),
      icon: UserPlus,
      iconBg: "bg-destructive/10",
      iconColor: "text-primary",
    },
    {
      label: "APPOINTMENTS TODAY",
      value: appointmentsToday.toString(),
      icon: CalendarCheck,
      iconBg: "bg-blue-100 dark:bg-blue-950/40",
      iconColor: "text-blue-600 dark:text-blue-300",
    },
    {
      label: "RETENTION RATE",
      value: `${retentionRate.toFixed(1)}%`,
      icon: CheckCircle2,
      iconBg: "bg-emerald-100 dark:bg-emerald-950/40",
      iconColor: "text-emerald-600 dark:text-emerald-300",
    },
  ]

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="bg-muted">
        <header className="sticky top-0 z-20 bg-card border border-b flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 justify-between">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
          </div>
          <div className="flex justify-end px-4">
            <NavUser />
          </div>
        </header>

        <div className="p-3 pt-6 sm:p-6 sm:pt-10">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-2xl font-bold">Patient Directory</h1>
              <p className="text-muted-foreground mt-1">
                Manage and oversee clinical patient records across all locations.
              </p>
            </div>
            <Button className="bg-primary text-primary-foreground hover:bg-primary/90" onClick={() => setDialogOpen(true)}>
              <Plus className="size-4" />
              Add Patient
            </Button>
          </div>

          <Card className="mt-6 flex-row items-center gap-3 px-4 py-3 flex-wrap border-none shadow-none">
            <div className="relative w-full max-w-72">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                autoComplete="off"
                value={patientQuery}
                onChange={(event) => setPatientQuery(event.target.value)}
                placeholder="Search patient name or appointment ID..."
                aria-label="Search patient name or appointment ID"
                className="pl-9"
              />
            </div>
            <Select value={filterStatus} onValueChange={(value) => setFilterStatus(value)}>
              <SelectTrigger className="w-full max-w-48 font-medium">
                <div className="flex flex-row items-center gap-2">
                  <ListFilter className="size-4 text-muted-foreground" />
                  <SelectValue placeholder={`Status: ${filterStatus}`} />
                </div>
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectGroup>
                  <SelectLabel>Status</SelectLabel>
                  {status.map((p) => (
                    <SelectItem key={p.label} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <span className="ml-auto text-sm text-muted-foreground">
              Showing {page} to {count} of {dataCount} patients
            </span>
          </Card>

          <Card className="mt-6 overflow-hidden border-none shadow-none p-0 gap-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Patient Name</TableHead>
                  <TableHead>Appointment ID</TableHead>
                  <TableHead>Dentist</TableHead>
                  <TableHead>Treatment</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Appointment Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isFetching ? (
                  <TableSkeletonRows columns={9} rows={7} />
                ) : filteredAppointments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="py-10 text-center text-muted-foreground">
                      No patients match your search.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredAppointments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar>
                            {p.patient.image
                              ? <AvatarImage src={p.patient.image} alt={p.patient.name} />
                              : <AvatarFallback className="bg-muted">{getInitial(p.patient.name)}</AvatarFallback>}
                          </Avatar>
                          <div>
                            <p className="font-medium text-foreground capitalize">{p.patient.name}</p>
                            <p className="text-xs text-muted-foreground">{p.patient.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground uppercase">#{p.id}</TableCell>
                      <TableCell className="text-muted-foreground capitalize">{p.doctor?.name ?? "Unassigned — assign dentist"}</TableCell>
                      <TableCell className="text-muted-foreground capitalize">{p.treatment}</TableCell>
                      <TableCell className="text-muted-foreground capitalize">{p.method}</TableCell>
                      <TableCell>
                        <Badge className={`text-xs font-semibold px-3 py-1.5 rounded-full capitalize ${priorityClasses[p.priority] ?? "bg-muted text-foreground"}`}>
                          {p.priority || "routine"}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className={cn(
                          isToday(p.appointment_date) ? "text-primary font-medium" : "text-muted-foreground"
                        )}
                      >
                        {format(new Date(p.appointment_date), "MMMM dd, yyyy hh:mm a")}
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={`text-xs font-semibold px-3 py-1.5 rounded-full capitalize ${p.status === "pending"
                            ? "bg-yellow-100 dark:bg-yellow-950/40 text-yellow-600 dark:text-yellow-300"
                            : p.status === "confirmed"
                              ? "bg-blue-100 dark:bg-blue-950/40 text-blue-600 dark:text-blue-300"
                              : p.status === "in_progress"
                                ? "bg-purple-100 dark:bg-purple-950/40 text-purple-600 dark:text-purple-300"
                                : p.status === "completed"
                                  ? "bg-green-100 dark:bg-green-950/40 text-green-600 dark:text-green-300"
                                  : p.status === "cancelled"
                                    ? "bg-destructive/10 text-primary"
                                    : p.status === "rescheduled"
                                      ? "bg-orange-100 dark:bg-orange-950/40 text-orange-600 dark:text-orange-300"
                                      : p.status === "no_show"
                                        ? "bg-muted text-foreground"
                                        : "bg-muted text-muted-foreground"
                            }`}
                        >
                          {formatStatus(p.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-muted-foreground"
                          onClick={() => openEditAppointment(p)}
                          aria-label={`Edit appointment ${p.id}`}
                        >
                          <Pencil className="size-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>

            <div className="flex items-center gap-2 px-6 py-4 bg-muted/50">
              <Button variant="outline" size="icon" className="size-8" onClick={() => setPage(() => page - 1)} disabled={page === 1}>
                <ChevronDown className="size-4 rotate-90" />
              </Button>
              {Array.from({ length: count }).map((_, index) =>
                <Button
                  key={index}
                  size="icon"
                  variant={page === index + 1 ? "default" : "outline"}
                  onClick={() => setPage(index + 1)}
                  className={cn(
                    "size-9",
                    page === index + 1 && "bg-primary hover:bg-primary/90"
                  )}
                >
                  {index + 1}
                </Button>
              )}
              <Button variant="outline" size="icon" className="size-8" onClick={() => setPage((prev) => prev + 1)} disabled={count === page}>
                <ChevronDown className="size-4 -rotate-90" />
              </Button>
            </div>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
            {summaryStats.map((stat) => (
              <Card
                key={stat.label}
                className="flex-row items-center gap-4 p-5 border-none shadow-none"
              >
                <div
                  className={`size-11 rounded-xl flex items-center justify-center shrink-0 ${stat.iconBg}`}
                >
                  <stat.icon className={`size-5 ${stat.iconColor}`} />
                </div>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground tracking-wide">
                    {stat.label}
                  </p>
                  <div className="flex items-baseline gap-2">
                    <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent>
            <form onSubmit={handleAddPatient} autoComplete="off">
              <DialogHeader>
                <DialogTitle>Add Patient Appointment</DialogTitle>
                <DialogDescription>
                  Select people by name and schedule their appointment.
                </DialogDescription>
              </DialogHeader>
              <div className="mt-5 grid gap-4">
                <label className="grid gap-1.5 text-sm font-medium">
                  Patient
                  <div className="relative">
                    <Input
                      value={patientSearch || selectedPatient?.name || ""}
                      onChange={(event) => {
                        setPatientSearch(event.target.value)
                        setPatientId("")
                      }}
                      onFocus={() => setPatientInputFocused(true)}
                      onBlur={() => setTimeout(() => setPatientInputFocused(false), 150)}
                      placeholder="Search patient name..."
                      aria-label="Search patient name"
                      required={!patientId}
                    />
                    {patientInputFocused && patientSearch.trim().length > 0 && (
                      <div className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-md border bg-card p-1 shadow-md">
                        {matchingPatients.map((patient) => (
                          <Button
                            key={patient.id}
                            type="button"
                            variant="ghost"
                            className="w-full justify-start font-normal"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                              setPatientId(patient.id)
                              setPatientSearch("")
                              setPatientInputFocused(false)
                            }}
                          >
                            <Avatar className="size-7">
                              {patient.image ? (
                                <AvatarImage src={patient.image} alt={patient.name} />
                              ) : (
                                <AvatarFallback className="text-xs">{patient.name.charAt(0).toUpperCase()}</AvatarFallback>
                              )}
                            </Avatar>
                            {patient.name}
                          </Button>
                        ))}
                        {matchingPatients.length === 0 && (
                          <p className="px-2 py-2 text-sm text-muted-foreground">No patients found.</p>
                        )}
                      </div>
                    )}
                  </div>
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Dentist
                  <div className="relative">
                    <Input
                      value={dentistSearch || selectedDentist?.name || ""}
                      onChange={(event) => {
                        setDentistSearch(event.target.value)
                        setDoctorId("")
                      }}
                      onFocus={() => setDentistInputFocused(true)}
                      onBlur={() => setTimeout(() => setDentistInputFocused(false), 150)}
                      placeholder="Search dentist name..."
                      aria-label="Search dentist name"
                      required={!doctorId}
                    />
                    {dentistInputFocused && dentistSearch.trim().length > 0 && (
                      <div className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-md border bg-card p-1 shadow-md">
                        {matchingDentists.map((dentist) => (
                          <Button
                            key={dentist.id}
                            type="button"
                            variant="ghost"
                            className="w-full justify-start font-normal"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                              setDoctorId(dentist.id)
                              setDentistSearch("")
                              setDentistInputFocused(false)
                            }}
                          >
                            <Avatar className="size-7">
                              {dentist.image ? (
                                <AvatarImage src={dentist.image} alt={dentist.name} />
                              ) : (
                                <AvatarFallback className="text-xs">{dentist.name.charAt(0).toUpperCase()}</AvatarFallback>
                              )}
                            </Avatar>
                            {dentist.name}
                          </Button>
                        ))}
                        {matchingDentists.length === 0 && (
                          <p className="px-2 py-2 text-sm text-muted-foreground">No dentists found.</p>
                        )}
                      </div>
                    )}
                  </div>
                </label>
                <div className="grid grid-cols-2 gap-4">
                  <label className="grid gap-1.5 text-sm font-medium">
                    Treatment
                    <Input value={treatment} onChange={(event) => setTreatment(event.target.value)} placeholder="Checkup" />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    Method
                    <Select value={method} onValueChange={setMethod}>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select method" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="in-person">Walk-In</SelectItem>
                        <SelectItem value="online">Online</SelectItem>
                      </SelectContent>
                    </Select>
                  </label>
                </div>
                <label className="grid gap-1.5 text-sm font-medium">
                  Priority
                  <Select value={priority} onValueChange={setPriority}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select priority" />
                    </SelectTrigger>
                    <SelectContent>
                      {priorities.map((item) => (
                        <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Appointment date
                  <div className="flex gap-2">
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button type="button" variant="outline" className="w-full justify-start font-normal">
                          {nextVisitDate
                            ? `${format(nextVisitDate, "PPP")} at ${nextVisitTime}`
                            : "Pick date and time"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={nextVisitDate}
                          onSelect={setNextVisitDate}
                          disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
                        />
                        <div className="border-t p-3">
                          <label className="grid gap-1.5 text-sm font-medium">
                            Time
                            <Input
                              type="time"
                              min="07:00"
                              max="19:00"
                              step={1800}
                              value={nextVisitTime}
                              onChange={(event) => setNextVisitTime(event.target.value)}
                              required
                            />
                          </label>
                        </div>
                      </PopoverContent>
                    </Popover>
                  </div>
                </label>
                {formError && <p className="text-sm text-primary">{formError}</p>}
              </div>
              <DialogFooter className="mt-6">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={isSaving || !patientId || !doctorId || !nextVisitDate} className="bg-primary text-primary-foreground hover:bg-primary/90">
                  {isSaving ? "Adding..." : "Add Patient"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent>
            <form onSubmit={handleEditAppointment} autoComplete="off">
              <DialogHeader>
                <DialogTitle>Edit Appointment</DialogTitle>
                <DialogDescription>Update the dentist, appointment date, or status.</DialogDescription>
              </DialogHeader>
              <div className="mt-5 grid gap-4">
                <label className="grid gap-1.5 text-sm font-medium">
                  Dentist
                  <div className="relative">
                    <Input
                      value={editDentistSearch || selectedEditDentist?.name || ""}
                      onChange={(event) => {
                        setEditDentistSearch(event.target.value)
                        setEditDentistId("")
                      }}
                      onFocus={() => setEditDentistFocused(true)}
                      onBlur={() => setTimeout(() => setEditDentistFocused(false), 150)}
                      placeholder="Search dentist name..."
                      required={!editDentistId}
                    />
                    {editDentistFocused && editDentistSearch.trim().length > 0 && (
                      <div className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-md border bg-card p-1 shadow-md">
                        {editDentistMatches.map((dentist) => (
                          <Button
                            key={dentist.id}
                            type="button"
                            variant="ghost"
                            className="w-full justify-start gap-2 font-normal"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                              setEditDentistId(dentist.id)
                              setEditDentistSearch("")
                              setEditDentistFocused(false)
                            }}
                          >
                            <Avatar className="size-7">
                              {dentist.image ? <AvatarImage src={dentist.image} alt={dentist.name} /> : <AvatarFallback>{dentist.name.charAt(0)}</AvatarFallback>}
                            </Avatar>
                            {dentist.name}
                          </Button>
                        ))}
                        {editDentistMatches.length === 0 && <p className="px-2 py-2 text-sm text-muted-foreground">No dentists found.</p>}
                      </div>
                    )}
                  </div>
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Treatment
                 <Input type="text" placeholder="Checkup" onChange={(e) => setEditTreatment(e.target.value)} value={editTreatment} className="capitalize"/>
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Appointment date
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button type="button" variant="outline" className="w-full justify-start font-normal">
                        {editAppointmentDate ? `${format(editAppointmentDate, "PPP")} at ${editAppointmentTime}` : "Pick date and time"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={editAppointmentDate}
                        onSelect={setEditAppointmentDate}
                        disabled={(date) => date < new Date(new Date().setHours(0, 0, 0, 0))}
                      />
                      <div className="border-t p-3">
                        <label className="grid gap-1.5 text-sm font-medium">
                          Time
                          <Input type="time" min="07:00" max="19:00" step={1800} value={editAppointmentTime} onChange={(event) => setEditAppointmentTime(event.target.value)} required />
                        </label>
                      </div>
                    </PopoverContent>
                  </Popover>
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Status
                  <Select value={editStatus} onValueChange={setEditStatus}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      {status.filter((item) => item.value !== "all").map((item) => (
                        <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Method
                  <Select value={editMethod} onValueChange={setEditMethod}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select method" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="in-person">Walk-In</SelectItem>
                      <SelectItem value="online">Online</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  Priority
                  <Select value={editPriority} onValueChange={setEditPriority}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select priority" />
                    </SelectTrigger>
                    <SelectContent>
                      {priorities.map((item) => (
                        <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                {editError && <p className="text-sm text-primary">{editError}</p>}
              </div>
              <DialogFooter className="mt-6">
                <Button type="button" variant="outline" onClick={() => setEditDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={isEditing || !editDentistId || !editAppointmentDate} className="bg-primary text-primary-foreground hover:bg-primary/90">
                  {isEditing ? "Saving..." : "Save Changes"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </SidebarInset >
    </SidebarProvider >
  )
}
