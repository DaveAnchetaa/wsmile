import { randomUUID } from "crypto"
import { NextResponse } from "next/server"
import { supabaseAdmin } from "@/utils/supabase/server"
import { requirePatientAdmin } from "../patient/access"
import { writeAuditLog } from "../audit/write"

export async function GET() {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const [{ data: invoices, error: invoiceError }, { data: appointments, error: appointmentError }] = await Promise.all([
      supabaseAdmin.from("clinic_billing").select("id, appointment_id, bill, status, payment_method, created_at, updated_at").order("created_at", { ascending: false }).limit(1000),
      supabaseAdmin.from("clinic_appointment").select("id, clinic_patient_id, treatment, appointment_date, branch").order("appointment_date", { ascending: false }).limit(1000),
    ])
    if (invoiceError) throw invoiceError
    if (appointmentError) throw appointmentError
    const patientIds = [...new Set([...(appointments ?? []).map((item) => item.clinic_patient_id)])]
    const { data: patients, error: patientError } = patientIds.length
      ? await supabaseAdmin.from("clinic_patient").select("id, name, email, photo_path").in("id", patientIds)
      : { data: [], error: null }
    if (patientError) throw patientError
    const appointmentById = new Map((appointments ?? []).map((item) => [item.id, item]))
    const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]))
    const billedAppointmentIds = new Set((invoices ?? []).map((invoice) => invoice.appointment_id))

    const data = []
    for (const invoice of invoices ?? []) {
      const appointment = appointmentById.get(invoice.appointment_id)
      const patient = appointment ? patientById.get(appointment.clinic_patient_id) : undefined
      if (!appointment || !patient) continue
      let image: string | null = null
      if (patient.photo_path) {
        const { data: photo, error: photoError } = await supabaseAdmin.storage.from("patient-photos").createSignedUrl(patient.photo_path, 60 * 60)
        if (photoError) console.error("Unable to sign billing patient photo", photoError)
        else image = photo.signedUrl
      }
      data.push({
        id: invoice.id,
        appointment_id: invoice.appointment_id,
        clinic_patient_id: appointment.clinic_patient_id,
        bill: invoice.bill === null ? null : Number(invoice.bill),
        status: invoice.status,
        payment_method: invoice.payment_method,
        created_at: invoice.created_at,
        updated_at: invoice.updated_at,
        patient: { name: patient.name, email: patient.email, image },
        appointment: { treatment: appointment.treatment, appointment_date: appointment.appointment_date },
      })
    }

    const unbilledAppointments = (appointments ?? []).filter((appointment) => !billedAppointmentIds.has(appointment.id)).map((appointment) => {
      const patient = patientById.get(appointment.clinic_patient_id)
      return patient ? {
        id: appointment.id,
        treatment: appointment.treatment,
        appointment_date: appointment.appointment_date,
        branch: appointment.branch,
        patient: { id: patient.id, name: patient.name },
      } : null
    }).filter(Boolean)
    return NextResponse.json({ success: true, data, unbilledAppointments })
  } catch (error) {
    console.error("Unable to load billing records", error)
    return NextResponse.json({ success: false, error: "Unable to load billing records." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const body = await request.json().catch(() => null) as { appointmentId?: unknown; bill?: unknown } | null
    const appointmentId = typeof body?.appointmentId === "string" ? body.appointmentId : ""
    const bill = body?.bill === null || body?.bill === "" ? null : Number(body?.bill)
    if (!appointmentId || (bill !== null && (!Number.isFinite(bill) || bill < 0 || bill > 9999999999.99))) {
      return NextResponse.json({ success: false, error: "Choose an appointment and enter a valid amount." }, { status: 400 })
    }
    const { data: appointment, error: appointmentError } = await supabaseAdmin.from("clinic_appointment")
      .select("id, clinic_patient_id, treatment, appointment_date").eq("id", appointmentId).maybeSingle()
    if (appointmentError) throw appointmentError
    if (!appointment) return NextResponse.json({ success: false, error: "Appointment not found." }, { status: 404 })
    const { data, error } = await supabaseAdmin.from("clinic_billing").insert({
      id: `invoice-${randomUUID()}`,
      appointment_id: appointmentId,
      bill,
      status: "pending",
      payment_method: "unpaid",
    }).select("id, appointment_id, bill, status, payment_method, created_at, updated_at").single()
    if (error) {
      if (error.code === "23505") return NextResponse.json({ success: false, error: "An invoice already exists for this appointment." }, { status: 409 })
      throw error
    }
    const { data: patient, error: patientError } = await supabaseAdmin.from("clinic_patient").select("name, email, photo_path").eq("id", appointment.clinic_patient_id).single()
    if (patientError) throw patientError
    await writeAuditLog({ actorId: access.userId, action: "POST", resource: "invoice", recordId: data.id, recordName: patient.name, details: { appointmentId, bill } })
    let image: string | null = null
    if (patient.photo_path) {
      const { data: signed, error: photoError } = await supabaseAdmin.storage.from("patient-photos").createSignedUrl(patient.photo_path, 60 * 60)
      if (photoError) console.error("Unable to sign billing patient photo", photoError)
      else image = signed.signedUrl
    }
    return NextResponse.json({ success: true, data: {
      ...data,
      bill: data.bill === null ? null : Number(data.bill),
      clinic_patient_id: appointment.clinic_patient_id,
      patient: { name: patient.name, email: patient.email, image },
      appointment: { treatment: appointment.treatment, appointment_date: appointment.appointment_date },
    } }, { status: 201 })
  } catch (error) {
    console.error("Unable to create invoice", error)
    return NextResponse.json({ success: false, error: "Unable to create invoice." }, { status: 500 })
  }
}
