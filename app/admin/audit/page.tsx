"use client"
import { AppSidebar } from "@/components/app-sidebar"
import { NavUser } from "@/components/nav-user"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Search,
  Download,
  PlusCircle,
  LineChart,
  AlertTriangle,
  UserCog,
} from "lucide-react"
import { cn, formatStatus } from "@/lib/utils"
import { UseAdminStore } from "../../state/use-admin-store"
import { format } from "date-fns"
import { TableSkeletonRows } from "@/components/admin/table-skeleton-rows"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

function initialsOf(name: string) {
  return name
    .replace("Dr. ", "")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

interface ReportLog {
  id: string
  action: string
  status: string
  created_at: string
  admin?: { name?: string; role?: string } | { name?: string; role?: string }[]
  user?: { name?: string } | { name?: string }[]
}

export default function AuditLogsPage() {
  const {
    handleGetAllAudit,
    audit,
    count,
    dataCount,
    todayActivity,
    criticalEvents,
    mostActiveUser,
    isFetching
  } = UseAdminStore()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [role, setRole] = useState("all")
  const [status, setStatus] = useState("all")
  const [dateRange, setDateRange] = useState("all")
  const [reportOpen, setReportOpen] = useState(false)
  const [reportLoading, setReportLoading] = useState(false)
  const [reportLogs, setReportLogs] = useState<ReportLog[]>([])

  useEffect(() => {
    handleGetAllAudit(page, { search, role, status, dateRange })
  }, [handleGetAllAudit, page, search, role, status, dateRange])

  const updateFilter = (update: () => void) => {
    setPage(1)
    update()
  }

  const summaryStats = [
    {
      label: "TODAY'S ACTIVITY",
      value: todayActivity.toString(),
      delta: "All audit actions today",
      deltaColor: "text-emerald-600 dark:text-emerald-300",
      icon: LineChart,
      iconColor: "text-primary",
    },
    {
      label: "CRITICAL EVENTS (24H)",
      value: criticalEvents.toString(),
      delta: criticalEvents > 0 ? "Requires immediate review" : "No critical events",
      deltaColor: criticalEvents > 0 ? "text-primary" : "text-emerald-600 dark:text-emerald-300",
      icon: AlertTriangle,
      iconColor: "text-primary",
    },
  ]

  const getReportLogs = async () => {
    const params = new URLSearchParams({
      page: "1",
      limit: "10000",
      search,
      role,
      status,
      dateRange,
    })
    const response = await fetch(`/api/admin/audit?${params.toString()}`)
    const result = await response.json()
    return (result.data ?? []) as ReportLog[]
  }

  const generateReport = async () => {
    setReportLoading(true)
    try {
      setReportLogs(await getReportLogs())
      setReportOpen(true)
    } finally {
      setReportLoading(false)
    }
  }

  const downloadReport = (logsToDownload: ReportLog[]) => {
    const csvValue = (value: string) => `"${value.replaceAll('"', '""')}"`
    const getJoinedName = (value: ReportLog["admin"] | ReportLog["user"]) => {
      const person = Array.isArray(value) ? value[0] : value
      return person?.name ?? ""
    }
    const rows = [
      ["Log ID", "Performed By", "Role", "Action", "Record Affected", "Date", "Status"],
      ...logsToDownload.map((log) => [
        log.id,
        getJoinedName(log.admin),
        (Array.isArray(log.admin) ? log.admin[0]?.role : log.admin?.role) ?? "",
        log.action,
        getJoinedName(log.user),
        format(new Date(log.created_at), "yyyy-MM-dd HH:mm:ss"),
        log.status,
      ]),
    ]
    const csv = rows.map((row) => row.map(csvValue).join(",")).join("\n")
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }))
    const link = document.createElement("a")
    link.href = url
    link.download = `audit-report-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const exportLogs = async () => {
    setReportLoading(true)
    try {
      downloadReport(await getReportLogs())
    } finally {
      setReportLoading(false)
    }
  }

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
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h1 className="text-2xl font-bold">Audit Logs</h1>
              <p className="text-muted-foreground mt-1">
                Monitor all system activities and administrative changes
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button variant="outline" className="font-medium" onClick={() => void exportLogs()} disabled={reportLoading}>
                <Download className="size-4" />
                Export Logs
              </Button>
              <Button
                className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
                onClick={() => void generateReport()}
                disabled={reportLoading}
              >
                <PlusCircle className="size-4" />
                {reportLoading ? "Generating..." : "Run Custom Report"}
              </Button>
            </div>
          </div>

          {/* Filters */}
          <Card className="mt-6 p-6 border-none shadow-none">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <p className="text-xs font-semibold text-muted-foreground tracking-wide mb-2">
                  SEARCH ACTIVITY
                </p>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input
                    autoComplete="off"
                    placeholder="ID, name or action..."
                    className="pl-9"
                    value={search}
                    onChange={(event) => updateFilter(() => setSearch(event.target.value))}
                  />
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground tracking-wide mb-2">
                  ROLE
                </p>
                <Select value={role} onValueChange={(value) => updateFilter(() => setRole(value))}>
                  <SelectTrigger className="w-full font-normal text-foreground">
                    <SelectValue placeholder="All Roles" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Roles</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="dentist">Dentist</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground tracking-wide mb-2">
                  STATUS
                </p>
                <Select value={status} onValueChange={(value) => updateFilter(() => setStatus(value))}>
                  <SelectTrigger className="w-full font-normal text-foreground">
                    <SelectValue placeholder="All Statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="warning">Warning</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground tracking-wide mb-2">
                  DATE RANGE
                </p>
                <Select value={dateRange} onValueChange={(value) => updateFilter(() => setDateRange(value))}>
                  <SelectTrigger className="w-full font-normal text-foreground">
                    <SelectValue placeholder="All Time" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Time</SelectItem>
                    <SelectItem value="today">Today</SelectItem>
                    <SelectItem value="7d">Last 7 Days</SelectItem>
                    <SelectItem value="30d">Last 30 Days</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </Card>

          {reportOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <Card className="w-full max-w-lg p-6 shadow-xl">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold">Custom Audit Report</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Generated from the current search and filter selections.
                    </p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => setReportOpen(false)} aria-label="Close report">
                    <span aria-hidden="true">&#215;</span>
                  </Button>
                </div>
                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg bg-muted/50 p-3">
                    <p className="text-xs text-muted-foreground">Total events</p>
                    <p className="mt-1 text-2xl font-bold">{reportLogs.length}</p>
                  </div>
                  <div className="rounded-lg bg-destructive/10 p-3">
                    <p className="text-xs text-muted-foreground">Critical</p>
                    <p className="mt-1 text-2xl font-bold text-primary">
                      {reportLogs.filter((log) => log.status === "critical").length}
                    </p>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-3">
                    <p className="text-xs text-muted-foreground">Date range</p>
                    <p className="mt-1 text-sm font-semibold">{dateRange === "all" ? "All time" : dateRange}</p>
                  </div>
                </div>
                <div className="mt-6 flex justify-end gap-3">
                  <Button variant="outline" onClick={() => setReportOpen(false)}>Close</Button>
                  <Button className="bg-primary text-primary-foreground hover:bg-primary/90" onClick={() => downloadReport(reportLogs)}>
                    <Download className="size-4" />
                    Download CSV
                  </Button>
                </div>
              </Card>
            </div>
          )}

          <Card className="mt-6 overflow-hidden border-none shadow-none p-0 gap-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Log ID</TableHead>
                  <TableHead>Performed By</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Record Affected</TableHead>
                  <TableHead>Date &amp; Time</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isFetching ? (
                  <TableSkeletonRows columns={7} rows={7} />
                ) : audit.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                      No audit activity matches the selected filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  audit.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="font-medium text-foreground uppercase">
                        #{log.id}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="size-9">
                            {log.admin.image ? (
                              <AvatarImage src={log.admin.image} alt={log.admin.name} />
                            ) : (
                              <AvatarFallback className="bg-muted text-xs font-semibold text-muted-foreground">
                                {initialsOf(log.admin?.name)}
                              </AvatarFallback>
                            )}
                          </Avatar>
                          <span className="font-medium text-foreground capitalize">{log.admin.name}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={cn(
                            "rounded-full capitalize",
                            log.admin.role === "admin" &&
                            "bg-purple-100 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800",
                            log.admin.role === "patient" &&
                            "bg-blue-100 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800",
                            log.admin.role === "dentist" &&
                            "bg-green-100 dark:bg-green-950/40 text-green-700 dark:text-green-300 border-green-200 dark:border-green-800"
                          )}
                        >
                          {log.admin.role}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className={cn("font-medium",)}>
                          {log.action}
                        </span>
                      </TableCell>
                      <TableCell>
                        <p className="text-foreground capitalize">{log.user?.name ?? "—"}</p>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{format(new Date(log.created_at), "MMM d, yyyy")}</TableCell>
                      <TableCell>
                        <Badge
                          className={cn(
                            "rounded-full gap-1.5 border capitalize",
                            log.status === "normal" &&
                            "bg-green-100 dark:bg-green-950/40 text-green-700 dark:text-green-300 border-green-200 dark:border-green-800",
                            log.status === "warning" &&
                            "bg-yellow-100 dark:bg-yellow-950/40 text-yellow-700 dark:text-yellow-300 border-yellow-200 dark:border-yellow-800",
                            log.status === "critical" &&
                            "bg-destructive/10 text-primary border-primary/20"
                          )}
                        >
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              log.status === "normal" && "bg-green-500",
                              log.status === "warning" && "bg-yellow-500",
                              log.status === "critical" && "bg-primary"
                            )}
                          />

                          {formatStatus(log.status)}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>

            {/* Pagination */}
            <div className="flex items-center justify-between px-6 py-4 bg-muted/50">
              <span className="text-sm text-muted-foreground">
                Showing {audit.length} of {dataCount} entries
              </span>
              <div className="flex items-center gap-2">
                <Button variant="outline" className="font-medium" onClick={() => setPage((prev) => prev - 1)} disabled={page === 1}>
                  Previous
                </Button>
                {Array.from({ length: count }).map((_, index) => (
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
                ))}
                <Button variant="outline" className="font-medium" onClick={() => setPage((prev) => prev + 1)} disabled={count === 0 || page === count}>
                  Next
                </Button>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
            {summaryStats.map((stat) => (
              <Card key={stat.label} className="p-5 border-none shadow-none">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-semibold text-muted-foreground tracking-wide">
                    {stat.label}
                  </p>
                  <stat.icon className={`size-4 ${stat.iconColor}`} />
                </div>
                <p className="text-3xl font-bold text-foreground">{stat.value}</p>
                <p className={cn("text-xs font-medium mt-1", stat.deltaColor)}>
                  {stat.delta}
                </p>
              </Card>
            ))}

            <Card className="p-5 border-none shadow-none">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-semibold text-muted-foreground tracking-wide">
                  MOST ACTIVE USER
                </p>
                <UserCog className="size-4 text-primary" />
              </div>
              <div className="flex items-center gap-3">
                <Avatar className="size-10">
                  {mostActiveUser?.image ? (
                    <AvatarImage src={mostActiveUser.image} alt={mostActiveUser.name} />
                  ) : (
                    <AvatarFallback className="bg-muted text-xs font-semibold text-muted-foreground">
                      {mostActiveUser ? initialsOf(mostActiveUser.name) : "--"}
                    </AvatarFallback>
                  )}
                </Avatar>
                <div>
                  <p className="font-semibold text-foreground">
                    {mostActiveUser?.name ?? "No activity yet"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {mostActiveUser ? `${mostActiveUser.actions} actions today` : "No actions today"}
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
