import { randomUUID } from "crypto"
import { NextResponse } from "next/server"
import { supabaseAdmin } from "@/utils/supabase/server"
import { requirePatientAdmin } from "../../access"
import { writeAuditLog } from "../../../audit/write"

const branches = new Set(["sm", "gateway"])
const appointmentStatuses = new Set(["pending", "confirmed", "in_progress", "completed", "cancelled", "rescheduled", "no_show"])

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id } = await params
    const [{ data: patient, error: patientError }, { data: appointments, error }, { data: dentists, error: dentistError }] = await Promise.all([
      supabaseAdmin.from("clinic_patient").select("id, name, branch").eq("id", id).maybeSingle(),
      supabaseAdmin.from("clinic_appointment").select("id, dentist_id, appointment_date, treatment, status, priority, branch").eq("clinic_patient_id", id).order("appointment_date", { ascending: false }),
      supabaseAdmin.from("user").select("id, name").eq("role", "dentist").order("name"),
    ])
    if (patientError) throw patientError
    if (!patient) return NextResponse.json({ success: false, error: "Patient not found." }, { status: 404 })
    if (error) throw error
    if (dentistError) throw dentistError
    return NextResponse.json({ success: true, patient, dentists: dentists ?? [], appointments: (appointments ?? []).map((item) => ({
      ...item,
      dentist: (dentists ?? []).find((dentist) => dentist.id === item.dentist_id) ?? null,
    })) })
  } catch (error) {
    console.error("Unable to load patient appointments", error)
    return NextResponse.json({ success: false, error: "Unable to load patient appointments." }, { status: 500 })
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id } = await params
    const body = await request.json().catch(() => null) as Record<string, unknown> | null
    const appointmentDate = typeof body?.appointmentDate === "string" ? new Date(body.appointmentDate) : null
    const dentistId = typeof body?.dentistId === "string" ? body.dentistId : ""
    const treatment = typeof body?.treatment === "string" ? body.treatment.trim() : ""
    const branch = typeof body?.branch === "string" ? body.branch : ""
    if (!appointmentDate || Number.isNaN(appointmentDate.valueOf()) || appointmentDate <= new Date()) {
      return NextResponse.json({ success: false, error: "Choose a future appointment date and time." }, { status: 400 })
    }
    if (treatment.length < 2 || treatment.length > 120 || !branches.has(branch) || !dentistId) {
      return NextResponse.json({ success: false, error: "Choose a valid dentist, treatment, and branch." }, { status: 400 })
    }
    const [{ data: patient, error: patientError }, { data: dentist, error: dentistError }] = await Promise.all([
      supabaseAdmin.from("clinic_patient").select("id, name, branch").eq("id", id).maybeSingle(),
      supabaseAdmin.from("user").select("id, name").eq("id", dentistId).eq("role", "dentist").maybeSingle(),
    ])
    if (patientError) throw patientError
    if (!patient) return NextResponse.json({ success: false, error: "Patient not found." }, { status: 404 })
    if (dentistError) throw dentistError
    if (!dentist) return NextResponse.json({ success: false, error: "Choose an active dentist." }, { status: 400 })

    const { data, error } = await supabaseAdmin.from("clinic_appointment").insert({
      id: `appointment-${randomUUID()}`,
      clinic_patient_id: id,
      dentist_id: dentist.id,
      appointment_date: appointmentDate.toISOString(),
      treatment,
      status: "pending",
      priority: "routine",
      branch,
      created_by: access.userId,
    }).select("id, dentist_id, appointment_date, treatment, status, priority, branch").single()
    if (error) throw error
    const { data: invoice, error: invoiceError } = await supabaseAdmin.from("clinic_billing").insert({
      id: `invoice-${randomUUID()}`,
      appointment_id: data.id,
      bill: null,
      status: "pending",
      payment_method: "unpaid",
    }).select("id").single()
    if (invoiceError) {
      const { error: rollbackError } = await supabaseAdmin.from("clinic_appointment").delete().eq("id", data.id)
      if (rollbackError) console.error("Unable to roll back appointment after invoice creation failed", rollbackError)
      throw invoiceError
    }
    await writeAuditLog({ actorId: access.userId, action: "POST", resource: "appointment", recordId: data.id, recordName: patient.name, branch, details: { treatment, appointmentDate: data.appointment_date, dentist: dentist.name } })
    await writeAuditLog({ actorId: access.userId, action: "POST", resource: "invoice", recordId: invoice.id, recordName: patient.name, branch, details: { appointmentId: data.id, generatedWithAppointment: true } })
    return NextResponse.json({ success: true, appointment: { ...data, dentist } }, { status: 201 })
  } catch (error) {
    console.error("Unable to create patient appointment", error)
    return NextResponse.json({ success: false, error: "Unable to schedule appointment." }, { status: 500 })
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id } = await params
    const body = await request.json().catch(() => null) as { appointmentId?: unknown; status?: unknown } | null
    const appointmentId = typeof body?.appointmentId === "string" ? body.appointmentId : ""
    const status = typeof body?.status === "string" ? body.status : ""
    if (!appointmentId || !appointmentStatuses.has(status)) {
      return NextResponse.json({ success: false, error: "Choose a valid appointment status." }, { status: 400 })
    }
    const { data, error } = await supabaseAdmin.from("clinic_appointment")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", appointmentId)
      .eq("clinic_patient_id", id)
      .select("id, dentist_id, appointment_date, treatment, status, priority, branch")
      .maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({ success: false, error: "Appointment not found." }, { status: 404 })
    await writeAuditLog({ actorId: access.userId, action: "PATCH", resource: "appointment", recordId: data.id, recordName: id, branch: data.branch, details: { status } })
    const { data: dentist, error: dentistError } = await supabaseAdmin.from("user")
      .select("id, name").eq("id", data.dentist_id).maybeSingle()
    if (dentistError) throw dentistError
    return NextResponse.json({ success: true, appointment: { ...data, dentist: dentist ?? null } })
  } catch (error) {
    console.error("Unable to update patient appointment status", error)
    return NextResponse.json({ success: false, error: "Unable to update appointment status." }, { status: 500 })
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const { id } = await params
    const body = await request.json().catch(() => null) as { appointmentId?: unknown } | null
    const appointmentId = typeof body?.appointmentId === "string" ? body.appointmentId : ""
    if (!appointmentId) {
      return NextResponse.json({ success: false, error: "Choose an appointment to delete." }, { status: 400 })
    }
    const { data, error } = await supabaseAdmin.from("clinic_appointment")
      .delete()
      .eq("id", appointmentId)
      .eq("clinic_patient_id", id)
      .select("id, treatment, branch")
      .maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({ success: false, error: "Appointment not found." }, { status: 404 })
    await writeAuditLog({ actorId: access.userId, action: "DELETE", resource: "appointment", recordId: data.id, recordName: id, branch: data.branch, details: { treatment: data.treatment } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Unable to delete patient appointment", error)
    return NextResponse.json({ success: false, error: "Unable to delete appointment." }, { status: 500 })
  }
}
