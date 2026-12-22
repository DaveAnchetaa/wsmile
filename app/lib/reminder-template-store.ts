import "server-only"
import { inArray } from "drizzle-orm"
import { db } from "@/index"
import { appointmentReminderTemplate as reminders } from "@/db/schema"
import { defaultReminder, parseReminder, type ReminderTemplate } from "@/lib/reminder-template"

export async function loadReminderTemplates(branches: string[]) {
  const templates = new Map(branches.map(branch => [branch, defaultReminder]))
  if (!templates.size) return templates
  const rows = await db.select().from(reminders).where(inArray(reminders.branch, [...templates.keys()]))
  for (const row of rows) {
    const template = parseReminder(row.template)
    if (!template) throw new Error("Invalid reminder template")
    templates.set(row.branch, template)
  }
  return templates
}

export async function saveReminderTemplate(branch: string, template: ReminderTemplate) {
  await db.insert(reminders).values({ branch, template }).onConflictDoUpdate({
    target: reminders.branch,
    set: { template, updatedAt: new Date() },
  })
}
