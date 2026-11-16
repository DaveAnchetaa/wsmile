"use client"

import { FormEvent, useCallback, useEffect, useRef, useState } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"
import { differenceInYears, format, startOfDay } from "date-fns"
import { Cake, CalendarDays, CalendarPlus, Clock3, FileText, ImagePlus, Loader2, Mail, Pencil, RotateCcw, Trash2, TriangleAlert, Upload, X } from "lucide-react"
import { AppNavbar } from "@/components/nav-menu"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Calendar } from "@/components/ui/calendar"
import { Skeleton } from "@/components/ui/skeleton"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { TeethViewer } from "@/components/dental-simulation/teeth-viewer"
import { formatStatus } from "@/lib/utils"
import { PatientRiskAssessment } from "@/components/dentist/patient-risk-assessment"
import { LOWER_PERMANENT_TOOTH_ORDER, LOWER_PRIMARY_TOOTH_ORDER, UPPER_PERMANENT_TOOTH_ORDER, UPPER_PRIMARY_TOOTH_ORDER } from "@/lib/dental/tooth-numbering"
import { ADMIN_BRANCHES } from "@/app/lib/admin-branch"

type Patient = { id: string; name: string; email: string; image: string | null; birthdate: string | null; status: string }
type Appointment = { id: string; appointmentDate: string | null; treatment: string | null; method: string | null; status: string; priority: string | null }
type Alert = { id: string; label: string; value: string; severity: "info" | "important" | "critical" }
type Note = { id: string; content: string; created_at: string; updated_at: string }
type Xray = { id: string; file_name: string; image_url: string; created_at: string }
type Bill = { id: string; bill: string | null; status: string; payment_method: string; paid_at: string | null; created_at: string; appointment: { treatment: string | null } | { treatment: string | null }[] | null }
type Profile = { patient: Patient; appointments: Appointment[]; medicalAlerts: Alert[]; notes: Note[]; xrays: Xray[]; billing: Bill[]; chartExplanation: string | null }
type DeleteTarget = { id: string; label: string; type: "alert" | "note" | "xray" }
type NewAppointmentDraft = { appointmentDate: string; branch: string; method: string; priority: string; treatment: string }

function manilaDateTimeValue(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date)
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ""
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`
}

function defaultAppointmentDraft(): NewAppointmentDraft {
  const tomorrow = manilaDateTimeValue(new Date(Date.now() + 24 * 60 * 60 * 1000)).slice(0, 10)
  return { appointmentDate: `${tomorrow}T09:00`, branch: "sm", method: "in-person", priority: "routine", treatment: "" }
}

const appointmentTimes = Array.from({ length: 24 }, (_, index) => {
  const totalMinutes = 7 * 60 + index * 30
  const hour = Math.floor(totalMinutes / 60)
  const minute = totalMinutes % 60
  const hour12 = hour % 12 || 12
  return { value: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`, label: `${hour12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}` }
})

function calendarDateFromValue(value: string) {
  const [year, month, day] = value.split("-").map(Number)
  return year && month && day ? new Date(year, month - 1, day) : undefined
}

const tabs = ["Treatment Plan", "Risk & Prevention", "Dental Chart", "3D Simulation", "Billing History", "Notes"]
const initialAlert = { label: "", value: "", severity: "important" as Alert["severity"] }
const initials = (name: string) => name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase()
const statusLabel = formatStatus
const amountFormatter = new Intl.NumberFormat("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const treatmentStatusOptions = [
  { value: "pending", label: "Pending", dot: "bg-amber-500", trigger: "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-50" },
  { value: "confirmed", label: "Confirmed", dot: "bg-blue-500", trigger: "border-blue-200 bg-blue-50 text-blue-900 hover:bg-blue-50" },
  { value: "in_progress", label: "In progress", dot: "bg-violet-500", trigger: "border-violet-200 bg-violet-50 text-violet-900 hover:bg-violet-50" },
  { value: "completed", label: "Completed", dot: "bg-emerald-500", trigger: "border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-50" },
  { value: "cancelled", label: "Cancelled", dot: "bg-rose-500", trigger: "border-rose-200 bg-rose-50 text-rose-900 hover:bg-rose-50" },
  { value: "rescheduled", label: "Rescheduled", dot: "bg-sky-500", trigger: "border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-50" },
  { value: "no_show", label: "No show", dot: "bg-gray-500", trigger: "border-gray-200 bg-gray-50 text-gray-800 hover:bg-gray-50" },
] as const
const treatmentStatusStyles = Object.fromEntries(treatmentStatusOptions.map((option) => [option.value, option]))

function appointmentTreatment(bill: Bill) {
  const appointment = Array.isArray(bill.appointment) ? bill.appointment[0] : bill.appointment
  return (appointment?.treatment || "Appointment")
    .trim()
    .replace(/\bsugery\b/gi, "surgery")
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function paymentMethodLabel(method: string) {
  const labels: Record<string, string> = {
    debit_card: "Debit card",
    credit_card: "Credit card",
    bank_transfer: "Bank transfer",
    gcash: "GCash",
    paymaya: "Maya",
    cash: "Cash",
  }
  return labels[method.toLowerCase()] ?? statusLabel(method)
}

function billingStatusClass(status: string) {
  const value = status.toLowerCase()
  if (["paid", "completed"].includes(value)) return "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50"
  if (["unpaid", "pending"].includes(value)) return "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-50"
  if (["overdue", "failed", "cancelled"].includes(value)) return "border-red-200 bg-red-50 text-red-700 hover:bg-red-50"
  return "border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-50"
}

const toothConditions = [
  { key: "decayed", label: "Decayed / Urgent", color: "#dc2626" },
  { key: "missing", label: "Missing Tooth", color: "#9ca3af" },
  { key: "bridge", label: "Bridge Pontic", color: "#86efac" },
  { key: "reset", label: "Reset Action", color: "#fca5a5" },
  { key: "attrition", label: "Attrition", color: "#9333ea" },
  { key: "mobile", label: "Mobile", color: "#b45309" },
  { key: "partial", label: "Partially Impacted", color: "#d6b98c" },
  { key: "extraction", label: "For Extraction", color: "#f59e0b" },
  { key: "caries", label: "Recurrent Caries", color: "#991b1b" },
  { key: "filled", label: "Filled / Composite", color: "#1d4ed8" },
  { key: "implant", label: "Implant", color: "#0d9488" },
  { key: "abutment", label: "Abutment", color: "#166534" },
  { key: "abrasion", label: "Abrasion", color: "#f87171" },
  { key: "abfraction", label: "Abfraction", color: "#7f1d1d" },
  { key: "impacted", label: "Impacted", color: "#92400e" },
  { key: "unerupted", label: "Unerupted", color: "#fde68a" },
  { key: "rct", label: "RCT Treated", color: "#14b8a6" },
  { key: "healthy", label: "Healthy / Sound", color: "#e5e7eb" },
] as const

type ConditionKey = (typeof toothConditions)[number]["key"]
const toothSurfaces = ["mesial", "distal", "buccal", "lingual", "occlusal"] as const
type ToothSurface = (typeof toothSurfaces)[number]
const surfaceLabels: Record<ToothSurface, string> = {
  mesial: "Mesial", distal: "Distal", buccal: "Buccal / facial", lingual: "Lingual / palatal", occlusal: "Occlusal / incisal",
}

const upperLabial = UPPER_PRIMARY_TOOTH_ORDER
const upperLingual = UPPER_PERMANENT_TOOTH_ORDER
const lowerLingual = LOWER_PERMANENT_TOOTH_ORDER
const lowerLabial = LOWER_PRIMARY_TOOTH_ORDER

function conditionColor(key: ConditionKey | undefined) {
  return toothConditions.find((c) => c.key === key)?.color ?? "#e5e7eb"
}

function Tooth({
  number,
  condition,
  onSelect,
}: {
  number: number
  condition: Partial<Record<ToothSurface, ConditionKey>> | undefined
  onSelect: (surface: ToothSurface) => void
}) {
  const positions: (ToothSurface | null)[] = [null, "lingual", null, "mesial", "occlusal", "distal", null, "buccal", null]
  return (
    <div className="flex flex-col items-center gap-1 group">
      <span className="text-[11px] font-semibold text-gray-700">{number}</span>
      <span className="grid grid-cols-3 grid-rows-3 gap-[2px] rounded-sm p-0.5 transition-transform group-hover:scale-110">
        {positions.map((surface, index) => {
          if (!surface) return <span key={`empty-${index}`} className="size-3" />
          const conditionKey = condition?.[surface]
          const conditionLabel = toothConditions.find((item) => item.key === conditionKey)?.label ?? "Healthy / Sound"
          return <Tooltip key={surface}>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => onSelect(surface)}
                aria-label={`Tooth ${number}, ${surfaceLabels[surface]}: ${conditionLabel}`}
                className="size-3 rounded-[2px] border border-gray-400 hover:ring-2 hover:ring-red-300 focus-visible:outline-2 focus-visible:outline-red-600"
                style={{ backgroundColor: conditionColor(conditionKey) }}
              />
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={6} className="max-w-56 text-center">
              Tooth {number} · {surfaceLabels[surface]}: {conditionLabel}
            </TooltipContent>
          </Tooltip>
        })}
      </span>
    </div>
  )
}

function DentalChart({ patientId }: { patientId: string }) {
  const [toothStatus, setToothStatus] = useState<Record<number, Partial<Record<ToothSurface, ConditionKey>>>>({})
  const [activeCondition, setActiveCondition] = useState<ConditionKey | null>(null)
  const [loadingChart, setLoadingChart] = useState(true)
  const [savingChart, setSavingChart] = useState(false)
  const [chartError, setChartError] = useState("")

  useEffect(() => {
    let cancelled = false
    async function loadChart() {
      setLoadingChart(true)
      setChartError("")
      try {
        const response = await fetch(`/api/dentist/patients/${encodeURIComponent(patientId)}/dental-chart`)
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? "Unable to load dental chart")
        if (!cancelled) {
          const status: Record<number, Partial<Record<ToothSurface, ConditionKey>>> = {}
          for (const tooth of data.teeth ?? []) {
            if (toothSurfaces.includes(tooth.surface)) {
              status[tooth.tooth_number] ??= {}
              status[tooth.tooth_number][tooth.surface as ToothSurface] = tooth.condition
            }
          }
          setToothStatus(status)
        }
      } catch (error) {
        if (!cancelled) setChartError(error instanceof Error ? error.message : "Unable to load dental chart")
      } finally {
        if (!cancelled) setLoadingChart(false)
      }
    }
    void loadChart()
    return () => { cancelled = true }
  }, [patientId])

  const paintTooth = async (tooth: number, surface: ToothSurface) => {
    if (!activeCondition || savingChart || loadingChart) return
    const previous = toothStatus[tooth]?.[surface]
    const nextCondition = previous === activeCondition ? null : activeCondition
    setToothStatus((current) => {
      const next = { ...current }
      next[tooth] = { ...next[tooth] }
      if (nextCondition === null) {
        delete next[tooth][surface]
        if (Object.keys(next[tooth]).length === 0) delete next[tooth]
      } else next[tooth][surface] = nextCondition
      return next
    })
    setSavingChart(true)
    setChartError("")
    try {
      const response = await fetch(`/api/dentist/patients/${encodeURIComponent(patientId)}/dental-chart`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toothNumber: tooth, surface, condition: nextCondition }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Unable to save dental chart")
      window.dispatchEvent(new Event("dental-chart-updated"))
    } catch (error) {
      setToothStatus((current) => {
        const next = { ...current }
        next[tooth] = { ...next[tooth] }
        if (previous === undefined) {
          delete next[tooth][surface]
          if (Object.keys(next[tooth]).length === 0) delete next[tooth]
        } else next[tooth][surface] = previous
        return next
      })
      setChartError(error instanceof Error ? error.message : "Unable to save dental chart")
    } finally { setSavingChart(false) }
  }

  const resetChart = async () => {
    if (savingChart || loadingChart) return
    const previous = toothStatus
    setToothStatus({})
    setSavingChart(true)
    setChartError("")
    try {
      const response = await fetch(`/api/dentist/patients/${encodeURIComponent(patientId)}/dental-chart`, { method: "DELETE" })
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error ?? "Unable to reset dental chart")
      }
      window.dispatchEvent(new Event("dental-chart-updated"))
    } catch (error) {
      setToothStatus(previous)
      setChartError(error instanceof Error ? error.message : "Unable to reset dental chart")
    } finally { setSavingChart(false) }
  }

  const rows: { label: string; teeth: readonly number[] }[] = [
    { label: "UPPER LABIAL", teeth: upperLabial },
    { label: "UPPER LINGUAL", teeth: upperLingual },
    { label: "LOWER LINGUAL", teeth: lowerLingual },
    { label: "LOWER LABIAL", teeth: lowerLabial },
  ]

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-gray-950">Clinical Odontogram</h2>
          <p className="mt-1 text-sm text-muted-foreground">Interactive anatomical dental mapping</p>
        </div>
        <Button type="button" variant="secondary" className="bg-red-50 text-red-600 hover:bg-red-100" onClick={() => void resetChart()} disabled={savingChart || loadingChart}>
          {savingChart ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="size-4" />}
          {savingChart ? "Saving..." : "Reset Chart"}
        </Button>
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        Each tooth has five independently selectable surfaces: mesial, distal, buccal, lingual, and occlusal / incisal. Select a condition below, then click a surface to apply it.
      </p>

      {chartError ? <p role="alert" className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{chartError}</p> : null}
      {loadingChart ? <div className="mt-8 space-y-8" aria-label="Loading dental chart">{Array.from({ length: 4 }, (_, row) => <div key={row} className="space-y-4"><Skeleton className="mx-auto h-6 w-32 rounded-full" /><div className="flex flex-wrap justify-center gap-4">{Array.from({ length: row % 2 === 0 ? 10 : 16 }, (_, tooth) => <div key={tooth} className="space-y-2"><Skeleton className="mx-auto h-3 w-5" /><Skeleton className="size-10 rounded-sm" /></div>)}</div></div>)}</div> : null}

      {activeCondition && (
        <p className="mt-4 rounded-lg bg-gray-50 px-4 py-2 text-sm text-gray-600">
          Click a tooth to mark it as <span className="font-semibold">{toothConditions.find((c) => c.key === activeCondition)?.label}</span>. Click the same status again in the legend to stop painting.
        </p>
      )}

      {!loadingChart ? <><div className="mt-8 flex flex-col items-center gap-8">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-col items-center gap-4 w-full">
            <span className="rounded-full bg-gray-100 px-4 py-1.5 text-xs font-semibold tracking-wide text-gray-600">
              {row.label}
            </span>
            <div className="flex flex-wrap justify-center gap-4">
              {row.teeth.map((tooth) => (
                <Tooth
                  key={tooth}
                  number={tooth}
                  condition={toothStatus[tooth]}
                  onSelect={(surface) => void paintTooth(tooth, surface)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-10">
        <div className="flex items-center gap-2 border-l-4 border-red-600 pl-3">
          <h3 className="text-sm font-bold uppercase tracking-wide text-gray-900">Clinical Status Legend</h3>
        </div>
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-6 gap-y-4">
          {toothConditions.map((condition) => (
            <button
              key={condition.key}
              type="button"
              onClick={() => setActiveCondition((prev) => (prev === condition.key ? null : condition.key))}
              className={cn(
                "text-left rounded-md px-1 py-1 transition-colors",
                activeCondition === condition.key ? "bg-gray-100" : "hover:bg-gray-50"
              )}
            >
              <span
                className="block h-1.5 w-full rounded-full"
                style={{ backgroundColor: condition.color }}
              />
              <span className="mt-1.5 block text-xs text-gray-600">{condition.label}</span>
            </button>
          ))}
        </div>
      </div></> : null}
    </div>
  )
}

export default function PatientProfilePage() {
  const { id } = useParams<{ id: string }>()
  const fileInput = useRef<HTMLInputElement>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [savingAppointmentId, setSavingAppointmentId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [chartExplanationDraft, setChartExplanationDraft] = useState("")
  const [editingChartExplanation, setEditingChartExplanation] = useState(false)
  const [noteDraft, setNoteDraft] = useState("")
  const [editingNote, setEditingNote] = useState<string | null>(null)
  const [alertDraft, setAlertDraft] = useState(initialAlert)
  const [editingAlert, setEditingAlert] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const [newAppointmentOpen, setNewAppointmentOpen] = useState(false)
  const [appointmentCalendarOpen, setAppointmentCalendarOpen] = useState(false)
  const [newAppointmentSaving, setNewAppointmentSaving] = useState(false)
  const [newAppointmentDraft, setNewAppointmentDraft] = useState<NewAppointmentDraft>({ appointmentDate: "", branch: "sm", method: "in-person", priority: "routine", treatment: "" })

  const loadProfile = useCallback(async () => {
    try {
      const response = await fetch(`/api/dentist/patients/${encodeURIComponent(id)}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Unable to load patient profile")
      setProfile(data)
      setChartExplanationDraft(data.chartExplanation ?? "")
      setError("")
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load patient profile")
    } finally { setLoading(false) }
  }, [id])

  useEffect(() => {
    const loadTimer = window.setTimeout(() => { void loadProfile() }, 0)
    return () => window.clearTimeout(loadTimer)
  }, [loadProfile])

  async function mutate(url: string, options: RequestInit): Promise<boolean> {
    setBusy(true)
    try {
      const response = await fetch(url, options)
      const data = response.status === 204 ? null : await response.json()
      if (!response.ok) throw new Error(data?.error ?? "Unable to save changes")
      await loadProfile()
      return true
    } catch (mutationError) {
      setError(mutationError instanceof Error ? mutationError.message : "Unable to save changes")
      return false
    } finally { setBusy(false) }
  }

  async function updateTreatmentStatus(appointmentId: string, status: string) {
    setSavingAppointmentId(appointmentId)
    setError("")
    try {
      const response = await fetch(`/api/dentist/patients/${encodeURIComponent(id)}/appointments/${encodeURIComponent(appointmentId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Unable to update treatment status")
      setProfile((current) => {
        if (!current) return current
        const appointments = current.appointments.map((appointment) => appointment.id === appointmentId ? { ...appointment, status: data.appointment.status } : appointment)
        const patient = current.appointments[0]?.id === appointmentId ? { ...current.patient, status: data.appointment.status } : current.patient
        return { ...current, appointments, patient }
      })
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Unable to update treatment status")
    } finally {
      setSavingAppointmentId(null)
    }
  }

  function openNewAppointment() {
    setNewAppointmentDraft(defaultAppointmentDraft())
    setNewAppointmentOpen(true)
  }

  async function submitNewAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!newAppointmentDraft.appointmentDate.includes("T")) {
      setError("Choose an appointment date and time.")
      return
    }
    if (!newAppointmentDraft.treatment.trim()) return
    setNewAppointmentSaving(true)
    setError("")
    try {
      const response = await fetch(`/api/dentist/patients/${encodeURIComponent(id)}/appointments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointmentDate: new Date(`${newAppointmentDraft.appointmentDate}:00+08:00`).toISOString(),
          branch: newAppointmentDraft.branch,
          method: newAppointmentDraft.method,
          priority: newAppointmentDraft.priority,
          treatment: newAppointmentDraft.treatment.trim(),
        }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Unable to book appointment")
      setNewAppointmentOpen(false)
      await loadProfile()
    } catch (bookingError) {
      setError(bookingError instanceof Error ? bookingError.message : "Unable to book appointment")
    } finally {
      setNewAppointmentSaving(false)
    }
  }

  async function submitChartExplanation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const content = chartExplanationDraft.trim()
    if (!content) { setError("Enter an explanation before saving."); return }
    if (content.length > 2000) { setError("The explanation must be 2,000 characters or fewer."); return }
    const method = profile?.chartExplanation ? "PATCH" : "POST"
    const saved = await mutate(`/api/dentist/patients/${id}/chart-explanation`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
    })
    if (saved) setEditingChartExplanation(false)
  }

  async function clearChartExplanation() {
    const cleared = await mutate(`/api/dentist/patients/${id}/chart-explanation`, { method: "DELETE" })
    if (cleared) {
      setChartExplanationDraft("")
      setEditingChartExplanation(false)
    }
  }

  async function submitNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const content = noteDraft.trim()
    if (!content) { setError("Enter a note before saving."); return }
    if (content.length > 5000) { setError("Notes must be 5,000 characters or fewer."); return }
    const method = editingNote ? "PATCH" : "POST"
    const saved = await mutate(`/api/dentist/patients/${id}/notes`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: editingNote, content }) })
    if (saved) { setNoteDraft(""); setEditingNote(null) }
  }

  async function submitAlert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const label = alertDraft.label.trim()
    const value = alertDraft.value.trim()
    if (!label || !value) { setError("Enter an alert type and details before saving."); return }
    if (label.length > 100) { setError("Alert types must be 100 characters or fewer."); return }
    if (value.length > 1000) { setError("Alert details must be 1,000 characters or fewer."); return }
    if (!["info", "important", "critical"].includes(alertDraft.severity)) { setError("Choose a valid alert severity."); return }
    const method = editingAlert ? "PATCH" : "POST"
    const saved = await mutate(`/api/dentist/patients/${id}/alerts`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: editingAlert, label, value, severity: alertDraft.severity }) })
    if (saved) { setAlertDraft(initialAlert); setEditingAlert(null) }
  }

  async function uploadXray(file: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError("Choose a JPEG, PNG, or WebP image no larger than 10 MB.")
      if (fileInput.current) fileInput.current.value = ""
      return
    }
    const formData = new FormData(); formData.append("file", file)
    await mutate(`/api/dentist/patients/${id}/xrays`, { method: "POST", body: formData })
    if (fileInput.current) fileInput.current.value = ""
  }

  function confirmDelete() {
    if (!deleteTarget) return
    const parameter = `${deleteTarget.type}Id=${encodeURIComponent(deleteTarget.id)}`
    void mutate(`/api/dentist/patients/${id}/${deleteTarget.type === "xray" ? "xrays" : `${deleteTarget.type}s`}?${parameter}`, { method: "DELETE" })
    setDeleteTarget(null)
  }

  if (loading) return <div className="min-h-screen bg-[#f7f8fa]"><AppNavbar /><main className="p-6 sm:p-8"><div className="mb-6"><h1 className="text-2xl font-semibold tracking-tight text-gray-950">Patient Profile</h1><p className="mt-1 text-sm text-gray-500">Patient care plan and clinical records.</p></div><Card className="flex flex-row flex-wrap items-center gap-4 border-gray-200 bg-white p-6 shadow-sm"><Skeleton className="size-16 rounded-xl" /><div className="min-w-0 flex-1 space-y-2"><Skeleton className="h-6 w-48" /><Skeleton className="h-4 w-72 max-w-full" /></div><Skeleton className="h-6 w-16 rounded-full" /></Card><div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]"><Card className="overflow-hidden border-gray-200 bg-white p-0 shadow-sm"><div className="flex gap-2 overflow-hidden border-b border-gray-200 p-4">{["w-28", "w-24", "w-28", "w-16"].map((width, index) => <Skeleton key={index} className={`h-10 ${width} shrink-0 rounded-lg`} />)}</div><div className="space-y-4 p-5 sm:p-6"><Skeleton className="h-5 w-36" />{[0, 1, 2].map((item) => <div key={item} className="space-y-3 rounded-lg border border-gray-200 p-4"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-3 w-2/3" /><Skeleton className="h-3 w-1/2" /></div>)}</div></Card><aside className="space-y-6"><Card className="space-y-4 border-gray-200 bg-white p-6 shadow-sm"><Skeleton className="h-5 w-36" />{[0, 1].map((item) => <Skeleton key={item} className="h-16 w-full rounded-lg" />)}</Card><Card className="space-y-4 border-gray-200 bg-white p-6 shadow-sm"><Skeleton className="h-5 w-32" /><Skeleton className="h-3 w-48" /><div className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((item) => <Skeleton key={item} className="aspect-square w-full rounded-lg" />)}</div></Card></aside></div></main></div>
  if (error && !profile) return <div className="min-h-screen bg-[#f7f8fa]"><AppNavbar /><main className="p-6 sm:p-8"><div className="mb-6"><h1 className="text-2xl font-semibold tracking-tight text-gray-950">Patient Profile</h1><p className="mt-1 text-sm text-gray-500">Patient care plan and clinical records.</p></div><Card role="alert" className="border-red-200 p-6 text-sm text-red-700 shadow-sm">{error}</Card></main></div>
  if (!profile) return null

  const { patient, appointments, medicalAlerts, notes, xrays, billing } = profile
  const birthdate = patient.birthdate ? new Date(patient.birthdate) : null
  const dob = birthdate ? `${format(birthdate, "MMM d, yyyy")} (${differenceInYears(new Date(), birthdate)}y)` : "Not recorded"

  return <div className="min-h-screen bg-[#f7f8fa]"><AppNavbar /><main className="p-6 sm:p-8">
    <div className="mb-6"><h1 className="text-2xl font-semibold tracking-tight text-gray-950">Patient Profile</h1><p className="mt-1 text-sm text-gray-500">Patient care plan and clinical records.</p></div>
    {error ? <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
    <div className="mb-3 flex justify-end"><Button asChild size="sm" variant="outline"><Link href={`/dentist/patients/${encodeURIComponent(patient.id)}/consent`}>View consent records</Link></Button></div>
    <Card className="flex flex-row flex-wrap items-center gap-4 border-gray-200 bg-white p-6 shadow-sm"><Avatar className="size-16 rounded-xl">{patient.image ? <AvatarImage src={patient.image} alt={patient.name} /> : null}<AvatarFallback className="rounded-xl bg-gray-100 font-semibold text-gray-600">{initials(patient.name)}</AvatarFallback></Avatar><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="truncate text-xl font-semibold capitalize text-gray-950">{patient.name}</h2><Badge className="border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-50">{statusLabel(patient.status)}</Badge></div><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500"><span className="flex items-center gap-1"><Cake className="size-3.5" />{dob}</span><span className="flex items-center gap-1"><Mail className="size-3.5" />{patient.email}</span><span>PID-{patient.id.slice(-8).toUpperCase()}</span></div></div></Card>
    <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <Card className="overflow-hidden border-gray-200 bg-white p-0 shadow-sm"><Tabs defaultValue="Treatment Plan"><div className="border-b border-gray-200 p-4"><TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-lg bg-gray-100 p-1">{tabs.map((tab) => <TabsTrigger key={tab} value={tab} className="min-w-max rounded-md px-4 py-2.5">{tab}</TabsTrigger>)}</TabsList></div>
        <TabsContent value="Treatment Plan" className="m-0 p-5 sm:p-6"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold text-gray-950">Treatment Plan</h2><p className="mt-1 text-sm text-muted-foreground">Update treatment status or book a new appointment.</p></div><Button type="button" size="sm" onClick={openNewAppointment}><CalendarPlus className="size-4" />New appointment</Button></div>
          {appointments.length ? <div className="space-y-3">{appointments.map((item) => {
            const statusStyle = treatmentStatusStyles[item.status as keyof typeof treatmentStatusStyles] ?? treatmentStatusOptions[0]
            const savingStatus = savingAppointmentId === item.id
            return <div key={item.id} className="rounded-lg border border-gray-200 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-medium capitalize text-gray-900">{item.treatment || "Appointment"}</p><p className="mt-1 text-xs text-gray-500">{item.appointmentDate ? format(new Date(item.appointmentDate), "MMMM d, yyyy · h:mm a") : "Not scheduled"}</p>{item.method ? <p className="mt-1 text-xs text-gray-500 capitalize">{item.method}</p> : null}</div><div className="w-full sm:w-52"><span className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-gray-500"><span>Treatment status</span>{savingStatus ? <span className="inline-flex items-center gap-1.5 normal-case tracking-normal text-gray-400"><Loader2 className="size-3 animate-spin" />Saving</span> : null}</span><Select value={item.status} onValueChange={(status) => void updateTreatmentStatus(item.id, status)} disabled={Boolean(savingAppointmentId)}><SelectTrigger aria-label={`Update treatment status for ${item.treatment || "appointment"}`} className={cn("h-10 w-full justify-start rounded-lg px-3 text-sm font-medium shadow-sm transition focus-visible:ring-2 focus-visible:ring-red-100", statusStyle.trigger)}><SelectValue /></SelectTrigger><SelectContent className="rounded-xl border-gray-200 p-1.5 shadow-lg"><SelectGroup><SelectLabel className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-gray-400">Set treatment status</SelectLabel>{treatmentStatusOptions.map((option) => <SelectItem key={option.value} value={option.value} className="rounded-lg py-2"><span className="flex items-center gap-2.5"><span aria-hidden="true" className={cn("size-2 rounded-full", option.dot)} /><span>{option.label}</span></span></SelectItem>)}</SelectGroup></SelectContent></Select></div></div></div>
          })}</div> : <p className="rounded-lg border border-dashed p-6 text-center text-sm text-gray-500">No treatment plan has been recorded yet.</p>}
        </TabsContent>

        <TabsContent value="Risk & Prevention" className="m-0 p-5 sm:p-6">
          <PatientRiskAssessment patientId={patient.id} birthdate={patient.birthdate} />
        </TabsContent>

        <TabsContent value="Dental Chart" className="m-0 p-5 sm:p-6">
          <DentalChart patientId={patient.id} />
        </TabsContent>

        <TabsContent value="3D Simulation" className="m-0 p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-lg font-semibold tracking-tight text-gray-950">Patient-specific 3D dental view</h2>
            <p className="mt-1 text-sm text-muted-foreground">Explore the 3D teeth model, select teeth, and use mouse or gesture controls to simulate treatment markings.</p>
          </div>
          <TeethViewer key={patient.id} patientId={patient.id} patientName={patient.name} />
        </TabsContent>

        <TabsContent value="Billing History" className="m-0 p-5 sm:p-6">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-gray-950">Billing History</h2>
            <p className="mt-1 text-sm text-muted-foreground">Review this patient’s treatment charges and payment status.</p>
          </div>
          <div className="mt-5 overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
            <Table>
              <TableHeader className="bg-gray-50/80">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="h-11 px-4 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Date</TableHead>
                  <TableHead className="h-11 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Treatment</TableHead>
                  <TableHead className="h-11 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Payment method</TableHead>
                  <TableHead className="h-11 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Status</TableHead>
                  <TableHead className="h-11 px-4 text-right text-[11px] font-semibold uppercase tracking-wide text-gray-500">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {billing.length ? billing.map((bill) => {
                  const amount = bill.bill === null || bill.bill === "" ? null : Number(bill.bill)
                  return <TableRow key={bill.id} className="transition-colors hover:bg-gray-50/70">
                    <TableCell className="whitespace-nowrap px-4 py-4 text-sm text-gray-600">{format(new Date(bill.created_at), "MMM d, yyyy")}</TableCell>
                    <TableCell className="min-w-40 py-4 font-medium text-gray-900">{appointmentTreatment(bill)}</TableCell>
                    <TableCell className="whitespace-nowrap py-4 text-sm text-gray-600">{paymentMethodLabel(bill.payment_method)}</TableCell>
                    <TableCell className="py-4"><Badge variant="secondary" className={`border font-medium ${billingStatusClass(bill.status)}`}>{statusLabel(bill.status)}</Badge></TableCell>
                    <TableCell className="whitespace-nowrap px-4 py-4 text-right font-semibold tabular-nums text-gray-900">{amount !== null && Number.isFinite(amount) ? `₱${amountFormatter.format(amount)}` : "—"}</TableCell>
                  </TableRow>
                }) : <TableRow><TableCell colSpan={5} className="px-4 py-12 text-center"><p className="text-sm font-medium text-gray-700">No billing records yet</p><p className="mt-1 text-xs text-gray-500">Charges for this patient will appear here.</p></TableCell></TableRow>}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="Notes" className="m-0 p-5 sm:p-6"><div className="flex items-center gap-2"><FileText className="size-5 text-red-600" /><h2 className="mb-4 font-semibold text-gray-950">Clinical Notes</h2></div><form className="space-y-3" onSubmit={submitNote}><Label htmlFor="note-content">Note</Label><Textarea id="note-content" value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} placeholder="Write a clinical note…" required maxLength={5000} className="min-h-28 w-full rounded-lg border border-gray-200 bg-white p-3 text-sm outline-none transition focus-visible:border-red-300 focus-visible:ring-3 focus-visible:ring-red-100" /><div className="flex gap-2"><Button disabled={busy}>{editingNote ? "Save Note" : "Add Note"}</Button>{editingNote ? <Button type="button" variant="outline" onClick={() => { setEditingNote(null); setNoteDraft("") }}>Cancel</Button> : null}</div></form><div className="mt-6 space-y-3">{notes.length ? notes.map((note) => <div key={note.id} className="rounded-lg border border-gray-200 p-4"><div className="flex justify-between gap-3"><p className="whitespace-pre-wrap text-sm leading-6 text-gray-700">{note.content}</p><div className="flex shrink-0 gap-1"><Button type="button" size="icon" variant="ghost" onClick={() => { setEditingNote(note.id); setNoteDraft(note.content) }}><Pencil className="size-4" /></Button><Button type="button" size="icon" variant="ghost" className="text-red-600" onClick={() => setDeleteTarget({ type: "note", id: note.id, label: "this clinical note" })}><Trash2 className="size-4" /></Button></div></div><p className="mt-3 text-xs text-gray-500">{format(new Date(note.updated_at), "MMMM d, yyyy · h:mm a")}</p></div>) : <p className="rounded-lg border border-dashed p-6 text-center text-sm text-gray-500">No clinical notes have been recorded.</p>}</div></TabsContent>
      </Tabs></Card>
      <aside className="space-y-6"><Card className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm ring-0"><div className="flex items-center gap-2"><TriangleAlert className="size-5 text-red-600" /><h2 className="font-semibold text-gray-950">Medical Alerts</h2></div><form className="mt-4 space-y-3" onSubmit={submitAlert}><Label htmlFor="alert-label">Alert type</Label><Input id="alert-label" value={alertDraft.label} onChange={(event) => setAlertDraft({ ...alertDraft, label: event.target.value })} placeholder="e.g. Allergy" required maxLength={100} /><p className="-mt-2 text-xs text-muted-foreground">Required, up to 100 characters.</p><Label htmlFor="alert-detail">Details</Label><Input id="alert-detail" value={alertDraft.value} onChange={(event) => setAlertDraft({ ...alertDraft, value: event.target.value })} placeholder="e.g. Penicillin" required maxLength={1000} /><p className="-mt-2 text-xs text-muted-foreground">Required, up to 1,000 characters.</p><Label>Severity</Label><Select value={alertDraft.severity} onValueChange={(severity: Alert["severity"]) => setAlertDraft({ ...alertDraft, severity })}><SelectTrigger className="w-full bg-white"><SelectValue placeholder="Select severity" /></SelectTrigger><SelectContent><SelectItem value="info">Info</SelectItem><SelectItem value="important">Important</SelectItem><SelectItem value="critical">Critical</SelectItem></SelectContent></Select><div className="flex gap-2"><Button size="sm" disabled={busy}>{editingAlert ? "Save" : "Add Alert"}</Button>{editingAlert ? <Button size="sm" type="button" variant="outline" onClick={() => { setEditingAlert(null); setAlertDraft(initialAlert) }}><X className="size-4" /></Button> : null}</div></form><div className="mt-5 space-y-2">{medicalAlerts.length ? medicalAlerts.map((alert) => <div key={alert.id} className="rounded-lg border border-red-100 bg-red-50/40 p-3"><div className="flex justify-between gap-2"><p className="font-semibold text-gray-900">{alert.label}</p><div className="flex gap-1"><Button type="button" size="icon" variant="ghost" className="size-7" onClick={() => { setEditingAlert(alert.id); setAlertDraft({ label: alert.label, value: alert.value, severity: alert.severity }) }}><Pencil className="size-3.5" /></Button><Button type="button" size="icon" variant="ghost" className="size-7 text-red-600" onClick={() => setDeleteTarget({ type: "alert", id: alert.id, label: `the ${alert.label} alert` })}><Trash2 className="size-3.5" /></Button></div></div><p className="mt-1 text-sm text-gray-700">{alert.value}</p><Badge className="mt-2 bg-red-100 text-[10px] uppercase text-red-700 hover:bg-red-100">{alert.severity}</Badge></div>) : <p className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-center text-sm text-gray-500">No medical alerts recorded.</p>}</div></Card>
        <Card className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm ring-0"><div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><ImagePlus className="size-5 text-red-600" /><h2 className="font-semibold text-gray-950">X-Ray Images</h2></div><Button type="button" size="sm" onClick={() => fileInput.current?.click()} disabled={busy}><Upload className="size-4" />Upload</Button><input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadXray(file) }} /></div><p className="mt-1 text-xs text-muted-foreground">JPEG, PNG, or WebP · max 10 MB</p><div className="mt-4 grid grid-cols-2 gap-3">{xrays.length ? xrays.map((xray) => <div key={xray.id} className="group relative overflow-hidden rounded-lg border border-gray-200 bg-gray-50"><img src={xray.image_url} alt={xray.file_name} className="aspect-square w-full object-cover" /><Button type="button" size="icon-sm" variant="secondary" aria-label={`Delete ${xray.file_name}`} onClick={() => setDeleteTarget({ type: "xray", id: xray.id, label: xray.file_name })} className="absolute right-1 top-1 opacity-0 shadow transition-opacity group-hover:opacity-100"><Trash2 className="size-3.5 text-red-600" /></Button><p className="truncate px-2 py-1 text-xs text-gray-600">{xray.file_name}</p></div>) : <p className="col-span-2 rounded-lg border border-dashed p-5 text-center text-sm text-gray-500">No X-rays uploaded.</p>}</div></Card>
        <Card className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm ring-0">
          <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><FileText className="size-5 text-red-600" /><h2 className="font-semibold text-gray-950">Dental Chart Explanation</h2></div>
            {!editingChartExplanation ? <div className="flex gap-2">{profile.chartExplanation ? <><Button type="button" size="sm" variant="outline" onClick={() => { setChartExplanationDraft(profile.chartExplanation ?? ""); setEditingChartExplanation(true) }} disabled={busy}><Pencil className="size-4" />Edit</Button><Button type="button" size="sm" variant="ghost" className="text-red-600" onClick={() => void clearChartExplanation()} disabled={busy}><Trash2 className="size-4" />Clear</Button></> : <Button type="button" size="sm" onClick={() => { setChartExplanationDraft(""); setEditingChartExplanation(true) }} disabled={busy}>Add explanation</Button>}</div> : null}
          </div>
          {editingChartExplanation ? <form className="mt-4 space-y-3" onSubmit={submitChartExplanation}><Label htmlFor="chart-explanation">Explanation</Label><Textarea id="chart-explanation" value={chartExplanationDraft} onChange={(event) => setChartExplanationDraft(event.target.value)} required maxLength={2000} aria-describedby="chart-explanation-help" placeholder="Explain the dental chart findings for this patient…" className="min-h-28 w-full rounded-lg border border-gray-200 bg-white p-3 text-sm outline-none transition focus-visible:border-red-300 focus-visible:ring-3 focus-visible:ring-red-100" /><p id="chart-explanation-help" className="text-xs text-muted-foreground">Required, up to 2,000 characters. {chartExplanationDraft.length}/2000</p><div className="flex gap-2"><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save explanation"}</Button><Button type="button" variant="outline" disabled={busy} onClick={() => { setChartExplanationDraft(profile.chartExplanation ?? ""); setEditingChartExplanation(false) }}>Cancel</Button></div></form> : <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-gray-600">{profile.chartExplanation || "No explanation has been added for this patient yet."}</p>}
        </Card>
      </aside>
    </div>
  </main>
    <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => { if (!open) setDeleteTarget(null) }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete record?</DialogTitle>
          <DialogDescription>
            This will permanently remove {deleteTarget?.label ?? "this record"}. This action cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
          <Button type="button" variant="destructive" onClick={confirmDelete} disabled={busy}>Delete</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog open={newAppointmentOpen} onOpenChange={(open) => { if (!newAppointmentSaving) setNewAppointmentOpen(open) }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Book a new appointment</DialogTitle>
          <DialogDescription>The appointment will be assigned to your dentist account and added to this patient’s treatment plan.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submitNewAppointment}>
          <div className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">Patient: <span className="font-medium text-gray-900">{patient.name}</span> · Dentist: <span className="font-medium text-gray-900">Your account</span></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2"><Label>Date and time (Manila time)</Label><div className="grid gap-2 sm:grid-cols-2">
              <Popover open={appointmentCalendarOpen} onOpenChange={setAppointmentCalendarOpen}><PopoverTrigger asChild><Button type="button" variant="outline" className="w-full justify-start text-left font-normal"><CalendarDays className="size-4" />{calendarDateFromValue(newAppointmentDraft.appointmentDate.split("T")[0]) ? format(calendarDateFromValue(newAppointmentDraft.appointmentDate.split("T")[0])!, "PPP") : <span className="text-muted-foreground">Choose a date</span>}</Button></PopoverTrigger><PopoverContent align="start" className="w-auto p-0"><Calendar mode="single" selected={calendarDateFromValue(newAppointmentDraft.appointmentDate.split("T")[0])} disabled={{ before: startOfDay(new Date()) }} onSelect={(date) => { if (date) { const day = format(date, "yyyy-MM-dd"); const time = newAppointmentDraft.appointmentDate.split("T")[1] || "09:00"; setNewAppointmentDraft({ ...newAppointmentDraft, appointmentDate: `${day}T${time}` }) } setAppointmentCalendarOpen(false) }} /></PopoverContent></Popover>
              <Select value={newAppointmentDraft.appointmentDate.split("T")[1] || ""} onValueChange={(time) => { const day = newAppointmentDraft.appointmentDate.split("T")[0]; if (day) setNewAppointmentDraft({ ...newAppointmentDraft, appointmentDate: `${day}T${time}` }) }}><SelectTrigger id="dentist-new-appointment-time" className="w-full"><Clock3 className="size-4" /><SelectValue placeholder="Choose a time" /></SelectTrigger><SelectContent>{appointmentTimes.map((time) => { const day = newAppointmentDraft.appointmentDate.split("T")[0]; const isPastTime = Boolean(day && new Date(`${day}T${time.value}:00+08:00`) <= new Date()); return <SelectItem key={time.value} value={time.value} disabled={isPastTime}>{time.label}</SelectItem> })}</SelectContent></Select>
            </div><p className="text-xs text-muted-foreground">Appointments are available every 30 minutes from 7:00 AM to 6:30 PM.</p></div>
            <div className="space-y-1.5"><Label htmlFor="dentist-new-appointment-branch">Branch</Label><Select value={newAppointmentDraft.branch} onValueChange={(branch) => setNewAppointmentDraft({ ...newAppointmentDraft, branch })}><SelectTrigger id="dentist-new-appointment-branch" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{ADMIN_BRANCHES.map((branch) => <SelectItem key={branch.value} value={branch.value}>{branch.label}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-1.5"><Label htmlFor="dentist-new-appointment-method">Visit method</Label><Select value={newAppointmentDraft.method} onValueChange={(method) => setNewAppointmentDraft({ ...newAppointmentDraft, method })}><SelectTrigger id="dentist-new-appointment-method" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="in-person">In person</SelectItem><SelectItem value="video">Video consultation</SelectItem></SelectContent></Select></div>
            <div className="space-y-1.5"><Label htmlFor="dentist-new-appointment-priority">Priority</Label><Select value={newAppointmentDraft.priority} onValueChange={(priority) => setNewAppointmentDraft({ ...newAppointmentDraft, priority })}><SelectTrigger id="dentist-new-appointment-priority" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="routine">Routine</SelectItem><SelectItem value="moderate">Moderate</SelectItem><SelectItem value="urgent">Urgent</SelectItem><SelectItem value="critical">Critical</SelectItem></SelectContent></Select></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="dentist-new-appointment-treatment">Treatment or appointment reason</Label><Input id="dentist-new-appointment-treatment" required maxLength={160} value={newAppointmentDraft.treatment} onChange={(event) => setNewAppointmentDraft({ ...newAppointmentDraft, treatment: event.target.value })} placeholder="Enter a treatment or custom reason" /></div>
          <DialogFooter><Button type="button" variant="outline" disabled={newAppointmentSaving} onClick={() => setNewAppointmentOpen(false)}>Cancel</Button><Button type="submit" disabled={newAppointmentSaving}>{newAppointmentSaving ? <><Loader2 className="size-4 animate-spin" />Booking…</> : "Book appointment"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </div>
}
