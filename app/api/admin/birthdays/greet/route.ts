import { validBranch } from "@/app/lib/branches-server"
import { Resend } from "resend"
import { NextRequest, NextResponse } from "next/server"
import { requirePatientAdmin } from "../../patient/access"
import { supabaseAdmin } from "@/utils/supabase/server"

function getTodayInManila() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date())
  const month = parts.find((part) => part.type === "month")?.value
  const day = parts.find((part) => part.type === "day")?.value
  return month && day ? `${month}-${day}` : ""
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!)
}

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
    const { data: patient, error } = await supabaseAdmin.from("clinic_patient")
      .select("id, name, email, birthdate")
      .eq("id", patientId)
      .eq("branch", branch)
      .maybeSingle()
    if (error) throw error
    if (!patient) return NextResponse.json({ success: false, error: "Patient not found." }, { status: 404 })
    if (!patient.email?.trim()) {
      return NextResponse.json({ success: false, error: "This patient has no email address on file." }, { status: 400 })
    }
    if (!patient.birthdate || patient.birthdate.slice(5, 10) !== getTodayInManila()) {
      return NextResponse.json({ success: false, error: "Birthday greetings can only be sent on the patient's birthday." }, { status: 400 })
    }

    const firstName = patient.name.trim().split(/\s+/)[0] || "there"
    const safeName = escapeHtml(firstName)
    const resend = new Resend(process.env.RESEND_API_KEY)
    const { error: emailError } = await resend.emails.send({
      from: "White Smile <noreply@whitesmile2000.com>",
      to: patient.email,
      subject: "Happy Birthday from White Smile Dental Clinic",
      html: `<div style="margin:0;background:#faf7f6;padding:32px 16px;font-family:Arial,sans-serif;color:#34252a"><div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #eee4e6;border-radius:16px;overflow:hidden"><div style="background:#6b1f35;padding:28px 32px;color:#ffffff"><p style="margin:0;font-size:12px;letter-spacing:1.5px">WHITE SMILE DENTAL CLINIC</p><h1 style="margin:16px 0 0;font-size:26px;font-weight:600">Happy Birthday!</h1></div><div style="padding:30px 32px;font-size:16px;line-height:1.7"><p style="margin:0 0 18px">Dear ${safeName},</p><p style="margin:0 0 18px">Everyone at White Smile Dental Clinic wishes you a lovely birthday, filled with good company and moments that make you smile.</p><p style="margin:0 0 18px">Thank you for trusting us with your care. May the year ahead bring you health, happiness, and plenty of reasons to smile.</p><p style="margin:24px 0 0">Warm wishes,<br /><strong>The White Smile Dental Clinic team</strong></p></div></div></div>`,
    })
    if (emailError) {
      console.error("Unable to send birthday greeting", emailError)
      return NextResponse.json({ success: false, error: "The birthday email could not be sent. Please try again." }, { status: 502 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Unable to send birthday greeting", error)
    return NextResponse.json({ success: false, error: "Unable to send birthday greeting." }, { status: 500 })
  }
}
