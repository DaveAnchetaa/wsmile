import "server-only"
import { Resend } from "resend"
import { and, eq, sql } from "drizzle-orm"
import { db } from "@/index"
import { clinicPatient } from "@/db/schema"

export function manilaBirthdayDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now)
  const get = (key: string) => parts.find(part => part.type === key)!.value
  return { year: Number(get("year")), monthDay: get("month") + "-" + get("day") }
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

export async function sendBirthdayGreeting(patientId: string, branch?: string, today = manilaBirthdayDate()) {
  if (!process.env.RESEND_API_KEY) throw new Error("Email delivery is not configured.")
  const resend = new Resend(process.env.RESEND_API_KEY)
  return db.transaction(async tx => {
    const [patient] = await tx.select({
      name: clinicPatient.name, email: clinicPatient.email, birthdate: clinicPatient.birthdate,
      lastYear: clinicPatient.birthdayGreetingYear,
    }).from(clinicPatient).where(and(
      eq(clinicPatient.id, patientId), branch ? eq(clinicPatient.branch, branch) : undefined,
    )).for("update")
    if (!patient) return "missing"
    if (!patient.email?.trim()) return "no-email"
    if (patient.birthdate?.slice(5) !== today.monthDay) return "not-today"
    if (patient.lastYear === today.year) return "already-sent"

    const safeName = escapeHtml(patient.name.trim().split(/\s+/)[0] || "there")
    const { error, data } = await resend.emails.send({
      from: "White Smile <noreply@whitesmile2000.com>",
      to: patient.email.trim(),
      subject: "Happy Birthday from White Smile Dental Clinic",
      html: `<div style="margin:0;background:#faf7f6;padding:32px 16px;font-family:Arial,sans-serif;color:#34252a"><div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #eee4e6;border-radius:16px;overflow:hidden"><div style="background:#6b1f35;padding:28px 32px;color:#ffffff"><p style="margin:0;font-size:12px;letter-spacing:1.5px">WHITE SMILE DENTAL CLINIC</p><h1 style="margin:16px 0 0;font-size:26px;font-weight:600">Happy Birthday!</h1></div><div style="padding:30px 32px;font-size:16px;line-height:1.7"><p style="margin:0 0 18px">Dear ${safeName},</p><p style="margin:0 0 18px">Everyone at White Smile Dental Clinic wishes you a lovely birthday, filled with good company and moments that make you smile.</p><p style="margin:0 0 18px">Thank you for trusting us with your care. May the year ahead bring you health, happiness, and plenty of reasons to smile.</p><p style="margin:24px 0 0">Warm wishes,<br /><strong>The White Smile Dental Clinic team</strong></p></div></div></div>`,
    }, { idempotencyKey: "birthday/" + today.year + "/" + patientId })
    if (error || !data?.id) throw new Error("Birthday greeting was not accepted.")
    await tx.update(clinicPatient).set({
      birthdayGreetingYear: today.year, updatedAt: sql`${clinicPatient.updatedAt}`,
    }).where(eq(clinicPatient.id, patientId))
    return "sent"
  })
}

export async function sendTodaysBirthdays() {
  if (!process.env.RESEND_API_KEY) throw new Error("Email delivery is not configured.")
  const today = manilaBirthdayDate()
  const patients = await db.select({ id: clinicPatient.id }).from(clinicPatient).where(and(
    sql`to_char(${clinicPatient.birthdate}, 'MM-DD') = ${today.monthDay}`,
    sql`trim(${clinicPatient.email}) <> ''`,
    sql`${clinicPatient.birthdayGreetingYear} is distinct from ${today.year}`,
  ))
  const result = { sent: 0, skipped: 0, failed: 0 }
  for (const patient of patients) {
    try {
      const status = await sendBirthdayGreeting(patient.id, undefined, today)
      if (status === "sent") result.sent++
      else result.skipped++
    } catch {
      result.failed++
    }
  }
  return result
}
