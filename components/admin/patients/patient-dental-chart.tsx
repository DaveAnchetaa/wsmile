"use client"

import { useEffect, useMemo, useState } from "react"
import {
  LOWER_PERMANENT_TOOTH_ORDER,
  LOWER_PRIMARY_TOOTH_ORDER,
  UPPER_PERMANENT_TOOTH_ORDER,
  UPPER_PRIMARY_TOOTH_ORDER,
} from "@/lib/dental/tooth-numbering"
import {
  DENTAL_CHART_CONDITIONS,
  customCondition,
  type DentalChartCondition,
  type DentalChartSurface,
} from "@/lib/dental/chart-options"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmAction } from "@/components/ui/confirm-action"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { toast } from "sonner"
import { Check, LoaderCircle, Trash2 } from "lucide-react"

type ToothEntry = {
  id: string
  tooth_number: number
  surface: DentalChartSurface
  condition: DentalChartCondition
  updated_at: string
}

type EditingSurface = { tooth: number; surface: DentalChartSurface }

const rows: { label: string; teeth: readonly number[] }[] = [
  { label: "UPPER LABIAL", teeth: UPPER_PRIMARY_TOOTH_ORDER },
  { label: "UPPER LINGUAL", teeth: UPPER_PERMANENT_TOOTH_ORDER },
  { label: "LOWER LINGUAL", teeth: LOWER_PERMANENT_TOOTH_ORDER },
  { label: "LOWER LABIAL", teeth: LOWER_PRIMARY_TOOTH_ORDER },
]

const surfaces: (DentalChartSurface | null)[] = [
  null, "lingual", null,
  "mesial", "occlusal", "distal",
  null, "buccal", null,
]

const surfaceLabels: Record<DentalChartSurface, string> = {
  mesial: "Mesial",
  distal: "Distal",
  buccal: "Buccal",
  lingual: "Lingual",
  occlusal: "Occlusal / incisal",
}

const paletteKey = "whitesmile.dental.conditions.v1"

async function requestPalette(method: "GET" | "POST" | "PUT" | "DELETE", body?: unknown): Promise<string[]> {
  const response = await fetch("/api/admin/dental-conditions", {
    method, cache: "no-store", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  const result = await response.json()
  if (!response.ok || !Array.isArray(result.keys)) throw new Error(result.error || "Unable to load conditions.")
  return result.keys
}

async function loadPalette() {
  let legacy: unknown
  try {
    legacy = JSON.parse(localStorage.getItem(paletteKey) ?? "[]")
  } catch {
    // Database-backed options still work when browser storage is unavailable.
  }
  if (!Array.isArray(legacy) || !legacy.length) return requestPalette("GET")
  let keys: string[] = []
  for (let i = 0; i < legacy.length; i += 500) {
    keys = await requestPalette("PUT", { keys: legacy.slice(i, i + 500) })
  }
  try { localStorage.removeItem(paletteKey) } catch { /* Re-import is idempotent. */ }
  return keys
}

export function PatientDentalChart({ patientId }: { patientId: string }) {
  const [teeth, setTeeth] = useState<ToothEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [editing, setEditing] = useState<EditingSurface | null>(null)
  const [customKeys, setCustomKeys] = useState<string[]>([])
  const conditions = useMemo(() => [
    ...DENTAL_CHART_CONDITIONS,
    ...Array.from(new Set(customKeys), customCondition).filter(item => item !== null),
  ], [customKeys])
  // Historical markings retain their original color and label after removal.
  const getCondition = (key: DentalChartCondition) => conditions.find(item => item.key === key) ?? customCondition(key)

  const [paletteBusy, setPaletteBusy] = useState(true)
  useEffect(() => {
    let active = true
    loadPalette().then(keys => {
      if (active) setCustomKeys(keys)
    }).catch(() => {
      if (active) toast.error("Could not load shared conditions. Refresh to retry.")
    }).finally(() => {
      if (active) setPaletteBusy(false)
    })
    return () => { active = false }
  }, [patientId])

  async function deleteCondition(key: DentalChartCondition) {
    const item = customCondition(key)
    if (!item || paletteBusy || !customKeys.includes(key)) return
    setPaletteBusy(true)
    try {
      setCustomKeys(await requestPalette("DELETE", { key }))
      toast.success("Condition deleted.")
    } catch {
      toast.error("Could not delete the shared condition.")
    } finally {
      setPaletteBusy(false)
    }
  }

  async function addCondition(form: HTMLFormElement) {
    if (paletteBusy) return
    const data = new FormData(form)
    const label = String(data.get("label")).trim().replace(/\s+/g, " ")
    if (conditions.some(item => item.label.toLowerCase() === label.toLowerCase())) {
      toast.error("That condition already exists.")
      return
    }
    const item = customCondition(`custom:${data.get("color")}:${label}`)
    if (!item) {
      toast.error("Start with a letter or number and use a short condition name without special symbols.")
      return
    }
    setPaletteBusy(true)
    try {
      setCustomKeys(await requestPalette("POST", { key: item.key }))
      form.reset()
      toast.success("Condition added.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the shared condition.")
    } finally {
      setPaletteBusy(false)
    }
  }

  useEffect(() => {
    let active = true
    async function loadChart() {
      try {
        const response = await fetch(`/api/admin/patient/${encodeURIComponent(patientId)}/dental-chart`)
        const result = await response.json()
        if (!response.ok || !Array.isArray(result.teeth)) {
          throw new Error(result.error || "Unable to load dental chart.")
        }
        if (active) setTeeth(result.teeth)
      } catch (loadError) {
        if (active) {
          console.error("Dental chart request failed", loadError)
          setTeeth([])
          setError("")
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadChart()
    return () => {
      active = false
    }
  }, [patientId])

  const markedCount = useMemo(
    () => teeth.filter((entry) => entry.condition !== "healthy").length,
    [teeth],
  )

  const saveSurface = async (
    tooth: number,
    surface: DentalChartSurface,
    condition: DentalChartCondition,
  ) => {
    if (saving) return
    setSaving(true)
    setError("")
    const payloadCondition = condition === "healthy" ? null : condition

    try {
      const response = await fetch(`/api/admin/patient/${encodeURIComponent(patientId)}/dental-chart`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toothNumber: tooth,
          surface,
          condition: payloadCondition,
        }),
      })
      const result = await response.json()
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to save dental chart.")
      }

      setTeeth((current) => {
        const withoutSurface = current.filter(
          (entry) => entry.tooth_number !== tooth || entry.surface !== surface,
        )
        return payloadCondition === null ? withoutSurface : [...withoutSurface, result.tooth]
      })
      setEditing(null)
      toast.success("Dental chart updated.")
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "Unable to save dental chart."
      setError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Card className="gap-0 overflow-hidden rounded-lg border-border bg-card p-0 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border px-5 py-5 sm:px-7">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Dental chart</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Select a surface to record its condition.
            </p>
          </div>
          <Badge variant="secondary" className="rounded-md">
            {markedCount} {markedCount === 1 ? "finding" : "findings"}
          </Badge>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          {error ? (
            <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-border py-12 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Loading tooth chart…
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg bg-muted/30 p-3 sm:p-5">
                <div className="mx-auto min-w-[880px] max-w-5xl space-y-5">
                  {rows.map((row) => (
                    <section key={row.label} aria-label={row.label} className="space-y-2">
                      <p className="text-center text-[10px] font-semibold tracking-wide text-muted-foreground">
                        {row.label}
                      </p>
                      <div className="flex justify-center gap-0.5">
                        {row.teeth.map((tooth) => (
                          <div key={tooth} className="flex w-[52px] shrink-0 flex-col items-center gap-1">
                                <span className="text-[10px] font-semibold tabular-nums text-muted-foreground">{tooth}</span>
                                <div className="grid grid-cols-3 gap-px rounded-md bg-card/70 p-1">
                                  {surfaces.map((surface, index) => {
                                    if (!surface) {
                                      return <span key={`empty-${index}`} className="size-3.5" />
                                    }
                                    const entry = teeth.find(
                                      (item) => item.tooth_number === tooth && item.surface === surface,
                                    )
                                    const condition = entry?.condition ?? "healthy"
                                    const color = getCondition(condition)?.color ?? "#e5e7eb"
                                    return (
                                      <Popover
                                        key={surface}
                                        open={editing?.tooth === tooth && editing.surface === surface}
                                        onOpenChange={(open) => {
                                          if (open) setEditing({ tooth, surface })
                                          else if (!saving) setEditing(null)
                                        }}
                                      >
                                        <PopoverTrigger asChild>
                                          <button
                                            type="button"
                                            aria-label={`Tooth ${tooth}, ${surfaceLabels[surface]}: ${getCondition(condition)?.label ?? "Healthy / Sound"}`}
                                            title={`${surfaceLabels[surface]} · ${getCondition(condition)?.label ?? "Healthy / Sound"}`}
                                            disabled={saving}
                                            className="size-3.5 rounded-[3px] transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-wait"
                                            style={{ backgroundColor: color }}
                                          />
                                        </PopoverTrigger>
                                        <PopoverContent side="top" align="center" className="w-64 p-2">
                                          <p className="px-2 pb-2 text-xs font-semibold text-foreground">
                                            Tooth {tooth} · {surfaceLabels[surface]}
                                          </p>
                                          <div className="max-h-64 space-y-0.5 overflow-y-auto">
                                            {conditions.map((option) => (
                                              <button
                                                key={option.key}
                                                type="button"
                                                disabled={saving}
                                                onClick={() => void saveSurface(tooth, surface, option.key)}
                                                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-muted disabled:opacity-60"
                                              >
                                                <span
                                                  className="size-3 shrink-0 rounded-sm"
                                                  style={{ backgroundColor: option.color }}
                                                />
                                                <span className="min-w-0 flex-1">{option.label}</span>
                                                {condition === option.key ? <Check className="size-3.5 text-primary" /> : null}
                                              </button>
                                            ))}
                                          </div>
                                          {saving ? (
                                            <div className="flex items-center gap-2 border-t border-border px-2 pt-2 text-xs text-muted-foreground">
                                              <LoaderCircle className="size-3.5 animate-spin" />
                                              Saving…
                                            </div>
                                          ) : null}
                                        </PopoverContent>
                                      </Popover>
                                    )
                                  })}
                                </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              </div>

              {markedCount === 0 ? (
                <p className="rounded-md border border-dashed border-border px-4 py-3 text-center text-sm text-muted-foreground">
                  No findings recorded yet. Unmarked surfaces are shown as healthy.
                </p>
              ) : null}

              <details className="group">
                <summary className="w-fit cursor-pointer text-xs font-medium text-muted-foreground underline-offset-4 hover:underline">
                  Condition key
                </summary>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {conditions.map((condition) => (
                    <div key={condition.key} className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="size-2.5 shrink-0 rounded-sm border border-foreground/10" style={{ backgroundColor: condition.color }} />
                      <span className="break-words min-w-0">{condition.label}</span>
                      {condition.key.startsWith("custom:") && (
                        <ConfirmAction
                          title="Delete condition?"
                          description={`“${condition.label}” will be removed from the condition key for all branches. Existing patient markings will be kept.`}
                          action="Delete condition"
                          onConfirm={() => deleteCondition(condition.key)}
                        >
                          <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 hover:text-destructive"
                            aria-label={`Delete ${condition.label}`} title="Delete condition" disabled={paletteBusy}>
                            <Trash2 className="size-4" />
                          </Button>
                        </ConfirmAction>
                      )}
                    </div>
                  ))}
                </div>
                <form className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4"
                  onSubmit={event => { event.preventDefault(); void addCondition(event.currentTarget) }}>
                  <Input name="label" aria-label="Condition name" placeholder="New condition name" required maxLength={48} className="max-w-xs" />
                  <Input name="color" aria-label="Condition color" type="color" defaultValue="#0891b2" className="w-12 cursor-pointer p-1" />
                  <Button type="submit" size="sm" disabled={paletteBusy}>Add condition</Button>
                  <p className="w-full text-xs text-muted-foreground">Custom conditions are shared across all branches. Charted findings are saved with the patient.</p>
                </form>
              </details>
            </>
          )}
        </div>
      </Card>

    </>
  )
}
