"use client"
import { useBranches } from "@/app/lib/branch-provider"
import { useEffect, useState } from "react"
import { AppSidebar } from "@/components/app-sidebar"
import { NavUser } from "@/components/nav-user"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Calendar, Download, Wallet, Users, CheckCircle2, Clock } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  AreaChart,
  Area,
  XAxis,
  ResponsiveContainer,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts"
import { useInitials } from "@/hooks/use-initials"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { getAdminBranch, ADMIN_BRANCH_KEY, type AdminBranch } from "@/app/lib/admin-branch"

type AnalyticsData = {
  summary: {
    revenue: number
    previousRevenue: number
    activePatients: number
    previousActivePatients: number
    treatmentSuccess: number
    previousTreatmentSuccess: number
    appointments: number
    previousAppointments: number
  }
  revenueData: { month: string; current: number; previous: number }[]
  demographics: { label: string; value: number; color: string }[]
  treatmentPopularity: { label: string; value: number }[]
  clinicalPerformance: { name: string; image: string | null; completed: number; total: number; percent: number }[]
}

const formatCurrency = (value: number) => `₱${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const formatDelta = (current: number, previous: number, suffix = "vs last period") => {
  if (previous === 0) return current === 0 ? "No change" : "+100% vs last period"
  const delta = ((current - previous) / previous) * 100
  return `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}% ${suffix}`
}

const emptyAnalytics: AnalyticsData = {
  summary: { revenue: 0, previousRevenue: 0, activePatients: 0, previousActivePatients: 0, treatmentSuccess: 0, previousTreatmentSuccess: 0, appointments: 0, previousAppointments: 0 },
  revenueData: [],
  demographics: [
    { label: "0–17", value: 0, color: "#0ea5e9" },
    { label: "18–39", value: 0, color: "#14b8a6" },
    { label: "40–59", value: 0, color: "#f59e0b" },
    { label: "60+", value: 0, color: "#8b5cf6" },
  ],
  treatmentPopularity: [],
  clinicalPerformance: [],
}

export default function AnalyticsPage() {
  const branches = useBranches()
  const [days, setDays] = useState(30)
  const [treatmentMetric, setTreatmentMetric] = useState<"volume" | "percentage">("volume")
  const [analytics, setAnalytics] = useState<AnalyticsData>(emptyAnalytics)
  const [isLoading, setIsLoading] = useState(true)
  const [branch, setBranch] = useState<AdminBranch>(() => getAdminBranch())
  const [loadError, setLoadError] = useState("")
  const getInitial = useInitials()

  useEffect(() => {
    let active = true
    fetch(`/api/admin/analytics?days=${days}&branch=${branch}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json()
        if (!response.ok || !result.data) throw new Error(result.error || "Unable to load analytics.")
        if (active) {
          setAnalytics(result.data)
          setLoadError("")
        }
      })
      .catch((error) => {
        if (!active) return
        console.error("Analytics request failed", error)
        setAnalytics(emptyAnalytics)
        setLoadError("")
      })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [branch, days])

  useEffect(() => {
    const syncBranch = (event: StorageEvent) => {
      if (event.key === ADMIN_BRANCH_KEY) {
        setBranch(getAdminBranch())
        setIsLoading(true)
      }
    }
    window.addEventListener("storage", syncBranch)
    return () => window.removeEventListener("storage", syncBranch)
  }, [])

  const { summary, demographics, treatmentPopularity, clinicalPerformance } = analytics
  const revenueData = analytics.revenueData
  const total = demographics.reduce((sum, demographic) => sum + demographic.value, 0)
  const summaryStats = [
    { label: "REVENUE", value: formatCurrency(summary.revenue), delta: formatDelta(summary.revenue, summary.previousRevenue), deltaPositive: summary.revenue >= summary.previousRevenue, icon: Wallet },
    { label: "ACTIVE PATIENTS", value: summary.activePatients.toLocaleString(), delta: formatDelta(summary.activePatients, summary.previousActivePatients), deltaPositive: summary.activePatients >= summary.previousActivePatients, icon: Users },
    { label: "COMPLETION RATE", value: `${summary.treatmentSuccess.toFixed(1)}%`, delta: formatDelta(summary.treatmentSuccess, summary.previousTreatmentSuccess), deltaPositive: summary.treatmentSuccess >= summary.previousTreatmentSuccess, icon: CheckCircle2 },
    { label: "APPOINTMENTS", value: summary.appointments.toLocaleString(), delta: formatDelta(summary.appointments, summary.previousAppointments), deltaPositive: summary.appointments >= summary.previousAppointments, icon: Clock },
  ]

  const treatmentTotal = treatmentPopularity.reduce((sum, treatment) => sum + treatment.value, 0)
  const treatmentChartData = treatmentPopularity.map((treatment) => ({
    ...treatment,
    displayValue: treatmentMetric === "volume"
      ? treatment.value
      : treatmentTotal === 0 ? 0 : Number(((treatment.value / treatmentTotal) * 100).toFixed(1)),
  }))

  const exportReport = () => {
    const rows: (string | number)[][] = [
      ["Analytics report", `Last ${days} days`],
      [],
      ["Summary"],
      ["Metric", "Value", "Previous period"],
      ["Revenue", formatCurrency(summary.revenue), formatCurrency(summary.previousRevenue)],
      ["Active patients", summary.activePatients, summary.previousActivePatients],
      ["Completion rate", `${summary.treatmentSuccess.toFixed(1)}%`, `${summary.previousTreatmentSuccess.toFixed(1)}%`],
      ["Appointments", summary.appointments, summary.previousAppointments],
      [],
      ["Revenue chart data"],
      ["Period", "Current revenue", "Previous revenue"],
      ...revenueData.map((point) => [point.month, point.current, point.previous]),
      [],
      ["Demographics chart data"],
      ["Age group", "Patients", "Percentage"],
      ...demographics.map((demographic) => [demographic.label, demographic.value, total === 0 ? 0 : Number(((demographic.value / total) * 100).toFixed(1))]),
      [],
      ["Treatment chart data"],
      ["Treatment", "Volume", "Percentage"],
      ...treatmentPopularity.map((treatment) => [treatment.label, treatment.value, treatmentTotal === 0 ? 0 : Number(((treatment.value / treatmentTotal) * 100).toFixed(1))]),
      [],
      ["Clinical performance chart data"],
      ["Practitioner", "Completed", "Total appointments", "Completion percentage"],
      ...clinicalPerformance.map((doctor) => [doctor.name, doctor.completed, doctor.total, Number(doctor.percent.toFixed(1))]),
    ]
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n")
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = `analytics-${days}-days.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="bg-background">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border bg-card transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
          </div>
          <div className="flex justify-end px-4">
            <NavUser />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] p-3 sm:p-6 lg:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Reporting</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">Advanced analytics</h1>
      <p className="mt-1 text-sm text-muted-foreground">Live data for the {branches.find(item => item.value === branch)?.label ?? branch} clinic.</p>
            </div>
            <div className="flex items-center gap-3">
              <Select value={String(days)} onValueChange={(value) => { setIsLoading(true); setDays(Number(value)) }}>
                <SelectTrigger className="h-10 font-medium">
                  <Calendar className="size-4" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">Last 30 Days</SelectItem>
                  <SelectItem value="90">Last 90 Days</SelectItem>
                  <SelectItem value="180">Last 180 Days</SelectItem>
                  <SelectItem value="365">Last 365 Days</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" className="border-border bg-card font-medium" onClick={exportReport}>
                <Download className="size-4" />
                Export Report
              </Button>
            </div>
          </div>

          {loadError ? <p role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{loadError}</p> : null}

          {/* Summary stat cards */}
          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {summaryStats.map((stat) => (
              <Card key={stat.label} className="gap-3 rounded-lg border border-border bg-card p-5 shadow-sm ring-0">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium tracking-wide text-muted-foreground">{stat.label}</p>
                  <stat.icon className="size-4 text-muted-foreground" />
                </div>
                {isLoading ? <Skeleton className="h-8 w-28" /> : <p className="text-2xl font-bold text-foreground">{stat.value}</p>}
                {isLoading ? <Skeleton className="h-3 w-24" /> : <p className={cn("text-xs font-medium", stat.deltaPositive ? "text-emerald-700 dark:text-emerald-300" : "text-primary")}>{stat.delta}</p>}
              </Card>
            ))}
          </div>

          {/* Revenue trend + demographics */}
          <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(340px,0.8fr)]">
            <Card className="gap-5 rounded-lg border border-border bg-card p-5 shadow-sm ring-0 lg:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div><h2 className="font-semibold text-foreground">Revenue trend</h2><p className="mt-0.5 text-xs text-muted-foreground">Paid collections in the selected period and the previous period</p></div>
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-primary" />
                  Selected period
                </div>
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-border" />
                  Previous period
                </div>
                </div>
              </div>
              <div className="h-[340px]">
                {isLoading ? <Skeleton className="h-full w-full" /> : <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={revenueData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="currentFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.25} />
                        <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey="month"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                    />
                    <Tooltip
                      formatter={(value) => formatCurrency(Number(value ?? 0))}
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid var(--border)",
                        backgroundColor: "var(--popover)",
                        color: "var(--popover-foreground)",
                        fontSize: 12,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="previous"
                      stroke="var(--border)"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      fill="transparent"
                    />
                    <Area
                      type="monotone"
                      dataKey="current"
                      stroke="var(--primary)"
                      strokeWidth={2.5}
                      fill="url(#currentFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>}
              </div>
            </Card>

            <Card className="gap-4 rounded-lg border border-border bg-card p-5 shadow-sm ring-0 lg:p-6">
              <div><h2 className="font-semibold text-foreground">Patient age mix</h2><p className="mt-0.5 text-xs text-muted-foreground">Patients with a recorded birthdate at this branch</p></div>

              <div className="relative h-[220px] mt-4">
                {isLoading ? <Skeleton className="mx-auto size-[200px] rounded-full" /> : <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={demographics}
                      dataKey="value"
                      nameKey="label"
                      innerRadius={70}
                      outerRadius={100}
                      paddingAngle={2}
                      startAngle={90}
                      endAngle={-270}
                    >
                      {demographics.map((d) => (
                        <Cell key={d.label} fill={d.color} stroke="none" />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>}
                {!isLoading ? <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <p className="text-3xl font-bold text-foreground">{total.toLocaleString()}</p>
                  <p className="text-xs font-medium text-muted-foreground tracking-wide">TOTAL</p>
                </div> : null}
              </div>

              {isLoading ? <div className="mt-4 flex flex-col gap-3">{Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-5 w-full" />)}</div> : <div className="flex flex-col gap-3 mt-4">
                {demographics.map((d) => (
                  <div key={d.label} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span
                        className="size-2.5 rounded-full"
                        style={{ backgroundColor: d.color }}
                      />
                      <span className="text-foreground">{d.label}</span>
                    </div>
                    <span className="text-right text-xs text-muted-foreground"><span className="font-semibold text-foreground">{d.value}</span> · {total === 0 ? "0.0" : ((d.value / total) * 100).toFixed(1)}%</span>
                  </div>
                ))}
              </div>}
            </Card>
          </div>

          {/* Treatment popularity + clinical performance */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
            <Card className="gap-5 rounded-lg border border-border bg-card p-5 shadow-sm ring-0 lg:p-6">
              <div className="flex items-center justify-between mb-1">
                <h2 className="font-semibold text-foreground">Treatment popularity</h2>
                <Select value={treatmentMetric} onValueChange={(value: "volume" | "percentage") => setTreatmentMetric(value)}>
                  <SelectTrigger className="h-9 font-medium">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="volume">Volume</SelectItem>
                    <SelectItem value="percentage">Percentage</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <p className="-mt-4 text-xs text-muted-foreground mb-1">
                Scheduled, non-cancelled treatments in the selected period
              </p>

              {isLoading ? <div className="flex flex-col gap-5">{Array.from({ length: 5 }, (_, index) => <div key={index} className="space-y-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-2.5 w-full" /></div>)}</div> : <div className="flex flex-col gap-5">
                {treatmentChartData.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No appointments in this period.</p> : treatmentChartData.map((t) => (
                  <div key={t.label}>
                    <div className="flex items-center justify-between mb-2">
                      <p className="font-semibold text-foreground capitalize">{t.label}</p>
                      <p className="font-semibold text-foreground">{t.displayValue}{treatmentMetric === "percentage" ? "%" : ""}</p>
                    </div>
                    <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${treatmentChartData.length ? (t.displayValue / (Math.max(...treatmentChartData.map((treatment) => treatment.displayValue)) || 1)) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>}
            </Card>

            <Card className="gap-5 rounded-lg border border-border bg-card p-5 shadow-sm ring-0 lg:p-6">
              <h2 className="font-semibold text-foreground">Clinical performance</h2>
              <p className="-mt-4 text-xs text-muted-foreground mb-1">
                Appointment completion by practitioner
              </p>

              {isLoading ? <div className="flex flex-col gap-6">{Array.from({ length: 4 }, (_, index) => <div key={index} className="flex items-center gap-4"><Skeleton className="size-11 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-2.5 w-full" /></div></div>)}</div> : <div className="flex flex-col gap-6">
                {clinicalPerformance.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No practitioner appointments in this period.</p> : clinicalPerformance.map((doc) => (
                  <div key={doc.name} className="flex items-center gap-4">
                    <Avatar className="size-11 shrink-0">
                      {doc.image 
                      ? <AvatarImage src={doc.image} alt={doc.name} />
                      : <AvatarFallback>{getInitial(doc.name)}</AvatarFallback>}
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-foreground capitalize">{doc.name}</p>
                        <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-300 shrink-0">
                          {doc.percent.toFixed(1)}% complete
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden mt-2">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${doc.percent}%` }}
                        />
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {doc.completed} of {doc.total} appointments completed
                      </p>
                    </div>
                  </div>
                ))}
              </div>}
            </Card>
          </div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
