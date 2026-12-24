CREATE TABLE "vat_rates" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"vat_class" text NOT NULL,
	"percent" integer NOT NULL,
	"valid_from" date NOT NULL,
	"valid_to" date,
	CONSTRAINT "vat_rates_vat_class_check" CHECK ("vat_rates"."vat_class" in ('food', 'standard')),
	CONSTRAINT "vat_rates_percent_check" CHECK ("vat_rates"."percent" between 0 and 100),
	CONSTRAINT "vat_rates_period_check" CHECK ("vat_rates"."valid_to" >= "vat_rates"."valid_from")
);
--> statement-breakpoint
-- Added by hand: Drizzle Kit does not generate the lines below.
-- No two rates for the same class on the same day. An empty valid_to has no end.
alter table "vat_rates" add constraint "vat_rates_no_overlap"
	exclude using gist ("vat_class" with =, daterange("valid_from", "valid_to", '[]') with &&);--> statement-breakpoint
-- A platform table that is only read: rates change through migrations.
grant select on "vat_rates" to fm_app, fm_platform;--> statement-breakpoint
insert into "vat_rates" ("vat_class", "percent", "valid_from", "valid_to") values
	('food', 12, '2026-01-01', '2026-03-31'),
	('food', 6, '2026-04-01', '2027-12-31'),
	('food', 12, '2028-01-01', null),
	('standard', 25, '2026-01-01', null);
