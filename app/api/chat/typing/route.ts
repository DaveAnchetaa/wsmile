import { auth } from "@/app/lib/auth"
import { patientCanAccessDentist } from "@/app/api/patient/chat/access"
import { dentistCanAccessPatient } from "@/app/api/dentist/patients/[id]/access"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { ensureAdminConversation, getAdminConversation } from "@/app/api/admin/chat/access"

async function getContext(otherUserId: string) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  const userId = session.user.id
  if (session.user.role === "dentist") {
    if (!(await dentistCanAccessPatient(userId, otherUserId, session.user.role))) return { error: NextResponse.json({ error: "Patient not found" }, { status: 404 }) }
    return { doctorId: userId, patientId: otherUserId, isDoctor: true, sharedAdminChat: false, role: session.user.role }
  }
  if (session.user.role === "admin") {
    if (!(await dentistCanAccessPatient(userId, otherUserId, session.user.role))) return { error: NextResponse.json({ error: "Patient not found" }, { status: 404 }) }
    return { doctorId: userId, patientId: otherUserId, isDoctor: true, sharedAdminChat: true, role: session.user.role }
  }
  if (session.user.role === "patient") {
    if (!(await patientCanAccessDentist(userId, otherUserId))) return { error: NextResponse.json({ error: "Dentist not found" }, { status: 404 }) }
    const { data: participant, error } = await supabaseAdmin.from("user").select("role").eq("id", otherUserId).maybeSingle()
    if (error) throw error
    return { doctorId: otherUserId, patientId: userId, isDoctor: false, sharedAdminChat: participant?.role === "admin", role: session.user.role }
  }
  return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) }
}

export async function GET(request: Request) {
  try {
    const otherUserId = new URL(request.url).searchParams.get("otherUserId") ?? ""
    if (!otherUserId) return NextResponse.json({ error: "Missing chat participant" }, { status: 400 })
    const context = await getContext(otherUserId)
    if ("error" in context) return context.error
    const { conversation } = context.sharedAdminChat
      ? await getAdminConversation(context.patientId)
      : await supabaseAdmin.from("chat_conversation")
        .select("id").eq("doctor_id", context.doctorId).eq("patient_id", context.patientId).maybeSingle()
        .then(({ data, error }) => {
          if (error) throw error
          return { conversation: data, adminIds: [] as string[] }
        })
    if (!conversation) return NextResponse.json({ isTyping: false })
    const { data, error } = await supabaseAdmin.from("chat_typing_status")
      .select("doctor_typing, patient_typing, updated_at").eq("conversation_id", conversation.id).maybeSingle()
    if (error) throw error
    const fresh = data?.updated_at && Date.now() - new Date(data.updated_at).getTime() < 5000
    const isTyping = Boolean(fresh && (context.isDoctor ? data?.patient_typing : data?.doctor_typing))
    return NextResponse.json({ isTyping })
  } catch (error) {
    console.error("Unable to read chat typing status", error)
    return NextResponse.json({ error: "Unable to read typing status" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const otherUserId = typeof body.otherUserId === "string" ? body.otherUserId : ""
    if (!otherUserId || typeof body.isTyping !== "boolean") return NextResponse.json({ error: "Invalid typing status" }, { status: 400 })
    const context = await getContext(otherUserId)
    if ("error" in context) return context.error
    const now = new Date().toISOString()
    let conversation
    if (context.sharedAdminChat) {
      const group = context.role === "admin"
        ? await ensureAdminConversation(context.patientId)
        : await ensureAdminConversation(context.patientId)
      conversation = group.conversation
    } else {
      const conversationId = `conversation-${context.doctorId}-${context.patientId}`
      const { data, error } = await supabaseAdmin.from("chat_conversation")
        .upsert({ id: conversationId, doctor_id: context.doctorId, patient_id: context.patientId }, { onConflict: "doctor_id,patient_id" })
        .select("id").single()
      if (error) throw error
      conversation = data
    }
    if (!conversation) throw new Error("Unable to create chat conversation")
    const fields = context.isDoctor ? { doctor_typing: body.isTyping } : { patient_typing: body.isTyping }
    const { data: existing, error: readError } = await supabaseAdmin.from("chat_typing_status")
      .select("conversation_id").eq("conversation_id", conversation.id).maybeSingle()
    if (readError) throw readError
    const result = existing
      ? await supabaseAdmin.from("chat_typing_status").update({ ...fields, updated_at: now }).eq("conversation_id", conversation.id)
      : await supabaseAdmin.from("chat_typing_status").insert({ conversation_id: conversation.id, doctor_typing: context.isDoctor ? body.isTyping : false, patient_typing: context.isDoctor ? false : body.isTyping, updated_at: now })
    if (result.error) throw result.error
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error("Unable to update chat typing status", error)
    return NextResponse.json({ error: "Unable to update typing status" }, { status: 500 })
  }
}
