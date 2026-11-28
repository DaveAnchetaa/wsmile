import { NextRequest, NextResponse } from "next/server"
import { requirePatientAdmin } from "../patient/access"
import { supabaseAdmin } from "@/utils/supabase/server"

type Visit = {
  id: string
  clinic_patient_id: string
  dentist_id: string
  treatment: string
  appointment_date: string
  status: string
  branch: string
}
type Invoice = { appointment_id: string; bill: string | null; updated_at: string }

function rangeMonths(start: Date, end: Date) {
  const months: { label: string; key: string }[] = []
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1)
  const limit = new Date(end.getFullYear(), end.getMonth(), 1)
  while (cursor <= limit) {
    months.push({
      key: `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`,
      label: cursor.toLocaleString("en-US", { month: "short", year: "2-digit" }),
    })
    cursor.setMonth(cursor.getMonth() + 1)
  }
  return months
}

function ageOn(birthdate: string, at: Date) {
  const born = new Date(`${birthdate}T00:00:00Z`)
  let age = at.getUTCFullYear() - born.getUTCFullYear()
  if (at.getUTCMonth() < born.getUTCMonth() || (at.getUTCMonth() === born.getUTCMonth() && at.getUTCDate() < born.getUTCDate())) age -= 1
  return age >= 0 && age < 125 ? age : null
}

export async function GET(request: NextRequest) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const branch = request.nextUrl.searchParams.get("branch") ?? ""
    const days = Number(request.nextUrl.searchParams.get("days"))
    if (!new Set(["sm", "gateway"]).has(branch) || ![30, 90, 180, 365].includes(days)) {
      return NextResponse.json({ success: false, error: "Choose a valid branch and reporting period." }, { status: 400 })
    }

    const now = new Date()
    const currentStart = new Date(now)
    currentStart.setDate(currentStart.getDate() - days)
    const previousEnd = new Date(currentStart.getTime() - 1)
    const previousStart = new Date(previousEnd)
    previousStart.setDate(previousStart.getDate() - days)
    const currentStartIso = currentStart.toISOString()
    const nowIso = now.toISOString()
    const previousStartIso = previousStart.toISOString()
    const previousEndIso = previousEnd.toISOString()

    const [{ data: currentVisits, error: currentVisitsError }, { data: previousVisits, error: previousVisitsError }, { data: patientRows, error: patientError }, { data: currentInvoices, error: currentInvoicesError }, { data: previousInvoices, error: previousInvoicesError }] = await Promise.all([
      supabaseAdmin.from("clinic_appointment").select("id, clinic_patient_id, dentist_id, treatment, appointment_date, status, branch")
        .eq("branch", branch).gte("appointment_date", currentStartIso).lte("appointment_date", nowIso),
      supabaseAdmin.from("clinic_appointment").select("id, clinic_patient_id, dentist_id, treatment, appointment_date, status, branch")
        .eq("branch", branch).gte("appointment_date", previousStartIso).lte("appointment_date", previousEndIso),
      supabaseAdmin.from("clinic_patient").select("id, birthdate").eq("branch", branch),
      supabaseAdmin.from("clinic_billing").select("appointment_id, bill, updated_at").eq("status", "paid").gte("updated_at", currentStartIso).lte("updated_at", nowIso),
      supabaseAdmin.from("clinic_billing").select("appointment_id, bill, updated_at").eq("status", "paid").gte("updated_at", previousStartIso).lte("updated_at", previousEndIso),
    ])
    if (currentVisitsError) throw currentVisitsError
    if (previousVisitsError) throw previousVisitsError
    if (patientError) throw patientError
    if (currentInvoicesError) throw currentInvoicesError
    if (previousInvoicesError) throw previousInvoicesError

    const allInvoiceIds = [...new Set([...(currentInvoices ?? []), ...(previousInvoices ?? [])].map((invoice) => invoice.appointment_id))]
    const { data: invoiceAppointments, error: invoiceAppointmentsError } = allInvoiceIds.length
      ? await supabaseAdmin.from("clinic_appointment").select("id, branch").in("id", allInvoiceIds)
      : { data: [], error: null }
    if (invoiceAppointmentsError) throw invoiceAppointmentsError
    const invoiceAppointmentBranch = new Map((invoiceAppointments ?? []).map((item) => [item.id, item.branch]))
    const revenue = (invoices: Invoice[] | null) => (invoices ?? []).reduce((sum, invoice) => (
      invoiceAppointmentBranch.get(invoice.appointment_id) === branch ? sum + Number(invoice.bill ?? 0) : sum
    ), 0)

    const visits = (currentVisits ?? []) as Visit[]
    const previous = (previousVisits ?? []) as Visit[]
    const eligible = (items: Visit[]) => items.filter((item) => !["cancelled", "no_show"].includes(item.status))
    const completion = (items: Visit[]) => {
      const eligibleVisits = eligible(items)
      return eligibleVisits.length ? eligibleVisits.filter((item) => item.status === "completed").length / eligibleVisits.length * 100 : 0
    }
    const currentRevenue = revenue(currentInvoices)
    const previousRevenue = revenue(previousInvoices)

    const currentMonths = rangeMonths(currentStart, now)
    const previousMonths = rangeMonths(previousStart, previousEnd)
    const currentMonthly = new Map(currentMonths.map((month) => [month.key, 0]))
    const previousMonthly = new Map(previousMonths.map((month) => [month.key, 0]))
    const allInvoices = [...(currentInvoices ?? []).map((invoice) => ({ ...invoice, updatedAt: new Date(invoice.updated_at), period: "current" as const })), ...(previousInvoices ?? []).map((invoice) => ({ ...invoice, updatedAt: new Date(invoice.updated_at), period: "previous" as const }))]
    for (const invoice of allInvoices) {
      if (invoiceAppointmentBranch.get(invoice.appointment_id) !== branch) continue
      const key = `${invoice.updatedAt.getFullYear()}-${String(invoice.updatedAt.getMonth() + 1).padStart(2, "0")}`
      const values = invoice.period === "current" ? currentMonthly : previousMonthly
      if (values.has(key)) values.set(key, (values.get(key) ?? 0) + Number(invoice.bill ?? 0))
    }
    const revenueData = currentMonths.map((month, index) => ({
      month: month.label,
      current: currentMonthly.get(month.key) ?? 0,
      previous: [...previousMonthly.values()][index] ?? 0,
    }))

    const ageGroups = [
      { label: "0–17", color: "#0ea5e9", min: 0, max: 17 },
      { label: "18–39", color: "#14b8a6", min: 18, max: 39 },
      { label: "40–59", color: "#f59e0b", min: 40, max: 59 },
      { label: "60+", color: "#8b5cf6", min: 60, max: 124 },
    ]
    const demographics = ageGroups.map((group) => ({
      label: group.label,
      color: group.color,
      value: (patientRows ?? []).filter((patient) => {
        if (!patient.birthdate) return false
        const age = ageOn(patient.birthdate, now)
        return age !== null && age >= group.min && age <= group.max
      }).length,
    }))

    const treatments = new Map<string, number>()
    for (const visit of visits) {
      if (["cancelled", "no_show"].includes(visit.status)) continue
      const name = visit.treatment.trim() || "Unspecified"
      treatments.set(name, (treatments.get(name) ?? 0) + 1)
    }
    const treatmentPopularity = [...treatments.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 6)

    const dentistIds = [...new Set(visits.map((visit) => visit.dentist_id))]
    const { data: dentistRows, error: dentistError } = dentistIds.length
      ? await supabaseAdmin.from("user").select("id, name, image").in("id", dentistIds)
      : { data: [], error: null }
    if (dentistError) throw dentistError
    const clinicalPerformance = (dentistRows ?? []).map((dentist) => {
      const assigned = visits.filter((visit) => visit.dentist_id === dentist.id && !["cancelled", "no_show"].includes(visit.status))
      const completed = assigned.filter((visit) => visit.status === "completed").length
      return { name: dentist.name, image: dentist.image, completed, total: assigned.length, percent: assigned.length ? completed / assigned.length * 100 : 0 }
    }).sort((a, b) => b.percent - a.percent || b.completed - a.completed).slice(0, 5)

    const currentActive = new Set(eligible(visits).map((visit) => visit.clinic_patient_id)).size
    const previousActive = new Set(eligible(previous).map((visit) => visit.clinic_patient_id)).size
    return NextResponse.json({ success: true, data: {
      summary: {
        revenue: currentRevenue,
        previousRevenue,
        activePatients: currentActive,
        previousActivePatients: previousActive,
        treatmentSuccess: completion(visits),
        previousTreatmentSuccess: completion(previous),
        appointments: visits.length,
        previousAppointments: previous.length,
      },
      revenueData,
      demographics,
      treatmentPopularity,
      clinicalPerformance,
    } })
  } catch (error) {
    console.error("Unable to load analytics", error)
    return NextResponse.json({ success: false, error: "Unable to load analytics." }, { status: 500 })
  }
}
