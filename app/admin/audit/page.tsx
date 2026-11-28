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
import { format } from "date-fns"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { MockAuditEntry } from "@/app/lib/admin-mock-data"
import { toast } from "sonner"

type AuditEntry = MockAuditEntry & { resource: string; record_id: string | null; branch: string | null; details: Record<string, unknown> }

function initialsOf(name: string) {
  return name
    .replace("Dr. ", "")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

export default function AuditLogsPage() {
  const [allAuditEntries, setAllAuditEntries] = useState<AuditEntry[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [role, setRole] = useState("all")
  const [status, setStatus] = useState("all")
  const [dateRange, setDateRange] = useState("all")
  const [reportOpen, setReportOpen] = useState(false)
  const [reportLogs, setReportLogs] = useState<AuditEntry[]>([])
  const reportLoading = false

  useEffect(() => {
    let active = true
    fetch("/api/admin/audit", { cache: "no-store" })
      .then(async response => {
        const result = await response.json()
        if (!response.ok || !Array.isArray(result.entries)) throw new Error(result.error || "Unable to load audit logs.")
        if (active) setAllAuditEntries(result.entries as AuditEntry[])
      })
      .catch(error => { if (active) toast.error(error instanceof Error ? error.message : "Unable to load audit logs.") })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [])

  const updateFilter = (update: () => void) => {
    setPage(1)
    update()
  }

  const now = new Date()
  const filteredAuditEntries = allAuditEntries.filter((log) => {
    const searchableText = `${log.id} ${log.admin.name} ${log.action} ${log.resource} ${log.record_id ?? ""} ${log.user?.name ?? ""}`.toLowerCase()
    const logDate = new Date(log.created_at)
    const ageInDays = (now.getTime() - logDate.getTime()) / (24 * 60 * 60 * 1000)
    return (
      (!search.trim() || searchableText.includes(search.trim().toLowerCase()))
      && (role === "all" || log.admin.role === role)
      && (status === "all" || log.status === status)
      && (dateRange === "all"
        || (dateRange === "today" && logDate.toDateString() === now.toDateString())
        || (dateRange === "7d" && ageInDays <= 7)
        || (dateRange === "30d" && ageInDays <= 30))
    )
  })
  const dataCount = filteredAuditEntries.length
  const count = Math.ceil(dataCount / 10)
  const audit = filteredAuditEntries.slice((page - 1) * 10, page * 10)
  const todayActivity = allAuditEntries.filter((log) => new Date(log.created_at).toDateString() === now.toDateString()).length
  const criticalEvents = allAuditEntries.filter((log) => (
    log.status === "critical" && now.getTime() - new Date(log.created_at).getTime() <= 24 * 60 * 60 * 1000
  )).length
  const todayByUser = allAuditEntries.filter(log => new Date(log.created_at).toDateString() === now.toDateString())
    .reduce((totals, log) => totals.set(log.admin.id, { log, count: (totals.get(log.admin.id)?.count ?? 0) + 1 }), new Map<string, { log: AuditEntry; count: number }>())
  const mostActive = [...todayByUser.values()].sort((a, b) => b.count - a.count)[0]
  const mostActiveUser = mostActive
    ? { name: mostActive.log.admin.name, image: mostActive.log.admin.image ?? undefined, actions: mostActive.count }
    : null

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

  const getReportLogs = () => filteredAuditEntries

  const generateReport = () => {
    setReportLogs(getReportLogs())
    setReportOpen(true)
  }

  const downloadReport = (logsToDownload: AuditEntry[]) => {
    const csvValue = (value: string) => `"${value.replaceAll('"', '""')}"`
    const getJoinedName = (value: AuditEntry["admin"] | AuditEntry["user"]) => {
      const person = Array.isArray(value) ? value[0] : value
      return person?.name ?? ""
    }
    const rows = [
      ["Log ID", "Performed By", "Role", "Action", "Resource", "Record ID", "Record Affected", "Branch", "Details", "Date", "Status"],
      ...logsToDownload.map((log) => [
        log.id,
        getJoinedName(log.admin),
        (Array.isArray(log.admin) ? log.admin[0]?.role : log.admin?.role) ?? "",
        log.action,
        log.resource,
        log.record_id ?? "",
        getJoinedName(log.user),
        log.branch ?? "",
        JSON.stringify(log.details ?? {}),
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

  const exportLogs = () => {
    downloadReport(getReportLogs())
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
              <p className="text-muted-foreground mt-1">Live audit records for admin changes across clinic records.</p>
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
                {isLoading ? (
                  <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">Loading audit activity…</TableCell></TableRow>
                ) : audit.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                      No audit activity matches the selected filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  audit.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="font-medium text-foreground uppercase" title={log.id}>
                        #{log.id.slice(0, 8)}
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
                        <p className="text-foreground capitalize">{log.resource || "—"}</p>
                        {log.user?.name && <p className="mt-0.5 text-xs text-muted-foreground">{log.user.name}</p>}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{format(new Date(log.created_at), "MMM d, yyyy h:mm a")}</TableCell>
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
