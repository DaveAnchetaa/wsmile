"use client"

import { FormEvent, useEffect, useState } from "react"
import { differenceInCalendarDays, format } from "date-fns"
import { Cake, FileText, Image as ImageIcon, Mail, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react"
import { PatientNavbar } from "@/components/patient-navbar"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { UseAuthStore } from "@/app/state/use-auth-store"

type Appointment = { id: string; appointmentDate: string | null; treatment: string | null; method: string | null; priority: string | null; status: string; branch: string; dentist: { name: string; image: string | null } | null }
type Bill = { id: string; bill: string | null; status: string; payment_method: string; paid_at: string | null; created_at: string; appointment: { appointment_date: string | null; treatment: string | null } | { appointment_date: string | null; treatment: string | null }[] | null }
type AlertSeverity = "info" | "important" | "critical"
type Alert = { id: string; label: string; value: string; severity: AlertSeverity; created_at: string }
type Note = { id: string; content: string; created_at: string; updated_at: string }
type Xray = { id: string; file_name: string; image_url: string; created_at: string }
type ToothEntry = { tooth_number: number; surface: string; condition: string }
type TrackedRecommendation = { text: string; dueDate: string | null; status: "open" | "completed"; completedAt: string | null }
type RiskAssessment = { id: string; cambra_risk: string; pembra_risk: string; overall_risk: string; recommendations: TrackedRecommendation[]; created_at: string }
type PatientProfile = { patient: { id: string; name: string; email: string; image: string | null; birthdate: string | null }; appointments: Appointment[]; billing: Bill[]; medicalAlerts: Alert[]; notes: Note[]; xrays: Xray[]; teeth: ToothEntry[]; chartExplanation: string | null; riskAssessment: RiskAssessment | null }
const initialAlertDraft = { label: "", value: "", severity: "important" as AlertSeverity }

const toothConditions: Record<string, { label: string; color: string }> = {
  decayed: { label: "Decayed / Urgent", color: "#dc2626" }, missing: { label: "Missing Tooth", color: "#9ca3af" }, bridge: { label: "Bridge Pontic", color: "#86efac" },
  attrition: { label: "Attrition", color: "#9333ea" }, mobile: { label: "Mobile", color: "#b45309" }, partial: { label: "Partially Impacted", color: "#d6b98c" },
  extraction: { label: "For Extraction", color: "#f59e0b" }, caries: { label: "Recurrent Caries", color: "#991b1b" }, filled: { label: "Filled / Composite", color: "#1d4ed8" },
  implant: { label: "Implant", color: "#0d9488" }, abutment: { label: "Abutment", color: "#166534" }, abrasion: { label: "Abrasion", color: "#f87171" },
  abfraction: { label: "Abfraction", color: "#7f1d1d" }, impacted: { label: "Impacted", color: "#92400e" }, unerupted: { label: "Unerupted", color: "#fde68a" },
  rct: { label: "RCT Treated", color: "#14b8a6" }, healthy: { label: "Healthy / Sound", color: "#e5e7eb" },
}
const toothSurfaces = ["mesial", "distal", "buccal", "lingual", "occlusal"] as const
type ToothSurface = (typeof toothSurfaces)[number]
const surfaceLabels: Record<ToothSurface, string> = { mesial: "Mesial", distal: "Distal", buccal: "Buccal / facial", lingual: "Lingual / palatal", occlusal: "Occlusal / incisal" }
const upperLabial = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65]
const upperLingual = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]
const lowerLingual = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]
const lowerLabial = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75]
const currency = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" })

function dateLabel(value: string | null | undefined, pattern = "MMM d, yyyy") {
  if (!value) return "—"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "—" : format(date, pattern)
}

function initials(name: string) {
  return name.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "P"
}

function statusClass(status: string) {
  if (["completed", "paid", "confirmed"].includes(status.toLowerCase())) return "border-emerald-200 bg-emerald-50 text-emerald-800"
  if (["cancelled", "no_show", "overdue"].includes(status.toLowerCase())) return "border-red-200 bg-red-50 text-red-700"
  return "border-amber-200 bg-amber-50 text-amber-800"
}

function statusLabel(status: string) {
  return status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function recommendationDueLabel(value: string | null, completed: boolean) {
  if (completed) return "Completed"
  if (!value) return "No follow-up date set"
  const days = differenceInCalendarDays(new Date(`${value}T00:00:00`), new Date())
  if (days < 0) return `Follow-up overdue · ${dateLabel(value)}`
  if (days === 0) return "Follow-up due today"
  if (days <= 7) return `Follow-up due in ${days} day${days === 1 ? "" : "s"}`
  return `Follow-up by ${dateLabel(value)}`
}

function Tooth({ number, entries }: { number: number; entries: ToothEntry[] }) {
  const bySurface = new Map(entries.filter((entry) => entry.tooth_number === number).map((entry) => [entry.surface, entry.condition]))
  const positions: (ToothSurface | null)[] = [null, "lingual", null, "mesial", "occlusal", "distal", null, "buccal", null]
  return <div className="group flex flex-col items-center gap-1">
    <span className="text-[11px] font-semibold text-gray-700">{number}</span>
    <span className="grid grid-cols-3 grid-rows-3 gap-[2px] rounded-sm p-0.5 transition-transform group-hover:scale-110">
      {positions.map((surface, index) => {
        if (!surface) return <span key={`empty-${index}`} className="size-3" />
        const conditionKey = bySurface.get(surface)
        const label = conditionKey ? toothConditions[conditionKey]?.label : "Healthy / Sound"
        return <span key={surface} role="img" aria-label={`Tooth ${number}, ${surfaceLabels[surface]}: ${label ?? conditionKey}`} title={`${surfaceLabels[surface]}: ${label ?? conditionKey}`} className="size-3 rounded-[2px] border border-gray-400" style={{ backgroundColor: toothConditions[conditionKey ?? ""]?.color ?? "#e5e7eb" }} />
      })}
    </span>
  </div>
}

function DentalChartView({ teeth }: { teeth: ToothEntry[] }) {
  const rows = [
    { label: "UPPER LABIAL", teeth: upperLabial },
    { label: "UPPER LINGUAL", teeth: upperLingual },
    { label: "LOWER LINGUAL", teeth: lowerLingual },
    { label: "LOWER LABIAL", teeth: lowerLabial },
  ]
  return <div>
    <div><h2 className="text-lg font-semibold tracking-tight text-gray-950">Clinical Odontogram</h2><p className="mt-1 text-sm text-muted-foreground">Your dentist’s anatomical dental mapping</p></div>
    <p className="mt-4 text-xs text-muted-foreground">Each tooth shows five independently recorded surfaces: mesial, distal, buccal, lingual, and occlusal / incisal.</p>
    <div className="mt-8 flex flex-col items-center gap-8">
      {rows.map((row) => <div key={row.label} className="flex w-full flex-col items-center gap-4">
        <span className="rounded-full bg-gray-100 px-4 py-1.5 text-xs font-semibold tracking-wide text-gray-600">{row.label}</span>
        <div className="flex flex-wrap justify-center gap-4">{row.teeth.map((tooth) => <Tooth key={tooth} number={tooth} entries={teeth} />)}</div>
      </div>)}
    </div>
    <div className="mt-10">
      <div className="flex items-center gap-2 border-l-4 border-red-600 pl-3"><h3 className="text-sm font-bold uppercase tracking-wide text-gray-900">Clinical Status Legend</h3></div>
      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
        {Object.entries(toothConditions).map(([key, condition]) => <div key={key} className="rounded-md px-1 py-1 text-left">
          <span className="flex items-center gap-2 text-sm text-gray-700"><i className="size-4 shrink-0 rounded border border-gray-400" style={{ backgroundColor: condition.color }} />{condition.label}</span>
        </div>)}
      </div>
    </div>
  </div>
}

export default function PatientProfilePage() {
  const [profile, setProfile] = useState<PatientProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [updatingRecommendation, setUpdatingRecommendation] = useState<number | null>(null)
  const [editingProfile, setEditingProfile] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileDraft, setProfileDraft] = useState({ name: "", birthdate: "" })
  const [profileImage, setProfileImage] = useState<File | null>(null)
  const [alertDraft, setAlertDraft] = useState(initialAlertDraft)
  const [editingAlert, setEditingAlert] = useState<string | null>(null)
  const [showAlertForm, setShowAlertForm] = useState(false)
  const [savingAlert, setSavingAlert] = useState(false)
  const [deletingAlert, setDeletingAlert] = useState(false)
  const [alertToDelete, setAlertToDelete] = useState<Alert | null>(null)
  const [alertError, setAlertError] = useState("")

  useEffect(() => {
    let cancelled = false
    async function loadProfile() {
      setLoading(true)
      setError("")
      try {
        const response = await fetch("/api/patient/profile", { cache: "no-store" })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? "Unable to load your care profile")
        if (!cancelled) setProfile(data)
      } catch (loadError) {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Unable to load your care profile")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadProfile()
    return () => { cancelled = true }
  }, [])

  const patient = profile?.patient
  const birthdate = patient?.birthdate ? dateLabel(patient.birthdate, "MMMM d, yyyy") : "Not recorded"

  function editProfile() {
    if (!patient) return
    setProfileDraft({ name: patient.name, birthdate: patient.birthdate ?? "" })
    setProfileImage(null)
    setError("")
    setEditingProfile(true)
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!profile || savingProfile) return

    const name = profileDraft.name.trim()
    if (name.length < 2 || name.length > 160) {
      setError("Name must be between 2 and 160 characters.")
      return
    }
    if (profileImage && (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(profileImage.type) || profileImage.size > 5 * 1024 * 1024)) {
      setError("Choose a JPEG, PNG, WebP, or GIF image no larger than 5 MB.")
      return
    }

    setSavingProfile(true)
    setError("")
    try {
      const body: { name: string; birthdate: string | null; image?: string } = {
        name,
        birthdate: profileDraft.birthdate || null,
      }
      if (profileImage) {
        body.image = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Unable to read the selected image"))
          reader.onerror = () => reject(reader.error ?? new Error("Unable to read the selected image"))
          reader.readAsDataURL(profileImage)
        })
      }

      const response = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await response.json() as { error?: string; profile?: { name: string; birthdate: string | null; image: string | null } }
      if (!response.ok || !data.profile) throw new Error(data.error ?? "Unable to update your profile")
      setProfile((current) => current ? { ...current, patient: { ...current.patient, ...data.profile! } } : current)
      await UseAuthStore.getState().handleGetSession()
      setEditingProfile(false)
      setProfileImage(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update your profile")
    } finally {
      setSavingProfile(false)
    }
  }

  function startNewAlert() {
    setAlertDraft(initialAlertDraft)
    setEditingAlert(null)
    setAlertError("")
    setShowAlertForm(true)
  }

  function startEditingAlert(alert: Alert) {
    setAlertDraft({ label: alert.label, value: alert.value, severity: alert.severity })
    setEditingAlert(alert.id)
    setAlertError("")
    setShowAlertForm(true)
  }

  async function saveMedicalAlert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingAlert) return
    const label = alertDraft.label.trim()
    const value = alertDraft.value.trim()
    if (!label || label.length > 100 || !value || value.length > 1000) {
      setAlertError("Enter an alert type and details (up to 100 and 1,000 characters, respectively).")
      return
    }

    setSavingAlert(true)
    setAlertError("")
    try {
      const response = await fetch("/api/patient/medical-alerts", {
        method: editingAlert ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingAlert, label, value, severity: alertDraft.severity }),
      })
      const data = await response.json() as { error?: string; alert?: Alert }
      if (!response.ok || !data.alert) throw new Error(data.error ?? "Unable to save your medical alert")
      const savedAlert = data.alert
      setProfile((current) => current ? {
        ...current,
        medicalAlerts: editingAlert
          ? current.medicalAlerts.map((item) => item.id === savedAlert.id ? savedAlert : item)
          : [savedAlert, ...current.medicalAlerts],
      } : current)
      setShowAlertForm(false)
      setAlertDraft(initialAlertDraft)
      setEditingAlert(null)
    } catch (reason) {
      setAlertError(reason instanceof Error ? reason.message : "Unable to save your medical alert")
    } finally {
      setSavingAlert(false)
    }
  }

  async function removeMedicalAlert() {
    if (!alertToDelete || deletingAlert) return
    setDeletingAlert(true)
    setAlertError("")
    try {
      const response = await fetch(`/api/patient/medical-alerts?alertId=${encodeURIComponent(alertToDelete.id)}`, { method: "DELETE" })
      if (!response.ok) {
        const data = await response.json() as { error?: string }
        throw new Error(data.error ?? "Unable to remove your medical alert")
      }
      setProfile((current) => current ? { ...current, medicalAlerts: current.medicalAlerts.filter((item) => item.id !== alertToDelete.id) } : current)
      setAlertToDelete(null)
    } catch (reason) {
      setAlertError(reason instanceof Error ? reason.message : "Unable to remove your medical alert")
      setAlertToDelete(null)
    } finally {
      setDeletingAlert(false)
    }
  }

  async function setRecommendationCompleted(index: number, completed: boolean) {
    if (!profile?.riskAssessment || updatingRecommendation !== null) return
    setUpdatingRecommendation(index)
    try {
      const response = await fetch(`/api/patient/risk-assessment/${encodeURIComponent(profile.riskAssessment.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ index, completed }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Unable to update recommendation")
      setProfile((current) => current?.riskAssessment ? { ...current, riskAssessment: { ...current.riskAssessment, recommendations: data.recommendations } } : current)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update recommendation")
    } finally { setUpdatingRecommendation(null) }
  }

  return <div className="min-h-screen bg-[#f7f8fa]">
    <PatientNavbar />
      <main className="p-4 sm:p-8">
      <div className="mb-6"><h1 className="text-2xl font-semibold tracking-tight text-gray-950">My Patient Profile</h1><p className="mt-1 text-sm text-gray-500">Your dental care plan and records.</p></div>
      {loading ? <>
        <Card className="flex flex-row flex-wrap items-center gap-4 border-gray-200 bg-white p-6 shadow-sm">
          <Skeleton className="size-16 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2"><Skeleton className="h-6 w-48" /><Skeleton className="h-4 w-72 max-w-full" /></div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </Card>
        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Card className="overflow-hidden border-gray-200 bg-white p-0 shadow-sm">
            <div className="flex gap-2 overflow-hidden border-b border-gray-200 p-4">{["w-28", "w-24", "w-28", "w-16"].map((width, index) => <Skeleton key={index} className={`h-10 ${width} shrink-0 rounded-lg`} />)}</div>
            <div className="space-y-4 p-5 sm:p-6"><Skeleton className="h-5 w-36" />{[0, 1, 2].map((item) => <div key={item} className="space-y-3 rounded-lg border border-gray-200 p-4"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-3 w-2/3" /><Skeleton className="h-3 w-1/2" /></div>)}</div>
          </Card>
          <aside className="space-y-6">
            <Card className="space-y-4 border-gray-200 bg-white p-6 shadow-sm"><Skeleton className="h-5 w-36" />{[0, 1].map((item) => <Skeleton key={item} className="h-16 w-full rounded-lg" />)}</Card>
            <Card className="space-y-4 border-gray-200 bg-white p-6 shadow-sm"><Skeleton className="h-5 w-32" /><Skeleton className="h-3 w-48" /><div className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((item) => <Skeleton key={item} className="aspect-square w-full rounded-lg" />)}</div></Card>
            <Card className="space-y-3 border-gray-200 bg-white p-6 shadow-sm"><Skeleton className="h-5 w-48" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-5/6" /></Card>
            <Skeleton className="h-10 w-full rounded-md" />
          </aside>
        </div>
      </> : error ? <Card role="alert" className="border-red-200 p-6 text-sm text-red-700 shadow-sm">{error}</Card> : profile && patient ? <>
        <Card className="flex flex-row flex-wrap items-center gap-4 border-gray-200 bg-white p-6 shadow-sm">
          <Avatar className="size-16 rounded-xl">{patient.image ? <AvatarImage src={patient.image} alt={patient.name} /> : null}<AvatarFallback className="rounded-xl bg-gray-100 font-semibold text-gray-600">{initials(patient.name)}</AvatarFallback></Avatar>
          <div className="min-w-0 flex-1"><h2 className="truncate text-xl font-semibold capitalize text-gray-950">{patient.name}</h2><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500"><span className="flex items-center gap-1"><Cake className="size-3.5" />{birthdate}</span><span className="flex items-center gap-1"><Mail className="size-3.5" />{patient.email}</span><span>PID-{patient.id.slice(-8).toUpperCase()}</span></div></div>
          <div className="flex items-center gap-2"><Badge className="border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-50">Patient</Badge><Button type="button" size="sm" variant="outline" onClick={editProfile}>Edit profile</Button></div>
        </Card>
        {editingProfile ? <Card className="mt-4 border-gray-200 bg-white p-5 shadow-sm"><form className="space-y-4" onSubmit={saveProfile}>
          <h2 className="font-semibold text-gray-950">Update profile</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm font-medium text-gray-700">Name<Input value={profileDraft.name} onChange={(event) => setProfileDraft((current) => ({ ...current, name: event.target.value }))} maxLength={160} required /></label>
            <label className="space-y-1.5 text-sm font-medium text-gray-700">Birthdate<Input type="date" value={profileDraft.birthdate} onChange={(event) => setProfileDraft((current) => ({ ...current, birthdate: event.target.value }))} /></label>
          </div>
          <label className="block space-y-1.5 text-sm font-medium text-gray-700">Profile photo<Input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => setProfileImage(event.target.files?.[0] ?? null)} /></label>
          <p className="text-xs text-gray-500">Email address changes are not available here. You can update your name, birthdate, or photo.</p>
          <div className="flex gap-2"><Button type="submit" size="sm" disabled={savingProfile}>{savingProfile ? "Saving…" : "Save profile"}</Button><Button type="button" size="sm" variant="outline" disabled={savingProfile} onClick={() => { setEditingProfile(false); setProfileImage(null) }}>Cancel</Button></div>
        </form></Card> : null}

        <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Card className="overflow-hidden border-gray-200 bg-white p-0 shadow-sm">
            <Tabs defaultValue="treatment">
              <div className="border-b border-gray-200 p-4"><TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-lg bg-gray-100 p-1">
                <TabsTrigger value="treatment" className="min-w-max rounded-md px-4 py-2.5">Treatment Plan</TabsTrigger><TabsTrigger value="chart" className="min-w-max rounded-md px-4 py-2.5">Dental Chart</TabsTrigger><TabsTrigger value="billing" className="min-w-max rounded-md px-4 py-2.5">Billing History</TabsTrigger><TabsTrigger value="notes" className="min-w-max rounded-md px-4 py-2.5">Notes</TabsTrigger>
              </TabsList></div>
              <TabsContent value="treatment" className="m-0 p-5 sm:p-6"><h2 className="mb-4 font-semibold text-gray-950">Treatment Plan</h2>
                {profile.appointments.length ? <div className="space-y-3">{profile.appointments.map((appointment) => <div key={appointment.id} className="rounded-lg border border-gray-200 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-medium text-gray-900 capitalize">{appointment.treatment || "Dental Appointment"}</p><p className="mt-1 text-xs text-gray-500">{dateLabel(appointment.appointmentDate, "MMMM d, yyyy · h:mm a")} · {appointment.branch}</p>{appointment.dentist ? <p className="mt-1 text-xs text-gray-500">Dr. {appointment.dentist.name}</p> : null}</div><Badge className={statusClass(appointment.status)}>{statusLabel(appointment.status)}</Badge></div>{appointment.method ? <p className="mt-3 border-t pt-3 text-xs text-gray- capitalize">Visit Method: {appointment.method}</p> : null}</div>)}</div> : <p className="rounded-lg border border-dashed p-6 text-center text-sm text-gray-500">No treatment plan has been recorded yet.</p>}
              </TabsContent>
              <TabsContent value="chart" className="m-0 p-5 sm:p-6"><DentalChartView teeth={profile.teeth} /></TabsContent>
              <TabsContent value="billing" className="m-0 p-5 sm:p-6"><h2 className="mb-4 font-semibold text-gray-950">Billing History</h2>
                {profile.billing.length ? <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Treatment</TableHead><TableHead>Amount</TableHead><TableHead>Status</TableHead></TableRow></TableHeader><TableBody>{profile.billing.map((bill) => { const appointment = Array.isArray(bill.appointment) ? bill.appointment[0] : bill.appointment; return <TableRow key={bill.id}><TableCell className="whitespace-nowrap">{dateLabel(bill.created_at)}</TableCell><TableCell className="capitalize">{appointment?.treatment || "Appointment"}</TableCell><TableCell className="whitespace-nowrap">{bill.bill ? currency.format(Number(bill.bill)) : "—"}</TableCell><TableCell><Badge className={statusClass(bill.status)}>{statusLabel(bill.status)}</Badge></TableCell></TableRow> })}</TableBody></Table></div> : <p className="rounded-lg border border-dashed p-6 text-center text-sm text-gray-500">No billing records found.</p>}
              </TabsContent>
              <TabsContent value="notes" className="m-0 p-5 sm:p-6"><h2 className="mb-4 flex items-center gap-2 font-semibold text-gray-950"><FileText className="size-4 text-gray-500" />Clinical Notes</h2>
                {profile.notes.length ? <div className="space-y-3">{profile.notes.map((note) => <article key={note.id} className="rounded-lg border border-gray-200 p-4"><p className="whitespace-pre-wrap text-sm leading-6 text-gray-700">{note.content}</p><p className="mt-3 text-xs text-gray-500">{dateLabel(note.created_at, "MMMM d, yyyy · h:mm a")}</p></article>)}</div> : <p className="rounded-lg border border-dashed p-6 text-center text-sm text-gray-500">No notes have been recorded.</p>}
              </TabsContent>
            </Tabs>
          </Card>
          <aside className="space-y-6">
            <Card className="border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between gap-3"><div className="flex items-center gap-2"><TriangleAlert className="size-5 text-red-600" /><h2 className="font-semibold text-gray-950">Medical Alerts</h2></div><Button type="button" size="sm" variant="outline" onClick={startNewAlert}><Plus className="size-4" />Add alert</Button></div>
              <p className="mb-4 text-xs text-gray-500">Keep your dental team informed about health conditions, allergies, medications, or other changes.</p>
              {showAlertForm ? <form className="mb-4 space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3" onSubmit={saveMedicalAlert}>
                <h3 className="text-sm font-semibold text-gray-900">{editingAlert ? "Edit medical alert" : "Add medical alert"}</h3>
                <div className="space-y-1.5"><Label htmlFor="patient-alert-label">Alert type</Label><Input id="patient-alert-label" value={alertDraft.label} onChange={(event) => setAlertDraft((current) => ({ ...current, label: event.target.value }))} placeholder="e.g. Pregnancy, Allergy, Medication" maxLength={100} required /></div>
                <div className="space-y-1.5"><Label htmlFor="patient-alert-details">Details</Label><Input id="patient-alert-details" value={alertDraft.value} onChange={(event) => setAlertDraft((current) => ({ ...current, value: event.target.value }))} placeholder="e.g. Yes, Penicillin, Aspirin 81 mg" maxLength={1000} required /></div>
                <div className="space-y-1.5"><Label htmlFor="patient-alert-severity">Severity</Label><Select value={alertDraft.severity} onValueChange={(severity) => setAlertDraft((current) => ({ ...current, severity: severity as AlertSeverity }))}><SelectTrigger id="patient-alert-severity" className="w-full bg-white"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="info">Info</SelectItem><SelectItem value="important">Important</SelectItem><SelectItem value="critical">Critical</SelectItem></SelectContent></Select></div>
                {alertError ? <p role="alert" className="text-sm text-red-700">{alertError}</p> : null}
                <div className="flex gap-2"><Button type="submit" size="sm" disabled={savingAlert}>{savingAlert ? "Saving…" : "Save alert"}</Button><Button type="button" size="sm" variant="outline" disabled={savingAlert} onClick={() => { setShowAlertForm(false); setEditingAlert(null); setAlertDraft(initialAlertDraft); setAlertError("") }}>Cancel</Button></div>
              </form> : alertError ? <p role="alert" className="mb-3 text-sm text-red-700">{alertError}</p> : null}
              <div className="space-y-3">{profile.medicalAlerts.length ? profile.medicalAlerts.map((alert) => <div key={alert.id} className="rounded-lg border border-red-100 bg-red-50/50 p-3"><div className="flex items-start justify-between gap-2"><p className="text-sm font-medium text-gray-900">{alert.label}</p><div className="flex items-center gap-1"><Badge className="bg-red-100 text-[10px] uppercase text-red-700 hover:bg-red-100">{alert.severity}</Badge><Button type="button" size="icon" variant="ghost" aria-label={`Edit ${alert.label} alert`} disabled={savingAlert || deletingAlert} onClick={() => startEditingAlert(alert)}><Pencil className="size-3.5" /></Button><Button type="button" size="icon" variant="ghost" aria-label={`Remove ${alert.label} alert`} className="text-red-600" disabled={savingAlert || deletingAlert} onClick={() => setAlertToDelete(alert)}><Trash2 className="size-3.5" /></Button></div></div><p className="mt-1 text-sm text-gray-700">{alert.value}</p></div>) : <p className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-center text-sm text-gray-500">No medical alerts recorded.</p>}</div>
            </Card>
            <Card className="border-gray-200 bg-white p-6 shadow-sm"><div className="mb-1 flex items-center gap-2"><ImageIcon className="size-5 text-red-600" /><h2 className="font-semibold text-gray-950">X-Ray Images</h2></div><p className="mb-4 text-xs text-gray-500">Images added to your patient record.</p>
              <div className="grid grid-cols-2 gap-3">{profile.xrays.length ? profile.xrays.map((xray) => <a key={xray.id} href={xray.image_url} target="_blank" rel="noreferrer" className="group overflow-hidden rounded-lg border border-gray-200 bg-gray-50"><img src={xray.image_url} alt={xray.file_name} className="aspect-square w-full object-cover transition group-hover:scale-[1.02]" /><span className="block truncate px-2 py-1.5 text-xs text-gray-600">{xray.file_name}</span><span className="block px-2 pb-2 text-[10px] text-gray-400">{dateLabel(xray.created_at)}</span></a>) : <p className="col-span-2 rounded-lg border border-dashed p-5 text-center text-sm text-gray-500">No X-rays uploaded.</p>}</div>
            </Card>
            {profile.riskAssessment ? <Card className="border-gray-200 bg-white p-6 shadow-sm"><div className="mb-3 flex items-center gap-2"><FileText className="size-5 text-red-600" /><h2 className="font-semibold text-gray-950">Preventive Care Plan</h2></div><p className="text-xs text-gray-500">Reviewed by your dental team · {dateLabel(profile.riskAssessment.created_at)}</p><div className="mt-3 flex flex-wrap gap-2"><Badge variant="outline" className="capitalize">Overall: {profile.riskAssessment.overall_risk}</Badge><Badge variant="outline" className="capitalize">Caries: {profile.riskAssessment.cambra_risk}</Badge><Badge variant="outline" className="capitalize">Gum health: {profile.riskAssessment.pembra_risk}</Badge></div><div className="mt-4 space-y-3">{profile.riskAssessment.recommendations.map((item, index) => <div key={index} className="rounded-lg border border-gray-200 p-3"><label className="flex items-start gap-2 text-sm leading-6 text-gray-700"><Checkbox checked={item.status === "completed"} disabled={updatingRecommendation !== null} onCheckedChange={(checked) => void setRecommendationCompleted(index, checked === true)} /><span className={item.status === "completed" ? "line-through text-gray-400" : ""}>{item.text}</span></label><p className={`mt-2 pl-6 text-xs ${item.status !== "completed" && item.dueDate && differenceInCalendarDays(new Date(`${item.dueDate}T00:00:00`), new Date()) < 0 ? "font-medium text-red-700" : "text-gray-500"}`}>{recommendationDueLabel(item.dueDate, item.status === "completed")}{item.status === "completed" && item.completedAt ? ` · ${dateLabel(item.completedAt)}` : ""}</p></div>)}</div></Card> : null}
            {profile.chartExplanation ? <Card className="border-gray-200 bg-white p-6 shadow-sm"><div className="mb-2 flex items-center gap-2"><FileText className="size-5 text-red-600" /><h2 className="font-semibold text-gray-950">Dental Chart Explanation</h2></div><p className="whitespace-pre-wrap text-sm leading-6 text-gray-600">{profile.chartExplanation}</p></Card> : null}
          </aside>
        </div>
      </> : null}
    </main>
    <Dialog open={Boolean(alertToDelete)} onOpenChange={(open) => { if (!open && !deletingAlert) setAlertToDelete(null) }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remove medical alert?</DialogTitle>
          <DialogDescription>This will remove “{alertToDelete?.label ?? "this alert"}” from your profile. Your dental team may need to review any changes to your health information.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={deletingAlert} onClick={() => setAlertToDelete(null)}>Cancel</Button>
          <Button type="button" variant="destructive" disabled={deletingAlert} onClick={() => void removeMedicalAlert()}>{deletingAlert ? "Removing…" : "Remove alert"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
}
