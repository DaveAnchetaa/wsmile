"use client"
import { AppSidebar } from "@/components/app-sidebar"
import { NavUser } from "@/components/nav-user"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { UseAuthStore } from "../../state/use-auth-store"
import { useEffect, useState } from "react"
import { ADMIN_BRANCHES, ADMIN_BRANCH_KEY, getAdminBranch, persistAdminBranch, type AdminBranch } from "@/app/lib/admin-branch"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Calendar } from "@/components/ui/calendar"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ArrowLeftRight, ListFilter } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { useInitials } from "@/hooks/use-initials"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { cn, formatStatus } from "@/lib/utils"

const statusStyles: Record<string, string> = {
  pending: "bg-yellow-100 dark:bg-yellow-950/40 text-yellow-600 dark:text-yellow-300 hover:bg-yellow-100 dark:hover:bg-yellow-950/50",
  confirmed: "bg-blue-100 dark:bg-blue-950/40 text-blue-600 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/50",
  in_progress: "bg-purple-100 dark:bg-purple-950/40 text-purple-600 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-950/50",
  completed: "bg-green-100 dark:bg-green-950/40 text-green-600 dark:text-green-300 hover:bg-green-100 dark:hover:bg-green-950/50",
  cancelled: "bg-destructive/10 text-primary hover:bg-destructive/10",
  rescheduled: "bg-orange-100 dark:bg-orange-950/40 text-orange-600 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-950/50",
  no_show: "bg-muted text-foreground hover:bg-muted",
}

const statusLabels: Record<string, string> = {
  no_show: "No-Show",
  in_progress: "In Progress",
}

type DashboardAppointment = {
  id: string
  patient_id: string | null
  clinic_patient_id: string
  treatment: string
  appointment_date: string
  status: string
  branch: string
  patient: { name: string; image: string | null }
  doctor: { name: string; image: string | null } | null
}

type DashboardStats = {
  dailyRevenue: number
  revenuePercentage: number
  newPatients: number
  completionRate: number
  birthdays: number
}

export default function Page() {
  const { auth, handleGetSession } = UseAuthStore()
  const [appointment, setAppointment] = useState<DashboardAppointment[]>([])
  const [appointmentDates, setAppointmentDates] = useState<string[]>([])
  const [dashboardStats, setDashboardStats] = useState<DashboardStats>({ dailyRevenue: 0, revenuePercentage: 0, newPatients: 0, completionRate: 0, birthdays: 0 })
  const [isLoading, setIsLoading] = useState(true)
  const getInitials = useInitials()
  const [date, setDate] = useState(() => new Date())
  const [selectedDate, setSelectedDate] = useState(() => new Date())
  const router = useRouter()
  // Keep the server and first client render identical. localStorage is read after hydration.
  const [branch, setBranch] = useState<AdminBranch>("sm")
  const [branchInitialized, setBranchInitialized] = useState(false)
  const branchAppointments = appointment

  const handleBranchChange = (value: string) => {
    const selectedBranch = value as AdminBranch
    persistAdminBranch(selectedBranch)
    setBranch(selectedBranch)
  }

  useEffect(() => {
    setBranch(getAdminBranch())
    setBranchInitialized(true)
  }, [])

  useEffect(() => {
    if (!branchInitialized) return
    let active = true
    const dayStart = new Date(selectedDate)
    dayStart.setHours(0, 0, 0, 0)
    const dayEnd = new Date(selectedDate)
    dayEnd.setHours(23, 59, 59, 999)
    const monthStart = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
    monthStart.setHours(0, 0, 0, 0)
    const monthEnd = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0)
    monthEnd.setHours(23, 59, 59, 999)
    const previousStart = new Date(dayStart)
    previousStart.setDate(previousStart.getDate() - 1)
    const previousEnd = new Date(dayStart.getTime() - 1)
    const params = new URLSearchParams({
      branch,
      dateStart: dayStart.toISOString(),
      dateEnd: dayEnd.toISOString(),
      monthStart: monthStart.toISOString(),
      monthEnd: monthEnd.toISOString(),
      previousStart: previousStart.toISOString(),
      previousEnd: previousEnd.toISOString(),
    })
    fetch(`/api/admin/dashboard?${params.toString()}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json()
        if (!response.ok || !Array.isArray(result.appointments)) throw new Error(result.error || "Unable to load dashboard data.")
        if (!active) return
        setAppointment(result.appointments)
        setAppointmentDates(result.appointmentDates ?? [])
        setDashboardStats(result.stats)
      })
      .catch((error) => {
        if (!active) return
        console.error("Dashboard data request failed", error)
        setAppointment([])
        setAppointmentDates([])
        setDashboardStats({ dailyRevenue: 0, revenuePercentage: 0, newPatients: 0, completionRate: 0, birthdays: 0 })
      })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [branch, branchInitialized, selectedDate])

  useEffect(() => {
    const handleBranchStorage = (event: StorageEvent) => {
      if (event.key === ADMIN_BRANCH_KEY) setBranch(getAdminBranch())
    }
    window.addEventListener("storage", handleBranchStorage)
    return () => window.removeEventListener("storage", handleBranchStorage)
  }, [])

  const stats = [
    {
      label: "Daily Revenue",
      value: Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "PHP",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(dashboardStats.dailyRevenue),
      badge: dashboardStats.revenuePercentage >= 0 ? `+${dashboardStats.revenuePercentage.toFixed(1)}%` : `${dashboardStats.revenuePercentage.toFixed(1)}%`,
      badgeClass: dashboardStats.revenuePercentage >= 0
        ? "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50"
        : "bg-destructive/10 text-primary hover:bg-destructive/10",
    },
    {
      label: "New Patients",
      value: dashboardStats.newPatients.toString(),
      badge: "This month",
      badgeClass: "bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/50",
    },
    {
      label: "Completion Rate",
      value: `${dashboardStats.completionRate.toFixed(1)}%`,
      badge: dashboardStats.completionRate >= 90 ? "Healthy" : "Needs attention",
      badgeClass: dashboardStats.completionRate >= 90
        ? "bg-muted text-muted-foreground hover:bg-muted"
        : "bg-yellow-100 dark:bg-yellow-950/40 text-yellow-700 dark:text-yellow-300 hover:bg-yellow-100 dark:hover:bg-yellow-950/50",
    },
    {
      label: "Birthdays",
      value: dashboardStats.birthdays.toString().padStart(2, "0"),
      badge: "This month",
      badgeClass: "bg-muted text-muted-foreground hover:bg-muted",
    },
  ]

  useEffect(() => {
    handleGetSession()
  }, [handleGetSession])

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="bg-background">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
          </div>
          <div className="flex justify-end px-4">
            <NavUser />
          </div>
        </header>

        <div className="mx-auto grid w-full max-w-[1600px] grid-cols-1 items-center gap-4 px-5 pb-6 pt-8 md:grid-cols-[max-content_auto_1fr] md:gap-x-8 md:px-8">
          <div>
            <p className="text-sm font-medium text-muted-foreground">{format(new Date(), "EEEE, MMMM d, yyyy")}</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Dashboard overview</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Welcome back, {auth?.name ?? "Dr Joe"}. Here&apos;s today&apos;s clinic activity.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Live clinic activity for {format(selectedDate, "MMMM d, yyyy")}.</p>
          </div>
            <Button
              type="button"
              variant="outline"
              aria-label={`Current branch: ${ADMIN_BRANCHES.find((option) => option.value === branch)?.label}. Switch to ${ADMIN_BRANCHES.find((option) => option.value !== branch)?.label}.`}
              onClick={() => handleBranchChange(branch === "sm" ? "gateway" : "sm")}
              className="mx-auto gap-2 bg-card md:mx-0 md:justify-self-start"
            >
              <span>{ADMIN_BRANCHES.find((option) => option.value === branch)?.label}</span>
              <ArrowLeftRight className="size-4 text-muted-foreground" />
            </Button>
          <div className="hidden md:block" aria-hidden="true" />
        </div>

        <div className="mx-auto grid w-full max-w-[1600px] grid-cols-1 items-start gap-5 px-5 pb-8 xl:grid-cols-[minmax(0,1fr)_320px] sm:px-8">
          {/* ------------------------------------------------------------ */}
          {/* Left column                                                  */}
          {/* ------------------------------------------------------------ */}
          <div className="flex min-w-0 flex-col gap-5">
            {/* Stat cards */}
            <div className="@container">
            <div className="grid grid-cols-1 gap-3 @sm:grid-cols-2 @5xl:grid-cols-4">
              {stats.map((stat) => (
                <Card
                  key={stat.label}
                  className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-sm sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                    <p className="min-w-28 flex-1 text-sm leading-5 text-muted-foreground">{stat.label}</p>
                    <Badge className={cn("shrink-0", stat.badgeClass)}>{stat.badge}</Badge>
                  </div>
                  <p className="text-3xl font-semibold tabular-nums tracking-tight text-foreground">{stat.value}</p>
                </Card>
              ))}
            </div>
            </div>

            {/* Today's appointments */}
            <Card className="flex-1 gap-0 overflow-hidden rounded-lg border border-border bg-card p-0 shadow-sm">
              <div className="flex items-center justify-between px-6 py-5 border-b">
                <h2 className="font-bold text-lg">Appointments · {format(selectedDate, "MMM d")}</h2>
                <Button
                  variant="link"
                  className="text-primary font-semibold text-sm hover:text-primary px-0"
                  onClick={() => router.push("/admin/schedule")}
                >
                  <ListFilter className="size-4" />
                  View Full Schedule
                </Button>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Patient Name</TableHead>
                    <TableHead>Time</TableHead>
                    <TableHead>Dentist</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-16 text-center text-muted-foreground">Loading appointments…</TableCell>
                    </TableRow>
                  ) : branchAppointments.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-16 text-center text-muted-foreground">
                        No appointments scheduled for this date.
                      </TableCell>
                    </TableRow>
                  ) : (
                    branchAppointments.map((appt) => (
                      <TableRow key={appt.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar>
                              {appt.patient.image
                                ? <AvatarImage src={appt.patient.image} />
                                : <AvatarFallback>{getInitials(appt.patient.name)}</AvatarFallback>
                              }
                            </Avatar>
                            <span className="font-medium capitalize">{appt.patient.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {format(new Date(appt.appointment_date), "h:mm a")}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {appt.doctor ? <div className="flex items-center gap-3">
                            <Avatar>
                              {appt.doctor.image
                                ? <AvatarImage src={appt.doctor.image} />
                                : <AvatarFallback>{getInitials(appt.doctor.name)}</AvatarFallback>
                              }
                            </Avatar>
                            <span className="font-medium">{appt.doctor.name}</span>
                          </div> : <span className="text-muted-foreground">Unassigned</span>}
                        </TableCell>
                        <TableCell>
                          <Badge className={cn("rounded-full capitalize", statusStyles[appt.status] ?? "bg-muted text-muted-foreground hover:bg-muted")}>
                            {statusLabels[appt.status] ?? formatStatus(appt.status)}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Card>
          </div>

          {/* ------------------------------------------------------------ */}
          {/* Right column                                                 */}
          {/* ------------------------------------------------------------ */}
          <div className="flex min-w-0 flex-col gap-5">
            <Card className="rounded-xl border border-border bg-card p-3 shadow-sm dark:bg-black sm:p-4">
              <Calendar
                mode="single"
                month={date}
                onMonthChange={(month) => {
                  setDate(month)
                  setSelectedDate((current) => current.getMonth() === month.getMonth() && current.getFullYear() === month.getFullYear()
                    ? current
                    : new Date(month.getFullYear(), month.getMonth(), 1))
                }}
                selected={selectedDate}
                onSelect={(selected) => {
                  if (selected) {
                    setSelectedDate(selected)
                    setDate(selected)
                  }
                }}
                showOutsideDays
                className="w-full"
                modifiers={{ hasAppointment: appointmentDates.map((appointmentDate) => new Date(appointmentDate)) }}
                modifiersClassNames={{
                  hasAppointment: "after:absolute after:bottom-1 after:left-1/2 after:z-20 after:size-1.5 after:-translate-x-1/2 after:rounded-full after:bg-primary after:content-['']",
                }}
              />
            </Card>
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
