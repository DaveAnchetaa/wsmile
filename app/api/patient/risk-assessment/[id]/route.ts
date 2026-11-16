import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"

type Recommendation = { text: string; dueDate: string | null; status: "open" | "completed"; completedAt: string | null }

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "patient") return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const { id } = await params
  try {
    const body = await request.json()
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid recommendation update." }, { status: 400 })
    if (!Number.isInteger(body.index) || typeof body.completed !== "boolean") return NextResponse.json({ error: "A valid recommendation and status are required" }, { status: 400 })
    const { data: assessment, error } = await supabaseAdmin.from("patient_risk_assessment").select("recommendations")
      .eq("id", id).eq("patient_id", session.user.id).eq("published", true).maybeSingle()
    if (error) throw error
    if (!assessment) return NextResponse.json({ error: "Published care plan not found" }, { status: 404 })
    const storedRecommendations = Array.isArray(assessment.recommendations) ? assessment.recommendations as (Recommendation | string)[] : []
    const recommendations = storedRecommendations.map((item) => typeof item === "string"
      ? { text: item, dueDate: null, status: "open" as const, completedAt: null }
      : item)
    if (body.index < 0 || body.index >= recommendations.length) return NextResponse.json({ error: "Recommendation not found" }, { status: 404 })
    recommendations[body.index] = { ...recommendations[body.index], status: body.completed ? "completed" : "open", completedAt: body.completed ? new Date().toISOString() : null }
    const { error: updateError } = await supabaseAdmin.from("patient_risk_assessment").update({ recommendations }).eq("id", id).eq("patient_id", session.user.id).eq("published", true)
    if (updateError) throw updateError
    return NextResponse.json({ recommendations })
  } catch (error) {
    console.error("Unable to update preventive recommendation", error)
    return NextResponse.json({ error: "Unable to update recommendation" }, { status: 500 })
  }
}
