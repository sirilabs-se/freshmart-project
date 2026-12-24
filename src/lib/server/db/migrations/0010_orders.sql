CREATE TABLE "order_events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"type" text NOT NULL,
	"actor_account_id" uuid,
	"actor_name" text,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "order_events_tenant_id_id_unique" UNIQUE("tenant_id","id")
);
--> statement-breakpoint
ALTER TABLE "order_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "order_items" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"name" text NOT NULL,
	"size_text" text NOT NULL,
	"unit_price_ore" integer NOT NULL,
	"vat_class" text NOT NULL,
	"vat_percent" integer NOT NULL,
	"quantity_ordered" integer NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "order_items_tenant_id_id_unique" UNIQUE("tenant_id","id"),
	CONSTRAINT "order_items_tenant_id_order_id_product_id_unique" UNIQUE("tenant_id","order_id","product_id"),
	CONSTRAINT "order_items_unit_price_ore_check" CHECK ("order_items"."unit_price_ore" >= 0),
	CONSTRAINT "order_items_vat_class_check" CHECK ("order_items"."vat_class" in ('food', 'standard')),
	CONSTRAINT "order_items_vat_percent_check" CHECK ("order_items"."vat_percent" between 0 and 100),
	CONSTRAINT "order_items_quantity_ordered_check" CHECK ("order_items"."quantity_ordered" between 1 and 99),
	CONSTRAINT "order_items_quantity_check" CHECK ("order_items"."quantity" between 0 and "order_items"."quantity_ordered")
);
--> statement-breakpoint
ALTER TABLE "order_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"account_id" uuid,
	"number" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"link_token_hash" text NOT NULL,
	"placed_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'placed' NOT NULL,
	"payment_status" text DEFAULT 'unpaid' NOT NULL,
	"payment_method" text,
	"collected_ore" integer,
	"paid_at" timestamp with time zone,
	"collected_by" uuid,
	"name" text NOT NULL,
	"email" text,
	"phone" text,
	"street" text NOT NULL,
	"details" text,
	"postcode" text NOT NULL,
	"city" text NOT NULL,
	"note" text,
	"delivery_text" text,
	"promo_code" text,
	"promo_percent" integer,
	"subtotal_ore" integer NOT NULL,
	"discount_ore" integer NOT NULL,
	"delivery_fee_ore" integer NOT NULL,
	"total_ore" integer NOT NULL,
	"vat_lines" jsonb NOT NULL,
	"locale" text NOT NULL,
	"cancel_reason" text,
	CONSTRAINT "orders_tenant_id_id_unique" UNIQUE("tenant_id","id"),
	CONSTRAINT "orders_tenant_id_number_unique" UNIQUE("tenant_id","number"),
	CONSTRAINT "orders_tenant_id_idempotency_key_unique" UNIQUE("tenant_id","idempotency_key"),
	CONSTRAINT "orders_tenant_id_link_token_hash_unique" UNIQUE("tenant_id","link_token_hash"),
	CONSTRAINT "orders_status_check" CHECK ("orders"."status" in ('placed', 'packed', 'out_for_delivery', 'delivered', 'cancelled')),
	CONSTRAINT "orders_payment_status_check" CHECK ("orders"."payment_status" in ('unpaid', 'paid')),
	CONSTRAINT "orders_payment_method_check" CHECK ("orders"."payment_method" in ('cash', 'card')),
	CONSTRAINT "orders_delivered_paid_check" CHECK ("orders"."status" <> 'delivered' or "orders"."payment_status" = 'paid'),
	CONSTRAINT "orders_promo_percent_check" CHECK ("orders"."promo_percent" between 1 and 100),
	CONSTRAINT "orders_promo_complete_check" CHECK (num_nonnulls("orders"."promo_code", "orders"."promo_percent") <> 1),
	CONSTRAINT "orders_amounts_check" CHECK (least("orders"."subtotal_ore", "orders"."discount_ore", "orders"."delivery_fee_ore", "orders"."total_ore", "orders"."collected_ore") >= 0),
	CONSTRAINT "orders_locale_check" CHECK ("orders"."locale" in ('sv', 'en'))
);
--> statement-breakpoint
ALTER TABLE "orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_order_fk" FOREIGN KEY ("tenant_id","order_id") REFERENCES "public"."orders"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_actor_fk" FOREIGN KEY ("tenant_id","actor_account_id") REFERENCES "public"."accounts"("tenant_id","id") ON DELETE set null ("actor_account_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_fk" FOREIGN KEY ("tenant_id","order_id") REFERENCES "public"."orders"("tenant_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_fk" FOREIGN KEY ("tenant_id","product_id") REFERENCES "public"."products"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_branch_fk" FOREIGN KEY ("tenant_id","branch_id") REFERENCES "public"."branches"("tenant_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_account_fk" FOREIGN KEY ("tenant_id","account_id") REFERENCES "public"."accounts"("tenant_id","id") ON DELETE set null ("account_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_collected_by_fk" FOREIGN KEY ("tenant_id","collected_by") REFERENCES "public"."accounts"("tenant_id","id") ON DELETE set null ("collected_by") ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_events_tenant_id_order_id_index" ON "order_events" USING btree ("tenant_id","order_id");--> statement-breakpoint
CREATE INDEX "orders_tenant_id_account_id_index" ON "orders" USING btree ("tenant_id","account_id");--> statement-breakpoint
CREATE INDEX "orders_tenant_id_email_index" ON "orders" USING btree ("tenant_id","email");--> statement-breakpoint
CREATE INDEX "orders_tenant_id_placed_at_index" ON "orders" USING btree ("tenant_id","placed_at");--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "order_events" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "order_events" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "order_items" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "order_items" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "orders" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "orders" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);
--> statement-breakpoint
-- Added by hand: Drizzle Kit does not generate the lines below, or the "set null (…)" above.
alter table "orders" force row level security;--> statement-breakpoint
grant select, insert, update, delete on "orders" to fm_app, fm_platform;--> statement-breakpoint
alter table "order_items" force row level security;--> statement-breakpoint
grant select, insert, update, delete on "order_items" to fm_app, fm_platform;--> statement-breakpoint
alter table "order_events" force row level security;--> statement-breakpoint
grant select, insert, update, delete on "order_events" to fm_app, fm_platform;
