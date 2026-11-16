import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { dentistCanAccessPatient } from "../access"
import { logAdminAction } from "@/app/api/admin/audit-log"

const toothNumbers = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25, 26, 27, 28,
  31, 32, 33, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48,
  51, 52, 53, 54, 55, 61, 62, 63, 64, 65, 71, 72, 73, 74, 75, 81, 82, 83, 84, 85,
])
const conditions = new Set([
  "decayed", "missing", "bridge", "reset", "attrition", "mobile", "partial", "extraction",
  "caries", "filled", "implant", "abutment", "abrasion", "abfraction", "impacted",
  "unerupted", "rct", "healthy",
])
const surfaces = new Set(["mesial", "distal", "buccal", "lingual", "occlusal"])

async function getContext(params: Promise<{ id: string }>) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  const { id } = await params
  if (!(await dentistCanAccessPatient(session.user.id, id))) {
    return { error: NextResponse.json({ error: "Patient not found" }, { status: 404 }) }
  }
  return { patientId: id, userId: session.user.id }
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error
    const { data, error } = await supabaseAdmin.from("dental_chart")
      .select("tooth_number, surface, condition, updated_at").eq("patient_id", context.patientId)
    if (error) throw error
    return NextResponse.json({ teeth: data ?? [] })
  } catch (error) {
    console.error("Unable to load dental chart", error)
    return NextResponse.json({ error: "Unable to load dental chart" }, { status: 500 })
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error
    const body = await request.json()
    const toothNumber = Number(body.toothNumber)
    const surface = body.surface
    const condition = body.condition
    if (!toothNumbers.has(toothNumber)) {
      return NextResponse.json({ error: "Invalid tooth number" }, { status: 400 })
    }
    if (typeof surface !== "string" || !surfaces.has(surface)) {
      return NextResponse.json({ error: "Invalid tooth surface" }, { status: 400 })
    }
    if (condition !== null && (typeof condition !== "string" || !conditions.has(condition))) {
      return NextResponse.json({ error: "Invalid tooth condition" }, { status: 400 })
    }

    if (condition === null) {
      const { data, error } = await supabaseAdmin.from("dental_chart").delete().select("id")
        .eq("patient_id", context.patientId).eq("tooth_number", toothNumber).eq("surface", surface)
      if (error) throw error
      if (data?.length) await logAdminAction(`Cleared dental chart tooth ${toothNumber} ${surface}`, context.patientId)
      return NextResponse.json({ toothNumber, surface, condition: null })
    }

    const { data, error } = await supabaseAdmin.from("dental_chart").upsert({
      id: crypto.randomUUID(),
      patient_id: context.patientId,
      tooth_number: toothNumber,
      surface,
      condition,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    }, { onConflict: "patient_id,tooth_number,surface" }).select("tooth_number, surface, condition, updated_at").single()
    if (error) throw error
    await logAdminAction(`Updated dental chart tooth ${toothNumber} ${surface}`, context.patientId)
    return NextResponse.json(data)
  } catch (error) {
    console.error("Unable to save dental chart", error)
    return NextResponse.json({ error: "Unable to save dental chart" }, { status: 500 })
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error
    const { data, error } = await supabaseAdmin.from("dental_chart").delete().eq("patient_id", context.patientId).select("id")
    if (error) throw error
    if (data?.length) await logAdminAction("Reset patient dental chart", context.patientId)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error("Unable to reset dental chart", error)
    return NextResponse.json({ error: "Unable to reset dental chart" }, { status: 500 })
  }
}
