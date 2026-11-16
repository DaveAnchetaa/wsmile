import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextRequest, NextResponse } from "next/server"
import { randomUUID } from "crypto"

const versions = {
  medical_restrictions: "draft-2026-11-13-v2",
  treatment_consent: "draft-2026-11-13-v2",
  patient_agreement: "draft-2026-11-13-v2",
} as const

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "patient") return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const { data, error } = await supabaseAdmin.from("patient_form_acceptance")
    .select("document_key, document_version, procedure_name, signed_name, accepted_at").eq("patient_id", session.user.id).order("accepted_at", { ascending: false })
  if (error) return NextResponse.json({ error: "Unable to load form status" }, { status: 500 })
  return NextResponse.json({ acceptances: data ?? [], versions, patientName: session.user.name })
}

export async function POST(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "patient") return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const body = await request.json().catch(() => null) as { documentKey?: unknown; accepted?: unknown; procedureName?: unknown } | null
  const documentKey = body?.documentKey
  const signedName = session.user.name.trim()
  const procedureName = typeof body?.procedureName === "string" ? body.procedureName.trim() : ""
  if (body?.accepted !== true || typeof documentKey !== "string" || !(documentKey in versions) || signedName.length < 2 || signedName.length > 160) {
    return NextResponse.json({ error: "A valid form acceptance is required" }, { status: 400 })
  }
  if (documentKey === "treatment_consent" && (procedureName.length < 2 || procedureName.length > 160)) {
    return NextResponse.json({ error: "Enter the procedure discussed with your dentist" }, { status: 400 })
  }
  const version = versions[documentKey as keyof typeof versions]
  const { data, error } = await supabaseAdmin.from("patient_form_acceptance").upsert({
    id: randomUUID(), patient_id: session.user.id, document_key: documentKey,
    document_version: version, procedure_name: documentKey === "treatment_consent" ? procedureName : "",
    signed_name: signedName, accepted_at: new Date().toISOString(),
  }, { onConflict: "patient_id,document_key,document_version,procedure_name" }).select("document_key, document_version, procedure_name, signed_name, accepted_at").single()
  if (error) return NextResponse.json({ error: "Unable to save acceptance" }, { status: 500 })
  return NextResponse.json({ acceptance: data })
}
