CREATE TABLE IF NOT EXISTS "appointment_reminder_template" (
	"branch" text PRIMARY KEY NOT NULL,
	"template" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "appointment_reminder_template" ENABLE ROW LEVEL SECURITY;
