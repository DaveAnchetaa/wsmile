import { NextResponse } from "next/server"
import { supabaseAdmin } from "@/utils/supabase/server"
import { requirePatientAdmin } from "../../../access"
import { writeAuditLog } from "../../../../audit/write"

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string; xrayId: string }> }) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id, xrayId } = await params
    const { data: xray, error: lookupError } = await supabaseAdmin.from("clinic_patient_xray")
      .select("id, storage_path, file_name").eq("id", xrayId).eq("clinic_patient_id", id).maybeSingle()
    if (lookupError) throw lookupError
    if (!xray) return NextResponse.json({ success: false, error: "X-ray image not found." }, { status: 404 })
    const { error: deleteError } = await supabaseAdmin.from("clinic_patient_xray")
      .delete().eq("id", xrayId).eq("clinic_patient_id", id)
    if (deleteError) throw deleteError
    const { error: storageError } = await supabaseAdmin.storage.from("patient-xrays").remove([xray.storage_path])
    if (storageError) console.error("Unable to remove deleted X-ray image from storage", storageError)
    await writeAuditLog({ actorId: access.userId, action: "DELETE", resource: "X-ray", recordId: xray.id, recordName: id, details: { fileName: xray.file_name } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Unable to delete patient X-ray", error)
    return NextResponse.json({ success: false, error: "Unable to delete X-ray image." }, { status: 500 })
  }
}
