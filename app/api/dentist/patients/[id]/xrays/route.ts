import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { dentistCanAccessPatient } from "../access"
import { logAdminAction } from "@/app/api/admin/audit-log"

const MAX_FILE_SIZE = 10 * 1024 * 1024
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"]
const XRAY_BUCKET = process.env.SUPABASE_XRAY_BUCKET ?? "patient-xrays"

async function getContext(params: Promise<{ id: string }>) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  const { id } = await params
  if (!(await dentistCanAccessPatient(session.user.id, id))) return { error: NextResponse.json({ error: "Patient not found" }, { status: 404 }) }
  return { patientId: id, userId: session.user.id }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error
    const formData = await request.formData()
    const file = formData.get("file")
    if (!(file instanceof File) || !ALLOWED_TYPES.includes(file.type) || file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "Upload a JPEG, PNG, or WebP image no larger than 10 MB" }, { status: 400 })
    }

    const extension = file.name.split(".").pop()?.toLowerCase() || "png"
    const id = crypto.randomUUID()
    const storagePath = `${context.patientId}/${id}.${extension}`
    const { error: uploadError } = await supabaseAdmin.storage.from(XRAY_BUCKET).upload(storagePath, await file.arrayBuffer(), {
      contentType: file.type, cacheControl: "3600", upsert: false,
    })
    if (uploadError) throw uploadError
    const imageUrl = supabaseAdmin.storage.from(XRAY_BUCKET).getPublicUrl(storagePath).data.publicUrl
    const { data, error } = await supabaseAdmin.from("patient_xray").insert({
      id, patient_id: context.patientId, uploaded_by: context.userId, file_name: file.name, image_url: imageUrl, storage_path: storagePath,
    }).select().single()
    if (error) {
      await supabaseAdmin.storage.from(XRAY_BUCKET).remove([storagePath])
      throw error
    }
    await logAdminAction("Added patient X-ray", context.patientId)
    return NextResponse.json({ xray: data }, { status: 201 })
  } catch (error) {
    console.error("Unable to upload x-ray", error)
    return NextResponse.json({ error: "Unable to upload x-ray. Confirm the patient-xrays storage bucket exists." }, { status: 500 })
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error
    const xrayId = new URL(request.url).searchParams.get("xrayId")
    if (!xrayId) return NextResponse.json({ error: "An x-ray ID is required" }, { status: 400 })
    const { data, error } = await supabaseAdmin.from("patient_xray").select("storage_path").eq("id", xrayId).eq("patient_id", context.patientId).maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({ error: "X-ray not found" }, { status: 404 })
    const { error: deleteError } = await supabaseAdmin.from("patient_xray").delete().eq("id", xrayId).eq("patient_id", context.patientId)
    if (deleteError) throw deleteError
    await supabaseAdmin.storage.from(XRAY_BUCKET).remove([data.storage_path])
    await logAdminAction("Deleted patient X-ray", context.patientId)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error("Unable to delete x-ray", error)
    return NextResponse.json({ error: "Unable to delete x-ray" }, { status: 500 })
  }
}
