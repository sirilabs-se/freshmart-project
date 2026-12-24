CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"template" text NOT NULL,
	"recipient" text,
	"payload" jsonb,
	"locale" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error" text,
	"sent_at" timestamp with time zone,
	CONSTRAINT "notifications_tenant_id_id_unique" UNIQUE("tenant_id","id"),
	CONSTRAINT "notifications_channel_check" CHECK ("notifications"."channel" in ('email', 'sms')),
	CONSTRAINT "notifications_status_check" CHECK ("notifications"."status" in ('pending', 'sent', 'failed')),
	CONSTRAINT "notifications_locale_check" CHECK ("notifications"."locale" in ('sv', 'en')),
	CONSTRAINT "notifications_attempts_check" CHECK ("notifications"."attempts" >= 0),
	CONSTRAINT "notifications_pending_check" CHECK ("notifications"."status" <> 'pending' or ("notifications"."recipient" is not null and "notifications"."payload" is not null))
);
--> statement-breakpoint
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notifications_due_index" ON "notifications" USING btree ("tenant_id","next_attempt_at") WHERE "notifications"."status" = 'pending';--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "notifications" AS PERMISSIVE FOR ALL TO "fm_app" USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "platform_access" ON "notifications" AS PERMISSIVE FOR ALL TO "fm_platform" USING (true) WITH CHECK (true);--> statement-breakpoint
-- Added by hand: Drizzle Kit does not generate the lines below.
-- Row-level security applies to the table owner, fm_owner, too.
alter table "notifications" force row level security;--> statement-breakpoint
grant select, insert, update, delete on "notifications" to fm_app, fm_platform;
