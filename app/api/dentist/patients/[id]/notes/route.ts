import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { dentistCanAccessPatient } from "../access"
import { logAdminAction } from "@/app/api/admin/audit-log"

async function getContext(params: Promise<{ id: string }>) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  const { id } = await params
  if (!(await dentistCanAccessPatient(session.user.id, id))) {
    return { error: NextResponse.json({ error: "Patient not found" }, { status: 404 }) }
  }
  return { patientId: id, userId: session.user.id }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error
    const body = await request.json()
    const content = typeof body.content === "string" ? body.content.trim() : ""
    if (!content || content.length > 5000) return NextResponse.json({ error: "A note of up to 5,000 characters is required" }, { status: 400 })

    const { data, error } = await supabaseAdmin.from("patient_note").insert({
      id: crypto.randomUUID(), patient_id: context.patientId, doctor_id: context.userId, content,
    }).select().single()
    if (error) throw error
    await logAdminAction("Added patient note", context.patientId)
    return NextResponse.json({ note: data }, { status: 201 })
  } catch (error) {
    console.error("Unable to create patient note", error)
    return NextResponse.json({ error: "Unable to create note" }, { status: 500 })
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error
    const body = await request.json()
    const noteId = typeof body.id === "string" ? body.id : ""
    const content = typeof body.content === "string" ? body.content.trim() : ""
    if (!noteId || !content || content.length > 5000) return NextResponse.json({ error: "A valid note is required" }, { status: 400 })

    const { data, error } = await supabaseAdmin.from("patient_note").update({ content, updated_at: new Date().toISOString() })
      .eq("id", noteId).eq("patient_id", context.patientId).select().maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({ error: "Note not found" }, { status: 404 })
    await logAdminAction("Updated patient note", context.patientId)
    return NextResponse.json({ note: data })
  } catch (error) {
    console.error("Unable to update patient note", error)
    return NextResponse.json({ error: "Unable to update note" }, { status: 500 })
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error
    const { searchParams } = new URL(request.url)
    const noteId = searchParams.get("noteId")
    if (!noteId) return NextResponse.json({ error: "A note ID is required" }, { status: 400 })
    const { data, error } = await supabaseAdmin.from("patient_note").delete().eq("id", noteId).eq("patient_id", context.patientId).select("id").maybeSingle()
    if (error) throw error
    if (data) await logAdminAction("Deleted patient note", context.patientId)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error("Unable to delete patient note", error)
    return NextResponse.json({ error: "Unable to delete note" }, { status: 500 })
  }
}
