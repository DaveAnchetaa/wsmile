import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { AppointmentConfirmationEmail } from "@/components/resend/appointment-confirmation"
import { Resend } from "resend"

const appointmentStatuses = ["pending", "confirmed", "in_progress", "completed", "cancelled", "rescheduled", "no_show"] as const

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; appointmentId: string }> },
) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "dentist") return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const { id: patientId, appointmentId } = await params
  const body = await request.json().catch(() => null) as { status?: unknown } | null
  const status = typeof body?.status === "string" ? body.status.trim().toLowerCase() : ""
  if (!appointmentStatuses.includes(status as (typeof appointmentStatuses)[number])) {
    return NextResponse.json({ error: "Choose a valid appointment status." }, { status: 400 })
  }

  try {
    const { data: previous, error: previousError } = await supabaseAdmin.from("appointment")
      .select("status, patient_id")
      .eq("id", appointmentId)
      .eq("patient_id", patientId)
      .eq("doctor", session.user.id)
      .maybeSingle()
    if (previousError) throw previousError
    if (!previous) return NextResponse.json({ error: "Appointment not found for this patient." }, { status: 404 })

    const { data: appointment, error } = await supabaseAdmin.from("appointment")
      .update({ status })
      .eq("id", appointmentId)
      .eq("patient_id", patientId)
      .eq("doctor", session.user.id)
      .select("id, status, patient_id, appointment_date, branch, treatment")
      .maybeSingle()
    if (error) throw error
    if (!appointment) return NextResponse.json({ error: "Appointment not found for this patient." }, { status: 404 })

    let confirmationEmailSent: boolean | undefined
    if (status === "confirmed" && previous.status !== "confirmed") {
      const apiKey = process.env.RESEND_API_KEY
      if (!apiKey) {
        confirmationEmailSent = false
        console.error("Appointment confirmed, but RESEND_API_KEY is not configured")
      } else {
        try {
          const { data: patient, error: patientError } = await supabaseAdmin.from("user")
            .select("name, email")
            .eq("id", appointment.patient_id)
            .maybeSingle()
          if (patientError) throw patientError
          if (!patient?.email) throw new Error("Patient email address not found")

          const when = new Intl.DateTimeFormat("en-PH", {
            dateStyle: "full", timeStyle: "short", timeZone: "Asia/Manila",
          }).format(new Date(appointment.appointment_date))
          const result = await new Resend(apiKey).emails.send({
            from: "White Smile <noreply@whitesmile2000.com>",
            to: patient.email,
            subject: "Your White Smile appointment is confirmed",
            react: AppointmentConfirmationEmail({
              patientName: patient.name || "there",
              appointmentDate: when,
              branch: appointment.branch,
              treatment: appointment.treatment || "Dental appointment",
            }),
          })
          if (result.error) throw result.error
          confirmationEmailSent = true
        } catch (emailError) {
          confirmationEmailSent = false
          console.error("Appointment confirmation email failed", emailError)
        }
      }
    }

    return NextResponse.json({ appointment, ...(confirmationEmailSent !== undefined ? { confirmationEmailSent } : {}) })
  } catch (error) {
    console.error("Unable to update patient treatment status", error)
    return NextResponse.json({ error: "Unable to update treatment status." }, { status: 500 })
  }
}
