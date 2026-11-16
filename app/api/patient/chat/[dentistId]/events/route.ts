import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { patientCanAccessDentist } from "../../access"
import { isVideoCallEndedMessage, isVideoCallMessage, VIDEO_CALL_ENDED_MESSAGE_TEXT, VIDEO_CALL_MESSAGE_TEXT } from "@/lib/chat-message"

export const dynamic = "force-dynamic"
export async function GET(_request: Request, { params }: { params: Promise<{ dentistId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "patient") return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const { dentistId } = await params
  if (!(await patientCanAccessDentist(session.user.id, dentistId))) return NextResponse.json({ error: "Dentist not found" }, { status: 404 })
  const { data: conversation, error } = await supabaseAdmin.from("chat_conversation").select("id").eq("doctor_id", dentistId).eq("patient_id", session.user.id).maybeSingle()
  if (error) return NextResponse.json({ error: "Unable to open live chat" }, { status: 500 })
  if (!conversation) return new Response(null, { status: 204 })
  const encoder = new TextEncoder(); let channel: ReturnType<typeof supabaseAdmin.channel> | undefined; let heartbeat: ReturnType<typeof setInterval> | undefined; let closed = false
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: string, payload?: unknown) => { if (closed) return; try { controller.enqueue(encoder.encode(payload === undefined ? `: ${event}\n\n` : `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`)) } catch { close() } }
      const close = () => { if (closed) return; closed = true; if (heartbeat) clearInterval(heartbeat); if (channel) void supabaseAdmin.removeChannel(channel) }
      channel = supabaseAdmin.channel(`patient-chat-${conversation.id}-${crypto.randomUUID()}`).on("postgres_changes", { event: "*", schema: "public", table: "chat_message", filter: `conversation_id=eq.${conversation.id}` }, (change) => {
        if (change.eventType !== "INSERT") {
          const updated = change.new as { id: string; sender_id: string; content: string; is_deleted: boolean; edited_at: string | null; reactions: { emoji: string; userId: string }[] }
          const previous = change.old as { content?: string; is_deleted?: boolean; edited_at?: string | null; reactions?: { emoji: string; userId: string }[] }
          if (previous.content === updated.content && previous.is_deleted === updated.is_deleted && previous.edited_at === updated.edited_at && JSON.stringify(previous.reactions ?? []) !== JSON.stringify(updated.reactions ?? [])) {
            const groups = (updated.reactions ?? []).reduce<Record<string, { emoji: string; reacted: boolean; count: number }>>((acc, item) => { const group = acc[item.emoji] ?? { emoji: item.emoji, reacted: false, count: 0 }; group.count++; group.reacted ||= item.userId === session.user.id; acc[item.emoji] = group; return acc }, {})
            send("reaction", { id: updated.id, reactions: Object.values(groups) })
          } else {
            const isVideoCallEnded = isVideoCallEndedMessage(updated.content)
            send("message", {
              id: updated.id,
              changed: true,
              from: updated.sender_id === session.user.id ? "patient" : "doctor",
              isVideoCallEnded,
              text: isVideoCallEnded ? VIDEO_CALL_ENDED_MESSAGE_TEXT : undefined,
            })
          }
          return
        }
        const row = change.new as { id: string; client_message_id: string | null; sender_id: string; content: string; created_at: string; attachment_path: string | null; attachment_name: string | null }
        const isVideoCall = isVideoCallMessage(row.content)
        send("message", { id: row.id, clientMessageId: row.client_message_id, from: row.sender_id === session.user.id ? "patient" : "doctor", text: isVideoCall ? VIDEO_CALL_MESSAGE_TEXT : row.content, isVideoCall, createdAt: row.created_at, attachmentName: row.attachment_name, hasAttachment: Boolean(row.attachment_path) })
      }).subscribe((status) => {
        if (status === "SUBSCRIBED") send("ready")
        if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) send("unavailable")
      })
      heartbeat = setInterval(() => send("heartbeat"), 25000); send("connected")
    },
    cancel() { closed = true; if (heartbeat) clearInterval(heartbeat); if (channel) void supabaseAdmin.removeChannel(channel) },
  })
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" } })
}
