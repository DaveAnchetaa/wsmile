import { supabaseAdmin } from "@/utils/supabase/server"
import { NextResponse } from "next/server"
import { requirePatientAdmin } from "../access"

const PATIENT_PHOTO_BUCKET = "patient-photos"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied

    const { id } = await params
    const { data, error } = await supabaseAdmin
      .from("clinic_patient")
      .select("id, name, email, phone, birthdate, sex, photo_path, branch, created_at")
      .eq("id", id)
      .maybeSingle()

    if (error) throw error
    if (!data) {
      return NextResponse.json({ success: false, error: "Patient not found." }, { status: 404 })
    }

    let photoUrl: string | null = null
    if (data.photo_path) {
      const { data: signedPhoto, error: photoError } = await supabaseAdmin.storage
        .from(PATIENT_PHOTO_BUCKET)
        .createSignedUrl(data.photo_path, 60 * 60)
      if (photoError) throw photoError
      photoUrl = signedPhoto.signedUrl
    }

    return NextResponse.json({
      success: true,
      data: {
        id: data.id,
        name: data.name,
        email: data.email,
        phone: data.phone,
        birthdate: data.birthdate,
        sex: data.sex,
        branch: data.branch,
        created_at: data.created_at,
        photo_url: photoUrl,
      },
    })
  } catch (error) {
    console.error("Unable to load standalone patient profile", error)
    return NextResponse.json(
      { success: false, error: "Unable to load patient profile." },
      { status: 500 },
    )
  }
}
