import { NextResponse } from "next/server"
import { supabaseAdmin } from "@/utils/supabase/server"
import { requirePatientAdmin } from "../../../access"
import { writeAuditLog } from "../../../../audit/write"

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string; alertId: string }> }) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id, alertId } = await params
    const { data, error } = await supabaseAdmin.from("clinic_patient_medical_alert")
      .delete().eq("id", alertId).eq("clinic_patient_id", id).select("id, label, severity").maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({ success: false, error: "Medical alert not found." }, { status: 404 })
    await writeAuditLog({ actorId: access.userId, action: "DELETE", resource: "medical alert", recordId: data.id, recordName: id, details: { label: data.label, severity: data.severity } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Unable to delete patient medical alert", error)
    return NextResponse.json({ success: false, error: "Unable to delete medical alert." }, { status: 500 })
  }
}
