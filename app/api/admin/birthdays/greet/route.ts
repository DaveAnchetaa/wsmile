import { validBranch } from "@/app/lib/branches-server"
import { sendBirthdayGreeting } from "@/app/lib/birthday-greetings"
import { NextRequest, NextResponse } from "next/server"
import { requirePatientAdmin } from "../../patient/access"

export async function POST(request: NextRequest) {
  const access = await requirePatientAdmin()
  if ("denied" in access) return access.denied

  const body = await request.json().catch(() => null) as { patientId?: unknown; branch?: unknown } | null
  const patientId = typeof body?.patientId === "string" ? body.patientId.trim() : ""
  const branch = typeof body?.branch === "string" ? body.branch : ""
  if (!patientId || !await validBranch(branch)) {
    return NextResponse.json({ success: false, error: "Choose a patient and valid branch." }, { status: 400 })
  }
  if (!process.env.RESEND_API_KEY) {
    return NextResponse.json({ success: false, error: "Email delivery is not configured." }, { status: 503 })
  }

  try {
    const status = await sendBirthdayGreeting(patientId, branch)
    if (status === "missing") return NextResponse.json({ error: "Patient not found." }, { status: 404 })
    if (status === "no-email") return NextResponse.json({ error: "This patient has no email address on file." }, { status: 400 })
    if (status === "not-today") return NextResponse.json({ error: "Greetings can only be sent on the patient's birthday." }, { status: 400 })
    return NextResponse.json({ success: true, alreadySent: status === "already-sent" })
  } catch (error) {
    console.error("Unable to send birthday greeting", error)
    return NextResponse.json({ success: false, error: "Unable to send birthday greeting." }, { status: 500 })
  }
}
