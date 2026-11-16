CREATE TABLE "clinic_patient" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text,
	"birthdate" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "appointment" ALTER COLUMN "patient_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "billing" ALTER COLUMN "patient_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "appointment" ADD COLUMN "clinic_patient_id" text;--> statement-breakpoint
ALTER TABLE "billing" ADD COLUMN "clinic_patient_id" text;--> statement-breakpoint
CREATE INDEX "clinic_patient_name_idx" ON "clinic_patient" USING btree ("name");--> statement-breakpoint
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_clinic_patient_id_clinic_patient_id_fk" FOREIGN KEY ("clinic_patient_id") REFERENCES "public"."clinic_patient"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing" ADD CONSTRAINT "billing_clinic_patient_id_clinic_patient_id_fk" FOREIGN KEY ("clinic_patient_id") REFERENCES "public"."clinic_patient"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_single_patient_source_check" CHECK (("appointment"."patient_id" IS NOT NULL AND "appointment"."clinic_patient_id" IS NULL) OR ("appointment"."patient_id" IS NULL AND "appointment"."clinic_patient_id" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "billing" ADD CONSTRAINT "billing_single_patient_source_check" CHECK (("billing"."patient_id" IS NOT NULL AND "billing"."clinic_patient_id" IS NULL) OR ("billing"."patient_id" IS NULL AND "billing"."clinic_patient_id" IS NOT NULL));