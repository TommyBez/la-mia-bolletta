CREATE TYPE "public"."review_action" AS ENUM('confirmed', 'readmitted');--> statement-breakpoint
CREATE TABLE "review_decision" (
	"id" serial PRIMARY KEY NOT NULL,
	"exclusion_id" integer NOT NULL,
	"action" "review_action" NOT NULL,
	"reason" text NOT NULL,
	"reviewer" text NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "review_reason_required" CHECK (btrim("review_decision"."reason") <> ''),
	CONSTRAINT "review_reviewer_required" CHECK (btrim("review_decision"."reviewer") <> '')
);
--> statement-breakpoint
ALTER TABLE "exclusion" DROP CONSTRAINT "exclusion_offer_id_reason_hash_pk";--> statement-breakpoint
ALTER TABLE "exclusion" ADD COLUMN "id" serial PRIMARY KEY NOT NULL;--> statement-breakpoint
ALTER TABLE "review_decision" ADD CONSTRAINT "review_decision_exclusion_id_exclusion_id_fk" FOREIGN KEY ("exclusion_id") REFERENCES "public"."exclusion"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "review_decision_by_case" ON "review_decision" USING btree ("exclusion_id","id" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "exclusion" ADD CONSTRAINT "exclusion_revision_reason" UNIQUE("offer_id","revision_id","reason_hash");--> statement-breakpoint
-- Recover findings previously coalesced by (offer_id, reason_hash). Historical backfills
-- were deliberately imported without applying exclusions to the current catalog.
WITH observed AS (
  SELECT id, day, max(day) OVER (PARTITION BY fuel ORDER BY id) AS current_day FROM edition
)
INSERT INTO exclusion (offer_id, revision_id, edition_id, reason_hash)
SELECT DISTINCT ON (f.offer_id, f.revision_id, f.reason_hash)
       f.offer_id, f.revision_id, f.edition_id, f.reason_hash
FROM finding f JOIN observed e ON e.id=f.edition_id AND e.day=e.current_day
ORDER BY f.offer_id, f.revision_id, f.reason_hash, f.edition_id
ON CONFLICT DO NOTHING;--> statement-breakpoint
CREATE FUNCTION preserve_review_decision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Le decisioni di revisione sono immutabili';
END;
$$;--> statement-breakpoint
CREATE TRIGGER review_decision_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON review_decision
FOR EACH STATEMENT EXECUTE FUNCTION preserve_review_decision();--> statement-breakpoint
CREATE VIEW "public"."review_cases" AS (select x.id, x.offer_id, x.revision_id, x.edition_id, x.reason_hash,
          coalesce(d.action::text, 'open') as status, d.id as last_decision_id
          from exclusion x left join lateral (
            select id, action from review_decision where exclusion_id=x.id order by id desc limit 1
          ) d on true);--> statement-breakpoint
CREATE OR REPLACE VIEW "public"."current_offers" AS (select e.fuel, e.day, e.id as edition_id, o.id as offer_id, o.vat, o.code,
         case when count(*)=1 then min(p.revision_id) end as revision_id,
         case when exists(select 1 from review_cases x where x.offer_id=o.id and x.status <> 'readmitted') then 'excluded'
              when count(*)=1 and count(c.revision_id)=1 then 'admitted'
              else 'pending' end as state
         from current_editions e join presence p on p.edition_id=e.id
         left join revision_note_check c on c.revision_id=p.revision_id
         join offer o on o.id=p.offer_id group by e.fuel, e.day, e.id, o.id);
