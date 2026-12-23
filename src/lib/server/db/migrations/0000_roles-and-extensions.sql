-- Needed for the exclusion constraint on price_history (no overlapping periods).
create extension if not exists btree_gist;
--> statement-breakpoint
-- The app and platform roles may use the schema, but not create in it.
-- No default privileges: each later migration grants access table by table.
grant usage on schema public to fm_app, fm_platform;
