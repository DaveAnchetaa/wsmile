import { validBranch } from "@/app/lib/branches-server"
import { supabaseAdmin } from "@/utils/supabase/server"
import { NextResponse } from "next/server"
import { requirePatientAdmin } from "../access"
import { randomUUID } from "crypto"
import { and, eq, sql } from "drizzle-orm"
import { db } from "@/index"
import { clinicPatient, auditLogs } from "@/db/schema"
import { MAX_IMAGE_UPLOAD_BYTES } from "@/app/lib/image-upload"

const PATIENT_PHOTO_BUCKET = "patient-photos"
const allowedSexes = new Set(["female", "male"])
const allowedPhotoTypes = new Set(["image/jpeg", "image/png", "image/webp"])
const maxPhotoSize = MAX_IMAGE_UPLOAD_BYTES

// Keep PostgreSQL's full timestamp precision for the edit version.
const profileColumns = {
  id: clinicPatient.id, name: clinicPatient.name, email: clinicPatient.email,
  phone: clinicPatient.phone, birthdate: clinicPatient.birthdate, sex: clinicPatient.sex,
  occupation: clinicPatient.occupation, civil_status: clinicPatient.civilStatus,
  branch: clinicPatient.branch, photo_path: clinicPatient.photoPath,
  created_at: clinicPatient.createdAt, updated_at: sql<string>`${clinicPatient.updatedAt}::text`,
}

async function readProfile(id: string) {
  const [profile] = await db.select(profileColumns).from(clinicPatient).where(eq(clinicPatient.id, id))
  return profile
}

async function profileResponse({ photo_path, ...profile }: Awaited<ReturnType<typeof readProfile>>) {
  let photoUrl: string | null = null
  if (photo_path) {
    try {
      const { data } = await supabaseAdmin.storage.from(PATIENT_PHOTO_BUCKET).createSignedUrl(photo_path, 3600)
      photoUrl = data?.signedUrl ?? null
    } catch {
      console.error("Patient photo preview unavailable")
    }
  }
  return NextResponse.json({ success: true, data: { ...profile, photo_url: photoUrl } },
    { headers: { "Cache-Control": "private, no-store" } })
}

async function removePhoto(path: string) {
  try {
    const { error } = await supabaseAdmin.storage.from(PATIENT_PHOTO_BUCKET).remove([path])
    if (error) throw error
  } catch {
    console.error("Patient photo cleanup failed")
  }
}

function conflict() {
  return NextResponse.json({ success: false, error: "This profile changed since you opened it. Reload the page before editing again." }, { status: 409 })
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied

    const { id } = await params
    const data = await readProfile(id)
    if (!data) return NextResponse.json({ success: false, error: "Patient not found." }, { status: 404 })
    return profileResponse(data)
  } catch (error) {
    console.error("Unable to load standalone patient profile", error)
    return NextResponse.json(
      { success: false, error: "Unable to load patient profile." },
      { status: 500 },
    )
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied

    const { id } = await params
    const formData = await request.formData()
    const name = formData.get("name")?.toString().trim() ?? ""
    const email = formData.get("email")?.toString().trim().toLowerCase() || null
    const phone = formData.get("phone")?.toString().trim() || null
    const birthdate = formData.get("birthdate")?.toString().trim() || null
    const sex = formData.get("sex")?.toString().trim().toLowerCase() || ""
    const occupation = formData.get("occupation")?.toString().trim() || null
    const civilStatus = formData.get("civil_status")?.toString().trim().toLowerCase() || null
    const branch = formData.get("branch")?.toString().trim() || ""
    const photoEntry = formData.get("photo")
    if (photoEntry !== null && !(photoEntry instanceof File)) {
      return NextResponse.json({ success: false, error: "Choose a valid patient photo." }, { status: 400 })
    }
    const photo = photoEntry instanceof File && photoEntry.size > 0 ? photoEntry : null

    if (name.length < 2 || name.length > 120) {
      return NextResponse.json({ success: false, error: "Name must be between 2 and 120 characters." }, { status: 400 })
    }
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ success: false, error: "Enter a valid email address." }, { status: 400 })
    }
    if (!phone || !/^\d{1,32}$/.test(phone)) {
      return NextResponse.json({ success: false, error: "Phone number must contain 1 to 32 digits." }, { status: 400 })
    }
    if (!allowedSexes.has(sex) || !await validBranch(branch)) {
      return NextResponse.json({ success: false, error: "Choose a valid sex and clinic branch." }, { status: 400 })
    }
    if (occupation && occupation.length > 120) {
      return NextResponse.json({ success: false, error: "Occupation must be 120 characters or fewer." }, { status: 400 })
    }
    if (civilStatus && !new Set(["single", "married", "widowed", "divorced", "separated"]).has(civilStatus)) {
      return NextResponse.json({ success: false, error: "Choose a valid civil status." }, { status: 400 })
    }
    const parsedBirthdate = birthdate ? new Date(`${birthdate}T00:00:00.000Z`) : null
    if (!birthdate || !/^\d{4}-\d{2}-\d{2}$/.test(birthdate) || !parsedBirthdate
      || Number.isNaN(parsedBirthdate.getTime()) || parsedBirthdate.toISOString().slice(0, 10) !== birthdate
      || birthdate > new Date().toISOString().slice(0, 10)) {
      return NextResponse.json({ success: false, error: "Enter a valid birthdate." }, { status: 400 })
    }
    if (photo && (!allowedPhotoTypes.has(photo.type) || photo.size > maxPhotoSize)) {
      return NextResponse.json({ success: false, error: "Patient photos must be 100 KB or smaller." }, { status: 400 })
    }

    const existing = await readProfile(id)
    if (!existing) return NextResponse.json({ success: false, error: "Patient not found." }, { status: 404 })
    if (formData.get("updated_at") !== existing.updated_at) return conflict()

    let photoPath = existing.photo_path as string | null
    if (photo) {
      const extension = photo.type === "image/jpeg" ? "jpg" : photo.type === "image/png" ? "png" : "webp"
      photoPath = `${id}/${randomUUID()}.${extension}`
      const { error: uploadError } = await supabaseAdmin.storage.from(PATIENT_PHOTO_BUCKET)
        .upload(photoPath, await photo.arrayBuffer(), { contentType: photo.type, cacheControl: "3600", upsert: false })
      if (uploadError) throw uploadError
    }

    const expected = { name, email, phone, birthdate, sex, occupation, civil_status: civilStatus, branch, photo_path: photoPath }
    const saved = await db.transaction(async tx => {
      const [changed] = await tx.update(clinicPatient).set({
        name, email, phone, birthdate, sex, occupation, civilStatus, branch, photoPath,
        updatedAt: sql`clock_timestamp()`,
      }).where(and(
        eq(clinicPatient.id, id),
        sql`${clinicPatient.updatedAt} = ${existing.updated_at}::timestamptz`,
      )).returning({ id: clinicPatient.id })
      if (!changed) return null

      const [row] = await tx.select(profileColumns).from(clinicPatient).where(eq(clinicPatient.id, id))
      if (!row || Object.entries(expected).some(([key, value]) => row[key as keyof typeof expected] !== value)) {
        throw new Error("Patient update did not match the submitted values.")
      }
      await tx.insert(auditLogs).values({
        performedBy: access.userId, action: "Updated patient", resource: "patient",
        recordId: id, recordName: row.name, branch: row.branch, status: "warning",
      })
      return row
    }).catch(async error => {
      if (photo && photoPath) await removePhoto(photoPath)
      throw error
    })
    if (!saved) {
      if (photo && photoPath) await removePhoto(photoPath)
      return conflict()
    }
    if (photo && existing.photo_path) await removePhoto(existing.photo_path)
    return profileResponse(saved)
  } catch {
    console.error("Unable to update standalone patient profile")
    return NextResponse.json({ success: false, error: "Unable to update patient profile." }, { status: 500 })
  }
}
