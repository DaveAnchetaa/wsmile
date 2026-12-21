import "dotenv/config"
import { createHash } from "node:crypto"
import { sql } from "drizzle-orm"
import postgres from "postgres"
import { drizzle } from "drizzle-orm/postgres-js"
import { hashPassword } from "better-auth/crypto"
import * as schema from "./schema"

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error("DATABASE_URL is required to seed the database.")
if (process.env.SEED_DEMO_DATA !== "true") throw new Error("Set SEED_DEMO_DATA=true to run the demo seed.")
if (process.env.NEXT_PUBLIC_SYSTEM !== "development") throw new Error("Demo seeding is only allowed when NEXT_PUBLIC_SYSTEM=development.")

const client = postgres(databaseUrl, { prepare: false, max: 1, connect_timeout: 10 })
const db = drizzle(client, { schema })
const now = new Date()
const todayInManila = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit",
}).format(now)

function appointmentAt(dayOffset: number, hour: number, minute = 0) {
  const date = new Date(`${todayInManila}T00:00:00+08:00`)
  date.setUTCDate(date.getUTCDate() + dayOffset)
  date.setUTCHours(hour - 8, minute, 0, 0)
  return date
}

const demoUsers = [
  { id: "seed-admin-white-smile", name: "Demo Clinic Admin", email: "demo-admin@whitesmile.test", role: "admin" },
  { id: "seed-dentist-olivia", name: "Dr. Olivia Reyes", email: "demo-olivia@whitesmile.test", role: "dentist" },
  { id: "seed-dentist-mateo", name: "Dr. Mateo Cruz", email: "demo-mateo@whitesmile.test", role: "dentist" },
  { id: "seed-patient-account", name: "Ava Santos", email: "demo-patient@whitesmile.test", role: "patient" },
  { id: "seed-pending-account", name: "Jordan Demo", email: "demo-pending@whitesmile.test", role: null },
] as const

const patients = [
  { id: "seed-clinic-patient-ava", name: "Ava Santos", email: "ava.santos@example.test", phone: "+639171000101", birthdate: "1994-04-18", sex: "female", occupation: "Teacher", civilStatus: "single", branch: "sm" },
  { id: "seed-clinic-patient-noah", name: "Noah Garcia", email: "noah.garcia@example.test", phone: "+639171000102", birthdate: "1988-09-02", sex: "male", occupation: "Engineer", civilStatus: "single", branch: "gateway" },
  { id: "seed-clinic-patient-mia", name: "Mia Flores", email: "mia.flores@example.test", phone: "+639171000103", birthdate: "2001-01-27", sex: "female", occupation: "Designer", civilStatus: "single", branch: "sm" },
  { id: "seed-clinic-patient-ethan", name: "Ethan Dela Cruz", email: "ethan.delacruz@example.test", phone: "+639171000104", birthdate: "1979-06-11", sex: "male", occupation: "Accountant", civilStatus: "married", branch: "gateway" },
  { id: "seed-clinic-patient-lia", name: "Lia Mendoza", email: "lia.mendoza@example.test", phone: "+639171000105", birthdate: "1998-12-05", sex: "female", occupation: "Nurse", civilStatus: "married", branch: "sm" },
] as const

const appointments = [
  { id: "seed-appointment-yesterday", patient: patients[0], dentistName: demoUsers[1].name, day: -1, hour: 9, treatment: "Dental cleaning", status: "completed", priority: "routine", bill: "1800.00", billingStatus: "paid", paymentMethod: "cash" },
  { id: "seed-appointment-tomorrow-ava", patient: patients[0], dentistName: demoUsers[1].name, day: 1, hour: 9, treatment: "Routine check-up", status: "confirmed", priority: "routine", bill: "1200.00", billingStatus: "pending", paymentMethod: "unpaid" },
  { id: "seed-appointment-tomorrow-noah", patient: patients[1], dentistName: demoUsers[2].name, day: 1, hour: 10, treatment: "Orthodontic adjustment", status: "pending", priority: "routine", bill: "2500.00", billingStatus: "pending", paymentMethod: "unpaid" },
  { id: "seed-appointment-tomorrow-mia", patient: patients[2], dentistName: demoUsers[1].name, day: 1, hour: 11, treatment: "Consultation", status: "confirmed", priority: "moderate", bill: "900.00", billingStatus: "pending", paymentMethod: "unpaid" },
  { id: "seed-appointment-next-week-ethan", patient: patients[3], dentistName: demoUsers[2].name, day: 6, hour: 13, treatment: "Filling", status: "confirmed", priority: "routine", bill: "3200.00", billingStatus: "pending", paymentMethod: "unpaid" },
  { id: "seed-appointment-next-week-lia", patient: patients[4], dentistName: demoUsers[1].name, day: 8, hour: 15, treatment: "Root canal consultation", status: "pending", priority: "high", bill: "4500.00", billingStatus: "overdue", paymentMethod: "unpaid" },
  { id: "seed-appointment-last-week-no-show", patient: patients[3], dentistName: demoUsers[2].name, day: -5, hour: 14, treatment: "Dental cleaning", status: "no_show", priority: "routine", bill: "1800.00", billingStatus: "overdue", paymentMethod: "unpaid" },
] as const

async function main() {
  const passwordHashes = new Map(await Promise.all(demoUsers.map(async (user) => [
    user.id,
    await hashPassword("WhiteSmileDemo2026!"),
  ] as const)))
  const expired = new Date(now.getTime() - 24 * 60 * 60 * 1000)

  await db.transaction(async (tx) => {
    await tx.insert(schema.user).values(demoUsers.map((user) => ({
      ...user,
      emailVerified: true,
      birthdate: "1990-01-01",
      createdAt: now,
      updatedAt: now,
    }))).onConflictDoUpdate({
      target: schema.user.id,
      set: { name: sql`excluded.name`, email: sql`excluded.email`, role: sql`excluded.role`, emailVerified: true, updatedAt: now },
    })

    await tx.insert(schema.account).values(demoUsers.map((user) => ({
      id: `seed-account-${user.id}`,
      accountId: user.id,
      providerId: "credential",
      userId: user.id,
      password: passwordHashes.get(user.id)!,
      createdAt: now,
      updatedAt: now,
    }))).onConflictDoUpdate({ target: schema.account.id, set: { password: sql`excluded.password`, updatedAt: now } })

    await tx.insert(schema.session).values({
      id: "seed-expired-session", token: "seed-expired-session-token", userId: "seed-pending-account",
      expiresAt: expired, createdAt: expired, updatedAt: expired,
    }).onConflictDoUpdate({ target: schema.session.id, set: { expiresAt: expired, updatedAt: expired } })

    await tx.insert(schema.verification).values({
      id: "seed-expired-verification", identifier: "seed-demo-verification", value: "expired-fixture",
      expiresAt: expired, createdAt: expired, updatedAt: expired,
    }).onConflictDoUpdate({ target: schema.verification.id, set: { expiresAt: expired, updatedAt: expired } })

    await tx.insert(schema.clinicPatient).values(patients.map((patient) => ({ ...patient, createdAt: now, updatedAt: now })))
      .onConflictDoUpdate({ target: schema.clinicPatient.id, set: { name: sql`excluded.name`, email: sql`excluded.email`, phone: sql`excluded.phone`, birthdate: sql`excluded.birthdate`, sex: sql`excluded.sex`, occupation: sql`excluded.occupation`, civilStatus: sql`excluded.civil_status`, branch: sql`excluded.branch`, updatedAt: now } })

    await tx.insert(schema.clinicAppointment).values(appointments.map((appointment) => ({
      id: appointment.id,
      clinicPatientId: appointment.patient.id,
      dentistName: appointment.dentistName,
      appointmentDate: appointmentAt(appointment.day, appointment.hour),
      treatment: appointment.treatment,
      status: appointment.status,
      priority: appointment.priority,
      branch: appointment.patient.branch,
      createdBy: demoUsers[0].id,
      createdAt: now,
      updatedAt: now,
    }))).onConflictDoUpdate({ target: schema.clinicAppointment.id, set: { clinicPatientId: sql`excluded.clinic_patient_id`, dentistName: sql`excluded.dentist_name`, appointmentDate: sql`excluded.appointment_date`, treatment: sql`excluded.treatment`, status: sql`excluded.status`, priority: sql`excluded.priority`, branch: sql`excluded.branch`, updatedAt: now } })

    await tx.insert(schema.clinicBilling).values(appointments.map((appointment) => ({
      id: `seed-billing-${appointment.id}`,
      appointmentId: appointment.id,
      bill: appointment.bill,
      status: appointment.billingStatus,
      paymentMethod: appointment.paymentMethod,
      createdAt: now,
      updatedAt: now,
    }))).onConflictDoUpdate({ target: schema.clinicBilling.id, set: { appointmentId: sql`excluded.appointment_id`, bill: sql`excluded.bill`, status: sql`excluded.status`, paymentMethod: sql`excluded.payment_method`, updatedAt: now } })

    await tx.insert(schema.clinicPatientMedicalAlert).values([
      { id: "seed-alert-ava", clinicPatientId: patients[0].id, createdBy: demoUsers[0].id, label: "Medication allergy", severity: "important", value: "Penicillin" },
      { id: "seed-alert-noah", clinicPatientId: patients[1].id, createdBy: demoUsers[0].id, label: "Dental note", severity: "informational", value: "Sensitive to cold during treatment" },
      { id: "seed-alert-ethan", clinicPatientId: patients[3].id, createdBy: demoUsers[0].id, label: "Medical condition", severity: "critical", value: "Please confirm current blood pressure medication" },
    ].map((alert) => ({ ...alert, createdAt: now, updatedAt: now })))
      .onConflictDoUpdate({ target: schema.clinicPatientMedicalAlert.id, set: { label: sql`excluded.label`, severity: sql`excluded.severity`, value: sql`excluded.value`, updatedAt: now } })

    await tx.insert(schema.clinicPatientXray).values({
      id: "seed-xray-ava", clinicPatientId: patients[0].id, uploadedBy: demoUsers[1].id,
      fileName: "demo-panorama.jpg", storagePath: "seed/demo-panorama.jpg", createdAt: now,
    }).onConflictDoUpdate({ target: schema.clinicPatientXray.id, set: { fileName: "demo-panorama.jpg", storagePath: "seed/demo-panorama.jpg" } })

    await tx.insert(schema.inventory).values([
      { id: "seed-inventory-gloves-sm", name: "Nitrile examination gloves", category: "PPE", sku: "DEMO-GLOVE-01", stock: 240, stockUnit: "pairs", price: "8.50", status: "in_stock", branch: "sm" },
      { id: "seed-inventory-mask-sm", name: "Surgical masks", category: "PPE", sku: "DEMO-MASK-01", stock: 115, stockUnit: "boxes", price: "120.00", status: "in_stock", branch: "sm" },
      { id: "seed-inventory-composite-sm", name: "Composite resin A2", category: "Restorative", sku: "DEMO-COMP-A2", stock: 7, stockUnit: "syringes", price: "980.00", status: "low_stock", branch: "sm" },
      { id: "seed-inventory-gloves-gw", name: "Nitrile examination gloves", category: "PPE", sku: "DEMO-GLOVE-01", stock: 180, stockUnit: "pairs", price: "8.50", status: "in_stock", branch: "gateway" },
      { id: "seed-inventory-anesthetic-gw", name: "Lidocaine anesthetic", category: "Anesthetic", sku: "DEMO-LIDO-02", stock: 34, stockUnit: "cartridges", price: "45.00", status: "in_stock", branch: "gateway" },
    ].map((item) => ({ ...item, createdAt: now, updatedAt: now })))
      .onConflictDoUpdate({ target: schema.inventory.id, set: { name: sql`excluded.name`, category: sql`excluded.category`, sku: sql`excluded.sku`, stock: sql`excluded.stock`, stockUnit: sql`excluded.stock_unit`, price: sql`excluded.price`, status: sql`excluded.status`, branch: sql`excluded.branch`, updatedAt: now } })

    await tx.insert(schema.inventoryOrder).values([
      { id: "seed-order-gloves", itemName: "Nitrile examination gloves", sku: "DEMO-GLOVE-01", quantity: 200, status: "ordered", branch: "sm", combinedQuantity: 0 },
      { id: "seed-order-composite", itemName: "Composite resin A2", sku: "DEMO-COMP-A2", quantity: 12, status: "pending", branch: "sm", combinedQuantity: 0 },
      { id: "seed-order-anesthetic", itemName: "Lidocaine anesthetic", sku: "DEMO-LIDO-02", quantity: 60, status: "received", branch: "gateway", combinedQuantity: 0 },
    ].map((order) => ({ ...order, createdAt: now, updatedAt: now })))
      .onConflictDoUpdate({ target: schema.inventoryOrder.id, set: { itemName: sql`excluded.item_name`, sku: sql`excluded.sku`, quantity: sql`excluded.quantity`, status: sql`excluded.status`, branch: sql`excluded.branch`, combinedQuantity: sql`excluded.combined_quantity`, updatedAt: now } })

    await tx.insert(schema.passwordResetRequest).values({
      id: "seed-expired-password-reset", userId: demoUsers[0].id,
      tokenHash: createHash("sha256").update("seed-expired-reset-fixture").digest("hex"),
      expiresAt: expired, usedAt: expired, createdAt: expired,
    }).onConflictDoUpdate({ target: schema.passwordResetRequest.id, set: { expiresAt: expired, usedAt: expired } })

    await tx.insert(schema.dentalChart).values([
      { id: "seed-dental-ava-11", patientId: null, clinicPatientId: patients[0].id, toothNumber: 11, surface: "O", condition: "healthy", updatedBy: demoUsers[1].id, createdAt: now, updatedAt: now },
      { id: "seed-dental-ava-16", patientId: null, clinicPatientId: patients[0].id, toothNumber: 16, surface: "O", condition: "restoration", updatedBy: demoUsers[1].id, createdAt: now, updatedAt: now },
      { id: "seed-dental-noah-21", patientId: null, clinicPatientId: patients[1].id, toothNumber: 21, surface: "M", condition: "watch", updatedBy: demoUsers[2].id, createdAt: now, updatedAt: now },
      { id: "seed-dental-account-patient-36", patientId: "seed-patient-account", clinicPatientId: null, toothNumber: 36, surface: "O", condition: "healthy", updatedBy: demoUsers[1].id, createdAt: now, updatedAt: now },
    ]).onConflictDoUpdate({ target: schema.dentalChart.id, set: { condition: sql`excluded.condition`, updatedBy: sql`excluded.updated_by`, updatedAt: now } })

    await tx.insert(schema.auditLogs).values([
      { id: "10000000-0000-4000-8000-000000000001", performedBy: demoUsers[0].id, action: "POST", resource: "appointment", recordId: appointments[1].id, recordName: patients[0].name, branch: "sm", status: "normal", details: { seeded: true, treatment: appointments[1].treatment }, createdAt: now },
      { id: "10000000-0000-4000-8000-000000000002", performedBy: demoUsers[1].id, action: "PATCH", resource: "dental chart", recordId: "seed-dental-ava-16", recordName: patients[0].name, branch: "sm", status: "normal", details: { seeded: true, condition: "restoration" }, createdAt: now },
    ]).onConflictDoUpdate({ target: schema.auditLogs.id, set: { action: sql`excluded.action`, recordName: sql`excluded.record_name`, details: sql`excluded.details`, createdAt: now } })
  })

  console.log("Seeded demo data into all 14 application tables.")
  console.log("Demo sign-in password for the seeded accounts: WhiteSmileDemo2026!")
  console.log("Seeded account emails use the @whitesmile.test domain.")
}

main().catch((error) => {
  console.error("Demo seeding failed.", error)
  process.exitCode = 1
}).finally(async () => {
  await client.end({ timeout: 5 })
})
