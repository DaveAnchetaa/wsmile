export type MockUser = {
  id: string
  name: string
  email: string
  image: string | null
  role: string
}

export type MockAppointment = {
  id: string
  patient_id: string | null
  clinic_patient_id: string | null
  treatment: string
  method: string
  last_visit: string
  appointment_date: string
  status: string
  priority: string
  symptoms: null
  branch: string
  createdAt: string
  updatedAt: string
  patient: MockUser
  doctor: MockUser | null
}

const demoPatient = (id: string, name: string): MockUser => ({
  id,
  name,
  email: `${id}@example.test`,
  image: null,
  role: "patient",
})

const demoDentist: MockUser = {
  id: "demo-dentist-1",
  name: "Dr. Olivia Reyes",
  email: "olivia@example.test",
  image: null,
  role: "dentist",
}

export function createMockAppointments(referenceDate: Date): MockAppointment[] {
  const at = (daysFromReference: number, hour: number, minute = 0) => {
    const date = new Date(referenceDate)
    date.setDate(date.getDate() + daysFromReference)
    date.setHours(hour, minute, 0, 0)
    return date.toISOString()
  }

  return [
    {
      id: "demo-appointment-1",
      patient_id: null,
      clinic_patient_id: "demo-patient-1",
      treatment: "Checkup / Clean",
      method: "in-person",
      last_visit: "",
      appointment_date: at(0, 9),
      status: "confirmed",
      priority: "routine",
      symptoms: null,
      branch: "sm",
      createdAt: at(-3, 10),
      updatedAt: at(-3, 10),
      patient: demoPatient("demo-patient-1", "Ava Santos"),
      doctor: demoDentist,
    },
    {
      id: "demo-appointment-2",
      patient_id: null,
      clinic_patient_id: "demo-patient-2",
      treatment: "Orthodontics",
      method: "in-person",
      last_visit: "",
      appointment_date: at(0, 10, 30),
      status: "pending",
      priority: "routine",
      symptoms: null,
      branch: "gateway",
      createdAt: at(-2, 11),
      updatedAt: at(-2, 11),
      patient: demoPatient("demo-patient-2", "Noah Garcia"),
      doctor: null,
    },
    {
      id: "demo-appointment-3",
      patient_id: null,
      clinic_patient_id: "demo-patient-3",
      treatment: "Consultation",
      method: "in-person",
      last_visit: "",
      appointment_date: at(1, 13, 30),
      status: "confirmed",
      priority: "moderate",
      symptoms: null,
      branch: "sm",
      createdAt: at(-1, 12),
      updatedAt: at(-1, 12),
      patient: demoPatient("demo-patient-3", "Mia Cruz"),
      doctor: demoDentist,
    },
    {
      id: "demo-appointment-4",
      patient_id: null,
      clinic_patient_id: "demo-patient-4",
      treatment: "Surgery / Implant",
      method: "in-person",
      last_visit: "",
      appointment_date: at(2, 14),
      status: "pending",
      priority: "urgent",
      symptoms: null,
      branch: "gateway",
      createdAt: at(-1, 15),
      updatedAt: at(-1, 15),
      patient: demoPatient("demo-patient-4", "Liam Mendoza"),
      doctor: demoDentist,
    },
  ]
}

export type MockInventoryItem = {
  id: string
  name: string
  category: string
  sku: string
  stock: number
  stock_unit: string
  status: "in_stock" | "low_stock" | "out_of_stock"
  branch: string
}

export const mockInventoryItems: MockInventoryItem[] = [
  { id: "demo-item-1", name: "Nitrile gloves", category: "PPE", sku: "PPE-001", stock: 120, stock_unit: "boxes", status: "in_stock", branch: "sm" },
  { id: "demo-item-2", name: "Dental bibs", category: "Disposables", sku: "DIS-014", stock: 14, stock_unit: "packs", status: "low_stock", branch: "sm" },
  { id: "demo-item-3", name: "Composite resin", category: "Restorative", sku: "RES-008", stock: 0, stock_unit: "syringes", status: "out_of_stock", branch: "gateway" },
  { id: "demo-item-4", name: "Sterilization pouches", category: "Sterilization", sku: "STE-021", stock: 48, stock_unit: "boxes", status: "in_stock", branch: "gateway" },
]

export type MockInventoryOrder = {
  id: string
  item_name: string
  sku: string | null
  quantity: number
  combined_quantity: number
  status: "ordered" | "received" | "cancelled"
  branch: string
  created_at: string
}

export const mockInventoryOrders: MockInventoryOrder[] = [
  { id: "demo-order-1", item_name: "Dental bibs", sku: "DIS-014", quantity: 30, combined_quantity: 0, status: "ordered", branch: "sm", created_at: "2026-01-14T09:00:00.000Z" },
  { id: "demo-order-2", item_name: "Composite resin", sku: "RES-008", quantity: 12, combined_quantity: 8, status: "received", branch: "gateway", created_at: "2026-01-12T10:30:00.000Z" },
  { id: "demo-order-3", item_name: "Nitrile gloves", sku: "PPE-001", quantity: 20, combined_quantity: 0, status: "cancelled", branch: "sm", created_at: "2026-01-09T08:15:00.000Z" },
]

export type MockBillingRecord = {
  id: string
  patient_id: string | null
  clinic_patient_id: string | null
  bill: number | null
  status: string
  created_at: string
  updated_at: string
  appointment_id: string
  payment_method: string
  patient: Pick<MockUser, "id" | "name" | "email" | "image">
  appointment: { treatment: string; appointment_date: string }
}

export const mockBillingRecords: MockBillingRecord[] = [
  {
    id: "WS-2041",
    patient_id: null,
    clinic_patient_id: "demo-patient-1",
    bill: 1800,
    status: "paid",
    created_at: "2026-01-12T09:00:00.000Z",
    updated_at: "2026-01-12T09:00:00.000Z",
    appointment_id: "demo-appointment-1",
    payment_method: "gcash",
    patient: demoPatient("demo-patient-1", "Ava Santos"),
    appointment: { treatment: "Checkup / Clean", appointment_date: "2026-01-12T09:00:00.000Z" },
  },
  {
    id: "WS-2042",
    patient_id: null,
    clinic_patient_id: "demo-patient-2",
    bill: 3500,
    status: "pending",
    created_at: "2026-01-13T10:30:00.000Z",
    updated_at: "2026-01-13T10:30:00.000Z",
    appointment_id: "demo-appointment-2",
    payment_method: "unpaid",
    patient: demoPatient("demo-patient-2", "Noah Garcia"),
    appointment: { treatment: "Orthodontics", appointment_date: "2026-01-13T10:30:00.000Z" },
  },
  {
    id: "WS-2043",
    patient_id: null,
    clinic_patient_id: "demo-patient-3",
    bill: 1200,
    status: "overdue",
    created_at: "2026-01-06T13:30:00.000Z",
    updated_at: "2026-01-06T13:30:00.000Z",
    appointment_id: "demo-appointment-3",
    payment_method: "unpaid",
    patient: demoPatient("demo-patient-3", "Mia Cruz"),
    appointment: { treatment: "Consultation", appointment_date: "2026-01-06T13:30:00.000Z" },
  },
  {
    id: "WS-2044",
    patient_id: null,
    clinic_patient_id: "demo-patient-4",
    bill: 5000,
    status: "paid",
    created_at: "2026-01-15T14:00:00.000Z",
    updated_at: "2026-01-15T14:00:00.000Z",
    appointment_id: "demo-appointment-4",
    payment_method: "cash",
    patient: demoPatient("demo-patient-4", "Liam Mendoza"),
    appointment: { treatment: "Surgery / Implant", appointment_date: "2026-01-15T14:00:00.000Z" },
  },
]

export type MockAuditEntry = {
  id: string
  action: string
  status: "normal" | "warning" | "critical"
  created_at: string
  admin: MockUser
  user: { name: string } | null
}

const auditAdmin: MockUser = {
  id: "demo-admin-1",
  name: "Jordan Lee",
  email: "jordan@example.test",
  image: null,
  role: "admin",
}

const auditAt = (daysAgo: number, hour: number) => {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  date.setHours(hour, 0, 0, 0)
  return date.toISOString()
}

export const mockAuditEntries: MockAuditEntry[] = [
  { id: "DEMO-901", action: "Updated clinic patient profile", status: "normal", created_at: auditAt(0, 9), admin: auditAdmin, user: { name: "Ava Santos" } },
  { id: "DEMO-902", action: "Changed staff account role", status: "warning", created_at: auditAt(1, 14), admin: auditAdmin, user: { name: "Taylor Kim" } },
  { id: "DEMO-903", action: "Reviewed dental chart", status: "normal", created_at: auditAt(3, 11), admin: auditAdmin, user: { name: "Noah Garcia" } },
  { id: "DEMO-904", action: "Updated payment status", status: "critical", created_at: auditAt(7, 16), admin: auditAdmin, user: { name: "Mia Cruz" } },
]

export const mockAnalytics = {
  summary: {
    revenue: 186400,
    previousRevenue: 171200,
    activePatients: 284,
    previousActivePatients: 261,
    treatmentSuccess: 94.2,
    previousTreatmentSuccess: 91.8,
    appointments: 326,
    previousAppointments: 301,
  },
  revenueData: [
    { month: "Jan", current: 14600, previous: 13200 },
    { month: "Feb", current: 15800, previous: 14100 },
    { month: "Mar", current: 14900, previous: 15300 },
    { month: "Apr", current: 17100, previous: 14800 },
    { month: "May", current: 16400, previous: 15600 },
    { month: "Jun", current: 18300, previous: 16200 },
    { month: "Jul", current: 17600, previous: 16900 },
    { month: "Aug", current: 19200, previous: 17100 },
    { month: "Sep", current: 18500, previous: 16000 },
    { month: "Oct", current: 20400, previous: 18300 },
    { month: "Nov", current: 18900, previous: 17500 },
    { month: "Dec", current: 20700, previous: 16200 },
  ],
  demographics: [
    { label: "0-17", value: 42, color: "#0f766e" },
    { label: "18–34", value: 98, color: "#14b8a6" },
    { label: "35–54", value: 86, color: "#5eead4" },
    { label: "55+", value: 58, color: "#99f6e4" },
  ],
  treatmentPopularity: [
    { label: "Checkup / clean", value: 126 },
    { label: "Orthodontics", value: 84 },
    { label: "Restorative", value: 68 },
    { label: "Consultation", value: 48 },
  ],
  clinicalPerformance: [
    { name: "Dr. Olivia Reyes", image: null, completed: 92, total: 96, percent: 95.8 },
    { name: "Dr. Ethan Lim", image: null, completed: 81, total: 87, percent: 93.1 },
    { name: "Dr. Sophia Tan", image: null, completed: 74, total: 82, percent: 90.2 },
  ],
}
