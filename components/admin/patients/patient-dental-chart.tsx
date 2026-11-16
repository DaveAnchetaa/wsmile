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
  type DentalChartCondition,
  type DentalChartSurface,
} from "@/lib/dental/chart-options"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { toast } from "sonner"
import { Check, LoaderCircle, ScanLine } from "lucide-react"

type ToothEntry = {
  id: string
  tooth_number: number
  surface: DentalChartSurface
  condition: DentalChartCondition
  updated_at: string
}

type EditingSurface = { tooth: number; surface: DentalChartSurface }

const jaws: { label: string; rows: { label: string; teeth: readonly number[] }[] }[] = [
  {
    label: "Upper jaw",
    rows: [
      { label: "Primary", teeth: UPPER_PRIMARY_TOOTH_ORDER },
      { label: "Permanent", teeth: UPPER_PERMANENT_TOOTH_ORDER },
    ],
  },
  {
    label: "Lower jaw",
    rows: [
      { label: "Permanent", teeth: LOWER_PERMANENT_TOOTH_ORDER },
      { label: "Primary", teeth: LOWER_PRIMARY_TOOTH_ORDER },
    ],
  },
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

function getCondition(key: DentalChartCondition) {
  return DENTAL_CHART_CONDITIONS.find((condition) => condition.key === key)
}

export function PatientDentalChart({ patientId }: { patientId: string }) {
  const [teeth, setTeeth] = useState<ToothEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [editing, setEditing] = useState<EditingSurface | null>(null)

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
          const message = loadError instanceof Error ? loadError.message : "Unable to load dental chart."
          setError(message)
          toast.error(message)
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
      <Card className="gap-0 overflow-hidden rounded-2xl border-border bg-card p-0 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border px-5 py-5 sm:px-7">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <ScanLine className="size-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Odontogram</p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground">Dental chart</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Select a colored surface to record its condition.
              </p>
            </div>
          </div>
          <Badge variant="secondary" className="rounded-full px-3 py-1">
            {markedCount} {markedCount === 1 ? "finding" : "findings"}
          </Badge>
        </div>

        <div className="space-y-6 p-5 sm:p-7">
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
              <div className="overflow-x-auto rounded-xl bg-muted/30 p-4 sm:p-6">
                <div className="mx-auto min-w-[880px] max-w-5xl space-y-7">
                  {jaws.map((jaw) => (
                    <section key={jaw.label} aria-label={jaw.label} className="space-y-4">
                      <div className="flex items-center gap-3">
                        <span className="h-px flex-1 bg-border" />
                        <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                          {jaw.label}
                        </h3>
                        <span className="h-px flex-1 bg-border" />
                      </div>
                      {jaw.rows.map((row) => (
                        <div key={`${jaw.label}-${row.label}`} className="space-y-2">
                          <p className="text-center text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground/80">
                            {row.label} teeth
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
                                            {DENTAL_CHART_CONDITIONS.map((option) => (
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
                        </div>
                      ))}
                    </section>
                  ))}
                </div>
              </div>

              {markedCount === 0 ? (
                <p className="rounded-lg border border-dashed border-border px-4 py-3 text-center text-sm text-muted-foreground">
                  No findings recorded yet. Unmarked surfaces are shown as healthy.
                </p>
              ) : null}

              <details className="group">
                <summary className="w-fit cursor-pointer text-xs font-medium text-muted-foreground underline-offset-4 hover:underline">
                  Condition key
                </summary>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {DENTAL_CHART_CONDITIONS.map((condition) => (
                    <div key={condition.key} className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="size-2.5 shrink-0 rounded-sm border border-foreground/10" style={{ backgroundColor: condition.color }} />
                      <span>{condition.label}</span>
                    </div>
                  ))}
                </div>
              </details>
            </>
          )}
        </div>
      </Card>

    </>
  )
}
