import { supabaseAdmin } from "@/utils/supabase/server"
import { defaultReminder, parseReminder, type ReminderTemplate } from "@/lib/reminder-template"

const bucket = "whitesmile-reminder-template"
const filename = "appointment.json"

async function hasBucket() {
  const { data, error } = await supabaseAdmin.storage.listBuckets({ search: bucket })
  if (error) throw error
  return data.some(item => item.name === bucket)
}

export async function loadReminderTemplate() {
  if (!(await hasBucket())) return defaultReminder
  const storage = supabaseAdmin.storage.from(bucket)
  const files = await storage.list("", { search: filename })
  if (files.error) throw files.error
  if (!files.data.some(file => file.name === filename)) return defaultReminder
  const { data, error } = await storage.download(filename)
  if (error) throw error
  const template = parseReminder(JSON.parse(await data.text()))
  if (!template) throw new Error("Invalid reminder template")
  return template
}

export async function saveReminderTemplate(template: ReminderTemplate) {
  if (!(await hasBucket())) {
    const { error } = await supabaseAdmin.storage.createBucket(bucket, { public: false })
    if (error) throw error
  }
  const { error } = await supabaseAdmin.storage.from(bucket).upload(filename, Buffer.from(JSON.stringify(template)), {
    contentType: "application/json", upsert: true, cacheControl: "0",
  })
  if (error) throw error
}
