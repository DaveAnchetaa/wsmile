import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "patient") return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  try {
    const [appointmentResult, medicalAlertResult] = await Promise.all([
      supabaseAdmin.from("appointment")
        .select("id, appointment_date, branch, method, status, treatment, doctor_user:user!appointment_doctor_user_id_fk(id, name, image)")
        .eq("patient_id", session.user.id).order("appointment_date", { ascending: true }),
      supabaseAdmin.from("patient_medical_alert")
        .select("id").eq("patient_id", session.user.id).limit(1).maybeSingle(),
    ])
    if (appointmentResult.error) throw appointmentResult.error
    if (medicalAlertResult.error) throw medicalAlertResult.error
    const appointments = (appointmentResult.data ?? []).map((row) => ({
      id: row.id, appointmentDate: row.appointment_date, branch: row.branch, method: row.method,
      status: row.status, treatment: row.treatment,
      dentist: Array.isArray(row.doctor_user) ? row.doctor_user[0] ?? null : row.doctor_user,
    }))
    const now = new Date()
    const upcoming = appointments.filter((item) => item.appointmentDate && new Date(item.appointmentDate) >= now && !["cancelled", "no_show", "completed"].includes(item.status))
    const completed = appointments.filter((item) => item.status === "completed").length
    return NextResponse.json({
      summary: { total: appointments.length, upcoming: upcoming.length, completed },
      nextAppointment: upcoming[0] ?? null,
      appointments: appointments.slice().reverse().slice(0, 6),
      hasMedicalAlerts: Boolean(medicalAlertResult.data),
    })
  } catch (error) {
    console.error("Unable to load patient dashboard", error)
    return NextResponse.json({ error: "Unable to load dashboard data" }, { status: 500 })
  }
}
