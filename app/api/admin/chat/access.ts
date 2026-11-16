import { supabaseAdmin } from "@/utils/supabase/server"

export async function getAdminIds() {
  const { data, error } = await supabaseAdmin.from("user")
    .select("id")
    .eq("role", "admin")
    .order("id", { ascending: true })
  if (error) throw error
  return (data ?? []).map((user) => user.id)
}

export async function getAdminConversation(patientId: string) {
  const adminIds = await getAdminIds()
  if (!adminIds.length) return { adminIds, conversation: null }

  const { data, error } = await supabaseAdmin.from("chat_conversation")
    .select("id, doctor_id, patient_id, last_message, last_message_at, last_sender_id, created_at")
    .eq("patient_id", patientId)
    .in("doctor_id", adminIds)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return { adminIds, conversation: data }
}

export async function ensureAdminConversation(patientId: string) {
  const { adminIds, conversation } = await getAdminConversation(patientId)
  if (conversation) return { adminIds, conversation }
  const ownerId = adminIds[0]
  if (!ownerId) throw new Error("No admin account is available for the group chat")

  const { data, error } = await supabaseAdmin.from("chat_conversation").upsert({
    id: `conversation-admin-${patientId}`,
    doctor_id: ownerId,
    patient_id: patientId,
    updated_at: new Date().toISOString(),
  }, { onConflict: "doctor_id,patient_id" })
    .select("id, doctor_id, patient_id, last_message, last_message_at, last_sender_id, created_at")
    .single()
  if (error) throw error
  return { adminIds, conversation: data }
}
