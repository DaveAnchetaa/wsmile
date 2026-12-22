import { validBranch } from "@/app/lib/branches-server"
import { manilaBirthdayDate } from "@/app/lib/birthday-greetings"
import { NextRequest, NextResponse } from "next/server"
import { requirePatientAdmin } from "../patient/access"
import { supabaseAdmin } from "@/utils/supabase/server"

export async function GET(request: NextRequest) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied

    const branch = request.nextUrl.searchParams.get("branch") ?? ""
    if (!await validBranch(branch)) {
      return NextResponse.json({ success: false, error: "Choose a valid branch." }, { status: 400 })
    }

    const { data, error } = await supabaseAdmin.from("clinic_patient")
      .select("id, name, birthdate, phone, email, birthday_greeting_year")
      .eq("branch", branch)
      .not("birthdate", "is", null)
    if (error) throw error

    return NextResponse.json({ success: true, year: manilaBirthdayDate().year, birthdays: (data ?? []).sort((a, b) =>
      (a.birthdate ?? "").slice(5).localeCompare((b.birthdate ?? "").slice(5)) || a.name.localeCompare(b.name)
    ) })
  } catch (error) {
    console.error("Unable to load birthday report", error)
    return NextResponse.json({ success: false, error: "Unable to load birthday report." }, { status: 500 })
  }
}
