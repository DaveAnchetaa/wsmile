import { toast } from "sonner";
import { create } from "zustand";

interface User {
    name: string;
    email: string;
    emailVerified: boolean;
    image: string | null;
    id: string;
    role: string;
}

interface UserOption extends User {
    email: string;
    image: string | null;
}

interface Appointment {
    id: string;
    patientId: string;
    treatment: string;
    method: string;
    last_visit: string;
    appointment_date: string;
    status: string;
    priority: string;
    symptoms?: { painLevel: number; painDuration: string; swelling: boolean; fever: boolean; bleeding: boolean; injury: boolean; brokenTooth: boolean; breathingOrSwallowingDifficulty: boolean; description: string } | null;
    branch: string;
    createdAt: string;
    updatedAt: string;
    patient: User;
    doctor: User | null;
}

interface Audit {
    id: string;
    performed_by: string;
    patient_id: string | null;
    status: string;
    created_at: string;
    updated_at: string;
    action: string;
    user: User | null;
    admin: User;
}

interface Billing {
    id: string;
    patient_id: string;
    bill: number | null;
    status: string;
    created_at: string;
    updated_at: string;
    appointment_id: string;
    payment_method: string;
    patient: User;
    appointment: Appointment;
}

interface AppointmentState {
    isFetching: boolean;
    appointment: Appointment[];
    audit: Audit[];
    count: number;
    dataCount: number;
    billing: Billing[];
    patients: UserOption[];
    dentists: UserOption[];
    dailyRevenue: number;
    revenuePercentage: number;
    yesterdayRevenue: number;
    revenue: number;
    newPatients: number;
    appointmentsToday: number;
    retentionRate: number;
    completionRate: number;
    urgentAlerts: number;
    todayActivity: number;
    criticalEvents: number;
    mostActiveUser: { name: string; image?: string; actions: number } | null;
    handleGetAllAppointments: (branch: string, start?: string, end?: string) => Promise<void>;
    handleGetAllAudit: (page: number, filters?: AuditFilters) => Promise<void>;
    handleGetAllPatient: (page: number, branch: string) => Promise<void>;
    handleGetAllBilling: (branch: string) => Promise<void>;
    handleGetDailyRevenue: (branch: string) => Promise<void>;
    handleGetAllRevenue: (branch: string) => Promise<void>;
    handleGetPatientMetrics: (branch: string) => Promise<void>;
    handleGetUsers: () => Promise<void>;
    handleCreateAppointment: (payload: {
        patient_id: string;
        doctor: string;
        branch: string;
        treatment: string;
        method: string;
        appointment_date: string;
        last_visit: string | null;
        priority: string;
    }) => Promise<void>;
    handleAddPatientAppointment: (payload: {
        page: number;
        branch: string;
        patient_id: string;
        doctor: string;
        treatment: string;
        method: string;
        appointment_date: string;
        priority: string;
    }) => Promise<void>;
    handleUpdateAppointment: (payload: {
        id: string;
        doctor: string;
        treatment: string;
        branch: string;
        appointment_date: string;
        status: string;
        method: string;
        priority: string;
        page: number;
    }) => Promise<void>;
}

interface AuditFilters {
    search?: string;
    role?: string;
    status?: string;
    dateRange?: string;
}

export const UseAdminStore = create<AppointmentState>((set, get) => ({
    isFetching: false,
    appointment: [],
    audit: [],
    count: 0,
    dataCount: 0,
    billing: [],
    patients: [],
    dentists: [],
    dailyRevenue: 0,
    revenuePercentage: 0,
    yesterdayRevenue: 0,
    revenue: 0,
    newPatients: 0,
    appointmentsToday: 0,
    retentionRate: 0,
    completionRate: 0,
    urgentAlerts: 0,
    todayActivity: 0,
    criticalEvents: 0,
    mostActiveUser: null,

    handleGetAllAppointments: async (branch, start, end) => {
        set({ isFetching: true })

        try {
            const params = new URLSearchParams({ branch })
            if (start && end) {
                params.set("start", start)
                params.set("end", end)
            }
            const result = await fetch(`/api/admin/appointment?${params.toString()}`)
            const res = await result.json()

            if (!result.ok || !Array.isArray(res.data)) {
                throw new Error(res.error || "Unable to load appointments.")
            }

            set({ appointment: res.data })
        } catch (error) {
            set({ appointment: [] })
            console.error("Unable to load appointments", error)
            toast.error(error instanceof Error ? error.message : "Unable to load appointments.")
        } finally {
            set({ isFetching: false })
        }
    },

    handleGetAllAudit: async (page, filters = {}) => {
        set({ isFetching: true })

        try {
            const params = new URLSearchParams({
                page: page.toString(),
                limit: "10",
                search: filters.search || "",
                role: filters.role || "all",
                status: filters.status || "all",
                dateRange: filters.dateRange || "all",
            })
            const result = await fetch(`/api/admin/audit?${params.toString()}`)
            const res = await result.json()

            set({ audit: res.data })
            set({ count: res.pagination.totalPages })
            set({ dataCount: res.pagination.total })
            set({
                todayActivity: res.summary.todayActivity,
                criticalEvents: res.summary.criticalEvents,
                mostActiveUser: res.summary.mostActiveUser,
            })
        } catch (error) {
            console.log(error)
        } finally {
            set({ isFetching: false })
        }
    },

    handleGetAllPatient: async (page, branch) => {
        set({ isFetching: true })

        try {
            const result = await fetch(`/api/admin/patient?page=${page}&limit=10&branch=${branch}`)
            const res = await result.json()

            if (!result.ok || !Array.isArray(res.data) || !res.pagination) {
                throw new Error(res.error || "Unable to load patient appointments.")
            }

            set({
                appointment: res.data,
                count: res.pagination.totalPages,
                dataCount: res.pagination.total,
            })
        } catch (error) {
            set({ appointment: [], count: 0, dataCount: 0 })
            console.error("Unable to load patient appointments", error)
            toast.error(error instanceof Error ? error.message : "Unable to load patient appointments.")
        } finally {
            set({ isFetching: false })
        }
    },

    handleGetAllBilling: async (branch) => {
        set({ isFetching: true })

        try {
            const params = new URLSearchParams({ branch })
            const result = await fetch(`/api/admin/billing?${params.toString()}`)

            const res = await result.json()

            set({ billing: res.data })
        } catch (error) {
            console.log(error)
        } finally {
            set({ isFetching: false })
        }
    },

    handleGetDailyRevenue: async (branch) => {
        try {
            const result = await fetch(`/api/admin/revenue?branch=${branch}`)
            const res = await result.json()

            set({ dailyRevenue: res.revenue })
            set({ revenuePercentage: res.revenuePercentage })
            set({ yesterdayRevenue: res.yesterdayRevenue })
        } catch (error) {
            console.log(error)
        }
    },

    handleGetAllRevenue: async (branch) => {
        try {
            const result = await fetch(`/api/admin/revenue/all?branch=${branch}`)

            const res = await result.json()

            set({ revenue: res.revenue })
        } catch (error) {
            console.log(error)
        }
    },

    handleGetPatientMetrics: async (branch) => {
        try {
            const result = await fetch(`/api/admin/patient/metrics?branch=${branch}`)
            const res = await result.json()

            set({
                newPatients: res.metrics.newPatients,
                appointmentsToday: res.metrics.appointmentsToday,
                retentionRate: res.metrics.retentionRate,
                completionRate: res.metrics.completionRate,
                urgentAlerts: res.metrics.urgentAlerts,
            })
        } catch (error) {
            console.log(error)
        }
    },

    handleGetUsers: async () => {
        try {
            const [patientsResponse, dentistsResponse] = await Promise.all([
                fetch("/api/admin/user?role=patient"),
                fetch("/api/admin/user?role=dentist"),
            ])

            if (!patientsResponse.ok || !dentistsResponse.ok) {
                throw new Error("Unable to load users.")
            }

            const [patientsResult, dentistsResult] = await Promise.all([
                patientsResponse.json(),
                dentistsResponse.json(),
            ])

            set({
                patients: patientsResult.data ?? [],
                dentists: dentistsResult.data ?? [],
            })
        } catch (error) {
            console.log(error)
            throw error
        }
    },

    handleCreateAppointment: async (payload) => {
        const response = await fetch("/api/admin/appointment", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        })

        const result = await response.json()
        if (!response.ok) {
            const message = result.error || "Unable to add patient."
            toast.error(message)
            throw new Error(message)
        }

        toast.success(result.message || "Appointment booked successfully.")
    },

    handleAddPatientAppointment: async ({ page, branch, patient_id, doctor, treatment, method, appointment_date, priority }) => {
        try {
            const response = await fetch("/api/admin/appointment", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    patient_id,
                    doctor,
                    branch,
                    treatment,
                    method,
                    appointment_date,
                    last_visit: null,
                    priority,
                }),
            })

            const result = await response.json()
            if (!response.ok) {
                const message = result.error || "Unable to add patient."
                toast.error(message)
                throw new Error(message)
            }

            toast.success(result.message || "Appointment booked successfully.")

            await Promise.all([
                get().handleGetAllPatient(page, branch),
                get().handleGetPatientMetrics(branch),
            ])
        } catch (error) {
            console.log(error)
            throw error
        }
    },

    handleUpdateAppointment: async ({ id, doctor, treatment, branch, appointment_date, status, method, priority, page }) => {
        const response = await fetch("/api/admin/appointment", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id, doctor, treatment, branch, appointment_date, status, method, priority }),
        })

        const result = await response.json()
        if (!response.ok) {
            const message = result.error || "Unable to update appointment."
            toast.error(message)
            throw new Error(message)
        }

        toast.success(result.message || "Appointment updated successfully.")

        await Promise.all([
            get().handleGetAllPatient(page, branch),
            get().handleGetPatientMetrics(branch),
        ])
    },
}))
