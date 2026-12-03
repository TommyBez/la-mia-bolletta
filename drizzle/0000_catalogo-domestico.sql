CREATE TYPE "public"."catalog_fuel" AS ENUM('E', 'G');--> statement-breakpoint
CREATE TYPE "public"."catalog_slot" AS ENUM('primary', 'retry');--> statement-breakpoint
CREATE TABLE "import_attempt" (
	"id" serial PRIMARY KEY NOT NULL,
	"day" date NOT NULL,
	"fuel" "catalog_fuel" NOT NULL,
	"finished_at" timestamp with time zone DEFAULT now() NOT NULL,
	"outcome" text NOT NULL,
	"detail" text,
	"edition_id" integer
);
--> statement-breakpoint
CREATE TABLE "edition" (
	"id" serial PRIMARY KEY NOT NULL,
	"fuel" "catalog_fuel" NOT NULL,
	"day" date NOT NULL,
	"xml_sha" text NOT NULL,
	"csv_sha" text NOT NULL,
	"xml_url" text NOT NULL,
	"csv_url" text NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL,
	"total_records" integer NOT NULL,
	"domestic_records" integer NOT NULL,
	CONSTRAINT "edition_content" UNIQUE("fuel","day","xml_sha","csv_sha")
);
--> statement-breakpoint
CREATE TABLE "exclusion" (
	"offer_id" integer NOT NULL,
	"reason_hash" text NOT NULL,
	"edition_id" integer NOT NULL,
	"revision_id" integer NOT NULL,
	CONSTRAINT "exclusion_offer_id_reason_hash_pk" PRIMARY KEY("offer_id","reason_hash")
);
--> statement-breakpoint
CREATE TABLE "finding" (
	"edition_id" integer NOT NULL,
	"offer_id" integer NOT NULL,
	"revision_id" integer NOT NULL,
	"reason_hash" text NOT NULL,
	"reason" text NOT NULL,
	CONSTRAINT "finding_edition_id_offer_id_revision_id_reason_hash_pk" PRIMARY KEY("edition_id","offer_id","revision_id","reason_hash")
);
--> statement-breakpoint
CREATE TABLE "offer" (
	"id" serial PRIMARY KEY NOT NULL,
	"fuel" "catalog_fuel" NOT NULL,
	"vat" text NOT NULL,
	"code" text NOT NULL,
	CONSTRAINT "offer_identity" UNIQUE("fuel","vat","code")
);
--> statement-breakpoint
CREATE TABLE "parameter" (
	"edition_id" integer NOT NULL,
	"name" text NOT NULL,
	"value" text NOT NULL,
	"description" text NOT NULL,
	CONSTRAINT "parameter_edition_id_name_pk" PRIMARY KEY("edition_id","name")
);
--> statement-breakpoint
CREATE TABLE "presence" (
	"edition_id" integer NOT NULL,
	"offer_id" integer NOT NULL,
	"revision_id" integer NOT NULL,
	CONSTRAINT "presence_edition_id_offer_id_revision_id_pk" PRIMARY KEY("edition_id","offer_id","revision_id")
);
--> statement-breakpoint
CREATE TABLE "revision" (
	"id" serial PRIMARY KEY NOT NULL,
	"offer_id" integer NOT NULL,
	"fingerprint" text NOT NULL,
	"name" text NOT NULL,
	"price_type" text NOT NULL,
	CONSTRAINT "revision_fingerprint" UNIQUE("offer_id","fingerprint"),
	CONSTRAINT "revision_offer_id" UNIQUE("offer_id","id")
);
--> statement-breakpoint
CREATE TABLE "section" (
	"revision_id" integer NOT NULL,
	"key" text NOT NULL,
	"parent_key" text,
	"path" text NOT NULL,
	"position" integer NOT NULL,
	"fields" jsonb NOT NULL,
	CONSTRAINT "section_revision_id_key_pk" PRIMARY KEY("revision_id","key")
);
--> statement-breakpoint
CREATE TABLE "import_slot" (
	"day" date NOT NULL,
	"fuel" "catalog_fuel" NOT NULL,
	"slot" "catalog_slot" NOT NULL,
	"claimed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "import_slot_day_fuel_slot_pk" PRIMARY KEY("day","fuel","slot")
);
--> statement-breakpoint
CREATE TABLE "source_blob" (
	"sha" text PRIMARY KEY NOT NULL,
	"byte_count" integer NOT NULL,
	"zlib_data" "bytea" NOT NULL
);
--> statement-breakpoint
ALTER TABLE "import_attempt" ADD CONSTRAINT "import_attempt_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edition" ADD CONSTRAINT "edition_xml_sha_source_blob_sha_fk" FOREIGN KEY ("xml_sha") REFERENCES "public"."source_blob"("sha") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edition" ADD CONSTRAINT "edition_csv_sha_source_blob_sha_fk" FOREIGN KEY ("csv_sha") REFERENCES "public"."source_blob"("sha") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exclusion" ADD CONSTRAINT "exclusion_finding_fk" FOREIGN KEY ("edition_id","offer_id","revision_id","reason_hash") REFERENCES "public"."finding"("edition_id","offer_id","revision_id","reason_hash") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding" ADD CONSTRAINT "finding_presence_fk" FOREIGN KEY ("edition_id","offer_id","revision_id") REFERENCES "public"."presence"("edition_id","offer_id","revision_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parameter" ADD CONSTRAINT "parameter_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presence" ADD CONSTRAINT "presence_edition_id_edition_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."edition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presence" ADD CONSTRAINT "presence_revision_fk" FOREIGN KEY ("offer_id","revision_id") REFERENCES "public"."revision"("offer_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "revision" ADD CONSTRAINT "revision_offer_id_offer_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offer"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "section" ADD CONSTRAINT "section_revision_id_revision_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."revision"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "section" ADD CONSTRAINT "section_parent_fk" FOREIGN KEY ("revision_id","parent_key") REFERENCES "public"."section"("revision_id","key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "edition_by_day" ON "edition" USING btree ("fuel","day" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE VIEW "public"."current_editions" AS (select distinct on (fuel) id, fuel, day, total_records, domestic_records
         from edition order by fuel, day desc, id desc);--> statement-breakpoint
CREATE VIEW "public"."current_offers" AS (select e.fuel, e.day, e.id as edition_id, o.id as offer_id, o.vat, o.code,
         case when count(*)=1 then min(p.revision_id) end as revision_id,
         case when exists(select 1 from exclusion x where x.offer_id=o.id)
              then 'excluded' else 'pending' end as state
         from current_editions e join presence p on p.edition_id=e.id
         join offer o on o.id=p.offer_id group by e.fuel, e.day, e.id, o.id);