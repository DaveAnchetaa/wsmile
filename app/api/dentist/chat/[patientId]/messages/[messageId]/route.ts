import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { dentistCanAccessPatient } from "../../../../patients/[id]/access"
import { getAdminConversation } from "@/app/api/admin/chat/access"

export async function PATCH(request: Request, { params }: { params: Promise<{ patientId: string; messageId: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "dentist" && session.user.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const { patientId, messageId } = await params
  if (!(await dentistCanAccessPatient(session.user.id, patientId, session.user.role))) return NextResponse.json({ error: "Patient not found" }, { status: 404 })
  const body = await request.json().catch(() => null) as { action?: string; text?: string } | null
  if (body?.action !== "edit" && body?.action !== "delete") return NextResponse.json({ error: "Unsupported message action" }, { status: 400 })
  const content = body.action === "edit" ? body.text?.trim() : undefined
  if (body.action === "edit" && (!content || content.length > 4000)) return NextResponse.json({ error: "Message text must be between 1 and 4,000 characters" }, { status: 400 })

  const result = session.user.role === "admin"
    ? await getAdminConversation(patientId)
    : await supabaseAdmin.from("chat_conversation").select("id, last_message_at").eq("doctor_id", session.user.id).eq("patient_id", patientId).maybeSingle()
      .then(({ data, error }) => {
        if (error) return { conversation: null, error }
        return { conversation: data, error: null }
      })
  if ("error" in result && result.error) return NextResponse.json({ error: "Unable to update message" }, { status: 500 })
  const conversation = result.conversation
  if (!conversation) return NextResponse.json({ error: "Message not found" }, { status: 404 })
  const { data: message, error: findError } = await supabaseAdmin.from("chat_message").select("id, sender_id, content, is_deleted, created_at, edited_at, attachment_path").eq("id", messageId).eq("conversation_id", conversation.id).maybeSingle()
  if (findError) return NextResponse.json({ error: "Unable to update message" }, { status: 500 })
  if (!message || message.sender_id !== session.user.id) return NextResponse.json({ error: "Message not found" }, { status: 404 })
  if (message.is_deleted) return NextResponse.json({ error: "Deleted messages cannot be changed" }, { status: 409 })

  const changes = body.action === "delete" ? { is_deleted: true, reactions: [] } : { content, edited_at: new Date().toISOString() }
  const { data: updated, error: updateError } = await supabaseAdmin.from("chat_message").update(changes).eq("id", messageId).eq("conversation_id", conversation.id).select("id, content, is_deleted, created_at, edited_at").single()
  if (updateError) return NextResponse.json({ error: "Unable to update message" }, { status: 500 })
  if (conversation.last_message_at && new Date(conversation.last_message_at).getTime() === new Date(message.created_at).getTime()) {
    const preview = body.action === "delete" ? "This message was deleted" : updated.content || (message.attachment_path ? "📷 Image" : "")
    await supabaseAdmin.from("chat_conversation").update({ last_message: preview }).eq("id", conversation.id).eq("last_message_at", conversation.last_message_at)
  }
  return NextResponse.json({ message: { id: updated.id, text: updated.content, isDeleted: updated.is_deleted, createdAt: updated.created_at, editedAt: updated.edited_at } })
}
