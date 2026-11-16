import { Resend } from "resend"
import { NextRequest, NextResponse } from "next/server"
import { supabaseAdmin } from "@/utils/supabase/server"

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return NextResponse.json({ error: "Email is not configured" }, { status: 503 })
  const resend = new Resend(apiKey)
  const { data: reminders, error } = await supabaseAdmin.from("notification")
    .select("id, recipient_id, appointment_id, appointment_date, message")
    .eq("notification_type", "appointment_reminder")
    .lte("scheduled_for", new Date().toISOString())
    .is("email_sent_at", null).limit(100)
  if (error) {
    console.error("Unable to load due appointment emails", error)
    return NextResponse.json({ error: "Unable to load reminders" }, { status: 500 })
  }
  let sent = 0
  const failures: string[] = []
  for (const reminder of reminders ?? []) {
    const [{ data: appointment }, { data: recipient }] = await Promise.all([
      supabaseAdmin.from("appointment").select("status, patient_id, appointment_date").eq("id", reminder.appointment_id).maybeSingle(),
      supabaseAdmin.from("user").select("id, name, email, role").eq("id", reminder.recipient_id).maybeSingle(),
    ])
    if (!appointment || appointment.patient_id !== reminder.recipient_id || appointment.status === "cancelled" || appointment.status === "completed" || appointment.status === "no_show" || !recipient || recipient.role !== "patient" || !recipient.email) {
      await supabaseAdmin.from("notification").delete().eq("id", reminder.id)
      continue
    }
    const when = new Intl.DateTimeFormat("en-PH", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Manila" }).format(new Date(appointment.appointment_date ?? reminder.appointment_date))
    const result = await resend.emails.send({
      from: "White Smile <noreply@whitesmile2000.com>", to: recipient.email,
      subject: "Appointment reminder for tomorrow",
      html: `<div style="font-family:Arial,sans-serif;color:#1f2937"><h2>Hi ${escapeHtml(recipient.name ?? "there")},</h2><p>This is a reminder about your dental appointment tomorrow, <strong>${escapeHtml(when)}</strong>.</p><p>${escapeHtml(reminder.message)}</p><p>Please contact the clinic if you need to change or cancel your appointment.</p><p>White Smile Dental Clinic</p></div>`,
    })
    if (result.error) { failures.push(reminder.id); console.error("Appointment reminder email failed", result.error); continue }
    const { error: markError } = await supabaseAdmin.from("notification").update({ email_sent_at: new Date().toISOString() }).eq("id", reminder.id).is("email_sent_at", null)
    if (markError) { failures.push(reminder.id); console.error("Unable to mark reminder as sent", markError) }
    else sent += 1
  }
  return NextResponse.json({ sent, failed: failures.length })
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character)
}
