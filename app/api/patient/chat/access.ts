import { supabaseAdmin } from "@/utils/supabase/server"

export async function patientCanAccessDentist(patientId: string, dentistId: string) {
  const { data: participant, error: participantError } = await supabaseAdmin.from("user")
    .select("role")
    .eq("id", dentistId)
    .maybeSingle()
  if (participantError) throw participantError
  if (participant?.role !== "admin" && participant?.role !== "dentist") return false

  // The patient chat list always offers the clinic admin chat.
  if (participant.role === "admin") return true

  const { data: appointment, error: appointmentError } = await supabaseAdmin.from("appointment")
    .select("id")
    .eq("patient_id", patientId)
    .eq("doctor", dentistId)
    .limit(1)
    .maybeSingle()
  if (appointmentError) throw appointmentError
  if (appointment) return true

  // Keep an existing one-to-one chat available if its appointment is removed.
  const { data, error } = await supabaseAdmin.from("chat_conversation")
    .select("id")
    .eq("patient_id", patientId)
    .eq("doctor_id", dentistId)
    .maybeSingle()
  if (error) throw error
  return Boolean(data)
}
