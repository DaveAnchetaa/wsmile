import { randomUUID } from "crypto"
import { NextRequest, NextResponse } from "next/server"
import { supabaseAdmin } from "@/utils/supabase/server"
import { writeAuditLog } from "../audit/write"
import { requirePatientAdmin } from "../patient/access"

const validBranches = new Set(["sm", "gateway"])

export async function GET(request: NextRequest) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const branch = request.nextUrl.searchParams.get("branch") ?? ""
    const from = request.nextUrl.searchParams.get("from") ?? ""
    const to = request.nextUrl.searchParams.get("to") ?? ""
    if (!validBranches.has(branch) || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) {
      return NextResponse.json({ success: false, error: "Choose a valid branch and calendar range." }, { status: 400 })
    }
    const [{ data: patients, error: patientsError }, { data: dentists, error: dentistsError }, { data: appointments, error: appointmentsError }] = await Promise.all([
      supabaseAdmin.from("clinic_patient").select("id, name, email").eq("branch", branch).order("name"),
      supabaseAdmin.from("user").select("id, name").eq("role", "dentist").order("name"),
      supabaseAdmin.from("clinic_appointment").select("id, clinic_patient_id, dentist_id, treatment, appointment_date, status, priority, branch")
        .eq("branch", branch).gte("appointment_date", from).lte("appointment_date", to).order("appointment_date"),
    ])
    if (patientsError) throw patientsError
    if (dentistsError) throw dentistsError
    if (appointmentsError) throw appointmentsError
    const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]))
    const dentistById = new Map((dentists ?? []).map((dentist) => [dentist.id, dentist]))
    const mapped = (appointments ?? []).flatMap((appointment) => {
      const patient = patientById.get(appointment.clinic_patient_id)
      if (!patient) return []
      return [{
        ...appointment,
        patient: { id: patient.id, name: patient.name, email: patient.email ?? "", image: null, role: "patient" },
        doctor: dentistById.get(appointment.dentist_id) ?? null,
      }]
    })
    return NextResponse.json({ success: true, patients: patients ?? [], dentists: dentists ?? [], appointments: mapped })
  } catch (error) {
    console.error("Unable to load schedule", error)
    return NextResponse.json({ success: false, error: "Unable to load schedule." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const body = await request.json().catch(() => null) as Record<string, unknown> | null
    const patientId = typeof body?.patientId === "string" ? body.patientId : ""
    const dentistId = typeof body?.dentistId === "string" ? body.dentistId : ""
    const treatment = typeof body?.treatment === "string" ? body.treatment.trim() : ""
    const branch = typeof body?.branch === "string" ? body.branch : ""
    const appointmentDate = typeof body?.appointmentDate === "string" ? new Date(body.appointmentDate) : null
    if (!patientId || !dentistId || treatment.length < 2 || treatment.length > 120 || !validBranches.has(branch)
      || !appointmentDate || Number.isNaN(appointmentDate.valueOf()) || appointmentDate <= new Date()) {
      return NextResponse.json({ success: false, error: "Enter a patient, dentist, treatment, branch, and future appointment time." }, { status: 400 })
    }
    const [{ data: patient, error: patientError }, { data: dentist, error: dentistError }] = await Promise.all([
      supabaseAdmin.from("clinic_patient").select("id, name, email").eq("id", patientId).eq("branch", branch).maybeSingle(),
      supabaseAdmin.from("user").select("id, name").eq("id", dentistId).eq("role", "dentist").maybeSingle(),
    ])
    if (patientError) throw patientError
    if (dentistError) throw dentistError
    if (!patient || !dentist) return NextResponse.json({ success: false, error: "Choose a patient and dentist from this clinic." }, { status: 400 })
    const { data, error } = await supabaseAdmin.from("clinic_appointment").insert({
      id: `appointment-${randomUUID()}`,
      clinic_patient_id: patientId,
      dentist_id: dentistId,
      treatment,
      appointment_date: appointmentDate.toISOString(),
      status: "pending",
      priority: "routine",
      branch,
      created_by: access.userId,
    }).select("id, clinic_patient_id, dentist_id, treatment, appointment_date, status, priority, branch").single()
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
    return NextResponse.json({ success: true, appointment: {
      ...data,
      patient: { id: patient.id, name: patient.name, email: patient.email ?? "", image: null, role: "patient" },
      doctor: dentist,
    } }, { status: 201 })
  } catch (error) {
    console.error("Unable to schedule appointment", error)
    return NextResponse.json({ success: false, error: "Unable to schedule appointment." }, { status: 500 })
  }
}
