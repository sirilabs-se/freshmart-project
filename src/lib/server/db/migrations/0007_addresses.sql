CREATE TABLE "addresses" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"label" text NOT NULL,
	"street" text NOT NULL,
	"details" text,
	"postcode" text NOT NULL,
	"city" text NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	CONSTRAINT "addresses_tenant_id_id_unique" UNIQUE("tenant_id","id"),
	CONSTRAINT "addresses_postcode_check" CHECK ("addresses"."postcode" ~ '^[0-9]{5}$')
);
--> statement-breakpoint
ALTER TABLE "addresses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_account_fk" FOREIGN KEY ("tenant_id","account_id") REFERENCES "public"."accounts"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "addresses_tenant_id_account_id_index" ON "addresses" USING btree ("tenant_id","account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "addresses_one_default" ON "addresses" USING btree ("tenant_id","account_id") WHERE "addresses"."is_default";--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "addresses" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "addresses" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);--> statement-breakpoint
-- Added by hand: Drizzle Kit does not generate the lines below.
alter table "addresses" force row level security;--> statement-breakpoint
grant select, insert, update, delete on "addresses" to fm_app, fm_platform;
