CREATE TABLE "content_pages" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"locale" text NOT NULL,
	"body" text NOT NULL,
	CONSTRAINT "content_pages_tenant_id_id_unique" UNIQUE("tenant_id","id"),
	CONSTRAINT "content_pages_slug_locale_unique" UNIQUE("tenant_id","slug","locale"),
	CONSTRAINT "content_pages_slug_check" CHECK ("content_pages"."slug" in ('terms', 'privacy', 'delivery', 'returns', 'contact')),
	CONSTRAINT "content_pages_locale_check" CHECK ("content_pages"."locale" in ('sv', 'en')),
	CONSTRAINT "content_pages_body_check" CHECK ("content_pages"."body" ~ '[^[:space:]]' and char_length("content_pages"."body") <= 50000)
);
--> statement-breakpoint
ALTER TABLE "content_pages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "content_pages" ADD CONSTRAINT "content_pages_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "content_pages" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "content_pages" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);--> statement-breakpoint
-- Added by hand: Drizzle Kit does not generate the lines below.
-- Row-level security applies to the table owner, fm_owner, too.
alter table "content_pages" force row level security;--> statement-breakpoint
grant select, insert, update, delete on "content_pages" to fm_app, fm_platform;
