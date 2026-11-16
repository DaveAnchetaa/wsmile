import { relations, sql } from "drizzle-orm";
import { pgTable, text, timestamp, boolean, index, date, integer, numeric, unique, jsonb, check } from "drizzle-orm/pg-core";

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
  role: text("role").default("patient"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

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
    sex: text("sex"),
    photoPath: text("photo_path"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("clinic_patient_name_idx").on(table.name)],
);

export const appointment = pgTable(
  "appointment",
  {
    id: text("id").primaryKey(),
    patientId: text("patient_id")
      .references(() => user.id, { onDelete: "cascade" }),
    clinicPatientId: text("clinic_patient_id")
      .references(() => clinicPatient.id, { onDelete: "restrict" }),
    appointment_date: timestamp("appointment_date", { withTimezone: true }),
    treatment: text("treatment"),
    method: text("method"),
    status: text("status").default("pending").notNull(),
    priority: text("priority").default("routine").notNull(),
    symptoms: jsonb("symptoms").$type<{ painLevel: number; painDuration: string; swelling: boolean; fever: boolean; bleeding: boolean; injury: boolean; brokenTooth: boolean; breathingOrSwallowingDifficulty: boolean; description: string }>(),
    doctor: text("doctor")
      .references(() => user.id, { onDelete: "cascade" }),
    branch: text("branch").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    check(
      "appointment_single_patient_source_check",
      sql`(${table.patientId} IS NOT NULL AND ${table.clinicPatientId} IS NULL) OR (${table.patientId} IS NULL AND ${table.clinicPatientId} IS NOT NULL)`,
    ),
  ],
);

export const audit = pgTable(
  "audit",
  {
    id: text("id").primaryKey(),
    performedBy: text("performed_by").references(() => user.id, { onDelete: "cascade" }).notNull(),
    patientId: text("patient_id")
      .references(() => user.id, { onDelete: "cascade" }),
    status: text("status").default("normal").notNull(),
    action: text("action").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
);

export const billing = pgTable(
  "billing",
  {
    id: text("id").primaryKey(),
    patientId: text("patient_id")
      .references(() => user.id, { onDelete: "cascade" }),
    clinicPatientId: text("clinic_patient_id")
      .references(() => clinicPatient.id, { onDelete: "restrict" }),
    appointmentId: text("appointment_id")
      .references(() => appointment.id, { onDelete: "cascade" })
      .notNull(),
    bill: text("bill"),
    status: text("status").default("pending").notNull(),
    paymentMethod: text("payment_method").notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    check(
      "billing_single_patient_source_check",
      sql`(${table.patientId} IS NOT NULL AND ${table.clinicPatientId} IS NULL) OR (${table.patientId} IS NULL AND ${table.clinicPatientId} IS NOT NULL)`,
    ),
  ],
);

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

export const notification = pgTable(
  "notification",
  {
    id: text("id").primaryKey().default(sql`gen_random_uuid()::text`),
    recipientId: text("recipient_id").references(() => user.id, { onDelete: "cascade" }).notNull(),
    appointmentId: text("appointment_id").references(() => appointment.id, { onDelete: "cascade" }).notNull(),
    notificationType: text("notification_type").default("appointment_reminder").notNull(),
    title: text("title").notNull(),
    message: text("message").notNull(),
    appointmentDate: timestamp("appointment_date", { withTimezone: true }).notNull(),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    emailSentAt: timestamp("email_sent_at", { withTimezone: true }),
  },
  (table) => [
    unique("notification_appointment_recipient_type_unique").on(table.appointmentId, table.recipientId, table.notificationType),
    index("notification_recipient_scheduled_idx").on(table.recipientId, table.scheduledFor),
  ],
);

export const patientMedicalAlert = pgTable(
  "patient_medical_alert",
  {
    id: text("id").primaryKey(),
    patientId: text("patient_id").references(() => user.id, { onDelete: "cascade" }).notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    label: text("label").notNull(),
    severity: text("severity").default("important").notNull(),
    value: text("value").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("patient_medical_alert_patient_id_idx").on(table.patientId)],
);

export const patientFormAcceptance = pgTable(
  "patient_form_acceptance",
  {
    id: text("id").primaryKey(),
    patientId: text("patient_id").references(() => user.id, { onDelete: "cascade" }).notNull(),
    documentKey: text("document_key").notNull(),
    documentVersion: text("document_version").notNull(),
    procedureName: text("procedure_name").default("").notNull(),
    signedName: text("signed_name").notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [unique("patient_form_acceptance_patient_doc_version_procedure_unique").on(table.patientId, table.documentKey, table.documentVersion, table.procedureName), index("patient_form_acceptance_patient_id_idx").on(table.patientId)],
);

export const patientNote = pgTable(
  "patient_note",
  {
    id: text("id").primaryKey(),
    patientId: text("patient_id").references(() => user.id, { onDelete: "cascade" }).notNull(),
    doctorId: text("doctor_id").references(() => user.id, { onDelete: "set null" }),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("patient_note_patient_id_idx").on(table.patientId)],
);

export const patientChartExplanation = pgTable(
  "patient_chart_explanation",
  {
    patientId: text("patient_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
);

export const patientXray = pgTable(
  "patient_xray",
  {
    id: text("id").primaryKey(),
    patientId: text("patient_id").references(() => user.id, { onDelete: "cascade" }).notNull(),
    uploadedBy: text("uploaded_by").references(() => user.id, { onDelete: "set null" }),
    fileName: text("file_name").notNull(),
    imageUrl: text("image_url").notNull(),
    storagePath: text("storage_path").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("patient_xray_patient_id_idx").on(table.patientId)],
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

export const patientRiskAssessment = pgTable(
  "patient_risk_assessment",
  {
    id: text("id").primaryKey(),
    patientId: text("patient_id").references(() => user.id, { onDelete: "cascade" }).notNull(),
    assessedBy: text("assessed_by").references(() => user.id, { onDelete: "set null" }),
    cambraRisk: text("cambra_risk").notNull(),
    pembraRisk: text("pembra_risk").notNull(),
    overallRisk: text("overall_risk").notNull(),
    cambraFindings: jsonb("cambra_findings").$type<{ diseaseIndicators: string[]; riskFactors: string[]; protectiveFactors: string[] }>().notNull(),
    pembraFindings: jsonb("pembra_findings").$type<{ riskFactors: string[]; siteMeasurements: { tooth: number; site: string; pocketDepth: number | null; recession: number | null; bleeding: boolean | null }[]; missingTeethDuePeriodontitis: number | null; boneLossAgeRatio: number | null; cigarettesPerDay: number | null; diabetes: boolean | null; familyHistory: boolean | null }>().notNull(),
    recommendations: jsonb("recommendations").$type<{ text: string; dueDate: string | null; status: "open" | "completed"; completedAt: string | null }[]>().notNull(),
    clinicianNotes: text("clinician_notes"),
    published: boolean("published").default(false).notNull(),
    ruleset: text("ruleset").default("clinic-v1").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("patient_risk_assessment_patient_created_idx").on(table.patientId, table.createdAt)],
);

export const chatConversation = pgTable(
  "chat_conversation",
  {
    id: text("id").primaryKey(),
    doctorId: text("doctor_id").references(() => user.id, { onDelete: "cascade" }).notNull(),
    patientId: text("patient_id").references(() => user.id, { onDelete: "cascade" }).notNull(),
    lastMessage: text("last_message"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }),
    lastSenderId: text("last_sender_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique("chat_conversation_doctor_patient_unique").on(table.doctorId, table.patientId),
    index("chat_conversation_doctor_id_idx").on(table.doctorId),
    index("chat_conversation_patient_id_idx").on(table.patientId),
  ],
);

export const chatMessage = pgTable(
  "chat_message",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id").references(() => chatConversation.id, { onDelete: "cascade" }).notNull(),
    senderId: text("sender_id").references(() => user.id, { onDelete: "cascade" }).notNull(),
    content: text("content").notNull(),
    attachmentPath: text("attachment_path"),
    attachmentName: text("attachment_name"),
    attachmentType: text("attachment_type"),
    clientMessageId: text("client_message_id"),
    reactions: jsonb("reactions").$type<{ emoji: string; userId: string }[]>().default([]).notNull(),
    isDeleted: boolean("is_deleted").default(false).notNull(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("chat_message_conversation_created_idx").on(table.conversationId, table.createdAt),
    unique("chat_message_conversation_client_message_unique").on(table.conversationId, table.clientMessageId),
  ],
);

export const chatTypingStatus = pgTable(
  "chat_typing_status",
  {
    conversationId: text("conversation_id").primaryKey().references(() => chatConversation.id, { onDelete: "cascade" }),
    doctorTyping: boolean("doctor_typing").default(false).notNull(),
    patientTyping: boolean("patient_typing").default(false).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
);

export const inventory = pgTable(
  "inventory",
  {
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
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [unique("inventory_sku_branch_unique").on(table.sku, table.branch)],
);

export const inventoryOrder = pgTable(
  "inventory_order",
  {
    id: text("id").primaryKey(),
    itemName: text("item_name").notNull(),
    sku: text("sku"),
    quantity: integer("quantity").notNull(),
    status: text("status").notNull().default("ordered"),
    branch: text("branch"),
    combinedQuantity: integer("combined_quantity").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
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
