import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"

type Patient = {
  birthdate: string | null
  email: string
  id: string
  image: string | null
  name: string
}

type FormAcceptance = {
  id: string
  document_key: string
  document_version: string
  procedure_name: string
  signed_name: string
  accepted_at: string
}

function getPatient(patient: Patient | Patient[] | null) {
  return Array.isArray(patient) ? patient[0] ?? null : patient
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  try {
    // The doctor filter is intentional: a dentist may only open a profile for a
    // patient with whom they have an appointment.
    const { data, error } = await supabaseAdmin
      .from("appointment")
      .select(
        "id, appointment_date, method, priority, status, treatment, patient:user!appointment_patient_id_user_id_fk(id, birthdate, email, image, name)",
      )
      .eq("doctor", session.user.id)
      .eq("patient_id", id)
      .order("appointment_date", { ascending: false })

    if (error) throw error

    const appointments = data ?? []
    const patient = getPatient(appointments[0]?.patient as Patient | Patient[] | null)

    if (!patient) {
      return NextResponse.json({ error: "Patient not found" }, { status: 404 })
    }

    const [billingResult, alertsResult, notesResult, xraysResult, explanationResult, formAcceptancesResult] = await Promise.all([
      supabaseAdmin
        .from("billing")
        .select("id, bill, status, payment_method, paid_at, created_at, appointment:appointment!billing_appointment_id_appointment_id_fk(appointment_date, treatment)")
        .eq("patient_id", id)
        .order("created_at", { ascending: false }),
      supabaseAdmin.from("patient_medical_alert").select().eq("patient_id", id).order("created_at", { ascending: false }),
      supabaseAdmin.from("patient_note").select().eq("patient_id", id).order("created_at", { ascending: false }),
      supabaseAdmin.from("patient_xray").select().eq("patient_id", id).order("created_at", { ascending: false }),
      supabaseAdmin.from("patient_chart_explanation").select("content").eq("patient_id", id).maybeSingle(),
      supabaseAdmin.from("patient_form_acceptance")
        .select("id, document_key, document_version, procedure_name, signed_name, accepted_at")
        .eq("patient_id", id)
        .order("accepted_at", { ascending: false }),
    ])

    if (billingResult.error) throw billingResult.error
    if (alertsResult.error) throw alertsResult.error
    if (notesResult.error) throw notesResult.error
    if (xraysResult.error) throw xraysResult.error
    if (explanationResult.error) throw explanationResult.error
    if (formAcceptancesResult.error) throw formAcceptancesResult.error

    return NextResponse.json({
      patient: {
        ...patient,
        status: appointments[0]?.status ?? "unknown",
      },
      appointments: appointments.map((appointment) => ({
        appointmentDate: appointment.appointment_date,
        id: appointment.id,
        method: appointment.method,
        priority: appointment.priority,
        status: appointment.status,
        treatment: appointment.treatment,
      })),
      billing: billingResult.data ?? [],
      medicalAlerts: alertsResult.data ?? [],
      notes: notesResult.data ?? [],
      xrays: xraysResult.data ?? [],
      chartExplanation: explanationResult.data?.content ?? null,
      formAcceptances: (formAcceptancesResult.data ?? []) as FormAcceptance[],
    })
  } catch (error) {
    console.error("Unable to load patient profile", error)
    return NextResponse.json({ error: "Unable to load patient profile" }, { status: 500 })
  }
}
