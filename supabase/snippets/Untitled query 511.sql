ALTER TABLE "dental_chart" ALTER COLUMN "patient_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "dental_chart" ADD COLUMN "clinic_patient_id" text;--> statement-breakpoint
ALTER TABLE "dental_chart" ADD CONSTRAINT "dental_chart_clinic_patient_id_clinic_patient_id_fk" FOREIGN KEY ("clinic_patient_id") REFERENCES "public"."clinic_patient"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dental_chart_clinic_patient_id_idx" ON "dental_chart" USING btree ("clinic_patient_id");--> statement-breakpoint
ALTER TABLE "dental_chart" ADD CONSTRAINT "dental_chart_clinic_patient_tooth_surface_unique" UNIQUE("clinic_patient_id","tooth_number","surface");--> statement-breakpoint
ALTER TABLE "dental_chart" ADD CONSTRAINT "dental_chart_single_patient_source_check" CHECK (("dental_chart"."patient_id" IS NOT NULL AND "dental_chart"."clinic_patient_id" IS NULL) OR ("dental_chart"."patient_id" IS NULL AND "dental_chart"."clinic_patient_id" IS NOT NULL));