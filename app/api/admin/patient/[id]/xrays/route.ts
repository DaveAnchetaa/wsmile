import { randomUUID } from "crypto"
import { NextResponse } from "next/server"
import { supabaseAdmin } from "@/utils/supabase/server"
import { requirePatientAdmin } from "../../access"
import { writeAuditLog } from "../../../audit/write"
import { MAX_IMAGE_UPLOAD_BYTES } from "@/app/lib/image-upload"

const bucket = "patient-xrays"
const maxFileSize = MAX_IMAGE_UPLOAD_BYTES
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"])

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id } = await params
    const { data, error } = await supabaseAdmin.from("clinic_patient_xray")
      .select("id, file_name, storage_path, created_at").eq("clinic_patient_id", id).order("created_at", { ascending: false })
    if (error) throw error
    const xrays = []
    for (const xray of data ?? []) {
      const { data: signed, error: signError } = await supabaseAdmin.storage.from(bucket).createSignedUrl(xray.storage_path, 60 * 60)
      if (signError) {
        console.error("Unable to sign patient X-ray", signError)
        continue
      }
      xrays.push({ id: xray.id, file_name: xray.file_name, created_at: xray.created_at, image_url: signed.signedUrl })
    }
    return NextResponse.json({ success: true, xrays })
  } catch (error) {
    console.error("Unable to load patient X-rays", error)
    return NextResponse.json({ success: false, error: "Unable to load X-ray images." }, { status: 500 })
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id } = await params
    const formData = await request.formData()
    const file = formData.get("image")
    if (!(file instanceof File) || file.size === 0 || !imageTypes.has(file.type) || file.size > maxFileSize) {
      return NextResponse.json({ success: false, error: "X-ray images must be 100 KB or smaller." }, { status: 400 })
    }
    const { data: patient, error: patientError } = await supabaseAdmin.from("clinic_patient").select("id, name, branch").eq("id", id).maybeSingle()
    if (patientError) throw patientError
    if (!patient) return NextResponse.json({ success: false, error: "Patient not found." }, { status: 404 })
    const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp"
    const storagePath = `${id}/${randomUUID()}.${extension}`
    const { error: uploadError } = await supabaseAdmin.storage.from(bucket).upload(storagePath, await file.arrayBuffer(), {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false,
    })
    if (uploadError) throw uploadError
    const { data, error } = await supabaseAdmin.from("clinic_patient_xray").insert({
      id: `xray-${randomUUID()}`,
      clinic_patient_id: id,
      uploaded_by: access.userId,
      file_name: file.name.slice(0, 255) || `x-ray.${extension}`,
      storage_path: storagePath,
    }).select("id, file_name, storage_path, created_at").single()
    if (error) {
      await supabaseAdmin.storage.from(bucket).remove([storagePath])
      throw error
    }
    await writeAuditLog({ actorId: access.userId, action: "POST", resource: "X-ray", recordId: data.id, recordName: patient.name, branch: patient.branch, details: { fileName: data.file_name } })
    const { data: signed, error: signError } = await supabaseAdmin.storage.from(bucket).createSignedUrl(storagePath, 60 * 60)
    if (signError) throw signError
    return NextResponse.json({ success: true, xray: { id: data.id, file_name: data.file_name, created_at: data.created_at, image_url: signed.signedUrl } }, { status: 201 })
  } catch (error) {
    console.error("Unable to upload patient X-ray", error)
    return NextResponse.json({ success: false, error: "Unable to upload X-ray image." }, { status: 500 })
  }
}
