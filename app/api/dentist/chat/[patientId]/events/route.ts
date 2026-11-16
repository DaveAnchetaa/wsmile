import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { dentistCanAccessPatient } from "../../../patients/[id]/access"
import { isVideoCallEndedMessage, isVideoCallMessage, VIDEO_CALL_ENDED_MESSAGE_TEXT, VIDEO_CALL_MESSAGE_TEXT } from "@/lib/chat-message"
import { getAdminConversation } from "@/app/api/admin/chat/access"

export const dynamic = "force-dynamic"

export async function GET(_request: Request, { params }: { params: Promise<{ patientId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "dentist" && session.user.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const { patientId } = await params
  if (!(await dentistCanAccessPatient(session.user.id, patientId, session.user.role))) {
    return NextResponse.json({ error: "Patient not found" }, { status: 404 })
  }

  const { conversation, adminIds } = session.user.role === "admin"
    ? await getAdminConversation(patientId)
    : await supabaseAdmin.from("chat_conversation")
      .select("id")
      .eq("doctor_id", session.user.id)
      .eq("patient_id", patientId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) throw error
        return { conversation: data, adminIds: [] as string[] }
      })
  if (!conversation) return new Response(null, { status: 204 })

  const encoder = new TextEncoder()
  let channel: ReturnType<typeof supabaseAdmin.channel> | undefined
  let heartbeat: ReturnType<typeof setInterval> | undefined
  let closed = false

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, payload?: unknown) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(payload === undefined
            ? `: ${event}\n\n`
            : `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`))
        } catch { close() }
      }

      const close = () => {
        if (closed) return
        closed = true
        if (heartbeat) clearInterval(heartbeat)
        if (channel) void supabaseAdmin.removeChannel(channel)
      }

      channel = supabaseAdmin
        .channel(`dentist-chat-${conversation.id}-${crypto.randomUUID()}`)
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "chat_message",
          filter: `conversation_id=eq.${conversation.id}`,
        }, (change) => {
          if (change.eventType !== "INSERT") {
            const updated = change.new as { id: string; sender_id: string; content: string; is_deleted: boolean; edited_at: string | null; reactions: { emoji: string; userId: string }[] }
            const previous = change.old as { content?: string; is_deleted?: boolean; edited_at?: string | null; reactions?: { emoji: string; userId: string }[] }
            const reactionOnlyUpdate = previous.content === updated.content
              && previous.is_deleted === updated.is_deleted
              && previous.edited_at === updated.edited_at
              && JSON.stringify(previous.reactions ?? []) !== JSON.stringify(updated.reactions ?? [])
            if (reactionOnlyUpdate) {
              const groups = (updated.reactions ?? []).reduce<Record<string, { emoji: string; reacted: boolean; count: number }>>((result, reaction) => {
                const group = result[reaction.emoji] ?? { emoji: reaction.emoji, reacted: false, count: 0 }
                group.count += 1
                group.reacted ||= reaction.userId === session.user.id
                result[reaction.emoji] = group
                return result
              }, {})
              send("reaction", { id: updated.id, reactions: Object.values(groups) })
            } else {
              const isVideoCallEnded = isVideoCallEndedMessage(updated.content)
              send("message", {
                id: updated.id,
                senderId: updated.sender_id,
                changed: true,
                from: session.user.role === "admin"
                  ? adminIds.includes(updated.sender_id) ? "doctor" : "patient"
                  : updated.sender_id === session.user.id ? "doctor" : "patient",
                isVideoCallEnded,
                text: isVideoCallEnded ? VIDEO_CALL_ENDED_MESSAGE_TEXT : undefined,
              })
            }
            return
          }
          const row = change.new as { id: string; client_message_id: string | null; sender_id: string; content: string; created_at: string; attachment_path: string | null; attachment_name: string | null }
          const isVideoCall = isVideoCallMessage(row.content)
          send("message", {
            id: row.id,
            clientMessageId: row.client_message_id,
            senderId: row.sender_id,
            from: session.user.role === "admin"
              ? adminIds.includes(row.sender_id) ? "doctor" : "patient"
              : row.sender_id === session.user.id ? "doctor" : "patient",
            text: isVideoCall ? VIDEO_CALL_MESSAGE_TEXT : row.content,
            isVideoCall,
            createdAt: row.created_at,
            attachmentName: row.attachment_name,
            hasAttachment: Boolean(row.attachment_path),
          })
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") send("ready")
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") send("unavailable")
        })

      heartbeat = setInterval(() => send("heartbeat"), 25000)
      send("connected")
    },
    cancel() {
      closed = true
      if (heartbeat) clearInterval(heartbeat)
      if (channel) void supabaseAdmin.removeChannel(channel)
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  })
}
