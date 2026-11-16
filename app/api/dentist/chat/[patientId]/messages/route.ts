import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { dentistCanAccessPatient } from "../../../patients/[id]/access"
import { logAdminAction } from "@/app/api/admin/audit-log"
import { CONSENT_FORM_MESSAGE_CONTENT, isVideoCallEndedMessage, isVideoCallMessage, VIDEO_CALL_ENDED_MESSAGE_TEXT, VIDEO_CALL_MESSAGE_TEXT } from "@/lib/chat-message"
import { ensureAdminConversation, getAdminConversation } from "@/app/api/admin/chat/access"

const CHAT_BUCKET = "chat-attachments"
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
}

function hasValidImageSignature(type: string, bytes: Uint8Array) {
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  if (type === "image/png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  if (type === "image/webp") return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  return false
}

async function getContext(params: Promise<{ patientId: string }>) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  if (session.user.role !== "dentist" && session.user.role !== "admin") return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) }
  const { patientId } = await params
  if (!(await dentistCanAccessPatient(session.user.id, patientId, session.user.role))) {
    return { error: NextResponse.json({ error: "Patient not found" }, { status: 404 }) }
  }
  return { doctorId: session.user.id, patientId, role: session.user.role, name: session.user.name }
}

export async function GET(_request: Request, { params }: { params: Promise<{ patientId: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error

    const { conversation, adminIds } = context.role === "admin"
      ? await getAdminConversation(context.patientId)
      : await supabaseAdmin.from("chat_conversation")
        .select("id")
        .eq("doctor_id", context.doctorId)
        .eq("patient_id", context.patientId)
        .maybeSingle()
        .then(({ data, error }) => {
          if (error) throw error
          return { conversation: data, adminIds: [] as string[] }
        })
    if (!conversation) return NextResponse.json({ messages: [] })

    const { data, error } = await supabaseAdmin.from("chat_message")
      .select("id, sender_id, content, created_at, attachment_path, attachment_name, reactions, is_deleted, edited_at, client_message_id")
      .eq("conversation_id", conversation.id)
      .order("created_at", { ascending: false })
      .limit(300)
    if (error) throw error
    const senderNameById = new Map<string, string>()
    if (adminIds.length) {
      const { data: admins, error: adminsError } = await supabaseAdmin.from("user")
        .select("id, name")
        .in("id", adminIds)
      if (adminsError) throw adminsError
      for (const admin of admins ?? []) senderNameById.set(admin.id, admin.name)
    }
    const messages = await Promise.all((data ?? []).reverse().map(async (message) => {
      let imageUrl: string | null = null
      if (message.attachment_path) {
        const { data: signed, error: signedUrlError } = await supabaseAdmin.storage
          .from(CHAT_BUCKET).createSignedUrl(message.attachment_path, 60 * 60)
        if (signedUrlError) throw signedUrlError
        imageUrl = signed.signedUrl
      }
      const isVideoCall = isVideoCallMessage(message.content)
      const isVideoCallEnded = isVideoCallEndedMessage(message.content)
      return {
        id: message.id,
        clientMessageId: message.client_message_id,
        from: adminIds.length ? (adminIds.includes(message.sender_id) ? "doctor" : "patient") : message.sender_id === context.doctorId ? "doctor" : "patient",
        senderId: message.sender_id,
        senderName: senderNameById.get(message.sender_id),
        text: message.is_deleted ? "This message was deleted" : isVideoCallEnded ? VIDEO_CALL_ENDED_MESSAGE_TEXT : isVideoCall ? VIDEO_CALL_MESSAGE_TEXT : message.content,
        isVideoCall,
        isVideoCallEnded,
        createdAt: message.created_at,
        imageUrl,
        attachmentName: message.attachment_name,
        reactions: Object.values(((message.reactions ?? []) as { emoji: string; userId: string }[]).reduce<Record<string, { emoji: string; reacted: boolean; count: number }>>((groups, reaction) => {
          const group = groups[reaction.emoji] ?? { emoji: reaction.emoji, reacted: false, count: 0 }
          group.count += 1
          group.reacted ||= reaction.userId === context.doctorId
          groups[reaction.emoji] = group
          return groups
        }, {})),
        isDeleted: message.is_deleted,
        editedAt: message.edited_at,
      }
    }))
    return NextResponse.json({ messages })
  } catch (error) {
    console.error("Unable to load chat messages", error)
    return NextResponse.json({ error: "Unable to load messages" }, { status: 500 })
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ patientId: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error

    const contentType = request.headers.get("content-type") ?? ""
    let content = ""
    let file: File | null = null
    let clientMessageId = ""
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData()
      content = typeof formData.get("content") === "string" ? String(formData.get("content")).trim() : ""
      clientMessageId = typeof formData.get("clientMessageId") === "string" ? String(formData.get("clientMessageId")) : ""
      const candidate = formData.get("file")
      if (candidate instanceof File && candidate.size > 0) file = candidate
    } else {
      const body = await request.json()
      content = typeof body.content === "string" ? body.content.trim() : ""
      clientMessageId = typeof body.clientMessageId === "string" ? body.clientMessageId : ""
    }
    if ((!content && !file) || content.length > 4000) {
      return NextResponse.json({ error: "Enter a message or attach an image. Text must be 4,000 characters or fewer." }, { status: 400 })
    }
    if (file && (!Object.hasOwn(IMAGE_EXTENSIONS, file.type) || file.size > MAX_IMAGE_BYTES)) {
      return NextResponse.json({ error: "Attach a JPEG, PNG, or WebP image no larger than 10 MB." }, { status: 400 })
    }

    const conversation = context.role === "admin"
      ? (await ensureAdminConversation(context.patientId)).conversation
      : await supabaseAdmin.from("chat_conversation")
        .upsert({
          id: `conversation-${context.doctorId}-${context.patientId}`,
          doctor_id: context.doctorId,
          patient_id: context.patientId,
          updated_at: new Date().toISOString(),
        }, { onConflict: "doctor_id,patient_id" })
        .select("id")
        .single()
        .then(({ data, error }) => {
          if (error) throw error
          return data
        })

    if (clientMessageId) {
      const { data: existing, error: existingError } = await supabaseAdmin.from("chat_message")
        .select("id, sender_id, content, created_at, attachment_path, attachment_name, client_message_id")
        .eq("conversation_id", conversation.id)
        .eq("client_message_id", clientMessageId)
        .maybeSingle()
      if (existingError) throw existingError
      if (existing) {
        let imageUrl: string | null = null
        if (existing.attachment_path) {
          const { data: signed, error: signedUrlError } = await supabaseAdmin.storage.from(CHAT_BUCKET).createSignedUrl(existing.attachment_path, 60 * 60)
          if (signedUrlError) throw signedUrlError
          imageUrl = signed.signedUrl
        }
        const isVideoCall = isVideoCallMessage(existing.content)
        return NextResponse.json({ message: {
          id: existing.id,
          clientMessageId: existing.client_message_id,
          senderId: existing.sender_id,
          from: "doctor",
          senderName: context.name,
          text: isVideoCall ? VIDEO_CALL_MESSAGE_TEXT : existing.content,
          isVideoCall,
          createdAt: existing.created_at,
          imageUrl,
          attachmentName: existing.attachment_name,
        } })
      }
    }

    const messageId = crypto.randomUUID()
    const createdAt = new Date().toISOString()
    let attachmentPath: string | null = null
    if (file) {
      const fileBytes = new Uint8Array(await file.arrayBuffer())
      if (!hasValidImageSignature(file.type, fileBytes)) {
        return NextResponse.json({ error: "The selected file is not a valid image." }, { status: 400 })
      }
      attachmentPath = `${context.doctorId}/${context.patientId}/${messageId}.${IMAGE_EXTENSIONS[file.type]}`
      const { error: uploadError } = await supabaseAdmin.storage.from(CHAT_BUCKET).upload(attachmentPath, fileBytes, {
        contentType: file.type,
        cacheControl: "3600",
        upsert: false,
      })
      if (uploadError) throw uploadError
    }

    const { data: message, error: messageError } = await supabaseAdmin.from("chat_message").insert({
      id: messageId,
      conversation_id: conversation.id,
      sender_id: context.doctorId,
      content,
      attachment_path: attachmentPath,
      attachment_name: file?.name ?? null,
      attachment_type: file?.type ?? null,
      client_message_id: clientMessageId || null,
      created_at: createdAt,
    }).select("id, sender_id, content, created_at, attachment_path, attachment_name, client_message_id").single()
    if (messageError) {
      if (attachmentPath) await supabaseAdmin.storage.from(CHAT_BUCKET).remove([attachmentPath])
      throw messageError
    }
    await logAdminAction(isVideoCallMessage(content) ? "Started a video call" : "Sent patient chat message", context.patientId)

    let imageUrl: string | null = null
    if (message.attachment_path) {
      const { data: signed, error: signedUrlError } = await supabaseAdmin.storage
        .from(CHAT_BUCKET).createSignedUrl(message.attachment_path, 60 * 60)
      if (signedUrlError) throw signedUrlError
      imageUrl = signed.signedUrl
    }

    const isVideoCall = isVideoCallMessage(content)
    const { error: previewError } = await supabaseAdmin.from("chat_conversation").update({
      last_message: isVideoCall ? VIDEO_CALL_MESSAGE_TEXT : content === CONSENT_FORM_MESSAGE_CONTENT ? "Treatment consent form sent" : content || "📷 Image",
      last_message_at: createdAt,
      last_sender_id: context.doctorId,
      updated_at: createdAt,
    }).eq("id", conversation.id)
    if (previewError) console.error("Unable to update chat preview", previewError)

    return NextResponse.json({
      message: {
        id: message.id,
        clientMessageId: message.client_message_id,
        senderId: message.sender_id,
        from: "doctor",
        senderName: context.name,
        text: isVideoCall ? VIDEO_CALL_MESSAGE_TEXT : message.content,
        isVideoCall,
        createdAt: message.created_at,
        imageUrl,
        attachmentName: message.attachment_name,
      },
    }, { status: 201 })
  } catch (error) {
    console.error("Unable to send chat message", error)
    return NextResponse.json({ error: "Unable to send message" }, { status: 500 })
  }
}
