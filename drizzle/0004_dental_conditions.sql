CREATE TABLE IF NOT EXISTS "dental_condition" (
	"label_key" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dental_condition" ENABLE ROW LEVEL SECURITY;
