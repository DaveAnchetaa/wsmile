"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { format } from "date-fns"
import { ArrowLeft, FileCheck2 } from "lucide-react"
import { AppNavbar } from "@/components/nav-menu"
import { TreatmentConsentContent } from "@/components/treatment-consent-content"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"

type FormAcceptance = {
  id: string
  document_key: string
  document_version: string
  procedure_name: string
  signed_name: string
  accepted_at: string
}

type ConsentProfile = {
  patient: { id: string; name: string }
  formAcceptances: FormAcceptance[]
}

const formTitles: Record<string, string> = {
  medical_restrictions: "Medical Information & Restrictions",
  patient_agreement: "Patient Agreement",
  treatment_consent: "Treatment Consent",
}

function documentTitle(key: string) {
  return formTitles[key] ?? key.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function dateLabel(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : format(date, "MMMM d, yyyy · h:mm a")
}

export default function DentistPatientConsentPage() {
  const { id } = useParams<{ id: string }>()
  const [profile, setProfile] = useState<ConsentProfile | null>(null)
  const [selectedConsent, setSelectedConsent] = useState<FormAcceptance | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    let cancelled = false

    async function loadConsents() {
      try {
        const response = await fetch(`/api/dentist/patients/${encodeURIComponent(id)}`, { cache: "no-store" })
        const data = await response.json() as ConsentProfile & { error?: string }
        if (!response.ok) throw new Error(data.error ?? "Unable to load consent records")
        if (!cancelled) setProfile(data)
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Unable to load consent records")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadConsents()
    return () => { cancelled = true }
  }, [id])

  return <div className="min-h-screen bg-[#f7f8fa]">
    <AppNavbar />
    <main className="mx-auto max-w-4xl space-y-6 p-6 sm:p-8">
      <Button asChild variant="outline" size="sm">
        <Link href={`/dentist/patients/${encodeURIComponent(id)}`}><ArrowLeft className="size-4" />Back to patient profile</Link>
      </Button>
      <header>
        <div className="flex items-center gap-2"><FileCheck2 className="size-5 text-red-600" /><h1 className="text-2xl font-semibold tracking-tight text-gray-950">Patient Consent Records</h1></div>
        {profile ? <p className="mt-1 text-sm text-gray-500">{profile.patient.name}</p> : null}
      </header>

      {error ? <Card role="alert" className="border-red-200 p-5 text-sm text-red-700">{error}</Card> : null}
      {loading ? <Card className="space-y-4 p-6"><Skeleton className="h-5 w-48" /><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></Card> : profile ? <Card className="p-6">
        <p className="text-sm text-muted-foreground">Patient-submitted consent and form acknowledgement history.</p>
        {profile.formAcceptances.length ? <div className="mt-5 space-y-3">{profile.formAcceptances.map((acceptance) => <article key={acceptance.id} className="rounded-lg border border-gray-200 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-gray-900">{documentTitle(acceptance.document_key)}</h2>
              {acceptance.procedure_name ? <p className="mt-1 text-sm text-gray-700">Procedure: {acceptance.procedure_name}</p> : null}
              <p className="mt-1 text-sm text-gray-600">Recorded for {acceptance.signed_name}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="border border-emerald-200 bg-emerald-50 text-emerald-800">Acknowledged</Badge>
              {acceptance.document_key === "treatment_consent" ? <Button type="button" size="sm" variant="outline" onClick={() => setSelectedConsent(acceptance)}>View full consent form</Button> : null}
            </div>
          </div>
          <p className="mt-3 border-t border-gray-100 pt-3 text-xs text-gray-500">Recorded {dateLabel(acceptance.accepted_at)}</p>
        </article>)}</div> : <p className="mt-5 rounded-lg border border-dashed p-6 text-center text-sm text-gray-500">No consent or form acknowledgement records have been submitted.</p>}
      </Card> : null}
    </main>
    <Dialog open={Boolean(selectedConsent)} onOpenChange={(open) => { if (!open) setSelectedConsent(null) }}>
      {selectedConsent ? <DialogContent className="max-h-[90dvh] w-[calc(100vw-2rem)] max-w-4xl overflow-y-auto p-5 sm:p-8">
        <DialogHeader className="pr-8">
          <DialogTitle className="text-xl">{documentTitle(selectedConsent.document_key)}</DialogTitle>
          <DialogDescription>Consent information for {selectedConsent.procedure_name || "this acknowledgement"}, recorded for {selectedConsent.signed_name} on {dateLabel(selectedConsent.accepted_at)}.</DialogDescription>
        </DialogHeader>
        <div className="mt-5"><TreatmentConsentContent procedureName={selectedConsent.procedure_name} /></div>
      </DialogContent> : null}
    </Dialog>
  </div>
}
