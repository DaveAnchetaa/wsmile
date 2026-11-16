import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { randomUUID } from "crypto"

const severities = ["info", "important", "critical"]

async function getPatientId() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  if (session.user.role !== "patient") return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) }
  return { patientId: session.user.id }
}

function parseAlert(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null
  const record = body as { id?: unknown; label?: unknown; value?: unknown; severity?: unknown }
  const label = typeof record.label === "string" ? record.label.trim() : ""
  const value = typeof record.value === "string" ? record.value.trim() : ""
  const severity = typeof record.severity === "string" ? record.severity : ""
  if (!label || label.length > 100 || !value || value.length > 1000 || !severities.includes(severity)) return null
  return { id: typeof record.id === "string" ? record.id : "", label, value, severity }
}

export async function POST(request: Request) {
  const context = await getPatientId()
  if ("error" in context) return context.error

  const body = await request.json().catch(() => null)
  const alert = parseAlert(body)
  if (!alert) return NextResponse.json({ error: "Enter a valid alert type, details, and severity" }, { status: 400 })

  try {
    const { data, error } = await supabaseAdmin.from("patient_medical_alert").insert({
      id: randomUUID(),
      patient_id: context.patientId,
      created_by: context.patientId,
      label: alert.label,
      value: alert.value,
      severity: alert.severity,
    }).select("id, label, value, severity, created_at").single()
    if (error) throw error
    return NextResponse.json({ alert: data }, { status: 201 })
  } catch (error) {
    console.error("Unable to create patient medical alert", error)
    return NextResponse.json({ error: "Unable to save your medical alert" }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const context = await getPatientId()
  if ("error" in context) return context.error

  const body = await request.json().catch(() => null)
  const alert = parseAlert(body)
  if (!alert?.id) return NextResponse.json({ error: "Enter a valid medical alert" }, { status: 400 })

  try {
    const { data, error } = await supabaseAdmin.from("patient_medical_alert")
      .update({ label: alert.label, value: alert.value, severity: alert.severity, updated_at: new Date().toISOString() })
      .eq("id", alert.id)
      .eq("patient_id", context.patientId)
      .select("id, label, value, severity, created_at")
      .maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({ error: "Medical alert not found" }, { status: 404 })
    return NextResponse.json({ alert: data })
  } catch (error) {
    console.error("Unable to update patient medical alert", error)
    return NextResponse.json({ error: "Unable to update your medical alert" }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const context = await getPatientId()
  if ("error" in context) return context.error

  const alertId = new URL(request.url).searchParams.get("alertId")
  if (!alertId) return NextResponse.json({ error: "An alert ID is required" }, { status: 400 })

  try {
    const { data, error } = await supabaseAdmin.from("patient_medical_alert")
      .delete()
      .eq("id", alertId)
      .eq("patient_id", context.patientId)
      .select("id")
      .maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({ error: "Medical alert not found" }, { status: 404 })
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error("Unable to delete patient medical alert", error)
    return NextResponse.json({ error: "Unable to remove your medical alert" }, { status: 500 })
  }
}
