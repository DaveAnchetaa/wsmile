import { validBranch } from "@/app/lib/branches-server"
import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/app/lib/auth"
import { getTomorrowAppointments, sendPatientReminders, type ClinicBranch } from "@/app/lib/appointment-reminders"
import { headers } from "next/headers"
import { loadReminderTemplates, saveReminderTemplate } from "@/app/lib/reminder-template-store"
import { parseReminder } from "@/lib/reminder-template"

async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return { response: NextResponse.json({ error: "Sign in to view reminders." }, { status: 401 }) }
  if (session.user.role !== "admin" || session.user.otp) return { response: NextResponse.json({ error: "Admin access is required." }, { status: 403 }) }
  return { user: session.user }
}

export async function GET(request: NextRequest) {
  const access = await requireAdmin()
  if ("response" in access) return access.response
  const branch = request.nextUrl.searchParams.get("branch") ?? ""
  if (!await validBranch(branch)) return NextResponse.json({ error: "Choose a valid clinic branch." }, { status: 400 })
  if (request.nextUrl.searchParams.has("template")) {
    try {
      const templates = await loadReminderTemplates([branch])
      return NextResponse.json(templates.get(branch), { headers: { "Cache-Control": "private, no-store" } })
    } catch {
      return NextResponse.json({ error: "Unable to load template." }, { status: 500 })
    }
  }
  try {
    const appointments = await getTomorrowAppointments(branch as ClinicBranch)
    return NextResponse.json({ appointments, date: appointments[0]?.appointment_date ?? null })
  } catch (error) {
    console.error("Unable to load appointment reminders", error)
    return NextResponse.json({ error: "Unable to load tomorrow's appointments." }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  const access = await requireAdmin()
  if ("response" in access) return access.response
  const branch = request.nextUrl.searchParams.get("branch") ?? ""
  if (!await validBranch(branch)) return NextResponse.json({ error: "Choose a valid clinic branch." }, { status: 400 })
  const template = parseReminder(await request.json().catch(() => null))
  if (!template) return NextResponse.json({ error: "Invalid template." }, { status: 400 })
  try {
    await saveReminderTemplate(branch, template)
    return NextResponse.json(template)
  } catch {
    return NextResponse.json({ error: "Unable to save template." }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const access = await requireAdmin()
  if ("response" in access) return access.response
  const body = await request.json().catch(() => null) as { branch?: unknown } | null
  if (!await validBranch(body?.branch)) return NextResponse.json({ error: "Choose a valid clinic branch." }, { status: 400 })
  try {
    const appointments = await getTomorrowAppointments(body!.branch as ClinicBranch)
    if (!appointments.length) return NextResponse.json({ error: "There are no appointments scheduled for tomorrow." }, { status: 400 })
    return NextResponse.json({ success: true, ...(await sendPatientReminders(appointments)) })
  } catch (error) {
    console.error("Unable to send patient appointment reminders", error)
    const message = error instanceof Error && error.message.startsWith("Email delivery is not configured")
      ? error.message
      : "Resend could not deliver the reminders. Check the email configuration and try again."
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
