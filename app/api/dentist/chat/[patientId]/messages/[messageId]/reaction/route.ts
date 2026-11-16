import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { dentistCanAccessPatient } from "../../../../../patients/[id]/access"
import { getAdminConversation } from "@/app/api/admin/chat/access"

const ALLOWED_EMOJIS = new Set(["👍", "❤️", "😂", "😮", "😢", "🎉"])

export async function POST(request: Request, { params }: { params: Promise<{ patientId: string; messageId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "dentist" && session.user.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const { patientId, messageId } = await params
  if (!(await dentistCanAccessPatient(session.user.id, patientId, session.user.role))) return NextResponse.json({ error: "Patient not found" }, { status: 404 })
  const payload = await request.json().catch(() => null) as { emoji?: string } | null
  if (!payload?.emoji || !ALLOWED_EMOJIS.has(payload.emoji)) return NextResponse.json({ error: "Choose a supported reaction" }, { status: 400 })

  const result = session.user.role === "admin"
    ? await getAdminConversation(patientId)
    : await supabaseAdmin.from("chat_conversation").select("id").eq("doctor_id", session.user.id).eq("patient_id", patientId).maybeSingle()
      .then(({ data, error }) => {
        if (error) return { conversation: null, error }
        return { conversation: data, error: null }
      })
  if ("error" in result && result.error) return NextResponse.json({ error: "Unable to update reaction" }, { status: 500 })
  const conversation = result.conversation
  if (!conversation) return NextResponse.json({ error: "Message not found" }, { status: 404 })
  const { data: message, error } = await supabaseAdmin.from("chat_message").select("id, reactions, is_deleted").eq("id", messageId).eq("conversation_id", conversation.id).maybeSingle()
  if (error) return NextResponse.json({ error: "Unable to update reaction" }, { status: 500 })
  if (!message) return NextResponse.json({ error: "Message not found" }, { status: 404 })
  if (message.is_deleted) return NextResponse.json({ error: "Deleted messages cannot be reacted to" }, { status: 409 })
  const reactions = (Array.isArray(message.reactions) ? message.reactions : []) as { emoji: string; userId: string }[]
  const alreadySelected = reactions.some((reaction) => reaction.emoji === payload.emoji && reaction.userId === session.user.id)
  const withoutMyReaction = reactions.filter((reaction) => reaction.userId !== session.user.id)
  const next = alreadySelected ? withoutMyReaction : [...withoutMyReaction, { emoji: payload.emoji, userId: session.user.id }]
  const { error: updateError } = await supabaseAdmin.from("chat_message").update({ reactions: next }).eq("id", messageId).eq("conversation_id", conversation.id)
  if (updateError) return NextResponse.json({ error: "Unable to update reaction" }, { status: 500 })
  const grouped = next.reduce<Record<string, { emoji: string; reacted: boolean; count: number }>>((groups, reaction) => {
    const group = groups[reaction.emoji] ?? { emoji: reaction.emoji, reacted: false, count: 0 }
    group.count += 1
    group.reacted ||= reaction.userId === session.user.id
    groups[reaction.emoji] = group
    return groups
  }, {})
  return NextResponse.json({ reactions: Object.values(grouped) })
}
