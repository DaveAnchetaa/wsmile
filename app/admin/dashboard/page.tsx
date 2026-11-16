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
    accent: "border-red-500",
    actionColor: "text-red-600",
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
  pending: "bg-yellow-100 text-yellow-600 hover:bg-yellow-100",
  confirmed: "bg-blue-100 text-blue-600 hover:bg-blue-100",
  in_progress: "bg-purple-100 text-purple-600 hover:bg-purple-100",
  completed: "bg-green-100 text-green-600 hover:bg-green-100",
  cancelled: "bg-red-100 text-red-600 hover:bg-red-100",
  rescheduled: "bg-orange-100 text-orange-600 hover:bg-orange-100",
  no_show: "bg-gray-200 text-gray-700 hover:bg-gray-200",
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
        ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100"
        : "bg-red-100 text-red-700 hover:bg-red-100",
    },
    {
      label: "New Patients",
      value: newPatients.toString(),
      badge: "This month",
      badgeClass: "bg-blue-100 text-blue-700 hover:bg-blue-100",
    },
    {
      label: "Completion Rate",
      value: `${completionRate.toFixed(1)}%`,
      badge: completionRate >= 90 ? "Healthy" : "Needs attention",
      badgeClass: completionRate >= 90
        ? "bg-gray-100 text-gray-600 hover:bg-gray-100"
        : "bg-yellow-100 text-yellow-700 hover:bg-yellow-100",
    },
    {
      label: "Urgent Alerts",
      value: urgentAlerts.toString().padStart(2, "0"),
      badge: urgentAlerts > 0 ? "Action Required" : "All clear",
      badgeClass: urgentAlerts > 0
        ? "bg-red-200 text-red-700 hover:bg-red-200"
        : "bg-gray-100 text-gray-600 hover:bg-gray-100",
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
      <SidebarInset className="bg-[#f5f6f7]">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-gray-200 bg-white px-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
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
              <p className="text-sm font-medium text-gray-500">{format(new Date(), "EEEE, MMMM d, yyyy")}</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-gray-900">Dashboard overview</h1>
              <p className="mt-1 text-sm text-gray-500">
                Welcome back, {auth?.name ?? "Dr Joe"}. Here&apos;s today&apos;s clinic activity.
              </p>
            </div>
            <Select value={branch} onValueChange={handleBranchChange}>
              <SelectTrigger aria-label="Select admin dashboard branch" className="w-44 bg-white">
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
                    "flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-5 shadow-sm",
                    stat.danger ? "border-l-4 border-l-red-600" : ""
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className={cn("text-sm", stat.danger ? "font-medium text-red-700" : "text-gray-500")}>{stat.label}</p>
                    {isFetching ? <Skeleton className="h-5 w-20 rounded-full" /> : <Badge className={stat.badgeClass}>{stat.badge}</Badge>}
                  </div>
                  {isFetching ? <Skeleton className="h-9 w-32" /> : <p className={cn("text-3xl font-semibold tabular-nums tracking-tight", stat.danger ? "text-red-700" : "text-gray-900")}>{stat.value}</p>}
                </Card>
              ))}
            </div>

            {/* Today's appointments */}
            <Card className="flex-1 gap-0 overflow-hidden rounded-lg border border-gray-200 bg-white p-0 shadow-sm">
              <div className="flex items-center justify-between px-6 py-5 border-b">
                <h2 className="font-bold text-lg">Today&apos;s Appointment</h2>
                <Button
                  variant="link"
                  className="text-red-600 font-semibold text-sm hover:text-red-700 px-0"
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
                      <TableCell colSpan={4} className="py-16 text-center text-gray-500">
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
                        <TableCell className="text-gray-600">
                          {format(new Date(appt.appointment_date), "h:mm a")}
                        </TableCell>
                        <TableCell className="text-gray-600">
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
                          <Badge className={cn("rounded-full capitalize", statusStyles[appt.status] ?? "bg-gray-100 text-gray-600 hover:bg-gray-100")}>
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
            <Card className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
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
