import { NextRequest, NextResponse } from "next/server"
import { getTomorrowAppointments, sendPatientReminders } from "@/app/lib/appointment-reminders"

export const runtime = "nodejs"

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 })
  }

  try {
    const appointments = await getTomorrowAppointments()
    const result = appointments.length
      ? await sendPatientReminders(appointments)
      : { sent: 0, skipped: 0, failed: [] as string[] }
    return NextResponse.json({ success: true, appointments: appointments.length, ...result })
  } catch (error) {
    console.error("Unable to send scheduled patient appointment reminders", error)
    return NextResponse.json({ error: "Unable to send patient appointment reminders." }, { status: 500 })
  }
}
