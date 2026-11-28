import { randomUUID } from "crypto"
import { NextResponse } from "next/server"
import { supabaseAdmin } from "@/utils/supabase/server"
import { requirePatientAdmin } from "../../access"
import { writeAuditLog } from "../../../audit/write"

const severities = new Set(["critical", "important", "informational"])

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id } = await params
    const { data: patient, error: patientError } = await supabaseAdmin.from("clinic_patient").select("id, name, branch").eq("id", id).maybeSingle()
    if (patientError) throw patientError
    if (!patient) return NextResponse.json({ success: false, error: "Patient not found." }, { status: 404 })
    const { data, error } = await supabaseAdmin.from("clinic_patient_medical_alert")
      .select("id, label, severity, value, created_at, updated_at")
      .eq("clinic_patient_id", id).order("created_at", { ascending: false })
    if (error) throw error
    return NextResponse.json({ success: true, alerts: data ?? [] })
  } catch (error) {
    console.error("Unable to load patient medical alerts", error)
    return NextResponse.json({ success: false, error: "Unable to load medical alerts." }, { status: 500 })
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id } = await params
    const body = await request.json().catch(() => null) as { value?: unknown; severity?: unknown } | null
    const value = typeof body?.value === "string" ? body.value.trim() : ""
    const severity = typeof body?.severity === "string" ? body.severity : ""
    if (value.length < 2 || value.length > 500 || !severities.has(severity)) {
      return NextResponse.json({ success: false, error: "Enter a medical alert and choose its severity." }, { status: 400 })
    }
    const { data: patient, error: patientError } = await supabaseAdmin.from("clinic_patient").select("id, name, branch").eq("id", id).maybeSingle()
    if (patientError) throw patientError
    if (!patient) return NextResponse.json({ success: false, error: "Patient not found." }, { status: 404 })
    const { data, error } = await supabaseAdmin.from("clinic_patient_medical_alert").insert({
      id: `medical-alert-${randomUUID()}`,
      clinic_patient_id: id,
      created_by: access.userId,
      label: "Medical alert",
      severity,
      value,
    }).select("id, label, severity, value, created_at, updated_at").single()
    if (error) throw error
    await writeAuditLog({ actorId: access.userId, action: "POST", resource: "medical alert", recordId: data.id, recordName: patient.name, branch: patient.branch, details: { severity } })
    return NextResponse.json({ success: true, alert: data }, { status: 201 })
  } catch (error) {
    console.error("Unable to create patient medical alert", error)
    return NextResponse.json({ success: false, error: "Unable to save medical alert." }, { status: 500 })
  }
}
