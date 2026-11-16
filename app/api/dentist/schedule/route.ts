import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextRequest, NextResponse } from "next/server"

type Patient = { id: string; image?: string | null; name: string }

function getPatient(patient: Patient | Patient[] | null | undefined) {
  return Array.isArray(patient) ? patient[0] ?? null : patient
}

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const start = request.nextUrl.searchParams.get("start")
  const end = request.nextUrl.searchParams.get("end")
  const startDate = start ? new Date(start) : null
  const endDate = end ? new Date(end) : null

  if (!startDate || !endDate || Number.isNaN(startDate.valueOf()) || Number.isNaN(endDate.valueOf()) || startDate >= endDate) {
    return NextResponse.json({ error: "A valid schedule date range is required" }, { status: 400 })
  }

  try {
    const { data, error } = await supabaseAdmin
      .from("appointment")
      .select("id, appointment_date, method, status, treatment, patient_user:user!appointment_patient_id_user_id_fk(id, image, name), clinic_patient:clinic_patient!appointment_clinic_patient_id_clinic_patient_id_fk(id, name)")
      .eq("doctor", session.user.id)
      .gte("appointment_date", startDate.toISOString())
      .lt("appointment_date", endDate.toISOString())
      .order("appointment_date", { ascending: true })

    if (error) throw error

    const appointments = (data ?? []).flatMap((appointment) => {
      const patient = getPatient(appointment.clinic_patient as Patient | Patient[] | null)
        ?? getPatient(appointment.patient_user as Patient | Patient[] | null)
      if (!appointment.appointment_date) return []
      if (!patient) throw new Error(`Appointment ${appointment.id} is missing patient information.`)

      return [{
        appointmentDate: appointment.appointment_date,
        id: appointment.id,
        method: appointment.method,
        patient: { id: patient.id, name: patient.name, image: patient.image ?? null },
        status: appointment.status,
        treatment: appointment.treatment,
      }]
    })

    return NextResponse.json({ appointments })
  } catch (error) {
    console.error("Unable to load doctor schedule", error)
    return NextResponse.json({ error: "Unable to load schedule" }, { status: 500 })
  }
}
