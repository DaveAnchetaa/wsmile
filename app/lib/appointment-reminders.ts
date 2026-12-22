import { loadReminderTemplates } from "./reminder-template-store"
import { patientReminderEmailHtml } from "@/lib/reminder-template"
import { supabaseAdmin } from "@/utils/supabase/server"
import { Resend } from "resend"

export type ClinicBranch = string

export type ReminderAppointment = {
  id: string
  treatment: string
  appointment_date: string
  status: string
  branch: ClinicBranch
  patient: { id: string; name: string; email: string | null; photoUrl: string | null }
  dentist: { name: string } | null
}

function manilaDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date)
}

export function tomorrowRange(now = new Date()) {
  const tomorrow = new Date(`${manilaDate(now)}T00:00:00+08:00`)
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
  const nextDay = new Date(tomorrow)
  nextDay.setUTCDate(nextDay.getUTCDate() + 1)
  return { from: tomorrow.toISOString(), to: nextDay.toISOString(), date: manilaDate(tomorrow) }
}

export async function getTomorrowAppointments(branch?: ClinicBranch) {
  const { from, to } = tomorrowRange()
  let query = supabaseAdmin.from("clinic_appointment")
    .select("id, clinic_patient_id, dentist_name, treatment, appointment_date, status, branch")
    .gte("appointment_date", from).lt("appointment_date", to)
    .not("status", "in", "(cancelled,completed,no_show)")
    .order("appointment_date")
  if (branch) query = query.eq("branch", branch)
  const { data, error } = await query
  if (error) throw error
  const rows = data ?? []
  if (!rows.length) return []
  const { data: patients, error: patientsError } = await supabaseAdmin.from("clinic_patient").select("id, name, email, photo_path").in("id", [...new Set(rows.map((row) => row.clinic_patient_id))])
  if (patientsError) throw patientsError
  const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]))
  const photoUrlByPatient = new Map<string, string>()
  await Promise.all((patients ?? []).filter((patient) => patient.photo_path).map(async (patient) => {
    const { data, error: photoError } = await supabaseAdmin.storage.from("patient-photos").createSignedUrl(patient.photo_path, 60 * 60)
    if (photoError) {
      console.error(`Unable to sign patient photo for ${patient.id}`, photoError)
      return
    }
    photoUrlByPatient.set(patient.id, data.signedUrl)
  }))
  return rows.flatMap((row) => {
    const patient = patientById.get(row.clinic_patient_id)
    if (!patient) return []
    return [{
      id: row.id,
      treatment: row.treatment,
      appointment_date: row.appointment_date,
      status: row.status,
      branch: row.branch as ClinicBranch,
      patient: { id: patient.id, name: patient.name, email: patient.email, photoUrl: photoUrlByPatient.get(patient.id) ?? null },
      dentist: { name: row.dentist_name },
    }]
  }) as ReminderAppointment[]
}

export async function sendPatientReminders(appointments: ReminderAppointment[]) {
  if (!process.env.RESEND_API_KEY) throw new Error("Email delivery is not configured. Add RESEND_API_KEY to the server environment.")
  const templates = await loadReminderTemplates(appointments.map(appointment => appointment.branch))
  const resend = new Resend(process.env.RESEND_API_KEY)
  const byPatient = new Map<string, ReminderAppointment[]>()
  for (const appointment of appointments) {
    const key = JSON.stringify([appointment.branch, appointment.patient.id])
    const visits = byPatient.get(key) ?? []
    visits.push(appointment)
    byPatient.set(key, visits)
  }

  let sent = 0
  let skipped = 0
  const failed: string[] = []
  for (const visits of byPatient.values()) {
    const template = templates.get(visits[0].branch)!
    const patient = visits[0].patient
    if (!patient.email?.trim()) {
      skipped++
      continue
    }
    const { error } = await resend.emails.send({
      from: "White Smile <noreply@whitesmile2000.com>",
      to: patient.email,
      subject: template.subject,
      html: patientReminderEmailHtml(patient.name, visits, template),
    })
    if (error) {
      failed.push(patient.email)
      console.error(`Unable to send appointment reminder to ${patient.email}`, error)
    } else {
      sent++
    }
  }
  return { sent, skipped, failed }
}
