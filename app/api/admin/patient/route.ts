import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { randomUUID } from "crypto"
import { headers } from "next/headers"
import { NextRequest, NextResponse } from "next/server"
import { writeAuditLog } from "../audit/write"
import { MAX_IMAGE_UPLOAD_BYTES } from "@/app/lib/image-upload"

const allowedSexes = new Set(["female", "male"])
const allowedBranches = new Set(["sm", "gateway"])
const PATIENT_PHOTO_BUCKET = "patient-photos"
const MAX_PATIENT_PHOTO_SIZE = MAX_IMAGE_UPLOAD_BYTES
const ALLOWED_PATIENT_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"])

async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 })
  if (session.user.role !== "admin") return NextResponse.json({ success: false, error: "Forbidden." }, { status: 403 })
  return null
}

export async function GET(request: NextRequest) {
  try {
    const denied = await requireAdmin()
    if (denied) return denied

    const requestedPage = Number(request.nextUrl.searchParams.get("page"))
    const requestedLimit = Number(request.nextUrl.searchParams.get("limit"))
    const branch = request.nextUrl.searchParams.get("branch")
    if (!branch || !allowedBranches.has(branch)) {
      return NextResponse.json({ success: false, error: "Choose a valid clinic branch." }, { status: 400 })
    }

    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
    const limit = Number.isSafeInteger(requestedLimit) && requestedLimit > 0
      ? Math.min(1000, requestedLimit)
      : 10
    const search = request.nextUrl.searchParams.get("search")?.trim()
    const from = (page - 1) * limit
    const to = from + limit - 1

    let query = supabaseAdmin
      .from("clinic_patient")
      .select("id, name, email, phone, birthdate, sex, occupation, civil_status, photo_path, branch, created_at", { count: "exact" })
      .eq("branch", branch)
      .order("created_at", { ascending: false })
      .range(from, to)

    if (search) query = query.ilike("name", `%${search}%`)

    const { data, error, count } = await query
    if (error) throw error
    const patientRows = data ?? []
    const upcomingByPatient = new Map<string, string>()
    if (patientRows.length) {
      const { data: visits, error: visitsError } = await supabaseAdmin
        .from("clinic_appointment")
        .select("clinic_patient_id, appointment_date, status")
        .in("clinic_patient_id", patientRows.map((patient) => patient.id))
        .gte("appointment_date", new Date().toISOString())
        .order("appointment_date", { ascending: true })
      if (visitsError) throw visitsError
      for (const visit of visits ?? []) {
        if (["cancelled", "completed", "no_show"].includes(visit.status)) continue
        if (!upcomingByPatient.has(visit.clinic_patient_id)) {
          upcomingByPatient.set(visit.clinic_patient_id, visit.appointment_date)
        }
      }
    }
    const patients = []
    for (const { photo_path, ...patient } of patientRows) {
      const next_visit = upcomingByPatient.get(patient.id) ?? null
      let photoUrl: string | null = null
      if (photo_path) {
        const { data: signedPhoto, error: signedPhotoError } = await supabaseAdmin.storage
          .from(PATIENT_PHOTO_BUCKET)
          .createSignedUrl(photo_path, 60 * 60)
        if (signedPhotoError) {
          console.error(`Unable to sign photo for patient ${patient.id}`, signedPhotoError)
        } else {
          photoUrl = signedPhoto.signedUrl
        }
      }
      patients.push({ ...patient, photo_url: photoUrl, next_visit })
    }

    const session = await auth.api.getSession({ headers: await headers() })

    return NextResponse.json({
      success: true,
      data: patients,
      pagination: {
        page,
        limit,
        total: count ?? 0,
        totalPages: Math.ceil((count ?? 0) / limit),
      },
    })
  } catch (error) {
    console.error("Unable to load standalone patients", error)
    return NextResponse.json(
      { success: false, error: "Unable to load patients." },
      { status: 500 },
    )
  }
}

export async function POST(request: Request) {
  try {
    const denied = await requireAdmin()
    if (denied) return denied

    const formData = await request.formData()
    const name = formData.get("name")?.toString().trim() ?? ""
    const email = formData.get("email")?.toString().trim().toLowerCase() || null
    const phone = formData.get("phone")?.toString().trim() || null
    const birthdate = formData.get("birthdate")?.toString().trim() || null
    const sex = formData.get("sex")?.toString().trim().toLowerCase() || null
    const occupation = formData.get("occupation")?.toString().trim() || null
    const civilStatus = formData.get("civil_status")?.toString().trim().toLowerCase() || null
    const branch = formData.get("branch")?.toString().trim() || ""
    const photoEntry = formData.get("photo")
    if (photoEntry !== null && !(photoEntry instanceof File)) {
      return NextResponse.json({ success: false, error: "Choose a valid patient photo." }, { status: 400 })
    }
    const photo = photoEntry instanceof File && photoEntry.size > 0 ? photoEntry : null

    if (!name) {
      return NextResponse.json({ success: false, error: "Patient name is required." }, { status: 400 })
    }
    if (name.length > 120) {
      return NextResponse.json({ success: false, error: "Patient name must be 120 characters or fewer." }, { status: 400 })
    }

    if (!email) {
      return NextResponse.json({ success: false, error: "Patient email is required." }, { status: 400 })
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ success: false, error: "Enter a valid email address." }, { status: 400 })
    }

    if (!phone) {
      return NextResponse.json({ success: false, error: "Patient phone number is required." }, { status: 400 })
    }
    if (!/^\d{1,32}$/.test(phone)) {
      return NextResponse.json({ success: false, error: "Phone number must contain digits only and be 32 digits or fewer." }, { status: 400 })
    }

    if (!sex || !allowedSexes.has(sex)) {
      return NextResponse.json({ success: false, error: "Choose a valid sex value." }, { status: 400 })
    }
    if (occupation && occupation.length > 120) {
      return NextResponse.json({ success: false, error: "Occupation must be 120 characters or fewer." }, { status: 400 })
    }
    if (civilStatus && !new Set(["single", "married", "widowed", "divorced", "separated"]).has(civilStatus)) {
      return NextResponse.json({ success: false, error: "Choose a valid civil status." }, { status: 400 })
    }

    if (!allowedBranches.has(branch)) {
      return NextResponse.json({ success: false, error: "Choose a valid clinic branch." }, { status: 400 })
    }

    if (!birthdate) {
      return NextResponse.json({ success: false, error: "Patient birthdate is required." }, { status: 400 })
    }
    const parsedBirthdate = new Date(`${birthdate}T00:00:00.000Z`)
    const isValidBirthdate = /^\d{4}-\d{2}-\d{2}$/.test(birthdate)
      && !Number.isNaN(parsedBirthdate.getTime())
      && parsedBirthdate.toISOString().slice(0, 10) === birthdate
    if (!isValidBirthdate || birthdate > new Date().toISOString().slice(0, 10)) {
      return NextResponse.json({ success: false, error: "Enter a valid birthdate." }, { status: 400 })
    }

    if (!photo) {
      return NextResponse.json({ success: false, error: "Patient photo is required." }, { status: 400 })
    }
    if (!ALLOWED_PATIENT_PHOTO_TYPES.has(photo.type) || photo.size > MAX_PATIENT_PHOTO_SIZE) {
      return NextResponse.json(
        { success: false, error: "Patient photos must be 100 KB or smaller." },
        { status: 400 },
      )
    }

    const id = `clinic-patient-${randomUUID()}`
    let photoPath: string | null = null
    if (photo) {
      const extension = photo.type === "image/jpeg" ? "jpg" : photo.type === "image/png" ? "png" : "webp"
      photoPath = `${id}/${randomUUID()}.${extension}`
      const { error: uploadError } = await supabaseAdmin.storage
        .from(PATIENT_PHOTO_BUCKET)
        .upload(photoPath, await photo.arrayBuffer(), {
          contentType: photo.type,
          cacheControl: "3600",
          upsert: false,
        })
      if (uploadError) {
        console.error("Unable to upload standalone patient photo", uploadError)
        return NextResponse.json(
          { success: false, error: `Patient photo upload failed: ${uploadError.message}` },
          { status: 500 },
        )
      }
    }

    const { data, error } = await supabaseAdmin
      .from("clinic_patient")
      .insert({
        id,
        name,
        email,
        phone,
        birthdate,
        sex,
        occupation,
        civil_status: civilStatus,
        photo_path: photoPath,
        branch,
      })
      .select("id, name, email, phone, birthdate, sex, occupation, civil_status, branch, created_at")
      .single()

    if (error) {
      if (photoPath) {
        const { error: cleanupError } = await supabaseAdmin.storage
          .from(PATIENT_PHOTO_BUCKET)
          .remove([photoPath])
        if (cleanupError) console.error("Unable to remove orphaned patient photo", cleanupError)
      }
      console.error("Unable to save standalone patient record", error)
      return NextResponse.json(
        { success: false, error: `Unable to save patient record: ${error.message}` },
        { status: 500 },
      )
    }

    const session = await auth.api.getSession({ headers: await headers() })
    if (session) await writeAuditLog({ actorId: session.user.id, action: "POST", resource: "patient", recordId: data.id, recordName: data.name, branch })
    return NextResponse.json({ success: true, data }, { status: 201 })
  } catch (error) {
    console.error("Unable to create standalone patient", error)
    return NextResponse.json(
      { success: false, error: "Unable to create patient." },
      { status: 500 },
    )
  }
}
