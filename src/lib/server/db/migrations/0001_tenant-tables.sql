CREATE TABLE "branches" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"delivery_fee_ore" integer DEFAULT 0 NOT NULL,
	"free_delivery_from_ore" integer,
	"delivery_text" text,
	"opening_hours" text,
	CONSTRAINT "branches_tenant_id_id_unique" UNIQUE("tenant_id","id"),
	CONSTRAINT "branches_delivery_fee_ore_check" CHECK ("branches"."delivery_fee_ore" >= 0),
	CONSTRAINT "branches_free_delivery_from_ore_check" CHECK ("branches"."free_delivery_from_ore" >= 0)
);
--> statement-breakpoint
ALTER TABLE "branches" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "delivery_areas" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"postcode_prefix" text NOT NULL,
	CONSTRAINT "delivery_areas_tenant_id_id_unique" UNIQUE("tenant_id","id"),
	CONSTRAINT "delivery_areas_branch_prefix_unique" UNIQUE("tenant_id","branch_id","postcode_prefix"),
	CONSTRAINT "delivery_areas_postcode_prefix_check" CHECK ("delivery_areas"."postcode_prefix" ~ '^[0-9]{2,5}$')
);
--> statement-breakpoint
ALTER TABLE "delivery_areas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tenant_domains" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"hostname" text NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"verified_at" timestamp with time zone,
	CONSTRAINT "tenant_domains_hostname_unique" UNIQUE("hostname"),
	CONSTRAINT "tenant_domains_hostname_check" CHECK ("tenant_domains"."hostname" = lower("tenant_domains"."hostname")),
	CONSTRAINT "tenant_domains_primary_verified_check" CHECK (not "tenant_domains"."is_primary" or "tenant_domains"."verified_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "tenant_settings" (
	"tenant_id" uuid PRIMARY KEY NOT NULL,
	"template" text DEFAULT 'classic' NOT NULL,
	"tagline" text,
	"logo_key" text,
	"favicon_key" text,
	"brand_color" text,
	"accent_color" text,
	"default_locale" text DEFAULT 'sv' NOT NULL,
	"order_prefix" text NOT NULL,
	"next_order_number" integer DEFAULT 1 NOT NULL,
	"legal_name" text,
	"org_number" text,
	"contact_email" text,
	"contact_phone" text,
	"contact_address" text,
	"facebook_url" text,
	"instagram_url" text,
	"x_url" text,
	CONSTRAINT "tenant_settings_brand_color_check" CHECK ("tenant_settings"."brand_color" ~ '^#[0-9a-f]{6}$'),
	CONSTRAINT "tenant_settings_accent_color_check" CHECK ("tenant_settings"."accent_color" ~ '^#[0-9a-f]{6}$'),
	CONSTRAINT "tenant_settings_default_locale_check" CHECK ("tenant_settings"."default_locale" in ('sv', 'en')),
	CONSTRAINT "tenant_settings_order_prefix_check" CHECK ("tenant_settings"."order_prefix" ~ '^[A-Z]{1,5}$'),
	CONSTRAINT "tenant_settings_next_order_number_check" CHECK ("tenant_settings"."next_order_number" > 0)
);
--> statement-breakpoint
ALTER TABLE "tenant_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	CONSTRAINT "tenants_slug_unique" UNIQUE("slug"),
	CONSTRAINT "tenants_slug_check" CHECK ("tenants"."slug" ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$' and "tenants"."slug" not in ('admin', 'www')),
	CONSTRAINT "tenants_status_check" CHECK ("tenants"."status" in ('active', 'suspended'))
);
--> statement-breakpoint
ALTER TABLE "branches" ADD CONSTRAINT "branches_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_areas" ADD CONSTRAINT "delivery_areas_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_areas" ADD CONSTRAINT "delivery_areas_branch_fk" FOREIGN KEY ("tenant_id","branch_id") REFERENCES "public"."branches"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_domains" ADD CONSTRAINT "tenant_domains_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD CONSTRAINT "tenant_settings_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "branches_one_default" ON "branches" USING btree ("tenant_id") WHERE "branches"."is_default";--> statement-breakpoint
CREATE UNIQUE INDEX "tenant_domains_one_primary" ON "tenant_domains" USING btree ("tenant_id") WHERE "tenant_domains"."is_primary";--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "branches" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "branches" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "delivery_areas" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "delivery_areas" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "tenant_settings" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "tenant_settings" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);--> statement-breakpoint
-- Added by hand: Drizzle Kit does not generate the lines below.
-- Row-level security applies to the table owner, fm_owner, too.
alter table "tenant_settings" force row level security;--> statement-breakpoint
alter table "branches" force row level security;--> statement-breakpoint
alter table "delivery_areas" force row level security;--> statement-breakpoint
-- fm_app reads the platform tables and works in one store at a time; fm_platform reaches every store.
grant select on "tenants", "tenant_domains" to fm_app;--> statement-breakpoint
grant select, insert, update, delete on "tenant_settings", "branches", "delivery_areas" to fm_app;--> statement-breakpoint
grant select, insert, update, delete on "tenants", "tenant_domains", "tenant_settings", "branches", "delivery_areas" to fm_platform;--> statement-breakpoint
-- Only the three roles may connect, and nobody may create temporary tables.
do $$
begin
	execute format('revoke connect, temporary on database %I from public', current_database());
	execute format('grant connect on database %I to fm_app, fm_platform', current_database());
end
$$;
