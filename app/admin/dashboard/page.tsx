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
import { ADMIN_BRANCHES, getAdminBranch, persistAdminBranch, type AdminBranch } from "@/app/lib/admin-branch"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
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
import { ListFilter } from "lucide-react"
import { TableSkeletonRows } from "@/components/admin/table-skeleton-rows"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { useInitials } from "@/hooks/use-initials"
import { useRouter } from "next/navigation"
import { UseAdminStore } from "../../state/use-admin-store"
import { format } from "date-fns"
import { supabase } from "@/utils/supabase/client"
import { cn, formatStatus } from "@/lib/utils"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const tasks = [
  { label: "Review Lab Reports", sub: "3 patients pending", done: false },
  { label: "Sterilized Operatory 4", sub: "Completed 8:30 AM", done: true },
  { label: "Review Lab Reports", sub: "Low Stock Alert", done: false },
]

const maintenance = [
  {
    title: "X-Ray Unit A4",
    sub: "Calibration overdue by 4 days.",
    action: "Schedule Tech",
    accent: "border-primary",
    actionColor: "text-primary",
  },
  {
    title: "Autoclave Sterilizer",
    sub: "Filter replacement due in 48h.",
    action: null,
    accent: "border-amber-400",
    actionColor: "",
  },
]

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

export default function Page() {
  const { auth, handleGetSession } = UseAuthStore()
  const [taskState, setTaskState] = useState(tasks)
  const {
    handleGetAllAppointments,
    handleGetPatientMetrics,
    appointment,
    handleGetDailyRevenue,
    dailyRevenue,
    revenuePercentage,
    yesterdayRevenue,
    newPatients,
    completionRate,
    urgentAlerts,
    isFetching
  } = UseAdminStore()
  const getInitials = useInitials()
  const [date, setDate] = useState(new Date())
  const router = useRouter()
  const [branch, setBranch] = useState<AdminBranch>("sm")

  useEffect(() => {
    handleGetDailyRevenue(branch)
    handleGetPatientMetrics(branch)
    handleGetAllAppointments(branch)
  }, [branch, handleGetDailyRevenue, handleGetPatientMetrics, handleGetAllAppointments])

  useEffect(() => {
    setBranch(getAdminBranch())
  }, [])

  const handleBranchChange = (value: string) => {
    const selectedBranch = value as AdminBranch
    persistAdminBranch(selectedBranch)
    setBranch(selectedBranch)
  }

  const stats = [
    {
      label: "Daily Revenue",
      value: Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "PHP",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(dailyRevenue),
      badge: revenuePercentage > yesterdayRevenue ? `+${revenuePercentage}%` : `${revenuePercentage}%`,
      badgeClass: revenuePercentage > yesterdayRevenue
        ? "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50"
        : "bg-destructive/10 text-primary hover:bg-destructive/10",
    },
    {
      label: "New Patients",
      value: newPatients.toString(),
      badge: "This month",
      badgeClass: "bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/50",
    },
    {
      label: "Completion Rate",
      value: `${completionRate.toFixed(1)}%`,
      badge: completionRate >= 90 ? "Healthy" : "Needs attention",
      badgeClass: completionRate >= 90
        ? "bg-muted text-muted-foreground hover:bg-muted"
        : "bg-yellow-100 dark:bg-yellow-950/40 text-yellow-700 dark:text-yellow-300 hover:bg-yellow-100 dark:hover:bg-yellow-950/50",
    },
    {
      label: "Urgent Alerts",
      value: urgentAlerts.toString().padStart(2, "0"),
      badge: urgentAlerts > 0 ? "Action Required" : "All clear",
      badgeClass: urgentAlerts > 0
        ? "bg-primary/15 text-primary hover:bg-primary/15"
        : "bg-muted text-muted-foreground hover:bg-muted",
      danger: urgentAlerts > 0,
    },
  ]

  useEffect(() => {
    const channel = supabase
      .channel("public:appointment")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "appointment" },
        async () => {
          await handleGetAllAppointments(branch)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [branch])

  useEffect(() => {
    handleGetSession()
  }, [])

  const toggleTask = (index: number) => {
    setTaskState((prev) =>
      prev.map((t, i) => (i === index ? { ...t, done: !t.done } : t))
    )
  }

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

        <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-end justify-between gap-4 px-5 pb-6 pt-8 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-muted-foreground">{format(new Date(), "EEEE, MMMM d, yyyy")}</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Dashboard overview</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Welcome back, {auth?.name ?? "Dr Joe"}. Here&apos;s today&apos;s clinic activity.
              </p>
            </div>
            <Select value={branch} onValueChange={handleBranchChange}>
              <SelectTrigger aria-label="Select admin dashboard branch" className="w-44 bg-card">
                <SelectValue placeholder="Select branch" />
              </SelectTrigger>
              <SelectContent>
                {ADMIN_BRANCHES.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mx-auto grid w-full max-w-[1600px] grid-cols-1 items-start gap-5 px-5 pb-8 xl:grid-cols-[minmax(0,1fr)_320px] sm:px-8">
          {/* ------------------------------------------------------------ */}
          {/* Left column                                                  */}
          {/* ------------------------------------------------------------ */}
          <div className="flex min-w-0 flex-col gap-5">
            {/* Stat cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
              {stats.map((stat) => (
                <Card
                  key={stat.label}
                  className={cn(
                    "flex flex-col gap-3 rounded-lg border border-border bg-card p-5 shadow-sm",
                    stat.danger ? "border-l-4 border-l-red-600" : ""
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className={cn("text-sm", stat.danger ? "font-medium text-primary" : "text-muted-foreground")}>{stat.label}</p>
                    {isFetching ? <Skeleton className="h-5 w-20 rounded-full" /> : <Badge className={stat.badgeClass}>{stat.badge}</Badge>}
                  </div>
                  {isFetching ? <Skeleton className="h-9 w-32" /> : <p className={cn("text-3xl font-semibold tabular-nums tracking-tight", stat.danger ? "text-primary" : "text-foreground")}>{stat.value}</p>}
                </Card>
              ))}
            </div>

            {/* Today's appointments */}
            <Card className="flex-1 gap-0 overflow-hidden rounded-lg border border-border bg-card p-0 shadow-sm">
              <div className="flex items-center justify-between px-6 py-5 border-b">
                <h2 className="font-bold text-lg">Today&apos;s Appointment</h2>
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
                  {isFetching ? (
                    <TableSkeletonRows columns={4} rows={5} />
                  ) : appointment.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-16 text-center text-muted-foreground">
                        No appointments scheduled for today.
                      </TableCell>
                    </TableRow>
                  ) : (
                    appointment.map((appt) => (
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
                onMonthChange={setDate}
                showOutsideDays
                className="w-full"
              />
            </Card>
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
