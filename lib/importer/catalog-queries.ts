import { sql } from "drizzle-orm";
import { getDb } from "../db/client";
import { currentEditions } from "../db/schema";
import type { Fuel } from "./fuel";

type Identity = { vat: string; code: string };

export async function catalogDates(): Promise<Partial<Record<Fuel, string>>> {
  const latest = await getDb()
    .select({ fuel: currentEditions.fuel, day: currentEditions.day })
    .from(currentEditions);
  return Object.fromEntries(latest.map(({ fuel, day }) => [fuel, day]));
}

export async function catalogStatus() {
  const result = await getDb().execute<{
    fuel: Fuel;
    day: string;
    edition_id: number;
    total_records: number;
    domestic_records: number;
    offers: number;
    admitted: number;
    excluded: number;
    pending: number;
  }>(sql`
    select e.fuel, e.day, e.id as edition_id, e.total_records, e.domestic_records,
           count(*)::int as offers, (count(*) filter (where c.state='admitted'))::int as admitted,
           (count(*) filter (where c.state='excluded'))::int as excluded,
           (count(*) filter (where c.state='pending'))::int as pending
    from current_editions e join current_offers c on c.edition_id=e.id
    group by e.fuel, e.day, e.id, e.total_records, e.domestic_records order by e.fuel`);
  return result.rows;
}

export async function catalogDiff(day: string, fuel: Fuel) {
  const result = await getDb().execute<{
    previous_day: string | null;
    added: Identity[];
    changed: Identity[];
    removed: Identity[];
  }>(sql`
    with target as (select id from edition where fuel=${fuel} and day=${day} order by id desc limit 1),
    prior as (select id,day from edition where fuel=${fuel} and day<${day} order by day desc,id desc limit 1),
    before as (select offer_id,array_agg(revision_id order by revision_id) revisions from presence
               where edition_id=(select id from prior) group by offer_id),
    after as (select offer_id,array_agg(revision_id order by revision_id) revisions from presence
              where edition_id=(select id from target) group by offer_id),
    changes as (
      select o.vat,o.code,case when b.offer_id is null then 'added' when a.offer_id is null then 'removed'
                               when a.revisions<>b.revisions then 'changed' end kind
      from before b full join after a using(offer_id) join offer o on o.id=coalesce(a.offer_id,b.offer_id)
    ), grouped as (
      select kind,jsonb_agg(jsonb_build_object('vat',vat,'code',code) order by vat,code) identities
      from changes where kind is not null group by kind
    )
    select (select day::text from prior) previous_day,
      coalesce((select identities from grouped where kind='added'),'[]'::jsonb) added,
      coalesce((select identities from grouped where kind='removed'),'[]'::jsonb) removed,
      coalesce((select identities from grouped where kind='changed'),'[]'::jsonb) changed
    from target`);
  if (!result.rows.length)
    throw new Error(`Nessuna edizione ${fuel} per il ${day}`);
  const changes = result.rows[0];
  return {
    fuel,
    day,
    ...changes,
    counts: {
      added: changes.added.length,
      removed: changes.removed.length,
      changed: changes.changed.length,
    },
  };
}

export async function catalogExclusions(fuel: Fuel) {
  const result = await getDb().execute<{
    fuel: Fuel;
    vat: string;
    code: string;
    day: string;
    reason: string;
    observed_day: string;
    revision_id: number;
    evidence: string | null;
    path: string | null;
  }>(sql`
    select c.fuel,c.vat,c.code,c.day,f.reason,f.evidence,f.path,e.day as observed_day,x.revision_id
    from current_offers c join review_cases x on x.offer_id=c.offer_id and x.status <> 'readmitted'
    join edition e on e.id=x.edition_id join finding f on f.offer_id=x.offer_id and f.revision_id=x.revision_id
      and f.reason_hash=x.reason_hash and f.edition_id=x.edition_id
    where c.fuel=${fuel} order by c.vat,c.code,f.reason`);
  return result.rows;
}
