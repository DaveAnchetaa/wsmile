import { NextRequest, NextResponse } from "next/server"
import { supabase } from "@/utils/supabase/client"

const monthFormatter = new Intl.DateTimeFormat("en-US", { month: "short" })

const getAge = (birthdate: string | null) => {
  if (!birthdate) return null
  const today = new Date()
  const date = new Date(`${birthdate}T00:00:00`)
  if (Number.isNaN(date.getTime())) return null
  let age = today.getFullYear() - date.getFullYear()
  const beforeBirthday = today < new Date(today.getFullYear(), date.getMonth(), date.getDate())
  if (beforeBirthday) age -= 1
  return age
}

const percentage = (value: number, total: number) => total === 0 ? 0 : (value / total) * 100

export async function GET(request: NextRequest) {
  const branch = request.nextUrl.searchParams.get("branch")?.trim()
  const days = Math.min(Math.max(Number(request.nextUrl.searchParams.get("days") ?? 30), 1), 365)

  if (!branch) {
    return NextResponse.json({ success: false, error: "Branch is required." }, { status: 400 })
  }

  const now = new Date()
  const currentStart = new Date(now)
  currentStart.setDate(currentStart.getDate() - days)
  const previousStart = new Date(currentStart)
  previousStart.setDate(previousStart.getDate() - days)
  const yearStart = new Date(now.getFullYear() - 1, 0, 1)

  try {
    const [{ data: appointments, error: appointmentsError }, { data: billing, error: billingError }] = await Promise.all([
      supabase
        .from("appointment")
        .select("id, patient_id, clinic_patient_id, doctor, treatment, status, appointment_date, patient_user:user!appointment_patient_id_user_id_fk(name, birthdate), clinic_patient:clinic_patient!appointment_clinic_patient_id_clinic_patient_id_fk(name, birthdate), doctor_user:user!appointment_doctor_user_id_fk(name, image)")
        .eq("branch", branch)
        .gte("appointment_date", yearStart.toISOString()),
      supabase
        .from("billing")
        .select("bill, status, paid_at, appointment:appointment!billing_appointment_id_appointment_id_fk!inner(branch)")
        .eq("appointment.branch", branch)
        .eq("status", "paid")
        .gte("paid_at", yearStart.toISOString()),
    ])

    if (appointmentsError) throw appointmentsError
    if (billingError) throw billingError

    const appointmentRows = appointments ?? []
    const billingRows = billing ?? []
    const isInRange = (value: string | null, start: Date, end: Date) => {
      if (!value) return false
      const date = new Date(value)
      return date >= start && date <= end
    }
    const currentAppointments = appointmentRows.filter((item) => isInRange(item.appointment_date, currentStart, now))
    const previousAppointments = appointmentRows.filter((item) => isInRange(item.appointment_date, previousStart, currentStart))
    const currentBilling = billingRows.filter((item) => isInRange(item.paid_at, currentStart, now))
    const previousBilling = billingRows.filter((item) => isInRange(item.paid_at, previousStart, currentStart))
    const sumBills = (rows: typeof billingRows) => rows.reduce((sum, item) => sum + Number(item.bill ?? 0), 0)
    const patientKey = (item: (typeof appointmentRows)[number]) =>
      item.clinic_patient_id
        ? `clinic:${item.clinic_patient_id}`
        : item.patient_id
          ? `user:${item.patient_id}`
          : null
    const patientIds = new Set(currentAppointments.map(patientKey).filter((id): id is string => id !== null))
    const previousPatientIds = new Set(previousAppointments.map(patientKey).filter((id): id is string => id !== null))

    const monthKeys = Array.from({ length: 12 }, (_, index) => {
      const date = new Date(now.getFullYear(), index, 1)
      return { date, key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}` }
    })
    const revenueData = monthKeys.map(({ date, key }) => ({
      month: monthFormatter.format(date).toUpperCase(),
      current: sumBills(billingRows.filter((item) => item.paid_at?.startsWith(key))),
      previous: sumBills(billingRows.filter((item) => item.paid_at?.startsWith(`${date.getFullYear() - 1}-${key.slice(5)}`))),
    }))

    const ageGroups = [
      { label: "18-35 years", min: 18, max: 35, color: "#dc2626" },
      { label: "36-50 years", min: 36, max: 50, color: "#f87171" },
      { label: "50+ years", min: 51, max: Infinity, color: "#dbe3ea" },
    ]
    const demographics = ageGroups.map((group) => ({
      label: group.label,
      value: [...patientIds].filter((id) => {
        const appointment = currentAppointments.find((item) => patientKey(item) === id)
        const userPatient = Array.isArray(appointment?.patient_user) ? appointment.patient_user[0] : appointment?.patient_user
        const clinicPatient = Array.isArray(appointment?.clinic_patient) ? appointment.clinic_patient[0] : appointment?.clinic_patient
        const patient = clinicPatient ?? userPatient
        const age = getAge(patient?.birthdate ?? null)
        return age !== null && age >= group.min && age <= group.max
      }).length,
      color: group.color,
    }))

    const treatments = new Map<string, number>()
    currentAppointments.forEach((item) => {
      const treatment = item.treatment?.trim() || "Unspecified"
      treatments.set(treatment, (treatments.get(treatment) ?? 0) + 1)
    })
    const treatmentPopularity = [...treatments.entries()]
      .sort((first, second) => second[1] - first[1])
      .slice(0, 6)
      .map(([label, value]) => ({ label, value }))

    const doctors = new Map<string, { name: string; image: string | null; total: number; completed: number }>()
    currentAppointments.forEach((item) => {
      const doctor = Array.isArray(item.doctor_user) ? item.doctor_user[0] : item.doctor_user
      const existing = doctors.get(item.doctor) ?? { name: doctor?.name ?? "Unknown practitioner", image: doctor?.image ?? null, total: 0, completed: 0 }
      existing.total += 1
      if (item.status === "completed") existing.completed += 1
      doctors.set(item.doctor, existing)
    })
    const clinicalPerformance = [...doctors.values()]
      .sort((first, second) => second.completed - first.completed)
      .slice(0, 5)
      .map((doctor) => ({
        name: doctor.name,
        image: doctor.image,
        completed: doctor.completed,
        total: doctor.total,
        percent: percentage(doctor.completed, doctor.total),
      }))

    return NextResponse.json({
      success: true,
      summary: {
        revenue: sumBills(currentBilling),
        previousRevenue: sumBills(previousBilling),
        activePatients: patientIds.size,
        previousActivePatients: previousPatientIds.size,
        treatmentSuccess: percentage(currentAppointments.filter((item) => item.status === "completed").length, currentAppointments.length),
        previousTreatmentSuccess: percentage(previousAppointments.filter((item) => item.status === "completed").length, previousAppointments.length),
        appointments: currentAppointments.length,
        previousAppointments: previousAppointments.length,
      },
      revenueData,
      demographics,
      treatmentPopularity,
      clinicalPerformance,
    })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ success: false, error: "Unable to load analytics." }, { status: 500 })
  }
}