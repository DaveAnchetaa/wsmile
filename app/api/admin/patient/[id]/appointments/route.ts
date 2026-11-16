import { randomUUID } from "crypto"
import { ADMIN_BRANCHES } from "@/app/lib/admin-branch"
import { getAppointmentFee } from "@/app/lib/appointment-pricing"
import { isDailyAppointmentLimitError, DAILY_APPOINTMENT_LIMIT } from "@/app/lib/appointment-capacity"
import { isWithinClinicAppointmentHours } from "@/app/lib/appointment-hours"
import { logAdminAction } from "@/app/api/admin/audit-log"
import { supabaseAdmin } from "@/utils/supabase/server"
import { NextResponse } from "next/server"
import { requirePatientAdmin } from "../../access"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied

    const { id } = await params
    const { data: patient, error: patientError } = await supabaseAdmin
      .from("clinic_patient")
      .select("id")
      .eq("id", id)
      .maybeSingle()
    if (patientError) throw patientError
    if (!patient) {
      return NextResponse.json({ success: false, error: "Patient not found." }, { status: 404 })
    }

    const { data, error } = await supabaseAdmin
      .from("appointment")
      .select("id, appointment_date, treatment, method, status, priority, branch, doctor_user:user!appointment_doctor_user_id_fk(id, name)")
      .eq("clinic_patient_id", id)
      .order("appointment_date", { ascending: true })
    if (error) throw error

    const appointments = (data ?? []).map(({ doctor_user, ...appointment }) => ({
      ...appointment,
      dentist: Array.isArray(doctor_user) ? doctor_user[0] ?? null : doctor_user,
    }))
    return NextResponse.json({ success: true, data: appointments })
  } catch (error) {
    console.error("Unable to load standalone patient appointments", error)
    return NextResponse.json(
      { success: false, error: "Unable to load patient schedule." },
      { status: 500 },
    )
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied

    const { id } = await params
    const body = await request.json() as Record<string, unknown>
    const doctor = typeof body.doctor === "string" ? body.doctor.trim() : ""
    const branch = typeof body.branch === "string" ? body.branch.trim() : ""
    const treatment = typeof body.treatment === "string" ? body.treatment.trim() : ""
    const method = typeof body.method === "string" ? body.method.trim().toLowerCase() : ""
    const appointmentDate = typeof body.appointment_date === "string" ? body.appointment_date : ""
    const priority = typeof body.priority === "string" ? body.priority.trim().toLowerCase() : "routine"

    if (!doctor || !branch || !treatment || !appointmentDate) {
      return NextResponse.json(
        { success: false, error: "Dentist, branch, treatment, and appointment date are required." },
        { status: 400 },
      )
    }
    if (!ADMIN_BRANCHES.some((option) => option.value === branch)) {
      return NextResponse.json({ success: false, error: "Choose a valid clinic branch." }, { status: 400 })
    }
    if (!["in-person", "online"].includes(method)) {
      return NextResponse.json({ success: false, error: "Choose a valid appointment method." }, { status: 400 })
    }
    if (!["urgent", "critical", "moderate", "routine"].includes(priority)) {
      return NextResponse.json({ success: false, error: "Choose a valid appointment priority." }, { status: 400 })
    }
    if (treatment.length > 120 || Number.isNaN(new Date(appointmentDate).valueOf())) {
      return NextResponse.json({ success: false, error: "Enter valid appointment details." }, { status: 400 })
    }
    if (!isWithinClinicAppointmentHours(appointmentDate)) {
      return NextResponse.json(
        { success: false, error: "Appointments must be scheduled between 7:00 AM and 7:00 PM." },
        { status: 400 },
      )
    }

    const [{ data: patient, error: patientError }, { data: dentist, error: dentistError }] = await Promise.all([
      supabaseAdmin.from("clinic_patient").select("id").eq("id", id).maybeSingle(),
      supabaseAdmin.from("user").select("id").eq("id", doctor).eq("role", "dentist").maybeSingle(),
    ])
    if (patientError) throw patientError
    if (dentistError) throw dentistError
    if (!patient) return NextResponse.json({ success: false, error: "Patient not found." }, { status: 404 })
    if (!dentist) return NextResponse.json({ success: false, error: "Dentist not found." }, { status: 404 })

    const { data: appointment, error: appointmentError } = await supabaseAdmin
      .from("appointment")
      .insert({
        id: `apt-${randomUUID().split("-")[0]}`,
        patient_id: null,
        clinic_patient_id: id,
        appointment_date: appointmentDate,
        branch,
        doctor,
        treatment,
        method,
        status: "pending",
        priority,
      })
      .select("id, appointment_date, treatment, method, status, priority, branch, doctor")
      .single()

    if (appointmentError) {
      if (isDailyAppointmentLimitError(appointmentError)) {
        return NextResponse.json(
          { success: false, error: `This date is fully booked. The clinic accepts up to ${DAILY_APPOINTMENT_LIMIT} appointments per day.` },
          { status: 409 },
        )
      }
      throw appointmentError
    }

    const fee = getAppointmentFee(treatment)
    const { error: billingError } = await supabaseAdmin
      .from("billing")
      .insert({
        id: `ws-${randomUUID().split("-")[0]}`,
        patient_id: null,
        clinic_patient_id: id,
        appointment_id: appointment.id,
        bill: fee === null ? null : String(fee),
        status: "pending",
        payment_method: "unpaid",
      })
    if (billingError) {
      const { error: rollbackError } = await supabaseAdmin
        .from("appointment")
        .delete()
        .eq("id", appointment.id)
      if (rollbackError) console.error("Unable to roll back appointment after billing error", rollbackError)
      throw billingError
    }

    await logAdminAction(`Added appointment for standalone patient (${id})`)
    return NextResponse.json({ success: true, data: appointment }, { status: 201 })
  } catch (error) {
    console.error("Unable to schedule standalone patient appointment", error)
    const detail = typeof error === "object" && error !== null && "message" in error
      ? String(error.message)
      : "Unexpected error."
    return NextResponse.json(
      { success: false, error: `Unable to schedule appointment: ${detail}` },
      { status: 500 },
    )
  }
}
