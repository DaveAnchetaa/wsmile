CREATE TABLE "clinic_appointment" (
  "id" text PRIMARY KEY NOT NULL,
  "clinic_patient_id" text NOT NULL REFERENCES "clinic_patient"("id") ON DELETE CASCADE,
  "dentist_id" text NOT NULL REFERENCES "user"("id") ON DELETE RESTRICT,
  "appointment_date" timestamptz NOT NULL,
  "treatment" text NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "priority" text DEFAULT 'routine' NOT NULL,
  "branch" text NOT NULL,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "clinic_appointment_patient_date_idx" ON "clinic_appointment" USING btree ("clinic_patient_id", "appointment_date");
--> statement-breakpoint
CREATE INDEX "clinic_appointment_dentist_date_idx" ON "clinic_appointment" USING btree ("dentist_id", "appointment_date");
