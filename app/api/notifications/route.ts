import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextRequest, NextResponse } from "next/server"

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { data, error } = await supabaseAdmin
    .from("notification")
    .select("id, title, message, appointment_date, scheduled_for, created_at, read_at")
    .eq("recipient_id", session.user.id)
    .order("scheduled_for", { ascending: false })
    .limit(100)

  if (error) {
    console.error("Unable to load notifications", error)
    return NextResponse.json({ error: "Unable to load notifications" }, { status: 500 })
  }

  return NextResponse.json({ notifications: data ?? [] })
}

export async function PATCH(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  let body: { id?: unknown; markAll?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 })
  }

  const now = new Date().toISOString()
  let query = supabaseAdmin.from("notification").update({ read_at: now }).eq("recipient_id", session.user.id)
  if (body.markAll === true) query = query.is("read_at", null)
  else if (typeof body.id === "string") query = query.eq("id", body.id)
  else return NextResponse.json({ error: "A notification id is required" }, { status: 400 })

  const { error } = await query
  if (error) {
    console.error("Unable to update notification", error)
    return NextResponse.json({ error: "Unable to update notification" }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
