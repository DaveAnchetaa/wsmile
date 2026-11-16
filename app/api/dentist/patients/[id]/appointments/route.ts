import { randomUUID } from "crypto"
import { auth } from "@/app/lib/auth"
import { getAppointmentFee } from "@/app/lib/appointment-pricing"
import { DAILY_APPOINTMENT_LIMIT, isDailyAppointmentLimitError } from "@/app/lib/appointment-capacity"
import { isWithinClinicAppointmentHours } from "@/app/lib/appointment-hours"
import { logAdminAction } from "@/app/api/admin/audit-log"
import { dentistCanAccessPatient } from "../access"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextResponse } from "next/server"

const branches = ["sm", "gateway"]
const methods = ["in-person", "video"]
const priorities = ["urgent", "critical", "moderate", "routine"]

function parseFutureAppointmentDate(value: unknown) {
  if (typeof value !== "string") return null
  const date = new Date(value)
  if (Number.isNaN(date.valueOf()) || date <= new Date()) return null
  if (!isWithinClinicAppointmentHours(value)) return null
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date)
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ""
  const hour = Number(part("hour"))
  const minute = Number(part("minute"))
  if (minute % 30 !== 0) return null
  return date
}

function manilaDayRange(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date)
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? ""
  const start = new Date(`${part("year")}-${part("month")}-${part("day")}T00:00:00+08:00`)
  return { start: start.toISOString(), end: new Date(start.valueOf() + 24 * 60 * 60 * 1000).toISOString() }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "dentist") return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const { id: patientId } = await params
  try {
    if (!(await dentistCanAccessPatient(session.user.id, patientId))) {
      return NextResponse.json({ error: "Patient not found" }, { status: 404 })
    }

    const body = await request.json().catch(() => null) as Record<string, unknown> | null
    const appointmentDate = parseFutureAppointmentDate(body?.appointmentDate)
    const branch = typeof body?.branch === "string" ? body.branch.trim() : ""
    const method = typeof body?.method === "string" ? body.method.trim() : ""
    const treatment = typeof body?.treatment === "string" ? body.treatment.trim() : ""
    const priority = typeof body?.priority === "string" ? body.priority.trim().toLowerCase() : "routine"
    if (!appointmentDate || !branches.includes(branch) || !methods.includes(method) || !priorities.includes(priority) || !treatment || treatment.length > 160) {
      return NextResponse.json({ error: "Enter a future appointment between 7:00 AM and 7:00 PM on a 30-minute slot, plus a branch, visit method, priority, and treatment (up to 160 characters)." }, { status: 400 })
    }

    const day = manilaDayRange(appointmentDate)
    const [sameDayResult, slotResult] = await Promise.all([
      supabaseAdmin.from("appointment").select("id").eq("patient_id", patientId)
        .gte("appointment_date", day.start).lt("appointment_date", day.end)
        .not("status", "in", "(cancelled,completed,no_show)").limit(1).maybeSingle(),
      supabaseAdmin.from("appointment").select("id").eq("appointment_date", appointmentDate.toISOString())
        .eq("branch", branch).not("status", "in", "(cancelled,completed,no_show)").limit(1).maybeSingle(),
    ])
    if (sameDayResult.error) throw sameDayResult.error
    if (slotResult.error) throw slotResult.error
    if (sameDayResult.data) return NextResponse.json({ error: "This patient already has an active appointment on that date." }, { status: 409 })
    if (slotResult.data) return NextResponse.json({ error: "That time is already booked at this branch. Choose another time." }, { status: 409 })

    const appointmentId = `apt-${randomUUID().split("-")[0]}`
    const { data: appointment, error: appointmentError } = await supabaseAdmin.from("appointment").insert({
      id: appointmentId,
      patient_id: patientId,
      doctor: session.user.id,
      branch,
      treatment,
      method,
      appointment_date: appointmentDate.toISOString(),
      status: "pending",
      priority,
    }).select("id, appointment_date, branch, doctor, method, priority, status, treatment").single()
    if (appointmentError) {
      if (isDailyAppointmentLimitError(appointmentError)) {
        return NextResponse.json({ error: `This date is fully booked. The clinic accepts up to ${DAILY_APPOINTMENT_LIMIT} appointments per day.` }, { status: 409 })
      }
      throw appointmentError
    }

    const fee = getAppointmentFee(treatment)
    const { error: billingError } = await supabaseAdmin.from("billing").insert({
      id: `ws-${randomUUID().split("-")[0]}`,
      patient_id: patientId,
      appointment_id: appointment.id,
      bill: fee === null ? null : String(fee),
      status: "pending",
      payment_method: "unpaid",
    })
    if (billingError) {
      const { error: rollbackError } = await supabaseAdmin.from("appointment").delete().eq("id", appointment.id).eq("doctor", session.user.id)
      if (rollbackError) console.error("Unable to remove appointment after billing creation failed", rollbackError)
      throw billingError
    }

    await logAdminAction("Booked patient appointment", patientId)
    return NextResponse.json({ appointment }, { status: 201 })
  } catch (error) {
    console.error("Unable to book dentist appointment", error)
    return NextResponse.json({ error: "Unable to book appointment." }, { status: 500 })
  }
}
