CREATE TABLE IF NOT EXISTS "index_daily" (
	"date" date PRIMARY KEY NOT NULL,
	"sitemap_pages" integer NOT NULL,
	"checked_pages" integer NOT NULL,
	"indexed_pages" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "page_index" (
	"url" text PRIMARY KEY NOT NULL,
	"is_indexed" boolean NOT NULL,
	"reason" varchar(200) NOT NULL,
	"crawled_at" timestamp,
	"checked_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "search_daily" (
	"section" varchar(20) NOT NULL,
	"date" date NOT NULL,
	"clicks" integer NOT NULL,
	"impressions" integer NOT NULL,
	"position" real NOT NULL,
	CONSTRAINT "search_daily_section_date_pk" PRIMARY KEY("section","date")
);
