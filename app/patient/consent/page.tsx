"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react"
import { PatientNavbar } from "@/components/patient-navbar"
import { TreatmentConsentContent } from "@/components/treatment-consent-content"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

type Acceptance = { document_key: string; document_version: string; procedure_name: string; signed_name: string; accepted_at: string }
type FormsResponse = { acceptances: Acceptance[]; versions: Record<string, string>; patientName: string }

function dateLabel(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date)
}

export default function PatientConsentPage() {
  const [acceptances, setAcceptances] = useState<Acceptance[]>([])
  const [version, setVersion] = useState("")
  const [patientName, setPatientName] = useState("")
  const [procedureName, setProcedureName] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const [consentOpen, setConsentOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function loadConsent() {
      try {
        const response = await fetch("/api/patient/forms", { cache: "no-store" })
        const data = await response.json() as FormsResponse & { error?: string }
        if (!response.ok) throw new Error(data.error ?? "Unable to load consent form")
        if (!cancelled) {
          setAcceptances(data.acceptances)
          setVersion(data.versions.treatment_consent ?? "")
          setPatientName(data.patientName)
        }
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Unable to load consent form")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadConsent()
    return () => { cancelled = true }
  }, [])

  const procedure = procedureName.trim()
  const matchingConsent = acceptances.find((item) =>
    item.document_key === "treatment_consent" &&
    item.document_version === version &&
    item.procedure_name.toLowerCase() === procedure.toLowerCase(),
  )
  const hasConsent = (name: string) => acceptances.some((item) =>
    item.document_key === "treatment_consent" &&
    item.document_version === version &&
    item.procedure_name.toLowerCase() === name.trim().toLowerCase(),
  )

  async function submitConsent() {
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/patient/forms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentKey: "treatment_consent", procedureName: procedure, accepted: true }),
      })
      const data = await response.json() as { acceptance?: Acceptance; error?: string }
      if (!response.ok || !data.acceptance) throw new Error(data.error ?? "Unable to save consent")
      setAcceptances((current) => [
        data.acceptance!,
        ...current.filter((item) => !(item.document_key === "treatment_consent" && item.procedure_name.toLowerCase() === procedure.toLowerCase())),
      ])
      setConfirmed(false)
      setProcedureName("")
      setConsentOpen(false)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save consent")
    } finally {
      setBusy(false)
    }
  }

  return <div className="min-h-screen bg-slate-50">
    <PatientNavbar />
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <Button asChild size="sm" variant="outline"><Link href="/patient/profile">Back to Patient Profile</Link></Button>
      <header className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
        <div className="flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-red-50 text-red-700"><ShieldCheck className="size-5" /></span><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-red-700">Procedure-specific document</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Consent Form for Treatment</h1><p className="mt-2 text-sm leading-6 text-slate-600">Record your decision separately for each procedure discussed with your dentist.</p></div></div>
      </header>
      {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}

      <Card className="space-y-5 border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <section><h2 className="text-sm font-semibold text-slate-900">Procedure</h2><p className="mt-1 text-sm leading-6 text-slate-600">Enter the procedure name as explained by your dentist. Review the full consent information before recording your decision.</p><Input className="mt-3 max-w-md" aria-label="Procedure discussed with your dentist" placeholder="Procedure discussed with your dentist" value={procedureName} onChange={(event) => setProcedureName(event.target.value)} maxLength={160} /><Dialog open={consentOpen} onOpenChange={setConsentOpen}><DialogTrigger asChild><Button type="button" className="mt-4 bg-red-700 text-white hover:bg-red-800">View full consent form</Button></DialogTrigger><DialogContent className="max-h-[90dvh] w-[calc(100vw-2rem)] max-w-4xl overflow-y-auto p-5 sm:p-8"><DialogHeader className="pr-8"><DialogTitle className="text-xl">Consent Form for Treatment</DialogTitle><DialogDescription>Review the information for {procedure || "the procedure discussed with your dentist"} before recording your acknowledgement.</DialogDescription></DialogHeader><div className="mt-5"><TreatmentConsentContent procedureName={procedure} /></div></DialogContent></Dialog></section>

        {matchingConsent ? <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-700" /><div><p className="text-sm font-semibold text-emerald-900">Acknowledgement recorded for {matchingConsent.procedure_name}</p><p className="mt-1 text-sm text-emerald-800">{dateLabel(matchingConsent.accepted_at)}</p></div></div> : null}

        {loading ? <p className="text-sm text-slate-500">Loading acknowledgement status…</p> : <div className="space-y-4 border-t border-slate-100 pt-5">
          <label className="flex items-start gap-3 text-sm leading-6 text-slate-700"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1 size-4 accent-red-600" /><span>I confirm my dentist has discussed this procedure with me, I had an opportunity to ask questions, and I wish to record my decision for this procedure.</span></label>
          <p className="text-sm text-slate-600">Acknowledgement will be recorded for <span className="font-medium text-slate-800">{patientName || "your account"}</span>.</p>
          <Button type="button" disabled={!confirmed || procedure.length < 2 || hasConsent(procedure) || busy} onClick={() => void submitConsent()} className="bg-red-700 text-white hover:bg-red-800">{busy ? <><Loader2 className="mr-2 size-4 animate-spin" />Saving…</> : "Record procedure acknowledgement"}</Button>
        </div>}

        {acceptances.some((item) => item.document_key === "treatment_consent") ? <section className="border-t border-slate-100 pt-4"><h2 className="text-sm font-semibold text-slate-900">Previously recorded</h2><ul className="mt-2 space-y-2">{acceptances.filter((item) => item.document_key === "treatment_consent").map((item) => <li key={`${item.procedure_name}-${item.accepted_at}`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-sm"><span className="font-medium text-slate-800">{item.procedure_name}{item.document_version !== version ? " · older form version" : ""}</span><span className="text-slate-500">{item.signed_name} · {dateLabel(item.accepted_at)}</span></li>)}</ul></section> : null}
      </Card>
      <p className="px-1 text-xs leading-5 text-slate-500">Typing your name records an electronic acknowledgement in this portal. The clinic should confirm that this process and the final approved form meet its recordkeeping and consent requirements.</p>
    </main>
  </div>
}
