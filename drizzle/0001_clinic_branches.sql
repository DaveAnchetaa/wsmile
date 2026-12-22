CREATE TABLE IF NOT EXISTS "public"."clinic_branch" (
	"value" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "public"."clinic_branch" ENABLE ROW LEVEL SECURITY;
