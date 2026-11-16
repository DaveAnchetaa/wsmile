import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { getAdminIds } from "@/app/api/admin/chat/access"

type Patient = { id: string; name: string; email: string; image: string | null }
type AppointmentRow = {
  appointment_date: string | null
  patient_id: string
  status: string
  patient: Patient | Patient[] | null
}

function getPatient(patient: AppointmentRow["patient"]) {
  return Array.isArray(patient) ? patient[0] ?? null : patient
}

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "dentist" && session.user.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  try {
    let appointmentQuery = supabaseAdmin
      .from("appointment")
      .select("appointment_date, patient_id, status, patient:user!appointment_patient_id_user_id_fk(id, name, email, image)")
    if (session.user.role === "dentist") appointmentQuery = appointmentQuery.eq("doctor", session.user.id)
    const { data, error } = await appointmentQuery.order("appointment_date", { ascending: false })
    if (error) throw error

    const patientsById = new Map<string, Patient & { latestAppointment: string | null; status: string }>()
    for (const appointment of (data ?? []) as unknown as AppointmentRow[]) {
      const patient = getPatient(appointment.patient)
      if (!patient || patientsById.has(appointment.patient_id)) continue
      patientsById.set(appointment.patient_id, {
        ...patient,
        latestAppointment: appointment.appointment_date,
        status: appointment.status,
      })
    }

    const patients = [...patientsById.values()]
    if (patients.length === 0) return NextResponse.json({ patients: [] })

    const adminIds = session.user.role === "admin" ? await getAdminIds() : []
    let conversationQuery = supabaseAdmin
      .from("chat_conversation")
      .select("id, patient_id, last_message, last_message_at, last_sender_id")
      .in("patient_id", patients.map((patient) => patient.id))
    if (session.user.role === "admin") {
      if (!adminIds.length) return NextResponse.json({ patients: [] })
      conversationQuery = conversationQuery.in("doctor_id", adminIds).order("created_at", { ascending: true })
    } else {
      conversationQuery = conversationQuery.eq("doctor_id", session.user.id)
    }
    const { data: conversations, error: conversationError } = await conversationQuery
    if (conversationError) throw conversationError

    const conversationByPatient = new Map<string, NonNullable<typeof conversations>[number]>()
    for (const conversation of conversations ?? []) {
      if (!conversationByPatient.has(conversation.patient_id)) conversationByPatient.set(conversation.patient_id, conversation)
    }
    const adminNames = new Map<string, string>()
    if (adminIds.length) {
      const { data: admins, error: adminsError } = await supabaseAdmin.from("user")
        .select("id, name")
        .in("id", adminIds)
      if (adminsError) throw adminsError
      for (const admin of admins ?? []) adminNames.set(admin.id, admin.name)
    }
    return NextResponse.json({
      patients: patients.map((patient) => {
        const conversation = conversationByPatient.get(patient.id)
        return {
          ...patient,
          conversationId: conversation?.id ?? null,
          lastMessage: conversation?.last_message ?? "Start a conversation",
          lastMessageAt: conversation?.last_message_at ?? patient.latestAppointment,
          lastMessageFromDoctor: session.user.role === "admin"
            ? Boolean(conversation?.last_sender_id && adminIds.includes(conversation.last_sender_id))
            : conversation?.last_sender_id === session.user.id,
          lastMessageSenderName: conversation?.last_sender_id
            ? adminNames.get(conversation.last_sender_id) ?? null
            : null,
        }
      }),
    })
  } catch (error) {
    console.error("Unable to load dentist chats", error)
    return NextResponse.json({ error: "Unable to load chats. Apply the patient chat database migration if it has not been run." }, { status: 500 })
  }
}
