CREATE TABLE "clinic_patient_medical_alert" (
  "id" text PRIMARY KEY NOT NULL,
  "clinic_patient_id" text NOT NULL REFERENCES "clinic_patient"("id") ON DELETE CASCADE,
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "label" text DEFAULT 'Medical alert' NOT NULL,
  "severity" text DEFAULT 'important' NOT NULL,
  "value" text NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "clinic_patient_medical_alert_patient_idx" ON "clinic_patient_medical_alert" USING btree ("clinic_patient_id");
--> statement-breakpoint
CREATE TABLE "clinic_patient_xray" (
  "id" text PRIMARY KEY NOT NULL,
  "clinic_patient_id" text NOT NULL REFERENCES "clinic_patient"("id") ON DELETE CASCADE,
  "uploaded_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "file_name" text NOT NULL,
  "storage_path" text NOT NULL UNIQUE,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "clinic_patient_xray_patient_idx" ON "clinic_patient_xray" USING btree ("clinic_patient_id");
--> statement-breakpoint
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('patient-xrays', 'patient-xrays', false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;
