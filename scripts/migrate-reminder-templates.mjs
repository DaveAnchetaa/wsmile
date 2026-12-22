// Run once with node --env-file=.env scripts/migrate-reminder-templates.mjs
import { readFile } from "node:fs/promises"
import postgres from "postgres"
import { createClient } from "@supabase/supabase-js"
import { defaultReminder, parseReminder } from "../lib/reminder-template.ts"
import { ADMIN_BRANCHES } from "../app/lib/admin-branch.ts"

const storage = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY).storage
const bucket = "whitesmile-reminder-template"
const file = "appointment.json"
const buckets = await storage.listBuckets({ search: bucket })
if (buckets.error) throw buckets.error
let template = defaultReminder
if (buckets.data.some(item => item.name === bucket)) {
  const files = await storage.from(bucket).list("", { search: file })
  if (files.error) throw files.error
  if (files.data.some(item => item.name === file)) {
    const download = await storage.from(bucket).download(file)
    if (download.error) throw download.error
    template = parseReminder(JSON.parse(await download.data.text()))
    if (!template) throw new Error("Invalid legacy template")
  }
}

const migration = await readFile(new URL("../drizzle/0003_branch_reminder_templates.sql", import.meta.url), "utf8")
const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1 })
try {
  const count = await sql.begin(async tx => {
    for (const statement of migration.split("--> statement-breakpoint")) await tx.unsafe(statement)
    const custom = await tx`select value from clinic_branch`
    const branches = [...ADMIN_BRANCHES, ...custom]
    for (const { value } of branches) {
      await tx`insert into appointment_reminder_template (branch, template)
        values (${value}, ${tx.json(template)}) on conflict (branch) do nothing`
    }
    const rows = await tx`select branch, template from appointment_reminder_template`
    if (!branches.every(({ value }) => rows.some(row => row.branch === value && parseReminder(row.template)))) {
      throw new Error("Missing or invalid branch template")
    }
    return branches.length
  })
  console.log("Verified branches:", count, "Source:", template === defaultReminder ? "default" : "existing saved template")
} finally {
  await sql.end()
}
