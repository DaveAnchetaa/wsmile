CREATE TABLE IF NOT EXISTS "inventory" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "category" text NOT NULL,
  "sku" text NOT NULL,
  "stock" integer DEFAULT 0 NOT NULL,
  "stock_unit" text DEFAULT 'units' NOT NULL,
  "price" numeric(12,2) DEFAULT '0' NOT NULL,
  "status" text DEFAULT 'in_stock' NOT NULL,
  "branch" text NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "inventory_sku_branch_unique" UNIQUE("sku", "branch")
);
CREATE INDEX IF NOT EXISTS "inventory_branch_idx" ON "inventory" USING btree ("branch");
CREATE TABLE IF NOT EXISTS "inventory_order" (
  "id" text PRIMARY KEY NOT NULL,
  "item_name" text NOT NULL,
  "sku" text,
  "quantity" integer NOT NULL,
  "status" text DEFAULT 'ordered' NOT NULL,
  "branch" text,
  "combined_quantity" integer DEFAULT 0 NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "inventory_order_branch_status_idx" ON "inventory_order" USING btree ("branch", "status");
