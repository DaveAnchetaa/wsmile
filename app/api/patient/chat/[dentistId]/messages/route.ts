import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { patientCanAccessDentist } from "../../access"
import { ensureAdminConversation } from "@/app/api/admin/chat/access"
import { isVideoCallEndedMessage, isVideoCallMessage, VIDEO_CALL_ENDED_MESSAGE_TEXT, VIDEO_CALL_MESSAGE_TEXT } from "@/lib/chat-message"

const BUCKET = "chat-attachments"
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }
function validImage(type: string, bytes: Uint8Array) {
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (type === "image/png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  if (type === "image/webp") return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  return false
}
async function context(params: Promise<{ dentistId: string }>) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  if (session.user.role !== "patient") return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) }
  const { dentistId } = await params
  if (!(await patientCanAccessDentist(session.user.id, dentistId))) return { error: NextResponse.json({ error: "Dentist not found" }, { status: 404 }) }
  const { data: participant, error } = await supabaseAdmin.from("user").select("role").eq("id", dentistId).maybeSingle()
  if (error) throw error
  return { patientId: session.user.id, dentistId, isAdmin: participant?.role === "admin" }
}
function groups(raw: unknown, userId: string) {
  const reactions = Array.isArray(raw) ? raw as { emoji: string; userId: string }[] : []
  return Object.values(reactions.reduce<Record<string, { emoji: string; reacted: boolean; count: number }>>((acc, reaction) => {
    const group = acc[reaction.emoji] ?? { emoji: reaction.emoji, reacted: false, count: 0 }
    group.count++; group.reacted ||= reaction.userId === userId; acc[reaction.emoji] = group
    return acc
  }, {}))
}

export async function GET(_request: Request, { params }: { params: Promise<{ dentistId: string }> }) {
  try {
    const ctx = await context(params); if ("error" in ctx) return ctx.error
    const { data: conversation, error: conversationError } = await supabaseAdmin.from("chat_conversation").select("id").eq("doctor_id", ctx.dentistId).eq("patient_id", ctx.patientId).maybeSingle()
    if (conversationError) throw conversationError
    if (!conversation) return NextResponse.json({ messages: [] })
    const { data, error } = await supabaseAdmin.from("chat_message").select("id, sender_id, content, created_at, attachment_path, attachment_name, reactions, is_deleted, edited_at, client_message_id").eq("conversation_id", conversation.id).order("created_at", { ascending: false }).limit(300)
    if (error) throw error
    const senderIds = [...new Set((data ?? []).filter((message) => message.sender_id !== ctx.patientId).map((message) => message.sender_id))]
    const senderNames = new Map<string, string>()
    if (senderIds.length) {
      const { data: senders, error: sendersError } = await supabaseAdmin.from("user")
        .select("id, name")
        .in("id", senderIds)
      if (sendersError) throw sendersError
      for (const sender of senders ?? []) senderNames.set(sender.id, sender.name)
    }
    const messages = await Promise.all((data ?? []).reverse().map(async (message) => {
      let imageUrl: string | null = null
      if (message.attachment_path) {
        const { data: signed, error: signedError } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(message.attachment_path, 3600)
        if (signedError) throw signedError
        imageUrl = signed.signedUrl
      }
      const isVideoCall = isVideoCallMessage(message.content)
      const isVideoCallEnded = isVideoCallEndedMessage(message.content)
      return { id: message.id, clientMessageId: message.client_message_id, senderId: message.sender_id, from: message.sender_id === ctx.patientId ? "patient" : "doctor", senderName: senderNames.get(message.sender_id), text: message.is_deleted ? "This message was deleted" : isVideoCallEnded ? VIDEO_CALL_ENDED_MESSAGE_TEXT : isVideoCall ? VIDEO_CALL_MESSAGE_TEXT : message.content, isVideoCall, isVideoCallEnded, createdAt: message.created_at, imageUrl, attachmentName: message.attachment_name, reactions: groups(message.reactions, ctx.patientId), isDeleted: message.is_deleted, editedAt: message.edited_at }
    }))
    return NextResponse.json({ messages })
  } catch (error) { console.error("Unable to load patient messages", error); return NextResponse.json({ error: "Unable to load messages" }, { status: 500 }) }
}

export async function POST(request: Request, { params }: { params: Promise<{ dentistId: string }> }) {
  try {
    const ctx = await context(params); if ("error" in ctx) return ctx.error
    let content = "", clientMessageId = "", file: File | null = null
    if ((request.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      const form = await request.formData(); content = typeof form.get("content") === "string" ? String(form.get("content")).trim() : ""; clientMessageId = typeof form.get("clientMessageId") === "string" ? String(form.get("clientMessageId")) : ""
      const candidate = form.get("file"); if (candidate instanceof File && candidate.size) file = candidate
    } else {
      const body = await request.json(); content = typeof body.content === "string" ? body.content.trim() : ""; clientMessageId = typeof body.clientMessageId === "string" ? body.clientMessageId : ""
    }
    if ((!content && !file) || content.length > 4000) return NextResponse.json({ error: "Enter a message or attach an image. Text must be 4,000 characters or fewer." }, { status: 400 })
    if (file && (!Object.hasOwn(TYPES, file.type) || file.size > 10 * 1024 * 1024)) return NextResponse.json({ error: "Attach a JPEG, PNG, or WebP image no larger than 10 MB." }, { status: 400 })
    const conversation = ctx.isAdmin
      ? (await ensureAdminConversation(ctx.patientId)).conversation
      : await supabaseAdmin.from("chat_conversation")
        .upsert({ id: `conversation-${ctx.dentistId}-${ctx.patientId}`, doctor_id: ctx.dentistId, patient_id: ctx.patientId, updated_at: new Date().toISOString() }, { onConflict: "doctor_id,patient_id" })
        .select("id").single()
        .then(({ data, error }) => {
          if (error) throw error
          return data
        })
    if (!conversation) return NextResponse.json({ error: "Chat conversation not found" }, { status: 404 })
    if (clientMessageId) {
      const { data: existing, error } = await supabaseAdmin.from("chat_message").select("id, sender_id, content, created_at, attachment_path, attachment_name, client_message_id").eq("conversation_id", conversation.id).eq("client_message_id", clientMessageId).maybeSingle()
      if (error) throw error
      if (existing) {
        let imageUrl: string | null = null
        if (existing.attachment_path) { const { data: signed, error: signedError } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(existing.attachment_path, 3600); if (signedError) throw signedError; imageUrl = signed.signedUrl }
        const isVideoCall = isVideoCallMessage(existing.content)
        return NextResponse.json({ message: { id: existing.id, clientMessageId: existing.client_message_id, from: "patient", text: isVideoCall ? VIDEO_CALL_MESSAGE_TEXT : existing.content, isVideoCall, createdAt: existing.created_at, imageUrl, attachmentName: existing.attachment_name } })
      }
    }
    const id = crypto.randomUUID(), createdAt = new Date().toISOString()
    let attachmentPath: string | null = null
    if (file) {
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (!validImage(file.type, bytes)) return NextResponse.json({ error: "The selected file is not a valid image." }, { status: 400 })
      attachmentPath = `${ctx.dentistId}/${ctx.patientId}/${id}.${TYPES[file.type]}`
      const { error } = await supabaseAdmin.storage.from(BUCKET).upload(attachmentPath, bytes, { contentType: file.type, cacheControl: "3600", upsert: false })
      if (error) throw error
    }
    const { data: message, error: messageError } = await supabaseAdmin.from("chat_message").insert({ id, conversation_id: conversation.id, sender_id: ctx.patientId, content, attachment_path: attachmentPath, attachment_name: file?.name ?? null, attachment_type: file?.type ?? null, client_message_id: clientMessageId || null, created_at: createdAt }).select("id, content, created_at, attachment_path, attachment_name, client_message_id").single()
    if (messageError) { if (attachmentPath) await supabaseAdmin.storage.from(BUCKET).remove([attachmentPath]); throw messageError }
    let imageUrl: string | null = null
    if (message.attachment_path) { const { data: signed, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(message.attachment_path, 3600); if (error) throw error; imageUrl = signed.signedUrl }
    const isVideoCall = isVideoCallMessage(content)
    await supabaseAdmin.from("chat_conversation").update({ last_message: isVideoCall ? VIDEO_CALL_MESSAGE_TEXT : content || "📷 Image", last_message_at: createdAt, last_sender_id: ctx.patientId, updated_at: createdAt }).eq("id", conversation.id)
    return NextResponse.json({ message: { id: message.id, clientMessageId: message.client_message_id, from: "patient", text: isVideoCall ? VIDEO_CALL_MESSAGE_TEXT : message.content, isVideoCall, createdAt: message.created_at, imageUrl, attachmentName: message.attachment_name } }, { status: 201 })
  } catch (error) { console.error("Unable to send patient chat message", error); return NextResponse.json({ error: "Unable to send message" }, { status: 500 }) }
}
