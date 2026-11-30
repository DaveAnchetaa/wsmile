CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"performed_by" text,
	"action" text NOT NULL,
	"resource" text NOT NULL,
	"record_id" text,
	"record_name" text,
	"branch" text,
	"status" text DEFAULT 'normal' NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clinic_appointment" (
	"id" text PRIMARY KEY NOT NULL,
	"clinic_patient_id" text NOT NULL,
	"dentist_id" text NOT NULL,
	"appointment_date" timestamp with time zone NOT NULL,
	"treatment" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"priority" text DEFAULT 'routine' NOT NULL,
	"branch" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clinic_billing" (
	"id" text PRIMARY KEY NOT NULL,
	"appointment_id" text NOT NULL,
	"bill" numeric(12, 2),
	"status" text DEFAULT 'pending' NOT NULL,
	"payment_method" text DEFAULT 'unpaid' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinic_billing_appointment_id_unique" UNIQUE("appointment_id")
);
--> statement-breakpoint
CREATE TABLE "clinic_patient_medical_alert" (
	"id" text PRIMARY KEY NOT NULL,
	"clinic_patient_id" text NOT NULL,
	"created_by" text,
	"label" text DEFAULT 'Medical alert' NOT NULL,
	"severity" text DEFAULT 'important' NOT NULL,
	"value" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clinic_patient_xray" (
	"id" text PRIMARY KEY NOT NULL,
	"clinic_patient_id" text NOT NULL,
	"uploaded_by" text,
	"file_name" text NOT NULL,
	"storage_path" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinic_patient_xray_storage_path_unique" UNIQUE("storage_path")
);
--> statement-breakpoint
CREATE TABLE "inventory" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"sku" text NOT NULL,
	"stock" integer DEFAULT 0 NOT NULL,
	"stock_unit" text DEFAULT 'units' NOT NULL,
	"price" numeric(12, 2) DEFAULT '0' NOT NULL,
	"status" text DEFAULT 'in_stock' NOT NULL,
	"branch" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inventory_sku_branch_unique" UNIQUE("sku","branch")
);
--> statement-breakpoint
CREATE TABLE "inventory_order" (
	"id" text PRIMARY KEY NOT NULL,
	"item_name" text NOT NULL,
	"sku" text,
	"quantity" integer NOT NULL,
	"status" text DEFAULT 'ordered' NOT NULL,
	"branch" text,
	"combined_quantity" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "role" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "clinic_patient" ADD COLUMN "occupation" text;--> statement-breakpoint
ALTER TABLE "clinic_patient" ADD COLUMN "civil_status" text;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_performed_by_user_id_fk" FOREIGN KEY ("performed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_appointment" ADD CONSTRAINT "clinic_appointment_clinic_patient_id_clinic_patient_id_fk" FOREIGN KEY ("clinic_patient_id") REFERENCES "public"."clinic_patient"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_appointment" ADD CONSTRAINT "clinic_appointment_dentist_id_user_id_fk" FOREIGN KEY ("dentist_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_appointment" ADD CONSTRAINT "clinic_appointment_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_billing" ADD CONSTRAINT "clinic_billing_appointment_id_clinic_appointment_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."clinic_appointment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_patient_medical_alert" ADD CONSTRAINT "clinic_patient_medical_alert_clinic_patient_id_clinic_patient_id_fk" FOREIGN KEY ("clinic_patient_id") REFERENCES "public"."clinic_patient"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_patient_medical_alert" ADD CONSTRAINT "clinic_patient_medical_alert_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_patient_xray" ADD CONSTRAINT "clinic_patient_xray_clinic_patient_id_clinic_patient_id_fk" FOREIGN KEY ("clinic_patient_id") REFERENCES "public"."clinic_patient"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic_patient_xray" ADD CONSTRAINT "clinic_patient_xray_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_performed_by_idx" ON "audit_logs" USING btree ("performed_by");--> statement-breakpoint
CREATE INDEX "audit_logs_resource_idx" ON "audit_logs" USING btree ("resource","record_id");--> statement-breakpoint
CREATE INDEX "clinic_appointment_patient_date_idx" ON "clinic_appointment" USING btree ("clinic_patient_id","appointment_date");--> statement-breakpoint
CREATE INDEX "clinic_appointment_dentist_date_idx" ON "clinic_appointment" USING btree ("dentist_id","appointment_date");--> statement-breakpoint
CREATE INDEX "clinic_billing_status_idx" ON "clinic_billing" USING btree ("status");--> statement-breakpoint
CREATE INDEX "clinic_patient_medical_alert_patient_idx" ON "clinic_patient_medical_alert" USING btree ("clinic_patient_id");--> statement-breakpoint
CREATE INDEX "clinic_patient_xray_patient_idx" ON "clinic_patient_xray" USING btree ("clinic_patient_id");--> statement-breakpoint
CREATE INDEX "inventory_branch_idx" ON "inventory" USING btree ("branch");--> statement-breakpoint
CREATE INDEX "inventory_order_branch_status_idx" ON "inventory_order" USING btree ("branch","status");