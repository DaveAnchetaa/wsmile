import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { getAdminIds } from "@/app/api/admin/chat/access"

type Dentist = { id: string; name: string; email: string; image: string | null; role?: string }
type Row = { doctor: string; appointment_date: string | null; status: string; doctor_user: Dentist | Dentist[] | null }
const one = <T,>(value: T | T[] | null) => Array.isArray(value) ? value[0] ?? null : value

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "patient") return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  try {
    const { data, error } = await supabaseAdmin.from("appointment")
      .select("doctor, appointment_date, status, doctor_user:user!appointment_doctor_user_id_fk(id, name, email, image, role)")
      .eq("patient_id", session.user.id).order("appointment_date", { ascending: false })
    if (error) throw error
    const byDentist = new Map<string, Dentist & { latestAppointment: string | null; status: string }>()
    for (const row of (data ?? []) as unknown as Row[]) {
      const dentist = one(row.doctor_user)
      if (!dentist || dentist.role !== "dentist" || byDentist.has(row.doctor)) continue
      byDentist.set(row.doctor, { ...dentist, latestAppointment: row.appointment_date, status: row.status })
    }
    const dentists = [...byDentist.values()].map((dentist) => ({ ...dentist, role: "dentist" as const }))
    const adminIds = await getAdminIds()
    const { data: conversations, error: conversationError } = adminIds.length ? await supabaseAdmin.from("chat_conversation")
      .select("id, doctor_id, last_message, last_message_at, last_sender_id")
      .eq("patient_id", session.user.id)
      .in("doctor_id", adminIds)
      .order("created_at", { ascending: true }) : { data: [], error: null }
    if (conversationError) throw conversationError
    const byDoctor = new Map<string, NonNullable<typeof conversations>[number]>()
    for (const conversation of conversations ?? []) {
      if (!byDoctor.has(conversation.doctor_id)) byDoctor.set(conversation.doctor_id, conversation)
    }

    const dentistChats = dentists.map((dentist) => {
      const conversation = byDoctor.get(dentist.id)
      return { ...dentist, conversationId: conversation?.id ?? null, lastMessage: conversation?.last_message ?? "Start a conversation", lastMessageAt: conversation?.last_message_at ?? dentist.latestAppointment, lastMessageFromPatient: conversation?.last_sender_id === session.user.id }
    })
    const adminConversation = [...byDoctor.values()][0]
    const adminOwnerId = adminConversation?.doctor_id ?? adminIds[0]
    let adminChat = null
    if (adminOwnerId) {
      const { data: sender, error: senderError } = adminConversation?.last_sender_id
        ? await supabaseAdmin.from("user").select("name").eq("id", adminConversation.last_sender_id).maybeSingle()
        : { data: null, error: null }
      if (senderError) throw senderError
      adminChat = {
        id: adminOwnerId,
        name: "Admin",
        email: "",
        image: null,
        role: "admin" as const,
        latestAppointment: null,
        status: "admin",
        conversationId: adminConversation?.id ?? null,
        lastMessage: adminConversation?.last_message ?? "Start a conversation",
        lastMessageAt: adminConversation?.last_message_at ?? null,
        lastMessageFromPatient: adminConversation?.last_sender_id === session.user.id,
        lastMessageSenderName: sender?.name ?? null,
      }
    }
    return NextResponse.json({ dentists: adminChat ? [...dentistChats, adminChat] : dentistChats })
  } catch (error) {
    console.error("Unable to load patient chats", error)
    return NextResponse.json({ error: "Unable to load chats" }, { status: 500 })
  }
}
