import { relations, sql } from "drizzle-orm";
import { pgTable, text, timestamp, boolean, index, date, integer, unique, check, numeric, uuid, jsonb } from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  birthdate: date("birthdate"),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  otp: text("otp"),
  privacyNoticeVersion: text("privacy_notice_version"),
  privacyNoticeAcceptedAt: timestamp("privacy_notice_accepted_at", { withTimezone: true }),
  termsVersion: text("terms_version"),
  termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
  role: text("role"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  performedBy: text("performed_by").references(() => user.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  resource: text("resource").notNull(),
  recordId: text("record_id"),
  recordName: text("record_name"),
  branch: text("branch"),
  status: text("status").notNull().default("normal"),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("audit_logs_created_at_idx").on(table.createdAt),
  index("audit_logs_performed_by_idx").on(table.performedBy),
  index("audit_logs_resource_idx").on(table.resource, table.recordId),
]);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const clinicPatient = pgTable(
  "clinic_patient",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email"),
    phone: text("phone"),
    birthdate: date("birthdate"),
    birthdayGreetingYear: integer("birthday_greeting_year"),
    sex: text("sex"),
    occupation: text("occupation"),
    civilStatus: text("civil_status"),
    photoPath: text("photo_path"),
    branch: text("branch").notNull().default("sm"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("clinic_patient_name_idx").on(table.name)],
);

export const clinicAppointment = pgTable("clinic_appointment", {
  id: text("id").primaryKey(),
  clinicPatientId: text("clinic_patient_id").notNull().references(() => clinicPatient.id, { onDelete: "cascade" }),
  dentistId: text("dentist_id"), // Retained for historical records only.
  dentistName: text("dentist_name").notNull(),
  appointmentDate: timestamp("appointment_date", { withTimezone: true }).notNull(),
  treatment: text("treatment").notNull(),
  status: text("status").notNull().default("pending"),
  priority: text("priority").notNull().default("routine"),
  branch: text("branch").notNull(),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [index("clinic_appointment_patient_date_idx").on(table.clinicPatientId, table.appointmentDate), index("clinic_appointment_dentist_date_idx").on(table.dentistName, table.appointmentDate)]);

export const clinicPatientMedicalAlert = pgTable("clinic_patient_medical_alert", {
  id: text("id").primaryKey(),
  clinicPatientId: text("clinic_patient_id").notNull().references(() => clinicPatient.id, { onDelete: "cascade" }),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  label: text("label").notNull().default("Medical alert"),
  severity: text("severity").notNull().default("important"),
  value: text("value").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [index("clinic_patient_medical_alert_patient_idx").on(table.clinicPatientId)]);

export const clinicPatientXray = pgTable("clinic_patient_xray", {
  id: text("id").primaryKey(),
  clinicPatientId: text("clinic_patient_id").notNull().references(() => clinicPatient.id, { onDelete: "cascade" }),
  uploadedBy: text("uploaded_by").references(() => user.id, { onDelete: "set null" }),
  fileName: text("file_name").notNull(),
  storagePath: text("storage_path").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [index("clinic_patient_xray_patient_idx").on(table.clinicPatientId)]);

export const clinicBilling = pgTable("clinic_billing", {
  id: text("id").primaryKey(),
  appointmentId: text("appointment_id").notNull().unique().references(() => clinicAppointment.id, { onDelete: "cascade" }),
  bill: numeric("bill", { precision: 12, scale: 2 }),
  status: text("status").notNull().default("pending"),
  paymentMethod: text("payment_method").notNull().default("unpaid"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [index("clinic_billing_status_idx").on(table.status)]);

export const inventory = pgTable("inventory", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  sku: text("sku").notNull(),
  stock: integer("stock").notNull().default(0),
  stockUnit: text("stock_unit").notNull().default("units"),
  price: numeric("price", { precision: 12, scale: 2 }).notNull().default("0"),
  status: text("status").notNull().default("in_stock"),
  branch: text("branch").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [unique("inventory_sku_branch_unique").on(table.sku, table.branch), index("inventory_branch_idx").on(table.branch)]);

export const inventoryOrder = pgTable("inventory_order", {
  id: text("id").primaryKey(),
  itemName: text("item_name").notNull(),
  sku: text("sku"),
  quantity: integer("quantity").notNull(),
  status: text("status").notNull().default("ordered"),
  branch: text("branch"),
  combinedQuantity: integer("combined_quantity").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [index("inventory_order_branch_status_idx").on(table.branch, table.status)]);

export const passwordResetRequest = pgTable(
  "password_reset_request",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }).notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("password_reset_request_user_created_idx").on(table.userId, table.createdAt)],
);

export const dentalChart = pgTable(
  "dental_chart",
  {
    id: text("id").primaryKey(),
    patientId: text("patient_id").references(() => user.id, { onDelete: "cascade" }),
    clinicPatientId: text("clinic_patient_id").references(() => clinicPatient.id, { onDelete: "restrict" }),
    toothNumber: integer("tooth_number").notNull(),
    surface: text("surface").notNull(),
    condition: text("condition").notNull(),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("dental_chart_patient_tooth_surface_unique").on(table.patientId, table.toothNumber, table.surface),
    unique("dental_chart_clinic_patient_tooth_surface_unique").on(table.clinicPatientId, table.toothNumber, table.surface),
    index("dental_chart_patient_id_idx").on(table.patientId),
    index("dental_chart_clinic_patient_id_idx").on(table.clinicPatientId),
    check(
      "dental_chart_single_patient_source_check",
      sql`(${table.patientId} IS NOT NULL AND ${table.clinicPatientId} IS NULL) OR (${table.patientId} IS NULL AND ${table.clinicPatientId} IS NOT NULL)`,
    ),
  ],
);

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

export const clinicBranch = pgTable("clinic_branch", {
  value: text("value").primaryKey(),
  label: text("label").notNull(),
}).enableRLS()

export const appointmentReminderTemplate = pgTable("appointment_reminder_template", {
  branch: text("branch").primaryKey(),
  template: jsonb("template").$type<import("../lib/reminder-template").ReminderTemplate>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS()

export const dentalCondition = pgTable("dental_condition", {
  labelKey: text("label_key").primaryKey(),
  key: text("key").notNull(),
  active: boolean("active").notNull().default(true),
}).enableRLS()
