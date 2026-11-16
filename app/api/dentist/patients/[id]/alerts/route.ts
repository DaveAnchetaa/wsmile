import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { dentistCanAccessPatient } from "../access"
import { logAdminAction } from "@/app/api/admin/audit-log"

const severities = ["info", "important", "critical"]

async function getContext(params: Promise<{ id: string }>) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  const { id } = await params
  if (!(await dentistCanAccessPatient(session.user.id, id))) return { error: NextResponse.json({ error: "Patient not found" }, { status: 404 }) }
  return { patientId: id, userId: session.user.id }
}

function parseAlert(body: unknown) {
  const record = body as { label?: unknown; severity?: unknown; value?: unknown }
  const label = typeof record.label === "string" ? record.label.trim() : ""
  const value = typeof record.value === "string" ? record.value.trim() : ""
  const severity = typeof record.severity === "string" ? record.severity : "important"
  return { label, severity: severities.includes(severity) ? severity : "", value }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error
    const alert = parseAlert(await request.json())
    if (!alert.label || !alert.value || !alert.severity || alert.label.length > 100 || alert.value.length > 1000) return NextResponse.json({ error: "A valid alert is required" }, { status: 400 })
    const { data, error } = await supabaseAdmin.from("patient_medical_alert").insert({
      id: crypto.randomUUID(), patient_id: context.patientId, created_by: context.userId, ...alert,
    }).select().single()
    if (error) throw error
    await logAdminAction("Added patient medical alert", context.patientId)
    return NextResponse.json({ alert: data }, { status: 201 })
  } catch (error) {
    console.error("Unable to create medical alert", error)
    return NextResponse.json({ error: "Unable to create medical alert" }, { status: 500 })
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error
    const body = await request.json()
    const alertId = typeof body.id === "string" ? body.id : ""
    const alert = parseAlert(body)
    if (!alertId || !alert.label || !alert.value || !alert.severity || alert.label.length > 100 || alert.value.length > 1000) return NextResponse.json({ error: "A valid alert is required" }, { status: 400 })
    const { data, error } = await supabaseAdmin.from("patient_medical_alert").update({ ...alert, updated_at: new Date().toISOString() })
      .eq("id", alertId).eq("patient_id", context.patientId).select().maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({ error: "Medical alert not found" }, { status: 404 })
    await logAdminAction("Updated patient medical alert", context.patientId)
    return NextResponse.json({ alert: data })
  } catch (error) {
    console.error("Unable to update medical alert", error)
    return NextResponse.json({ error: "Unable to update medical alert" }, { status: 500 })
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error
    const alertId = new URL(request.url).searchParams.get("alertId")
    if (!alertId) return NextResponse.json({ error: "An alert ID is required" }, { status: 400 })
    const { data, error } = await supabaseAdmin.from("patient_medical_alert").delete().eq("id", alertId).eq("patient_id", context.patientId).select("id").maybeSingle()
    if (error) throw error
    if (data) await logAdminAction("Deleted patient medical alert", context.patientId)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error("Unable to delete medical alert", error)
    return NextResponse.json({ error: "Unable to delete medical alert" }, { status: 500 })
  }
}
