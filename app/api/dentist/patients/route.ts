import { auth } from "@/app/lib/auth"
import { supabaseAdmin } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { NextRequest, NextResponse } from "next/server"

const PRIORITIES = ["urgent", "critical", "moderate", "routine"] as const

type Priority = (typeof PRIORITIES)[number]

type AppointmentRow = {
  appointment_date: string | null
  patient_id: string
  status: string
  priority: string | null
  patient:
    | { id: string; image: string | null; name: string; email: string }
    | Array<{ id: string; image: string | null; name: string; email: string }>
    | null
}

type PatientRow = {
  email: string
  id: string
  image: string | null
  lastVisit: string | null
  name: string
  priority: Priority
  status: string
}

function getPatient(patient: AppointmentRow["patient"]) {
  return Array.isArray(patient) ? patient[0] ?? null : patient
}

function asPriority(value: string | null): Priority {
  return PRIORITIES.includes(value as Priority) ? (value as Priority) : "routine"
}

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const searchParams = request.nextUrl.searchParams
  const page = Number(searchParams.get("page")) || 1
  const limit = Number(searchParams.get("limit")) || 8
  const search = searchParams.get("search")?.trim().toLowerCase() ?? ""
  const priorityFilter = searchParams.get("priority")?.trim().toLowerCase() ?? ""

  try {
    const { data, error } = await supabaseAdmin
      .from("appointment")
      .select(
        "appointment_date, patient_id, status, priority, patient:user!appointment_patient_id_user_id_fk(id, image, name, email)",
      )
      .eq("doctor", session.user.id)
      .order("appointment_date", { ascending: false })

    if (error) throw error

    const appointments = (data ?? []) as unknown as AppointmentRow[]
    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    const patientsById = new Map<string, PatientRow>()

    const priorityRank: Record<Priority, number> = { critical: 0, urgent: 1, moderate: 2, routine: 3 }
    for (const appointment of appointments) {
      const patient = getPatient(appointment.patient)
      if (!patient) continue
      const priority = asPriority(appointment.priority)
      const isActive = !["cancelled", "completed", "no_show"].includes(appointment.status)
      const current = patientsById.get(appointment.patient_id)
      const currentIsActive = current && !["cancelled", "completed", "no_show"].includes(current.status)
      if (current && !(isActive && !currentIsActive) && !(isActive && currentIsActive && priorityRank[priority] < priorityRank[current.priority])) continue
      patientsById.set(appointment.patient_id, {
        email: patient.email,
        id: appointment.patient_id,
        image: patient.image,
        lastVisit: appointment.appointment_date,
        name: patient.name,
        priority,
        status: appointment.status,
      })
    }

    const allPatients = [...patientsById.values()]
    const filteredPatients = allPatients.filter((patient) => {
      const matchesSearch = !search || patient.name.toLowerCase().includes(search) || patient.email.toLowerCase().includes(search)
      const matchesPriority =
        !priorityFilter ||
        (PRIORITIES.includes(priorityFilter as Priority) && patient.priority === priorityFilter)
      return matchesSearch && matchesPriority
    }).sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || (b.lastVisit ?? "").localeCompare(a.lastVisit ?? ""))

    const total = filteredPatients.length
    const totalPages = Math.max(1, Math.ceil(total / limit))
    const currentPage = Math.min(Math.max(1, page), totalPages)
    const from = (currentPage - 1) * limit

    return NextResponse.json({
      patients: filteredPatients.slice(from, from + limit),
      summary: {
        activePatients: allPatients.length,
        highPriority: allPatients.filter(
          (patient) => patient.priority === "urgent" || patient.priority === "critical",
        ).length,
        todayVisits: appointments.filter((appointment) => {
          if (!appointment.appointment_date) return false
          if (["cancelled", "no_show"].includes(appointment.status)) return false
          const visit = new Date(appointment.appointment_date)
          return visit >= startOfToday && visit < endOfToday
        }).length,
      },
      pagination: {
        page: currentPage,
        limit,
        total,
        totalPages,
      },
    })
  } catch (error) {
    console.error("Unable to load doctor patients", error)
    return NextResponse.json({ error: "Unable to load patients" }, { status: 500 })
  }
}
