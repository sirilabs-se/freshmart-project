CREATE TABLE "promo_codes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"code" text NOT NULL,
	"percent" integer NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"first_order_only" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "promo_codes_tenant_id_id_unique" UNIQUE("tenant_id","id"),
	CONSTRAINT "promo_codes_tenant_id_code_unique" UNIQUE("tenant_id","code"),
	CONSTRAINT "promo_codes_code_check" CHECK ("promo_codes"."code" ~ '^[A-ZÅÄÖ0-9-]{3,30}$'),
	CONSTRAINT "promo_codes_percent_check" CHECK ("promo_codes"."percent" between 1 and 100),
	CONSTRAINT "promo_codes_dates_check" CHECK ("promo_codes"."ends_at" > "promo_codes"."starts_at")
);
--> statement-breakpoint
ALTER TABLE "promo_codes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "carts" ADD COLUMN "promo_code_id" uuid;--> statement-breakpoint
ALTER TABLE "promo_codes" ADD CONSTRAINT "promo_codes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_promo_code_fk" FOREIGN KEY ("tenant_id","promo_code_id") REFERENCES "public"."promo_codes"("tenant_id","id") ON DELETE set null ("promo_code_id") ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "promo_codes" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "promo_codes" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);
--> statement-breakpoint
-- Added by hand: Drizzle Kit does not generate the lines below, or "set null (promo_code_id)" above.
alter table "promo_codes" force row level security;--> statement-breakpoint
grant select, insert, update, delete on "promo_codes" to fm_app, fm_platform;
