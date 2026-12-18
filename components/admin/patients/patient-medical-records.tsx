"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import Image from "next/image"
import { format } from "date-fns"
import { AlertTriangle, Loader2, Trash2, Upload } from "lucide-react"
import { toast } from "sonner"
import { compressImageToUploadLimit } from "@/app/lib/image-upload"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type MedicalAlert = { id: string; label: string; severity: string; value: string; created_at: string }
type PatientXray = { id: string; file_name: string; created_at: string; image_url: string }

const severityStyles: Record<string, string> = {
  critical: "border-destructive/30 bg-destructive/10 text-destructive",
  important: "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200",
  informational: "border-border bg-muted text-muted-foreground",
}

export function PatientMedicalRecords({ patientId }: { patientId: string }) {
  const [alerts, setAlerts] = useState<MedicalAlert[]>([])
  const [xrays, setXrays] = useState<PatientXray[]>([])
  const [alertValue, setAlertValue] = useState("")
  const [severity, setSeverity] = useState("important")
  const [xrayFile, setXrayFile] = useState<File | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSavingAlert, setIsSavingAlert] = useState(false)
  const [isUploadingXray, setIsUploadingXray] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [xrayToDelete, setXrayToDelete] = useState<PatientXray | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    Promise.all([
      fetch(`/api/admin/patient/${encodeURIComponent(patientId)}/medical-alerts`, { cache: "no-store" }).then(async (response) => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "Unable to load medical alerts.")
        return result.alerts as MedicalAlert[]
      }),
      fetch(`/api/admin/patient/${encodeURIComponent(patientId)}/xrays`, { cache: "no-store" }).then(async (response) => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "Unable to load X-ray images.")
        return result.xrays as PatientXray[]
      }),
    ]).then(([loadedAlerts, loadedXrays]) => {
      if (!active) return
      setAlerts(loadedAlerts)
      setXrays(loadedXrays)
    }).catch((error) => {
      if (!active) return
      console.error("Patient medical records request failed", error)
      setAlerts([])
      setXrays([])
    }).finally(() => {
      if (active) setIsLoading(false)
    })
    return () => { active = false }
  }, [patientId])

  async function addAlert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSavingAlert) return
    setIsSavingAlert(true)
    try {
      const response = await fetch(`/api/admin/patient/${encodeURIComponent(patientId)}/medical-alerts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ value: alertValue, severity }),
      })
      const result = await response.json()
      if (!response.ok || !result.alert) throw new Error(result.error || "Unable to save medical alert.")
      setAlerts((current) => [result.alert, ...current])
      setAlertValue("")
      toast.success("Medical alert added.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save medical alert.")
    } finally {
      setIsSavingAlert(false)
    }
  }

  async function deleteAlert(alertId: string) {
    setDeletingId(alertId)
    try {
      const response = await fetch(`/api/admin/patient/${encodeURIComponent(patientId)}/medical-alerts/${encodeURIComponent(alertId)}`, { method: "DELETE" })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(result.error || "Unable to delete medical alert.")
      setAlerts((current) => current.filter((alert) => alert.id !== alertId))
      toast.success("Medical alert deleted.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to delete medical alert.")
    } finally {
      setDeletingId(null)
    }
  }

  async function uploadXray(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!xrayFile || isUploadingXray) return
    if (!new Set(["image/jpeg", "image/png", "image/webp"]).has(xrayFile.type) || xrayFile.size > 10 * 1024 * 1024) {
      toast.error("Choose a JPEG, PNG, or WebP image up to 10 MB.")
      return
    }
    setIsUploadingXray(true)
    try {
      const compressedXray = await compressImageToUploadLimit(xrayFile)
      const formData = new FormData()
      formData.set("image", compressedXray)
      const response = await fetch(`/api/admin/patient/${encodeURIComponent(patientId)}/xrays`, { method: "POST", body: formData })
      const result = await response.json()
      if (!response.ok || !result.xray) throw new Error(result.error || "Unable to upload X-ray image.")
      setXrays((current) => [result.xray, ...current])
      setXrayFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ""
      toast.success("X-ray image uploaded.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to upload X-ray image.")
    } finally {
      setIsUploadingXray(false)
    }
  }

  async function deleteXray(xray: PatientXray) {
    if (deletingId) return
    setDeletingId(xray.id)
    try {
      const response = await fetch(`/api/admin/patient/${encodeURIComponent(patientId)}/xrays/${encodeURIComponent(xray.id)}`, { method: "DELETE" })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(result.error || "Unable to delete X-ray image.")
      setXrays((current) => current.filter((item) => item.id !== xray.id))
      setXrayToDelete(null)
      toast.success("X-ray image deleted.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to delete X-ray image.")
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="grid items-stretch gap-5 xl:grid-cols-2">
      <Card className="h-full gap-0 overflow-hidden rounded-lg border-border bg-card p-0 shadow-sm">
        <div className="border-b border-border px-5 py-5 sm:px-6">
          <div className="flex items-center gap-2"><AlertTriangle className="size-4 text-amber-600" /><h2 className="text-lg font-semibold">Medical alerts</h2></div>
          <p className="mt-1 text-sm text-muted-foreground">Record allergies, conditions, and other care alerts.</p>
        </div>
        <div className="space-y-5 p-5 sm:p-6">
          <form onSubmit={addAlert} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(16rem,auto)] sm:items-start">
            <div className="space-y-2">
              <Label htmlFor="medical-alert-value">Alert details</Label>
              <Input id="medical-alert-value" value={alertValue} onChange={(event) => setAlertValue(event.target.value)} placeholder="e.g. Penicillin allergy" maxLength={500} required />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1 space-y-2">
              <Label htmlFor="medical-alert-severity">Severity</Label>
              <Select value={severity} onValueChange={setSeverity}>
                <SelectTrigger id="medical-alert-severity" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="critical">Critical</SelectItem>
                  <SelectItem value="important">Important</SelectItem>
                  <SelectItem value="informational">Informational</SelectItem>
                </SelectContent>
              </Select>
            </div>
              <Button type="submit" className="w-full shrink-0 sm:mt-[22px] sm:w-auto" disabled={isSavingAlert || alertValue.trim().length < 2}>{isSavingAlert ? "Adding…" : "Add alert"}</Button>
          </div>
          </form>
          <div className="space-y-2">
            {isLoading ? <p className="py-4 text-center text-sm text-muted-foreground"><Loader2 className="mr-2 inline size-4 animate-spin" />Loading alerts…</p>
              : alerts.length === 0 ? <p className="rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">No medical alerts recorded.</p>
                : alerts.map((alert) => (
                  <div key={alert.id} className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                    <div className="min-w-0">
                      <Badge variant="outline" className={severityStyles[alert.severity] ?? ""}>{alert.severity}</Badge>
                      <p className="mt-2 break-words text-sm font-medium text-foreground">{alert.value}</p>
                      <p className="mt-1 text-xs text-muted-foreground">Added {format(new Date(alert.created_at), "MMM d, yyyy")}</p>
                    </div>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete medical alert: ${alert.value}`} onClick={() => void deleteAlert(alert.id)} disabled={deletingId !== null}>
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                ))}
          </div>
        </div>
      </Card>

      <Card className="h-full gap-0 overflow-hidden rounded-lg border-border bg-card p-0 shadow-sm">
        <div className="border-b border-border px-5 py-5 sm:px-6">
          <h2 className="text-lg font-semibold">X-ray images</h2>
          <p className="mt-1 text-sm text-muted-foreground">Upload and manage this patient’s X-rays.</p>
        </div>
        <div className="space-y-5 p-5 sm:p-6">
          <form onSubmit={uploadXray} className="grid min-w-0 gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0 space-y-2 sm:row-start-1">
              <Label htmlFor="patient-xray-file">Add X-ray image</Label>
              <Input ref={fileInputRef} id="patient-xray-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setXrayFile(event.target.files?.[0] ?? null)} />
            </div>
            <Button type="submit" className="w-full sm:row-start-1 sm:mb-0 sm:w-auto sm:self-end" disabled={!xrayFile || isUploadingXray}><Upload className="size-4" />{isUploadingXray ? "Uploading…" : "Upload"}</Button>
            <p className="text-xs text-muted-foreground sm:col-span-2 sm:row-start-2">JPEG, PNG, or WebP. Images are compressed to 100 KB before upload.</p>
          </form>
          {isLoading ? <p className="py-4 text-center text-sm text-muted-foreground"><Loader2 className="mr-2 inline size-4 animate-spin" />Loading X-rays…</p>
            : xrays.length === 0 ? <p className="rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">No X-ray images uploaded.</p>
              : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {xrays.map((xray) => (
                  <div key={xray.id} className="group relative min-w-0 overflow-hidden rounded-lg border border-border">
                    <a href={xray.image_url} target="_blank" rel="noreferrer" className="block">
                      <div className="relative aspect-square bg-muted">
                        <Image src={xray.image_url} alt={xray.file_name} fill unoptimized className="object-cover" />
                      </div>
                      <div className="p-2"><p className="truncate text-xs font-medium">{xray.file_name}</p><p className="mt-1 text-xs text-muted-foreground">{format(new Date(xray.created_at), "MMM d, yyyy")}</p></div>
                    </a>
                    <Button type="button" size="icon-sm" className="absolute right-2 top-2 border border-white bg-[#681D35] text-white opacity-100 shadow-md ring-1 ring-black/20 transition-opacity hover:bg-[#51152B] focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-[#681D35] focus-visible:ring-offset-2 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100" aria-label={`Delete X-ray ${xray.file_name}`} title="Delete X-ray" onClick={() => setXrayToDelete(xray)} disabled={deletingId !== null}>
                      {deletingId === xray.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4 stroke-[2.5]" />}
                    </Button>
                  </div>
                ))}
              </div>}
        </div>
      </Card>

      <Dialog open={xrayToDelete !== null} onOpenChange={(open) => { if (!open && !deletingId) setXrayToDelete(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete X-ray image?</DialogTitle>
            <DialogDescription>
              This will permanently delete {xrayToDelete?.file_name || "this X-ray image"} from the patient record.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setXrayToDelete(null)} disabled={deletingId !== null}>Cancel</Button>
            <Button type="button" variant="destructive" onClick={() => xrayToDelete && void deleteXray(xrayToDelete)} disabled={!xrayToDelete || deletingId !== null}>
              {deletingId === xrayToDelete?.id ? "Deleting…" : "Delete X-ray"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
