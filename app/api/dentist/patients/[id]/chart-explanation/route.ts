import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { dentistCanAccessPatient } from "../access"
import { logAdminAction } from "@/app/api/admin/audit-log"

const MAX_EXPLANATION_LENGTH = 2000

async function getContext(params: Promise<{ id: string }>) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  const { id } = await params
  if (!(await dentistCanAccessPatient(session.user.id, id))) {
    return { error: NextResponse.json({ error: "Patient not found" }, { status: 404 }) }
  }
  return { patientId: id, userId: session.user.id }
}

async function readContent(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return { error: NextResponse.json({ error: "A valid explanation is required" }, { status: 400 }) }
  }
  const content = typeof body === "object" && body !== null && "content" in body && typeof body.content === "string"
    ? body.content.trim()
    : ""
  if (!content || content.length > MAX_EXPLANATION_LENGTH) {
    return { error: NextResponse.json({ error: "An explanation of up to 2,000 characters is required" }, { status: 400 }) }
  }
  return { content }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error
    const parsed = await readContent(request)
    if ("error" in parsed) return parsed.error

    const { data, error } = await supabaseAdmin.from("patient_chart_explanation").insert({
      patient_id: context.patientId,
      content: parsed.content,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    }).select().single()
    if (error) throw error
    await logAdminAction("Added dental chart explanation", context.patientId)
    return NextResponse.json({ explanation: data }, { status: 201 })
  } catch (error) {
    console.error("Unable to add dental chart explanation", error)
    return NextResponse.json({ error: "Unable to save explanation" }, { status: 500 })
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error
    const parsed = await readContent(request)
    if ("error" in parsed) return parsed.error

    const { data, error } = await supabaseAdmin.from("patient_chart_explanation")
      .update({ content: parsed.content, updated_by: context.userId, updated_at: new Date().toISOString() })
      .eq("patient_id", context.patientId).select().maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({ error: "Explanation not found" }, { status: 404 })
    await logAdminAction("Updated dental chart explanation", context.patientId)
    return NextResponse.json({ explanation: data })
  } catch (error) {
    console.error("Unable to update dental chart explanation", error)
    return NextResponse.json({ error: "Unable to save explanation" }, { status: 500 })
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await getContext(params)
    if ("error" in context) return context.error
    const { error } = await supabaseAdmin.from("patient_chart_explanation")
      .delete().eq("patient_id", context.patientId)
    if (error) throw error
    await logAdminAction("Cleared dental chart explanation", context.patientId)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error("Unable to clear dental chart explanation", error)
    return NextResponse.json({ error: "Unable to clear explanation" }, { status: 500 })
  }
}
