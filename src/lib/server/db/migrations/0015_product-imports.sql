CREATE TABLE "product_imports" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"rows" jsonb NOT NULL,
	"result" jsonb,
	CONSTRAINT "product_imports_tenant_id_id_unique" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "product_imports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "product_imports" ADD CONSTRAINT "product_imports_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "product_imports" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "product_imports" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);
--> statement-breakpoint
-- Added by hand: Drizzle Kit does not generate the lines below.
alter table "product_imports" force row level security;--> statement-breakpoint
grant select, insert, update, delete on "product_imports" to fm_app, fm_platform;
