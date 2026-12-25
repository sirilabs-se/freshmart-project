CREATE TABLE "job_runs" (
	"name" text PRIMARY KEY NOT NULL,
	"last_started_at" timestamp with time zone NOT NULL,
	"last_finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "deletion_warned_at" timestamp with time zone;--> statement-breakpoint
-- No store's data, so no row-level security. The job claims and finishes its runs as fm_app.
grant select, insert, update on "job_runs" to fm_app, fm_platform;
