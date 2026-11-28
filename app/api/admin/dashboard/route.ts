import { NextRequest, NextResponse } from "next/server"
import { requirePatientAdmin } from "../patient/access"
import { supabaseAdmin } from "@/utils/supabase/server"

export async function GET(request: NextRequest) {
  try {
    const access = await requirePatientAdmin()
    if ("denied" in access) return access.denied
    const params = request.nextUrl.searchParams
    const branch = params.get("branch") ?? ""
    const dateStart = params.get("dateStart") ?? ""
    const dateEnd = params.get("dateEnd") ?? ""
    const monthStart = params.get("monthStart") ?? ""
    const monthEnd = params.get("monthEnd") ?? ""
    const previousStart = params.get("previousStart") ?? ""
    const previousEnd = params.get("previousEnd") ?? ""
    if (!new Set(["sm", "gateway"]).has(branch) || [dateStart, dateEnd, monthStart, monthEnd, previousStart, previousEnd].some((value) => Number.isNaN(Date.parse(value)))) {
      return NextResponse.json({ success: false, error: "Choose a valid branch and date range." }, { status: 400 })
    }

    const [{ data: monthAppointments, error: appointmentsError }, { data: patients, error: patientsError }, { count: newPatientsCount, error: newPatientsError }, { data: recentInvoices, error: recentInvoicesError }, { data: priorInvoices, error: priorInvoicesError }] = await Promise.all([
      supabaseAdmin.from("clinic_appointment").select("id, clinic_patient_id, dentist_id, treatment, appointment_date, status, branch")
        .eq("branch", branch).gte("appointment_date", monthStart).lte("appointment_date", monthEnd).order("appointment_date"),
      supabaseAdmin.from("clinic_patient").select("id, name, photo_path, birthdate").eq("branch", branch),
      supabaseAdmin.from("clinic_patient").select("id", { count: "exact", head: true }).eq("branch", branch).gte("created_at", monthStart).lte("created_at", dateEnd),
      supabaseAdmin.from("clinic_billing").select("appointment_id, bill").eq("status", "paid").gte("updated_at", dateStart).lte("updated_at", dateEnd),
      supabaseAdmin.from("clinic_billing").select("appointment_id, bill").eq("status", "paid").gte("updated_at", previousStart).lte("updated_at", previousEnd),
    ])
    if (appointmentsError) throw appointmentsError
    if (patientsError) throw patientsError
    if (newPatientsError) throw newPatientsError
    if (recentInvoicesError) throw recentInvoicesError
    if (priorInvoicesError) throw priorInvoicesError

    const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]))
    const dentistIds = [...new Set((monthAppointments ?? []).map((appointment) => appointment.dentist_id))]
    const { data: dentists, error: dentistsError } = dentistIds.length
      ? await supabaseAdmin.from("user").select("id, name, image").in("id", dentistIds)
      : { data: [], error: null }
    if (dentistsError) throw dentistsError
    const dentistById = new Map((dentists ?? []).map((dentist) => [dentist.id, dentist]))
    const appointments = (monthAppointments ?? []).flatMap((appointment) => {
      const patient = patientById.get(appointment.clinic_patient_id)
      if (!patient) return []
      const visitDate = new Date(appointment.appointment_date)
      if (visitDate < new Date(dateStart) || visitDate > new Date(dateEnd)) return []
      const dentist = dentistById.get(appointment.dentist_id)
      return [{
        ...appointment,
        patient: { name: patient.name, image: null },
        doctor: dentist ? { name: dentist.name, image: dentist.image } : null,
      }]
    })

    const invoiceAppointmentIds = [...new Set([...(recentInvoices ?? []), ...(priorInvoices ?? [])].map((invoice) => invoice.appointment_id))]
    const { data: invoiceAppointments, error: invoiceAppointmentsError } = invoiceAppointmentIds.length
      ? await supabaseAdmin.from("clinic_appointment").select("id, branch").in("id", invoiceAppointmentIds)
      : { data: [], error: null }
    if (invoiceAppointmentsError) throw invoiceAppointmentsError
    const invoiceAppointmentById = new Map((invoiceAppointments ?? []).map((appointment) => [appointment.id, appointment]))
    const branchRevenue = (invoices: { appointment_id: string; bill: string | null }[] | null) => (invoices ?? []).reduce((total, invoice) => {
      return invoiceAppointmentById.get(invoice.appointment_id)?.branch === branch ? total + Number(invoice.bill ?? 0) : total
    }, 0)
    const dailyRevenue = branchRevenue(recentInvoices)
    const previousRevenue = branchRevenue(priorInvoices)
    const eligibleAppointments = appointments.filter((item) => !["cancelled", "no_show"].includes(item.status))
    const completedAppointments = eligibleAppointments.filter((item) => item.status === "completed").length
    const selectedMonth = new Date(monthEnd).getUTCMonth() + 1
    const birthdays = (patients ?? []).filter((patient) => Number(patient.birthdate?.slice(5, 7)) === selectedMonth).length

    return NextResponse.json({ success: true, appointments, appointmentDates: (monthAppointments ?? []).filter((item) => item.status !== "cancelled").map((item) => item.appointment_date), stats: {
      dailyRevenue,
      revenuePercentage: previousRevenue > 0 ? ((dailyRevenue - previousRevenue) / previousRevenue) * 100 : dailyRevenue > 0 ? 100 : 0,
      newPatients: newPatientsCount ?? 0,
      completionRate: eligibleAppointments.length ? (completedAppointments / eligibleAppointments.length) * 100 : 0,
      birthdays,
    } })
  } catch (error) {
    console.error("Unable to load dashboard data", error)
    return NextResponse.json({ success: false, error: "Unable to load dashboard data." }, { status: 500 })
  }
}
