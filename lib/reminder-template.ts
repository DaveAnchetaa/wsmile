export const defaultReminder = {
  subject: "A reminder about your appointment at White Smile",
  heading: "A little reminder for your visit",
  subtitle: "We look forward to seeing you.",
  message: "This is a friendly reminder about your upcoming visit.",
  closing: "If you need to change your appointment, please contact White Smile Dental Clinic.",
}
export type ReminderTemplate = typeof defaultReminder
export const reminderFields = [
  ["subject", "Subject", 150],
  ["heading", "Heading", 100],
  ["subtitle", "Subtitle", 150],
  ["message", "Message", 1500],
  ["closing", "Closing note", 600],
] as const

export function parseReminder(value: unknown): ReminderTemplate | null {
  if (!value || typeof value !== "object") return null
  const template = { ...defaultReminder }
  for (const [key, , limit] of reminderFields) {
    const text = (value as Record<string, unknown>)[key]
    if (typeof text !== "string" || !text.trim() || text.length > limit) return null
    if (key === "subject" && /[\r\n]/.test(text)) return null
    template[key] = text.trim()
  }
  return template
}

export function patientReminderEmailHtml(patientName: string, appointments: { treatment: string; appointment_date: string; dentist: { name: string } | null }[], template = defaultReminder) {
  const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!)
  const rows = appointments.map((appointment) => {
    const date = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", weekday: "long", month: "long", day: "numeric" }).format(new Date(appointment.appointment_date))
    const time = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }).format(new Date(appointment.appointment_date))
    return `<tr><td style="padding:14px 12px;border-bottom:1px solid #eee2e6"><strong>${escape(appointment.treatment)}</strong><br><span style="color:#715963;font-size:13px">${date}${appointment.dentist ? ` · ${escape(appointment.dentist.name)}` : ""}</span></td><td style="padding:14px 12px;border-bottom:1px solid #eee2e6;text-align:right;white-space:nowrap">${time}</td></tr>`
  }).join("")
  return `<div style="background:#f8f4f5;padding:32px 16px;font-family:Arial,sans-serif;color:#3b1925"><div style="max-width:600px;margin:auto;background:#fff;border:1px solid #eee2e6;border-radius:16px;overflow:hidden"><div style="background:#6b1f35;padding:24px 30px;color:#fff"><div style="font-size:13px;letter-spacing:1px">WHITE SMILE DENTAL CLINIC</div><h1 style="margin:14px 0 4px;font-size:24px">${escape(template.heading)}</h1><div style="color:#f1dce3">${escape(template.subtitle)}</div></div><div style="padding:24px 30px"><p style="margin:0 0 18px">Hi ${escape(patientName)},<br>${escape(template.message).replace(/\r?\n/g, "<br>")}</p><table style="width:100%;border-collapse:collapse"><tbody>${rows}</tbody></table><p style="color:#715963;font-size:14px;line-height:1.6;margin:22px 0 0">${escape(template.closing).replace(/\r?\n/g, "<br>")}</p><p style="font-size:12px;color:#8d7a81;margin:22px 0 0">White Smile Dental Clinic</p></div></div></div>`
}
