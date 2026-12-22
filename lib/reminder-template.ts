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
