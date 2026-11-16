import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { patientCanAccessDentist } from "../../../../access"

const ALLOWED = new Set(["👍", "❤️", "😂", "😮", "😢", "🎉"])
export async function POST(request: Request, { params }: { params: Promise<{ dentistId: string; messageId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "patient") return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const { dentistId, messageId } = await params
  if (!(await patientCanAccessDentist(session.user.id, dentistId))) return NextResponse.json({ error: "Dentist not found" }, { status: 404 })
  const body = await request.json().catch(() => null) as { emoji?: string } | null
  if (!body?.emoji || !ALLOWED.has(body.emoji)) return NextResponse.json({ error: "Choose a supported reaction" }, { status: 400 })
  const { data: conversation } = await supabaseAdmin.from("chat_conversation").select("id").eq("doctor_id", dentistId).eq("patient_id", session.user.id).maybeSingle()
  if (!conversation) return NextResponse.json({ error: "Message not found" }, { status: 404 })
  const { data: message, error } = await supabaseAdmin.from("chat_message").select("id, reactions, is_deleted").eq("id", messageId).eq("conversation_id", conversation.id).maybeSingle()
  if (error) return NextResponse.json({ error: "Unable to update reaction" }, { status: 500 })
  if (!message) return NextResponse.json({ error: "Message not found" }, { status: 404 })
  if (message.is_deleted) return NextResponse.json({ error: "Deleted messages cannot be reacted to" }, { status: 409 })
  const previous = Array.isArray(message.reactions) ? message.reactions as { emoji: string; userId: string }[] : []
  const selected = previous.some((reaction) => reaction.emoji === body.emoji && reaction.userId === session.user.id)
  const next = selected ? previous.filter((reaction) => reaction.userId !== session.user.id) : [...previous.filter((reaction) => reaction.userId !== session.user.id), { emoji: body.emoji, userId: session.user.id }]
  const { error: updateError } = await supabaseAdmin.from("chat_message").update({ reactions: next }).eq("id", messageId).eq("conversation_id", conversation.id)
  if (updateError) return NextResponse.json({ error: "Unable to update reaction" }, { status: 500 })
  const groups = next.reduce<Record<string, { emoji: string; reacted: boolean; count: number }>>((acc, item) => {
    const group = acc[item.emoji] ?? { emoji: item.emoji, reacted: false, count: 0 }; group.count++; group.reacted ||= item.userId === session.user.id; acc[item.emoji] = group; return acc
  }, {})
  return NextResponse.json({ reactions: Object.values(groups) })
}
