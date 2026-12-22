import { randomUUID } from "crypto"
import { and, eq } from "drizzle-orm"
import { db } from "@/index"
import { dentalCondition } from "@/db/schema"
import {
  DENTAL_CHART_CONDITIONS,
  customCondition,
  DENTAL_CHART_SURFACES,
  DENTAL_CHART_TOOTH_NUMBERS,
} from "@/lib/dental/chart-options"
import { supabaseAdmin } from "@/utils/supabase/server"
import { NextResponse } from "next/server"
import { requirePatientAdmin } from "../../access"
import { writeAuditLog } from "../../../audit/write"

const conditionKeys = new Set<string>(DENTAL_CHART_CONDITIONS.map(({ key }) => key))
const surfaces = new Set<string>(DENTAL_CHART_SURFACES)

async function patientExists(id: string) {
  const { data, error } = await supabaseAdmin
    .from("clinic_patient")
    .select("id")
    .eq("id", id)
    .maybeSingle()
  if (error) throw error
  return Boolean(data)
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied

    const { id } = await params
    if (!(await patientExists(id))) {
      return NextResponse.json({ success: false, error: "Patient not found." }, { status: 404 })
    }

    const { data, error } = await supabaseAdmin
      .from("dental_chart")
      .select("id, tooth_number, surface, condition, updated_at")
      .eq("clinic_patient_id", id)
      .order("tooth_number", { ascending: true })
    if (error) throw error
    return NextResponse.json({ success: true, teeth: data ?? [] })
  } catch (error) {
    console.error("Unable to load standalone patient dental chart", error)
    return NextResponse.json(
      { success: false, error: "Unable to load dental chart." },
      { status: 500 },
    )
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied

    const { id } = await params
    if (!(await patientExists(id))) {
      return NextResponse.json({ success: false, error: "Patient not found." }, { status: 404 })
    }

    const body = await request.json() as {
      toothNumber?: unknown
      surface?: unknown
      condition?: unknown
    }
    const toothNumber = Number(body.toothNumber)
    if (!DENTAL_CHART_TOOTH_NUMBERS.has(toothNumber)) {
      return NextResponse.json({ success: false, error: "Invalid tooth number." }, { status: 400 })
    }
    if (typeof body.surface !== "string" || !surfaces.has(body.surface)) {
      return NextResponse.json({ success: false, error: "Invalid tooth surface." }, { status: 400 })
    }
    if (body.condition !== null && (typeof body.condition !== "string" || (!conditionKeys.has(body.condition) && !customCondition(body.condition)))) {
      return NextResponse.json({ success: false, error: "Invalid tooth condition." }, { status: 400 })
    }
    const custom = customCondition(body.condition)
    if (custom) {
      const [active] = await db.select().from(dentalCondition).where(and(
        eq(dentalCondition.labelKey, custom.label.toLowerCase()),
        eq(dentalCondition.key, custom.key),
        eq(dentalCondition.active, true),
      ))
      if (!active) return NextResponse.json({ success: false, error: "This condition is no longer available. Refresh the chart." }, { status: 409 })
    }

    const { data: patient } = await supabaseAdmin.from("clinic_patient").select("name, branch").eq("id", id).maybeSingle()
    if (body.condition === null) {
      const { data: deleted, error } = await supabaseAdmin
        .from("dental_chart")
        .delete()
        .eq("clinic_patient_id", id)
        .eq("tooth_number", toothNumber)
        .eq("surface", body.surface)
        .select("id")
      if (error) throw error
      if (deleted?.length) await writeAuditLog({ actorId: access.userId, action: "DELETE", resource: "dental chart entry", recordId: deleted[0].id, recordName: patient?.name ?? id, branch: patient?.branch, details: { toothNumber, surface: body.surface } })

      return NextResponse.json({
        success: true,
        tooth: { tooth_number: toothNumber, surface: body.surface, condition: null },
      })
    }

    const { data, error } = await supabaseAdmin
      .from("dental_chart")
      .upsert({
        id: randomUUID(),
        patient_id: null,
        clinic_patient_id: id,
        tooth_number: toothNumber,
        surface: body.surface,
        condition: body.condition,
        updated_by: access.userId,
        updated_at: new Date().toISOString(),
      }, { onConflict: "clinic_patient_id,tooth_number,surface" })
      .select("id, tooth_number, surface, condition, updated_at")
      .single()
    if (error) throw error
    await writeAuditLog({ actorId: access.userId, action: "PUT", resource: "dental chart entry", recordId: data.id, recordName: patient?.name ?? id, branch: patient?.branch, details: { toothNumber, surface: body.surface, condition: body.condition } })

    return NextResponse.json({ success: true, tooth: data })
  } catch (error) {
    console.error("Unable to save standalone patient dental chart", error)
    return NextResponse.json(
      { success: false, error: "Unable to save dental chart." },
      { status: 500 },
    )
  }
}
