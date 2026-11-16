import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "patient") return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  try {
    const patientId = session.user.id
    const [appointments, billing, medicalAlerts, notes, xrays, dentalChart, chartExplanation, riskAssessment] = await Promise.all([
      supabaseAdmin.from("appointment")
        .select("id, appointment_date, method, priority, status, treatment, branch, doctor_user:user!appointment_doctor_user_id_fk(id, name, image)")
        .eq("patient_id", patientId).order("appointment_date", { ascending: false }),
      supabaseAdmin.from("billing")
        .select("id, bill, status, payment_method, paid_at, created_at, appointment:appointment!billing_appointment_id_appointment_id_fk(appointment_date, treatment)")
        .eq("patient_id", patientId).order("created_at", { ascending: false }),
      supabaseAdmin.from("patient_medical_alert").select("id, label, value, severity, created_at")
        .eq("patient_id", patientId).order("created_at", { ascending: false }),
      supabaseAdmin.from("patient_note").select("id, content, created_at, updated_at")
        .eq("patient_id", patientId).order("created_at", { ascending: false }),
      supabaseAdmin.from("patient_xray").select("id, file_name, image_url, created_at")
        .eq("patient_id", patientId).order("created_at", { ascending: false }),
      supabaseAdmin.from("dental_chart").select("tooth_number, surface, condition, updated_at")
        .eq("patient_id", patientId),
      supabaseAdmin.from("patient_chart_explanation").select("content")
        .eq("patient_id", patientId).maybeSingle(),
      supabaseAdmin.from("patient_risk_assessment").select("id, cambra_risk, pembra_risk, overall_risk, recommendations, created_at")
        .eq("patient_id", patientId).eq("published", true).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ])

    for (const result of [appointments, billing, medicalAlerts, notes, xrays, dentalChart, chartExplanation, riskAssessment]) {
      if (result.error) throw result.error
    }

    return NextResponse.json({
      patient: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image,
        birthdate: session.user.birthdate,
      },
      appointments: (appointments.data ?? []).map((appointment) => ({
        id: appointment.id,
        appointmentDate: appointment.appointment_date,
        method: appointment.method,
        priority: appointment.priority,
        status: appointment.status,
        treatment: appointment.treatment,
        branch: appointment.branch,
        dentist: Array.isArray(appointment.doctor_user) ? appointment.doctor_user[0] ?? null : appointment.doctor_user,
      })),
      billing: billing.data ?? [],
      medicalAlerts: medicalAlerts.data ?? [],
      notes: notes.data ?? [],
      xrays: xrays.data ?? [],
      teeth: dentalChart.data ?? [],
      chartExplanation: chartExplanation.data?.content ?? null,
      riskAssessment: riskAssessment.data ? {
        ...riskAssessment.data,
        recommendations: ((riskAssessment.data.recommendations ?? []) as ({ text: string; dueDate: string | null; status: "open" | "completed"; completedAt: string | null } | string)[]).map((item) => typeof item === "string" ? { text: item, dueDate: null, status: "open" as const, completedAt: null } : item),
      } : null,
    })
  } catch (error) {
    console.error("Unable to load patient profile", error)
    return NextResponse.json({ error: "Unable to load your care profile" }, { status: 500 })
  }
}
