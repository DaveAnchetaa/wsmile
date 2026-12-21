ALTER TABLE "clinic_appointment" DROP CONSTRAINT "clinic_appointment_dentist_id_user_id_fk";
--> statement-breakpoint
DROP INDEX "clinic_appointment_dentist_date_idx";--> statement-breakpoint
ALTER TABLE "clinic_appointment" ALTER COLUMN "dentist_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "clinic_appointment" ADD COLUMN "dentist_name" text;--> statement-breakpoint
UPDATE "clinic_appointment" AS a
SET "dentist_name" = u."name"
FROM "user" AS u
WHERE u."id" = a."dentist_id";--> statement-breakpoint
ALTER TABLE "clinic_appointment" ALTER COLUMN "dentist_name" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "clinic_appointment_dentist_date_idx" ON "clinic_appointment" USING btree ("dentist_name","appointment_date");