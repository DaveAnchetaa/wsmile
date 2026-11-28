CREATE TABLE "clinic_billing" (
  "id" text PRIMARY KEY NOT NULL,
  "appointment_id" text NOT NULL UNIQUE REFERENCES "clinic_appointment"("id") ON DELETE CASCADE,
  "bill" numeric(12, 2),
  "status" text DEFAULT 'pending' NOT NULL,
  "payment_method" text DEFAULT 'unpaid' NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "clinic_billing_status_idx" ON "clinic_billing" USING btree ("status");
