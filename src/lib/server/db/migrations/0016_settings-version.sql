ALTER TABLE "tenant_settings" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
-- Added by hand. fm_app may only read tenants. This changes the name of the current store
-- (app.tenant_id) and nothing else.
create function set_store_name(new_name text) returns void
language sql security definer set search_path = ''
as $$
	update public.tenants set name = new_name
	where id = nullif(current_setting('app.tenant_id', true), '')::uuid
$$;--> statement-breakpoint
revoke all on function set_store_name(text) from public;--> statement-breakpoint
grant execute on function set_store_name(text) to fm_app, fm_platform;
