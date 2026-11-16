import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"

type Appointment = {
  appointment_date: string | null
  created_at: string
  patient_id: string
  status: string
  treatment: string | null
  patient: { id: string; image: string | null; name: string } | Array<{ id: string; image: string | null; name: string }> | null
}

function getPatient(patient: Appointment["patient"]) {
  return Array.isArray(patient) ? patient[0] ?? null : patient
}

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })

  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const { data: appointments, error: appointmentsError } = await supabaseAdmin
      .from("appointment")
      .select(`appointment_date, created_at, patient_id, status, treatment, patient:user!appointment_patient_id_user_id_fk(id, image, name)`)
      .eq("doctor", session.user.id)
      .order("appointment_date", { ascending: false })

    if (appointmentsError) throw appointmentsError

    const doctorAppointments = (appointments ?? []) as unknown as Appointment[]
    const patientIds = [...new Set(doctorAppointments.map((appointment) => appointment.patient_id))]
    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    const activeAppointments = doctorAppointments.filter((appointment) => !["cancelled", "no_show"].includes(appointment.status))
    const patientsById = new Map<string, { id: string; image: string | null; lastVisit: string | null; name: string; status: string }>()
    for (const appointment of doctorAppointments) {
      const patient = getPatient(appointment.patient)
      if (!patient || patientsById.has(appointment.patient_id)) continue

      patientsById.set(appointment.patient_id, {
        id: appointment.patient_id,
        image: patient.image,
        lastVisit: appointment.appointment_date,
        name: patient.name,
        status: appointment.status,
      })
    }
    const patients = [...patientsById.values()]

    const weekStart = new Date(startOfToday)
    weekStart.setDate(weekStart.getDate() - 6)
    const trend = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(weekStart)
      day.setDate(weekStart.getDate() + index)
      const nextDay = new Date(day)
      nextDay.setDate(day.getDate() + 1)

      return {
        date: day.toISOString(),
        patients: activeAppointments.filter((appointment) => {
          if (!appointment.appointment_date) return false
          const appointmentDate = new Date(appointment.appointment_date)
          return appointmentDate >= day && appointmentDate < nextDay
        }).length,
      }
    })

    const { data: auditLogs, error: auditError } = patientIds.length
      ? await supabaseAdmin
        .from("audit")
        .select("action, created_at, patient:user!audit_patient_id_user_id_fk(name)")
        .in("patient_id", patientIds)
        .order("created_at", { ascending: false })
        .limit(6)
      : { data: [], error: null }

    if (auditError) throw auditError

    return NextResponse.json({
      summary: {
        activePatients: patients.length,
        completedAppointments: activeAppointments.filter((appointment) => appointment.status === "completed").length,
        pendingPatients: new Set(
          activeAppointments
            .filter((appointment) => ["pending", "confirmed", "in_progress"].includes(appointment.status))
            .map((appointment) => appointment.patient_id)
        ).size,
        todayVisits: activeAppointments.filter((appointment) => {
          if (!appointment.appointment_date) return false
          const appointmentDate = new Date(appointment.appointment_date)
          return appointmentDate >= startOfToday && appointmentDate < endOfToday
        }).length,
      },
      patients,
      recentActivity: (auditLogs ?? []).map((log) => ({
        action: log.action,
        created_at: log.created_at,
        patient: Array.isArray(log.patient) ? log.patient[0] ?? null : log.patient ?? null,
      })),
      trend,
    })
  } catch (error) {
    console.error("Unable to load doctor dashboard", error)
    return NextResponse.json({ error: "Unable to load dashboard data" }, { status: 500 })
  }
}
