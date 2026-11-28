import { NextResponse } from "next/server"
import { supabaseAdmin } from "@/utils/supabase/server"
import { requirePatientAdmin } from "../../../access"

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string; alertId: string }> }) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id, alertId } = await params
    const { data, error } = await supabaseAdmin.from("clinic_patient_medical_alert")
      .delete().eq("id", alertId).eq("clinic_patient_id", id).select("id").maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({ success: false, error: "Medical alert not found." }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Unable to delete patient medical alert", error)
    return NextResponse.json({ success: false, error: "Unable to delete medical alert." }, { status: 500 })
  }
}
