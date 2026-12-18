import { create } from "zustand"

export type DentistDashboard = {
  summary: {
    activePatients: number
    completedAppointments: number
    pendingPatients: number
    todayVisits: number
  }
  patients: Array<{ id: string; image: string | null; lastVisit: string | null; name: string; status: string }>
  recentActivity: Array<{ action: string; created_at: string; patient: { name: string } | null }>
  trend: Array<{ date: string; patients: number }>
}

export type DentistAppointment = {
  appointmentDate: string
  id: string
  method: string | null
  patient: { id: string; image: string | null; name: string }
  status: string
  treatment: string | null
}

export type DentistPatientPriority = "urgent" | "critical" | "moderate" | "routine"

export type DentistPatient = {
  email: string
  id: string
  image: string | null
  lastVisit: string | null
  name: string
  priority: DentistPatientPriority
  status: string
}

type DentistPatientsList = {
  patients: DentistPatient[]
  summary: {
    activePatients: number
    highPriority: number
    todayVisits: number
  }
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

const emptyDashboard: DentistDashboard = {
  summary: { activePatients: 0, completedAppointments: 0, pendingPatients: 0, todayVisits: 0 },
  patients: [],
  recentActivity: [],
  trend: [],
}

const emptyPatients: DentistPatientsList = {
  patients: [],
  summary: { activePatients: 0, highPriority: 0, todayVisits: 0 },
  pagination: { page: 1, limit: 8, total: 0, totalPages: 1 },
}

type DentistState = {
  dashboard: DentistDashboard
  dashboardError: string
  isFetchingDashboard: boolean
  handleGetDashboard: () => Promise<void>
  handleGetSchedule: (start: string, end: string) => Promise<void>
  isFetchingSchedule: boolean
  schedule: DentistAppointment[]
  scheduleError: string
  handleGetPatients: (params?: {
    page?: number
    search?: string
    priority?: DentistPatientPriority | null
  }) => Promise<void>
  isFetchingPatients: boolean
  patientsError: string
  patientsList: DentistPatientsList
}

export const UseDentistStore = create<DentistState>((set) => ({
  dashboard: emptyDashboard,
  dashboardError: "",
  isFetchingDashboard: false,
  isFetchingSchedule: false,
  schedule: [],
  scheduleError: "",
  isFetchingPatients: false,
  patientsError: "",
  patientsList: emptyPatients,

  handleGetDashboard: async () => {
    set({ dashboardError: "", isFetchingDashboard: true })

    try {
      const response = await fetch("/api/dentist/dashboard")
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error ?? "Unable to load dashboard data")
      }

      set({ dashboard: data })
    } catch (error) {
      console.error("Dentist dashboard request failed", error)
      set({ dashboard: emptyDashboard, dashboardError: "" })
    } finally {
      set({ isFetchingDashboard: false })
    }
  },

  handleGetSchedule: async (start, end) => {
    set({ isFetchingSchedule: true, scheduleError: "" })

    try {
      const params = new URLSearchParams({ start, end })
      const response = await fetch(`/api/dentist/schedule?${params.toString()}`)
      const data = await response.json()

      if (!response.ok) throw new Error(data.error ?? "Unable to load schedule")
      set({ schedule: data.appointments })
    } catch (error) {
      console.error("Dentist schedule request failed", error)
      set({ schedule: [], scheduleError: "" })
    } finally {
      set({ isFetchingSchedule: false })
    }
  },

  handleGetPatients: async ({ page = 1, search = "", priority = null } = {}) => {
    set({ isFetchingPatients: true, patientsError: "" })

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "8",
        search,
      })
      if (priority) params.set("priority", priority)

      const response = await fetch(`/api/dentist/patients?${params.toString()}`)
      const data = await response.json()

      if (!response.ok) throw new Error(data.error ?? "Unable to load patients")

      set({
        patientsList: {
          patients: data.patients ?? [],
          summary: data.summary ?? emptyPatients.summary,
          pagination: data.pagination ?? emptyPatients.pagination,
        },
      })
    } catch (error) {
      console.error("Dentist patients request failed", error)
      set({ patientsList: emptyPatients, patientsError: "" })
    } finally {
      set({ isFetchingPatients: false })
    }
  },
}))
