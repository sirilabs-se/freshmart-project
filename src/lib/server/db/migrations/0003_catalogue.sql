CREATE TABLE "branch_products" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"price_ore" integer NOT NULL,
	"offer_price_ore" integer,
	"offer_from" date,
	"offer_to" date,
	"is_available" boolean DEFAULT true NOT NULL,
	"popularity" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "branch_products_tenant_id_id_unique" UNIQUE("tenant_id","id"),
	CONSTRAINT "branch_products_product_unique" UNIQUE("tenant_id","branch_id","product_id"),
	CONSTRAINT "branch_products_price_ore_check" CHECK ("branch_products"."price_ore" > 0),
	CONSTRAINT "branch_products_offer_price_ore_check" CHECK ("branch_products"."offer_price_ore" > 0),
	CONSTRAINT "branch_products_offer_complete_check" CHECK (num_nonnulls("branch_products"."offer_price_ore", "branch_products"."offer_from", "branch_products"."offer_to") in (0, 3)),
	CONSTRAINT "branch_products_offer_dates_check" CHECK ("branch_products"."offer_to" >= "branch_products"."offer_from"),
	CONSTRAINT "branch_products_popularity_check" CHECK ("branch_products"."popularity" >= 0)
);
--> statement-breakpoint
ALTER TABLE "branch_products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"intro" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"image_key" text,
	CONSTRAINT "categories_tenant_id_id_unique" UNIQUE("tenant_id","id"),
	CONSTRAINT "categories_slug_unique" UNIQUE("tenant_id","slug"),
	CONSTRAINT "categories_slug_check" CHECK ("categories"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "categories_slug_reserved_check" CHECK ("categories"."slug" not in ('organic', 'deals'))
);
--> statement-breakpoint
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "price_history" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"branch_product_id" uuid NOT NULL,
	"price_ore" integer NOT NULL,
	"valid_from" timestamp with time zone NOT NULL,
	"valid_to" timestamp with time zone,
	CONSTRAINT "price_history_tenant_id_id_unique" UNIQUE("tenant_id","id"),
	CONSTRAINT "price_history_price_ore_check" CHECK ("price_history"."price_ore" > 0),
	CONSTRAINT "price_history_period_check" CHECK ("price_history"."valid_to" > "price_history"."valid_from")
);
--> statement-breakpoint
ALTER TABLE "price_history" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"category_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" text,
	"description" text,
	"storage" text,
	"ingredients" text,
	"allergens" text[],
	"origin_country" text,
	"is_organic" boolean DEFAULT false NOT NULL,
	"is_featured" boolean DEFAULT false NOT NULL,
	"is_single_ingredient" boolean DEFAULT false NOT NULL,
	"net_quantity" integer,
	"net_unit" text,
	"vat_class" text NOT NULL,
	"image_key" text,
	"status" text DEFAULT 'draft' NOT NULL,
	CONSTRAINT "products_tenant_id_id_unique" UNIQUE("tenant_id","id"),
	CONSTRAINT "products_slug_unique" UNIQUE("tenant_id","slug"),
	CONSTRAINT "products_slug_check" CHECK ("products"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "products_allergens_check" CHECK ("products"."allergens" <@ array['gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soy', 'milk', 'nuts', 'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs']::text[]),
	CONSTRAINT "products_origin_country_check" CHECK ("products"."origin_country" ~ '^[A-Z]{2}$'),
	CONSTRAINT "products_net_quantity_check" CHECK ("products"."net_quantity" > 0),
	CONSTRAINT "products_net_unit_check" CHECK ("products"."net_unit" in ('g', 'ml', 'piece')),
	CONSTRAINT "products_vat_class_check" CHECK ("products"."vat_class" in ('food', 'standard')),
	CONSTRAINT "products_status_check" CHECK ("products"."status" in ('draft', 'active', 'archived')),
	CONSTRAINT "products_active_quantity_check" CHECK ("products"."status" <> 'active' or ("products"."net_quantity" is not null and "products"."net_unit" is not null)),
	CONSTRAINT "products_active_food_check" CHECK ("products"."status" <> 'active' or "products"."vat_class" <> 'food' or ("products"."allergens" is not null and ("products"."is_single_ingredient" or coalesce(btrim("products"."ingredients"), '') <> '')))
);
--> statement-breakpoint
ALTER TABLE "products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "branch_products" ADD CONSTRAINT "branch_products_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branch_products" ADD CONSTRAINT "branch_products_branch_fk" FOREIGN KEY ("tenant_id","branch_id") REFERENCES "public"."branches"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branch_products" ADD CONSTRAINT "branch_products_product_fk" FOREIGN KEY ("tenant_id","product_id") REFERENCES "public"."products"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_branch_product_fk" FOREIGN KEY ("tenant_id","branch_product_id") REFERENCES "public"."branch_products"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_category_fk" FOREIGN KEY ("tenant_id","category_id") REFERENCES "public"."categories"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "branch_products" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "branch_products" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "categories" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "categories" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "price_history" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "price_history" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "products" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "products" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);--> statement-breakpoint
-- Added by hand: Drizzle Kit does not generate the lines below.
-- One price at a time for a product in a branch. An empty valid_to has no end.
alter table "price_history" add constraint "price_history_no_overlap"
	exclude using gist ("tenant_id" with =, "branch_product_id" with =, tstzrange("valid_from", "valid_to") with &&);--> statement-breakpoint
-- Row-level security applies to the table owner, fm_owner, too.
alter table "categories" force row level security;--> statement-breakpoint
alter table "products" force row level security;--> statement-breakpoint
alter table "branch_products" force row level security;--> statement-breakpoint
alter table "price_history" force row level security;--> statement-breakpoint
grant select, insert, update, delete on "categories", "products", "branch_products", "price_history" to fm_app, fm_platform;
