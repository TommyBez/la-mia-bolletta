CREATE TABLE "revision_note_check" (
	"revision_id" integer PRIMARY KEY NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"outcome" text NOT NULL,
	"audit" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "finding" ADD COLUMN "evidence" text;--> statement-breakpoint
ALTER TABLE "finding" ADD COLUMN "path" text;--> statement-breakpoint
ALTER TABLE "revision_note_check" ADD CONSTRAINT "revision_note_check_revision_id_revision_id_fk" FOREIGN KEY ("revision_id") REFERENCES "public"."revision"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE OR REPLACE VIEW "public"."current_offers" AS (select e.fuel, e.day, e.id as edition_id, o.id as offer_id, o.vat, o.code,
         case when count(*)=1 then min(p.revision_id) end as revision_id,
         case when exists(select 1 from exclusion x where x.offer_id=o.id) then 'excluded'
              when count(*)=1 and count(c.revision_id)=1 then 'admitted'
              else 'pending' end as state
         from current_editions e join presence p on p.edition_id=e.id
         left join revision_note_check c on c.revision_id=p.revision_id
         join offer o on o.id=p.offer_id group by e.fuel, e.day, e.id, o.id);
