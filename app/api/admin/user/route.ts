import { NextRequest, NextResponse } from "next/server"
import { supabase } from "@/utils/supabase/client"

export async function GET(request: NextRequest) {
  const role = request.nextUrl.searchParams.get("role")

  try {
    let query = supabase
      .from("user")
      .select("id, name, email, role, image")
      .order("name", { ascending: true })

    if (role) query = query.eq("role", role)

    const { data, error } = await query

    if (error) throw error

    return NextResponse.json({ success: true, data }, { status: 200 })
  } catch (error) {
    console.error(error)
    return NextResponse.json(
      { success: false, error: "Unable to load users." },
      { status: 500 }
    )
  }
}
