import { supabaseAdmin } from "@/utils/supabase/server"

export async function dentistCanAccessPatient(doctorId: string, patientId: string, role: string = "dentist") {
  let appointmentQuery = supabaseAdmin
    .from("appointment")
    .select("id")
    .eq("patient_id", patientId)
    .limit(1)
  if (role === "dentist") appointmentQuery = appointmentQuery.eq("doctor", doctorId)

  const { data, error } = await appointmentQuery.maybeSingle()
  if (error) throw error
  if (data) return true
  if (role === "admin") return false

  // A patient may no longer have a current appointment with this dentist,
  // while their existing conversation still belongs to this dentist/patient pair.
  // Keep that conversation accessible to the two participants.
  const { data: conversation, error: conversationError } = await supabaseAdmin
    .from("chat_conversation")
    .select("id")
    .eq("doctor_id", doctorId)
    .eq("patient_id", patientId)
    .maybeSingle()

  if (conversationError) throw conversationError
  return Boolean(conversation)
}
