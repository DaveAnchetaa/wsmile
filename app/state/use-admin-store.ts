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

interface PatientIdentity {
    id: string;
    name: string;
    email: string | null;
    image: string | null;
    birthdate?: string | null;
}

interface Appointment {
    id: string;
    patient_id: string | null;
    clinic_patient_id: string | null;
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
    patient: PatientIdentity;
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
    patient_id: string | null;
    clinic_patient_id: string | null;
    bill: number | null;
    status: string;
    created_at: string;
    updated_at: string;
    appointment_id: string;
    payment_method: string;
    patient: PatientIdentity;
    appointment: Appointment;
}

interface AppointmentState {
    isFetching: boolean;
    appointment: Appointment[];
    audit: Audit[];
    count: number;
    dataCount: number;
    billing: Billing[];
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
    handleGetAllBilling: (branch: string) => Promise<void>;
    handleGetDailyRevenue: (branch: string) => Promise<void>;
    handleGetAllRevenue: (branch: string) => Promise<void>;
    handleGetPatientMetrics: (branch: string) => Promise<void>;
}

interface AuditFilters {
    search?: string;
    role?: string;
    status?: string;
    dateRange?: string;
}

export const UseAdminStore = create<AppointmentState>((set) => ({
    isFetching: false,
    appointment: [],
    audit: [],
    count: 0,
    dataCount: 0,
    billing: [],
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

    handleGetAllBilling: async (branch) => {
        set({ isFetching: true })

        try {
            const params = new URLSearchParams({ branch })
            const result = await fetch(`/api/admin/billing?${params.toString()}`)
            const res = await result.json()

            if (!result.ok || !Array.isArray(res.data)) {
                throw new Error(res.error || "Unable to load billing records.")
            }

            set({ billing: res.data })
        } catch (error) {
            set({ billing: [] })
            console.error("Unable to load billing records", error)
            toast.error(error instanceof Error ? error.message : "Unable to load billing records.")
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

}))
