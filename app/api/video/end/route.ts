import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { VIDEO_CALL_ENDED_MESSAGE_CONTENT, VIDEO_CALL_ENDED_MESSAGE_TEXT, VIDEO_CALL_MESSAGE_CONTENT, VIDEO_CALL_MESSAGE_TEXT } from "@/lib/chat-message"

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session || (session.user.role !== "dentist" && session.user.role !== "patient")) {
    return NextResponse.json({ error: "Sign in to update this call." }, { status: 401 })
  }

  const body = await request.json().catch(() => ({})) as { patientId?: unknown; dentistId?: unknown }
  const patientId = session.user.role === "patient" ? session.user.id : typeof body.patientId === "string" ? body.patientId : ""
  const dentistId = session.user.role === "dentist" ? session.user.id : typeof body.dentistId === "string" ? body.dentistId : ""
  if (!patientId || !dentistId) return NextResponse.json({ error: "A patient and dentist are required." }, { status: 400 })

  const { data: conversation, error: conversationError } = await supabaseAdmin.from("chat_conversation")
    .select("id")
    .eq("doctor_id", dentistId)
    .eq("patient_id", patientId)
    .maybeSingle()
  if (conversationError) {
    console.error("Unable to find call conversation", conversationError)
    return NextResponse.json({ error: "Unable to update the call status." }, { status: 500 })
  }
  if (!conversation) return NextResponse.json({ error: "Call conversation not found." }, { status: 404 })

  const { data: activeCall, error: callError } = await supabaseAdmin.from("chat_message")
    .select("id, created_at")
    .eq("conversation_id", conversation.id)
    .eq("content", VIDEO_CALL_MESSAGE_CONTENT)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()
  if (callError) {
    console.error("Unable to find active call invitation", callError)
    return NextResponse.json({ error: "Unable to update the call status." }, { status: 500 })
  }
  if (!activeCall) return NextResponse.json({ updated: false })

  const { data: updatedCall, error: updateError } = await supabaseAdmin.from("chat_message")
    .update({ content: VIDEO_CALL_ENDED_MESSAGE_CONTENT })
    .eq("id", activeCall.id)
    .eq("content", VIDEO_CALL_MESSAGE_CONTENT)
    .select("id")
    .maybeSingle()
  if (updateError) {
    console.error("Unable to mark call as ended", updateError)
    return NextResponse.json({ error: "Unable to update the call status." }, { status: 500 })
  }

  if (updatedCall) {
    await supabaseAdmin.from("chat_conversation")
      .update({ last_message: VIDEO_CALL_ENDED_MESSAGE_TEXT, last_message_at: new Date().toISOString() })
      .eq("id", conversation.id)
      .eq("last_message", VIDEO_CALL_MESSAGE_TEXT)
  }
  return NextResponse.json({ updated: Boolean(updatedCall) })
}
