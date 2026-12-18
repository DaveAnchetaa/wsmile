"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { differenceInYears, format } from "date-fns"
import { CalendarDays, LoaderCircle, RefreshCw, ShieldCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Calendar } from "@/components/ui/calendar"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

const riskLevels = ["low", "moderate", "high", "extreme"] as const
const periodontalRiskLevels = ["low", "moderate", "high"] as const
const cariesIndicators = ["New cavity or dentin lesion (radiographic)", "New white spot lesion on smooth surface", "New non-cavitated enamel lesion (radiographic)", "Restoration in past 3 years (new patient) or past year (established)"]
const cariesRisks = ["Heavy plaque on teeth", "Frequent snacking (>3 times daily)", "Hyposalivatory medication", "Reduced salivary flow (measured)", "Deep pits and fissures", "Recreational drug use", "Exposed tooth roots", "Orthodontic appliance"]
const cariesProtection = ["Fluoridated water", "Fluoride toothpaste once daily", "Fluoride toothpaste twice daily or more", "5,000 ppm fluoride toothpaste", "Fluoride varnish in past 6 months", "0.05% sodium fluoride rinse daily", "0.12% chlorhexidine rinse one week monthly", "Normal salivary function"]
const perioRisks = ["Current tobacco use", "Vaping", "Diabetes", "Poor plaque control", "History of periodontitis", "Family history of early tooth loss", "Missed periodontal maintenance"]

type Assessment = {
  id: string; cambra_risk: string; pembra_risk: string; overall_risk: string; cambra_findings: { diseaseIndicators: string[]; riskFactors: string[]; protectiveFactors: string[] }
  pembra_findings: { riskFactors: string[]; siteMeasurements: SiteMeasurement[]; missingTeethDuePeriodontitis: number | null; boneLossAgeRatio: number | null; cigarettesPerDay: number | null; diabetes: boolean | null; familyHistory: boolean | null }
  recommendations: { text: string; dueDate: string | null; status: "open" | "completed"; completedAt: string | null }[]; clinician_notes: string | null; published: boolean; created_at: string
}
type SiteMeasurement = { tooth: number; site: string; pocketDepth: number | null; recession: number | null; bleeding: boolean | null }
type FormSite = { tooth: number; site: string; pocketDepth: string; recession: string; bleeding: string }
const teeth = [17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37]
const sites = ["MB", "B", "DB", "ML", "L", "DL"]
const emptySites: FormSite[] = teeth.flatMap((tooth) => sites.map((site) => ({ tooth, site, pocketDepth: "", recession: "", bleeding: "unknown" })))
type FormState = {
  cambraRisk: string; pembraRisk: string; overallRisk: string; cambraFindings: { diseaseIndicators: string[]; riskFactors: string[]; protectiveFactors: string[] }
  pembraFindings: { riskFactors: string[]; siteMeasurements: FormSite[]; missingTeethDuePeriodontitis: string; boneLossAgeRatio: string; cigarettesPerDay: string; diabetes: string; familyHistory: string }
  recommendations: string; recommendationDueDate: string; clinicianNotes: string; published: boolean
}
const initialForm: FormState = { cambraRisk: "moderate", pembraRisk: "moderate", overallRisk: "moderate", cambraFindings: { diseaseIndicators: [], riskFactors: [], protectiveFactors: [] }, pembraFindings: { riskFactors: [], siteMeasurements: emptySites, missingTeethDuePeriodontitis: "", boneLossAgeRatio: "", cigarettesPerDay: "", diabetes: "unknown", familyHistory: "unknown" }, recommendations: "Brush twice daily with fluoride toothpaste. Clean between teeth daily. Follow the recall interval set by your dentist.", recommendationDueDate: "", clinicianNotes: "", published: false }

function recommendationsFor(form: FormState) {
  const suggestions = new Set<string>()
  if (form.cambraFindings.riskFactors.includes("Frequent snacking (>3 times daily)")) suggestions.add("Reduce how often sugary or acidic foods and drinks are consumed between meals; choose water between meals.")
  if (form.cambraFindings.riskFactors.includes("Heavy plaque on teeth") || form.pembraFindings.riskFactors.includes("Poor plaque control")) suggestions.add("Review brushing technique and clean between teeth daily; arrange professional hygiene support if recommended.")
  if (!form.cambraFindings.protectiveFactors.includes("Fluoride toothpaste twice daily or more")) suggestions.add("Brush twice daily with fluoride toothpaste; discuss additional fluoride options with the dentist if indicated.")
  if (form.cambraFindings.riskFactors.includes("Hyposalivatory medication") || form.cambraFindings.riskFactors.includes("Reduced salivary flow (measured)")) suggestions.add("Discuss dry-mouth symptoms and possible causes with the dentist; do not stop or change medicines without the prescriber.")
  if (form.pembraFindings.riskFactors.includes("Current tobacco use") || form.pembraFindings.riskFactors.includes("Vaping")) suggestions.add("Offer support and resources for stopping tobacco or vaping, which can affect gum health.")
  if (form.pembraFindings.riskFactors.includes("Diabetes")) suggestions.add("Coordinate oral care with the patient's diabetes care team and discuss how glycemic control relates to gum health.")
  if (form.cambraFindings.diseaseIndicators.length) suggestions.add("Arrange dentist assessment of the recorded caries indicators and agree on treatment or prevention at the visit.")
  if (form.pembraFindings.siteMeasurements.some((site) => Number(site.pocketDepth) >= 5) || form.pembraFindings.siteMeasurements.some((site) => site.bleeding === "yes")) suggestions.add("Review periodontal findings with the dentist and set a clinician-directed periodontal maintenance interval.")
  if ([form.cambraRisk, form.pembraRisk, form.overallRisk].some((risk) => risk === "high" || risk === "extreme")) suggestions.add("Arrange a shorter follow-up interval as determined by the dentist; reassess risk at the next visit.")
  if (!suggestions.size) suggestions.add("Brush twice daily with fluoride toothpaste, clean between teeth daily, limit frequent sugary snacks, and follow the recall interval set by the dentist.")
  return [...suggestions]
}

function RiskSelect({ label, value, onChange, includeExtreme = true }: { label: string; value: string; onChange: (value: string) => void; includeExtreme?: boolean }) {
  const levels = includeExtreme ? riskLevels : periodontalRiskLevels
  return <div className="space-y-1.5"><Label>{label}</Label><Select value={value} onValueChange={onChange}><SelectTrigger className="w-full capitalize"><SelectValue /></SelectTrigger><SelectContent>{levels.map((risk) => <SelectItem key={risk} value={risk} className="capitalize">{risk}</SelectItem>)}</SelectContent></Select></div>
}

function OptionList({ title, options, selected, onChange }: { title: string; options: string[]; selected: string[]; onChange: (next: string[]) => void }) {
  return <fieldset className="space-y-2"><legend className="mb-2 text-sm font-semibold text-gray-800">{title}</legend>{options.map((option) => <label key={option} className="flex items-start gap-2 text-sm text-gray-700"><Checkbox checked={selected.includes(option)} onCheckedChange={(checked) => onChange(checked ? [...selected, option] : selected.filter((item) => item !== option))} /><span>{option}</span></label>)}</fieldset>
}

function cambraScore(form: FormState) {
  return form.cambraFindings.diseaseIndicators.length * 3 + form.cambraFindings.riskFactors.length * 2 - form.cambraFindings.protectiveFactors.length
}

function cambraSuggestion(form: FormState) {
  const score = cambraScore(form)
  const hasHyposalivation = form.cambraFindings.riskFactors.includes("Hyposalivatory medication") || form.cambraFindings.riskFactors.includes("Reduced salivary flow (measured)")
  if (score >= 18 || (score >= 3 && hasHyposalivation)) return "extreme"
  if (score >= 3) return "high"
  if (score >= -1) return "moderate"
  return "low"
}

function dentalRiskPrediction(form: FormState, cambraAvailable: boolean) {
  const hasCambraFindings = form.cambraFindings.diseaseIndicators.length > 0 || form.cambraFindings.riskFactors.length > 0 || form.cambraFindings.protectiveFactors.length > 0
  const cambra = cambraAvailable && hasCambraFindings ? cambraSuggestion(form) : null
  const periodontal = periodontalSuggestion(form)
  const perio = periodontal.level
  const available = [cambra, perio].filter((level): level is string => level !== null)
  const order = ["low", "moderate", "high", "extreme"]
  const level = available.length ? available.reduce((highest, current) => order.indexOf(current) > order.indexOf(highest) ? current : highest) : null
  const partial = (cambra === null) !== (perio === null) || (perio !== null && !periodontal.complete)
  return { level, partial, cambra, perio }
}

function periodontalSuggestion(form: FormState): { level: string | null; details: string; complete: boolean } {
  const findings = form.pembraFindings
  const measuredDepths = findings.siteMeasurements.filter((item) => item.pocketDepth !== "")
  const measuredBleeding = findings.siteMeasurements.filter((item) => item.bleeding !== "unknown")
  const hasOtherFindings = findings.missingTeethDuePeriodontitis !== "" || findings.boneLossAgeRatio !== "" || findings.cigarettesPerDay !== "" || findings.diabetes !== "unknown" || findings.familyHistory !== "unknown"
  const complete = measuredDepths.length === findings.siteMeasurements.length && measuredBleeding.length === findings.siteMeasurements.length && findings.missingTeethDuePeriodontitis !== "" && findings.boneLossAgeRatio !== "" && findings.cigarettesPerDay !== "" && findings.diabetes !== "unknown" && findings.familyHistory !== "unknown"
  if (!measuredDepths.length && !measuredBleeding.length && !hasOtherFindings) {
    return { level: null, details: "Enter any periodontal findings to get a preliminary suggestion. You do not need to complete every site.", complete: false }
  }
  const high: boolean[] = []
  const moderate: boolean[] = []
  const sitesAtLeastFive = measuredDepths.filter((item) => Number(item.pocketDepth) >= 5).length
  if (measuredDepths.length) {
    high.push(sitesAtLeastFive >= 8); moderate.push(sitesAtLeastFive >= 5 && sitesAtLeastFive <= 7)
  }
  const bopSites = measuredBleeding.filter((item) => item.bleeding === "yes").length
  const bopPercent = measuredBleeding.length ? bopSites / measuredBleeding.length * 100 : null
  if (bopPercent !== null) {
    high.push(bopPercent >= 25); moderate.push(bopPercent >= 10 && bopPercent < 25)
  }
  if (findings.boneLossAgeRatio !== "") {
    const boneAge = Number(findings.boneLossAgeRatio)
    high.push(boneAge >= 1); moderate.push(boneAge > 0.5 && boneAge < 1)
  }
  if (findings.missingTeethDuePeriodontitis !== "") {
    const missing = Number(findings.missingTeethDuePeriodontitis)
    high.push(missing >= 8); moderate.push(missing >= 5 && missing <= 7)
  }
  if (findings.diabetes !== "unknown" || findings.familyHistory !== "unknown") {
    high.push(findings.diabetes === "yes" || findings.familyHistory === "yes")
    moderate.push(false)
  }
  if (findings.cigarettesPerDay !== "") {
    const cigarettes = Number(findings.cigarettesPerDay)
    high.push(cigarettes >= 20); moderate.push(cigarettes > 0 && cigarettes < 20)
  }
  const highCount = high.filter(Boolean).length
  const moderateCount = moderate.filter(Boolean).length
  const level = highCount >= 2 ? "high" : highCount === 1 || moderateCount >= 2 ? "moderate" : "low"
  const details = `${measuredDepths.length ? `${sitesAtLeastFive} of ${measuredDepths.length} measured sites ≥5 mm` : "No pocket depths entered"} · ${bopPercent === null ? "BOP not entered" : `BOP ${bopPercent.toFixed(1)}% of entered sites`} · ${highCount} high and ${moderateCount} moderate factors${complete ? "" : " · preliminary, based on entered findings only"}.`
  return { level, details, complete }
}

export function PatientRiskAssessment({ patientId, birthdate }: { patientId: string; birthdate: string | null }) {
  const [form, setForm] = useState<FormState>(initialForm)
  const [history, setHistory] = useState<Assessment[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [generatingSuggestions, setGeneratingSuggestions] = useState(false)
  const [followUpCalendarOpen, setFollowUpCalendarOpen] = useState(false)
  const [error, setError] = useState("")
  const cambraAgeEligible = Boolean(birthdate && differenceInYears(new Date(), new Date(`${birthdate}T12:00:00`)) >= 6)
  const cariesScore = cambraScore(form)
  const perioScore = periodontalSuggestion(form)
  const prediction = dentalRiskPrediction(form, cambraAgeEligible)
  const url = useMemo(() => `/api/dentist/patients/${encodeURIComponent(patientId)}/risk-assessment`, [patientId])
  const load = useCallback(async () => {
    try {
      const response = await fetch(url)
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Unable to load assessments")
      setHistory(data.assessments ?? [])
    } catch (reason) {
      console.error("Risk assessment request failed", reason)
      setHistory([])
      setError("")
    }
    finally { setLoading(false) }
  }, [url])
  useEffect(() => { void load() }, [load])

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError("")
    try {
      const recommendationLines = form.recommendations.split("\n").map((item) => item.trim()).filter(Boolean)
      const recommendations = recommendationLines.map((text) => ({ text, dueDate: form.recommendationDueDate || null, status: "open", completedAt: null }))
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        cambraRisk: form.cambraRisk, pembraRisk: form.pembraRisk, overallRisk: form.overallRisk,
        cambraFindings: form.cambraFindings,
        pembraFindings: { riskFactors: form.pembraFindings.riskFactors, siteMeasurements: form.pembraFindings.siteMeasurements.map((item) => ({ tooth: item.tooth, site: item.site, pocketDepth: item.pocketDepth === "" ? null : Number(item.pocketDepth), recession: item.recession === "" ? null : Number(item.recession), bleeding: item.bleeding === "unknown" ? null : item.bleeding === "yes" })), missingTeethDuePeriodontitis: form.pembraFindings.missingTeethDuePeriodontitis === "" ? null : Number(form.pembraFindings.missingTeethDuePeriodontitis), boneLossAgeRatio: form.pembraFindings.boneLossAgeRatio === "" ? null : Number(form.pembraFindings.boneLossAgeRatio), cigarettesPerDay: form.pembraFindings.cigarettesPerDay === "" ? null : Number(form.pembraFindings.cigarettesPerDay), diabetes: form.pembraFindings.diabetes === "unknown" ? null : form.pembraFindings.diabetes === "yes", familyHistory: form.pembraFindings.familyHistory === "unknown" ? null : form.pembraFindings.familyHistory === "yes" },
        recommendations, clinicianNotes: form.clinicianNotes, published: form.published,
      }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? "Unable to save assessment")
      setForm(initialForm); await load()
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save assessment") }
    finally { setSaving(false) }
  }

  const generateSuggestions = () => {
    if (generatingSuggestions || saving) return
    setGeneratingSuggestions(true)
    window.requestAnimationFrame(() => {
      setForm((current) => ({ ...current, recommendations: recommendationsFor(current).join("\n") }))
      setGeneratingSuggestions(false)
    })
  }

  return <div className="space-y-6">
    <div><h2 className="text-lg font-semibold tracking-tight text-gray-950">Dental Risk Assessment</h2><p className="mt-1 text-sm text-muted-foreground">Record clinician-assessed CAMBRA and periodontal risk, review recommendations, and optionally share them with the patient.</p></div>
    <Card className="space-y-3 border-blue-200 bg-blue-50/50 p-4">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-gray-950">Rule-based dental risk prediction</h3>
          <Badge className="gap-1 border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-50"><ShieldCheck className="size-3" />Approved by Dr. Ingaran</Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">This category is calculated from the CAMBRA and periodontal findings entered below. It is a risk category, not a percentage or diagnosis.</p>
      </div>
      {prediction.level ? <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="capitalize">{prediction.partial ? "Current highest category" : "Combined category"}: {prediction.level}</Badge>
        {prediction.cambra && <Badge variant="outline" className="capitalize">Caries: {prediction.cambra}</Badge>}
        {prediction.perio && <Badge variant="outline" className="capitalize">Periodontal: {prediction.perio}</Badge>}
        {prediction.partial && <span className="text-xs text-amber-800">Partial result; complete both assessments for a combined category.</span>}
      </div> : <p className="text-sm text-amber-800">Enter at least one CAMBRA or periodontal finding to calculate a preliminary category. You can complete the rest of the assessment later.</p>}
      <p className="text-xs text-muted-foreground">The combined category uses the higher of the available caries and periodontal categories. A dentist must review and confirm the saved assessment.</p>
      <Button type="button" size="sm" variant="outline" disabled={!prediction.level} onClick={() => { if (prediction.level) setForm((current) => ({ ...current, overallRisk: prediction.level! })) }}>Use category as clinician assessment</Button>
    </Card>
    <form onSubmit={save} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3"><div><RiskSelect label="Clinician-confirmed CAMBRA risk" value={form.cambraRisk} onChange={(v) => setForm({ ...form, cambraRisk: v })} /><p className="mt-1 text-xs text-muted-foreground">CAMBRA123 score: {cambraScore(form)} · Suggestion: {cambraAgeEligible ? cambraSuggestion(form) : "not available"}</p>{cambraAgeEligible && <Button type="button" size="sm" variant="link" className="h-auto p-0 capitalize" onClick={() => setForm({ ...form, cambraRisk: cambraSuggestion(form) })}>Use CAMBRA suggestion</Button>}</div><div><RiskSelect label="Clinician-confirmed periodontal risk" value={form.pembraRisk} onChange={(v) => setForm({ ...form, pembraRisk: v })} includeExtreme={false} /><p className="mt-1 text-xs text-muted-foreground">PRA suggestion: <span className="capitalize">{perioScore.level ?? "incomplete"}</span>. {perioScore.details}</p>{perioScore.level && <Button type="button" size="sm" variant="link" className="h-auto p-0 capitalize" onClick={() => setForm({ ...form, pembraRisk: perioScore.level! })}>Use PRA suggestion</Button>}</div><RiskSelect label="Overall clinician-assessed risk" value={form.overallRisk} onChange={(v) => setForm({ ...form, overallRisk: v })} /></div>
      {!cambraAgeEligible && <p className="rounded-md bg-gray-50 p-3 text-xs text-gray-600">CAMBRA123 scoring is available here for patients aged 6 and older. Add a valid birthdate to enable the score; use the appropriate pediatric assessment for younger children.</p>}
      <div className="grid gap-5 rounded-xl border p-4 lg:grid-cols-3"><OptionList title="CAMBRA disease indicators" options={cariesIndicators} selected={form.cambraFindings.diseaseIndicators} onChange={(v) => setForm({ ...form, cambraFindings: { ...form.cambraFindings, diseaseIndicators: v } })} /><OptionList title="CAMBRA risk factors" options={cariesRisks} selected={form.cambraFindings.riskFactors} onChange={(v) => setForm({ ...form, cambraFindings: { ...form.cambraFindings, riskFactors: v } })} /><OptionList title="Protective factors" options={cariesProtection} selected={form.cambraFindings.protectiveFactors} onChange={(v) => setForm({ ...form, cambraFindings: { ...form.cambraFindings, protectiveFactors: v } })} /></div>
      <section className="space-y-4 rounded-xl border p-4"><OptionList title="Periodontal history and modifying factors" options={perioRisks} selected={form.pembraFindings.riskFactors} onChange={(v) => setForm({ ...form, pembraFindings: { ...form.pembraFindings, riskFactors: v } })} /><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{([ ["missingTeethDuePeriodontitis", "Missing teeth due to periodontitis", "0", "28"], ["boneLossAgeRatio", "Bone loss % ÷ age", "0", "10"], ["cigarettesPerDay", "Cigarettes per day", "0", "100"] ] as const).map(([key, label, min, max]) => <div key={key} className="space-y-1.5"><Label htmlFor={key}>{label}</Label><Input id={key} type="number" min={min} max={max} step="0.1" placeholder="Enter a value" value={form.pembraFindings[key]} onChange={(e) => setForm({ ...form, pembraFindings: { ...form.pembraFindings, [key]: e.target.value } })} /></div>)}{([ ["diabetes", "Diabetes"], ["familyHistory", "Family history of early tooth loss"] ] as const).map(([key, label]) => <div key={key} className="space-y-1.5"><Label>{label}</Label><Select value={form.pembraFindings[key]} onValueChange={(v) => setForm({ ...form, pembraFindings: { ...form.pembraFindings, [key]: v } })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="unknown">Not recorded</SelectItem><SelectItem value="yes">Yes</SelectItem><SelectItem value="no">No</SelectItem></SelectContent></Select></div>)}</div>
        <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-semibold">Full-mouth periodontal chart · 6 sites per tooth</summary><p className="my-3 text-xs text-muted-foreground">Third molars are excluded. Record probing depth, recession, and bleeding on probing at mesio-buccal, buccal, disto-buccal, mesio-lingual, lingual, and disto-lingual sites. Missing values leave the PRA suggestion incomplete.</p><div className="space-y-2">{teeth.map((tooth) => { const rows = form.pembraFindings.siteMeasurements.filter((item) => item.tooth === tooth); const entered = rows.filter((item) => item.pocketDepth !== "" && item.bleeding !== "unknown").length; return <details key={tooth} className="rounded-md border px-3"><summary className="cursor-pointer py-2 text-sm">Tooth {tooth} <span className="text-xs text-muted-foreground">· {entered}/6 sites recorded</span></summary><div className="space-y-2 pb-3">{rows.map((row) => <div key={`${tooth}-${row.site}`} className="grid grid-cols-[36px_1fr_1fr_1fr] items-center gap-2"><span className="text-xs font-medium">{row.site}</span><Input aria-label={`Tooth ${tooth} ${row.site} pocket depth in mm`} type="number" min="0" max="20" step="0.5" placeholder="PPD mm" value={row.pocketDepth} onChange={(e) => setForm({ ...form, pembraFindings: { ...form.pembraFindings, siteMeasurements: form.pembraFindings.siteMeasurements.map((item) => item.tooth === tooth && item.site === row.site ? { ...item, pocketDepth: e.target.value } : item) } })} /><Input aria-label={`Tooth ${tooth} ${row.site} recession in mm`} type="number" min="0" max="20" step="0.5" placeholder="REC mm" value={row.recession} onChange={(e) => setForm({ ...form, pembraFindings: { ...form.pembraFindings, siteMeasurements: form.pembraFindings.siteMeasurements.map((item) => item.tooth === tooth && item.site === row.site ? { ...item, recession: e.target.value } : item) } })} /><Select value={row.bleeding} onValueChange={(v) => setForm({ ...form, pembraFindings: { ...form.pembraFindings, siteMeasurements: form.pembraFindings.siteMeasurements.map((item) => item.tooth === tooth && item.site === row.site ? { ...item, bleeding: v } : item) } })}><SelectTrigger aria-label={`Tooth ${tooth} ${row.site} bleeding on probing`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="unknown">BOP?</SelectItem><SelectItem value="yes">Bleeds</SelectItem><SelectItem value="no">No bleed</SelectItem></SelectContent></Select></div>)}</div></details>})}</div></details></section>
      <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><Label htmlFor="risk-recommendations">Preventive care recommendations</Label><p className="mt-1 text-xs text-muted-foreground">Enter one recommendation per line. Each item is shown separately to the patient.</p></div>
          <Button type="button" variant="outline" size="sm" disabled={generatingSuggestions || saving} aria-live="polite" onClick={generateSuggestions}>{generatingSuggestions ? <><LoaderCircle className="size-4 animate-spin" />Generating…</> : <><RefreshCw className="size-4" />Generate suggestions</>}</Button>
        </div>
        <Textarea id="risk-recommendations" rows={5} value={form.recommendations} onChange={(e) => setForm({ ...form, recommendations: e.target.value })} placeholder="Enter one recommendation per line" className="min-h-32 whitespace-pre-wrap break-words leading-6" />
        {form.recommendations.split("\n").map((text) => text.trim()).filter(Boolean).length > 0 && <div className="rounded-lg bg-gray-50 p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-600">Recommendation preview</h3>
          <ol className="mt-2 space-y-2">{form.recommendations.split("\n").map((text) => text.trim()).filter(Boolean).map((text, index) => <li key={`${index}-${text}`} className="flex min-w-0 items-start gap-2 text-sm leading-5 text-gray-700"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-white text-[10px] font-semibold text-gray-500 ring-1 ring-gray-200">{index + 1}</span><span className="min-w-0 break-words">{text}</span></li>)}</ol>
        </div>}
        <div className="space-y-2"><Label htmlFor="recommendation-due-date">Recommendation follow-up reminder</Label><Popover open={followUpCalendarOpen} onOpenChange={setFollowUpCalendarOpen}><PopoverTrigger asChild><Button id="recommendation-due-date" type="button" variant="outline" className="w-full justify-start text-left font-normal"><CalendarDays className="size-4" />{form.recommendationDueDate ? format(new Date(`${form.recommendationDueDate}T12:00:00`), "PPP") : <span className="text-muted-foreground">Pick a follow-up date</span>}</Button></PopoverTrigger><PopoverContent align="start" className="w-auto p-0"><Calendar mode="single" selected={form.recommendationDueDate ? new Date(`${form.recommendationDueDate}T12:00:00`) : undefined} onSelect={(date) => { setForm({ ...form, recommendationDueDate: date ? format(date, "yyyy-MM-dd") : "" }); setFollowUpCalendarOpen(false) }} /></PopoverContent></Popover></div>
      </section>
      <div className="space-y-2"><Label htmlFor="risk-notes">Clinical assessment notes</Label><Textarea id="risk-notes" rows={3} maxLength={2000} value={form.clinicianNotes} onChange={(e) => setForm({ ...form, clinicianNotes: e.target.value })} placeholder="Document context, missing information, or clinical rationale." /></div>
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.published} onCheckedChange={(checked) => setForm({ ...form, published: checked === true })} /><span>Publish reviewed recommendations to the patient profile</span></label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <Button type="submit" disabled={saving}>{saving ? "Saving assessment…" : form.published ? "Save and publish assessment" : "Save assessment"}</Button>
    </form>
      <div className="space-y-3 border-t pt-5"><h3 className="font-semibold text-gray-900">Assessment history</h3>{loading ? <p className="text-sm text-muted-foreground">Loading assessments…</p> : history.length ? history.map((item) => <Card key={item.id} className="space-y-3 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{new Date(item.created_at).toLocaleString()}</p><div className="flex flex-wrap gap-2"><Badge variant="outline" className="capitalize">Overall: {item.overall_risk}</Badge>{item.published && <Badge className="gap-1"><ShieldCheck className="size-3" />Patient visible</Badge>}</div></div><p className="text-sm text-gray-700">CAMBRA: <span className="capitalize">{item.cambra_risk}</span> · Periodontal: <span className="capitalize">{item.pembra_risk}</span></p><div className="space-y-2"><h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">Preventive care recommendations</h4><ul className="space-y-2">{item.recommendations.map((recommendation, index) => <li key={index} className="min-w-0 rounded-lg border border-gray-200 bg-gray-50 p-3"><p className="break-words text-sm leading-5 text-gray-800">{recommendation.text}</p><div className="mt-2 flex flex-wrap items-center gap-2"><Badge variant="outline" className="capitalize">{recommendation.status}</Badge>{recommendation.dueDate && <span className="text-xs text-gray-500">Follow-up: {recommendation.dueDate}</span>}</div></li>)}</ul></div>{item.clinician_notes && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{item.clinician_notes}</p>}</Card>) : <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">No risk assessments recorded.</p>}</div>
  </div>
}
