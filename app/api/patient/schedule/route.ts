import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { randomUUID } from "crypto"
import { headers } from "next/headers"
import { NextRequest, NextResponse } from "next/server"
import { getAppointmentFee } from "@/app/lib/appointment-pricing"
import { DAILY_APPOINTMENT_LIMIT, isDailyAppointmentLimitError } from "@/app/lib/appointment-capacity"
import { isWithinClinicAppointmentHours } from "@/app/lib/appointment-hours"

const branches = ["sm", "gateway"]
const methods = ["in-person", "video"]
const treatments = ["Consultation", "Panoramic X-ray", "Checkup / Clean", "Dental concern"]
const painDurations = ["today", "1-2 days", "3-7 days", "more than a week", "not applicable"]
type Symptoms = { painLevel: number; painDuration: string; swelling: boolean; fever: boolean; bleeding: boolean; injury: boolean; brokenTooth: boolean; breathingOrSwallowingDifficulty: boolean; description: string }

function parseSymptoms(value: unknown): Symptoms | null {
  if (!value || typeof value !== "object") return null
  const input = value as Record<string, unknown>
  if (!Number.isInteger(input.painLevel) || Number(input.painLevel) < 0 || Number(input.painLevel) > 10 || !painDurations.includes(String(input.painDuration))) return null
  const flags = ["swelling", "fever", "bleeding", "injury", "brokenTooth", "breathingOrSwallowingDifficulty"]
  if (flags.some((key) => typeof input[key] !== "boolean") || typeof input.description !== "string" || input.description.length > 1000) return null
  return { painLevel: Number(input.painLevel), painDuration: String(input.painDuration), swelling: input.swelling as boolean, fever: input.fever as boolean, bleeding: input.bleeding as boolean, injury: input.injury as boolean, brokenTooth: input.brokenTooth as boolean, breathingOrSwallowingDifficulty: input.breathingOrSwallowingDifficulty as boolean, description: input.description.trim() }
}

function suggestPriority(s: Symptoms) {
  if (s.breathingOrSwallowingDifficulty || (s.swelling && s.fever) || (s.injury && s.bleeding)) return "critical"
  if (s.painLevel >= 7 || s.swelling || s.fever || s.bleeding || s.injury || (s.brokenTooth && s.painLevel >= 4)) return "urgent"
  if (s.painLevel >= 1 || s.brokenTooth) return "moderate"
  return "routine"
}

async function patientSession() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  if (session.user.role !== "patient") return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) }
  return { patientId: session.user.id }
}

function validAppointmentDate(value: unknown) {
  if (typeof value !== "string") return null
  const date = new Date(value)
  if (Number.isNaN(date.valueOf()) || date <= new Date()) return null
  if (!isWithinClinicAppointmentHours(value)) return null
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date)
  const part = (type: string) => parts.find((item) => item.type === type)?.value
  const hour = Number(part("hour"))
  const minute = Number(part("minute"))
  const minutes = hour * 60 + minute
  if (minute % 30 !== 0) return null
  return date
}

function manilaDayRange(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date)
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ""
  const start = new Date(`${part("year")}-${part("month")}-${part("day")}T00:00:00+08:00`)
  return { start: start.toISOString(), end: new Date(start.valueOf() + 24 * 60 * 60 * 1000).toISOString() }
}

async function hasAppointmentThatDay(patientId: string, date: Date, excludeId?: string) {
  const range = manilaDayRange(date)
  let query = supabaseAdmin.from("appointment").select("id").eq("patient_id", patientId)
    .gte("appointment_date", range.start).lt("appointment_date", range.end)
    .not("status", "in", "(cancelled,completed,no_show)")
  if (excludeId) query = query.neq("id", excludeId)
  const { data, error } = await query.limit(1).maybeSingle()
  if (error) throw error
  return Boolean(data)
}

async function hasBookedSlot(date: Date, branch: string, excludeId?: string) {
  let query = supabaseAdmin.from("appointment").select("id")
    .eq("appointment_date", date.toISOString())
    .eq("branch", branch)
    .not("status", "in", "(cancelled,completed,no_show)")
  if (excludeId) query = query.neq("id", excludeId)
  const { data, error } = await query.limit(1).maybeSingle()
  if (error) throw error
  return Boolean(data)
}

export async function GET(request: NextRequest) {
  const access = await patientSession()
  if (access.error) return access.error
  const start = request.nextUrl.searchParams.get("start")
  const end = request.nextUrl.searchParams.get("end")
  const from = start ? new Date(start) : null
  const to = end ? new Date(end) : null
  if (!from || !to || Number.isNaN(from.valueOf()) || Number.isNaN(to.valueOf()) || from >= to) return NextResponse.json({ error: "A valid schedule date range is required" }, { status: 400 })
  try {
    const [scheduleResult, pendingResult] = await Promise.all([
      supabaseAdmin.from("appointment")
      .select("id, appointment_date, branch, method, status, treatment, priority, symptoms, doctor_user:user!appointment_doctor_user_id_fk(id, name, image)")
      .eq("patient_id", access.patientId).gte("appointment_date", from.toISOString()).lt("appointment_date", to.toISOString())
      .order("appointment_date", { ascending: true }),
      supabaseAdmin.from("appointment").select("id, appointment_date").eq("patient_id", access.patientId)
        .eq("status", "pending").gt("appointment_date", new Date().toISOString()).order("appointment_date", { ascending: true }).limit(1).maybeSingle(),
    ])
    if (scheduleResult.error) throw scheduleResult.error
    if (pendingResult.error) throw pendingResult.error
    return NextResponse.json({ canBook: !pendingResult.data, pendingAppointmentDate: pendingResult.data?.appointment_date ?? null, appointments: (scheduleResult.data ?? []).flatMap((row) => {
      const dentist = Array.isArray(row.doctor_user) ? row.doctor_user[0] ?? null : row.doctor_user
      return row.appointment_date ? [{ id: row.id, appointmentDate: row.appointment_date, branch: row.branch, method: row.method, status: row.status, treatment: row.treatment, priority: row.priority, dentist }] : []
    }) })
  } catch (error) {
    console.error("Unable to load patient schedule", error)
    return NextResponse.json({ error: "Unable to load schedule" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const access = await patientSession()
  if (access.error) return access.error
  try {
    const body = await request.json()
    const symptoms = parseSymptoms(body.symptoms)
    const appointmentDate = validAppointmentDate(body.appointmentDate)
    if (!appointmentDate || !branches.includes(body.branch) || !methods.includes(body.method) || !treatments.includes(body.treatment) || !symptoms) {
      return NextResponse.json({ error: "Choose a future appointment between 7:00 AM and 7:00 PM, on a 30-minute slot, and complete the symptom questions." }, { status: 400 })
    }
    const { data: pendingAppointment, error: pendingError } = await supabaseAdmin.from("appointment")
      .select("id, appointment_date").eq("patient_id", access.patientId).eq("status", "pending")
      .gt("appointment_date", new Date().toISOString()).limit(1).maybeSingle()
    if (pendingError) throw pendingError
    if (pendingAppointment) return NextResponse.json({ error: "You already have a pending appointment. Please wait for the clinic to confirm or review it before booking another." }, { status: 409 })
    if (await hasAppointmentThatDay(access.patientId, appointmentDate)) {
      return NextResponse.json({ error: "You already have an appointment on this day. Choose a different date." }, { status: 409 })
    }
    if (await hasBookedSlot(appointmentDate, body.branch)) {
      return NextResponse.json({ error: "This time is already booked at this branch. Choose another time or branch." }, { status: 409 })
    }
    const { data, error } = await supabaseAdmin.from("appointment").insert({
      id: `apt-${randomUUID().split("-")[0]}`, patient_id: access.patientId,
      branch: body.branch, treatment: body.treatment, method: body.method,
      appointment_date: appointmentDate.toISOString(), status: "pending", priority: suggestPriority(symptoms), symptoms,
    }).select("id, appointment_date, branch, method, status, treatment, priority, doctor_user:user!appointment_doctor_user_id_fk(id, name, image)").single()
    if (error) {
      if (isDailyAppointmentLimitError(error)) {
        return NextResponse.json({ error: `This date is fully booked. The clinic accepts up to ${DAILY_APPOINTMENT_LIMIT} appointments per day. Choose another date.` }, { status: 409 })
      }
      throw error
    }
    const fee = getAppointmentFee(body.treatment)
    if (fee !== null) {
      const { error: billingError } = await supabaseAdmin.from("billing").insert({
        id: `ws-${randomUUID().split("-")[0]}`,
        patient_id: access.patientId,
        appointment_id: data.id,
        bill: String(fee),
        status: "pending",
        payment_method: "unpaid",
      })
      if (billingError) {
        const { error: rollbackError } = await supabaseAdmin.from("appointment").delete().eq("id", data.id).eq("patient_id", access.patientId)
        if (rollbackError) {
          console.error("Unable to remove appointment after billing creation failed", rollbackError)
          throw new Error("The appointment was created, but its invoice could not be saved. Contact the clinic before booking again.")
        }
        throw billingError
      }
    }
    return NextResponse.json({ appointment: data }, { status: 201 })
  } catch (error) {
    console.error("Unable to book patient appointment", error)
    return NextResponse.json({ error: "Unable to book appointment" }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const access = await patientSession()
  if (access.error) return access.error
  try {
    const body = await request.json()
    if (typeof body.id !== "string") return NextResponse.json({ error: "Appointment ID is required." }, { status: 400 })
    const { data: existing, error: lookupError } = await supabaseAdmin.from("appointment").select("id, doctor, branch, appointment_date, status").eq("id", body.id).eq("patient_id", access.patientId).maybeSingle()
    if (lookupError) throw lookupError
    if (!existing) return NextResponse.json({ error: "Appointment not found." }, { status: 404 })
    if (body.action === "cancel" && existing.status === "confirmed") return NextResponse.json({ error: "Confirmed appointments cannot be cancelled. Please contact the clinic." }, { status: 409 })
    if (existing.status === "cancelled" || existing.status === "completed" || existing.status === "no_show" || !existing.appointment_date || new Date(existing.appointment_date) <= new Date()) return NextResponse.json({ error: "This appointment can no longer be changed." }, { status: 409 })
    if (body.action === "cancel") {
      const { error } = await supabaseAdmin.from("appointment").update({ status: "cancelled" }).eq("id", existing.id).eq("patient_id", access.patientId)
      if (error) throw error
      return NextResponse.json({ ok: true })
    }
    const appointmentDate = validAppointmentDate(body.appointmentDate)
    if (!appointmentDate || !branches.includes(body.branch) || !methods.includes(body.method) || !treatments.includes(body.treatment)) return NextResponse.json({ error: "Choose a future time between 7 AM and 7 PM, a branch, and appointment type." }, { status: 400 })
    if (await hasAppointmentThatDay(access.patientId, appointmentDate, existing.id)) return NextResponse.json({ error: "You already have another appointment on this day. Choose a different date." }, { status: 409 })
    if (await hasBookedSlot(appointmentDate, body.branch, existing.id)) return NextResponse.json({ error: "This time is already booked at this branch. Choose another time or branch." }, { status: 409 })
    const { error } = await supabaseAdmin.from("appointment").update({ branch: body.branch, treatment: body.treatment, method: body.method, appointment_date: appointmentDate.toISOString() }).eq("id", existing.id).eq("patient_id", access.patientId)
    if (error) {
      if (isDailyAppointmentLimitError(error)) {
        return NextResponse.json({ error: `This date is fully booked. The clinic accepts up to ${DAILY_APPOINTMENT_LIMIT} appointments per day. Choose another date.` }, { status: 409 })
      }
      throw error
    }
    const fee = getAppointmentFee(body.treatment)
    if (fee !== null) {
      const { data: billingRecord, error: billingLookupError } = await supabaseAdmin.from("billing")
        .select("id, status").eq("appointment_id", existing.id).order("created_at", { ascending: true }).limit(1).maybeSingle()
      if (billingLookupError) throw billingLookupError
      if (billingRecord?.status.toLowerCase() !== "paid") {
        const { error: billingError } = billingRecord
          ? await supabaseAdmin.from("billing").update({ bill: String(fee) }).eq("id", billingRecord.id)
          : await supabaseAdmin.from("billing").insert({
              id: `ws-${randomUUID().split("-")[0]}`,
              patient_id: access.patientId,
              appointment_id: existing.id,
              bill: String(fee),
              status: "pending",
              payment_method: "unpaid",
            })
        if (billingError) throw billingError
      }
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("Unable to update patient appointment", error)
    return NextResponse.json({ error: "Unable to update appointment" }, { status: 500 })
  }
}
