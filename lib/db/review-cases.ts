import { type SQL, sql } from "drizzle-orm";

export const casesWithEvidence = sql`select x.*, e.day as observed_day, e.xml_url,
  f.reason, f.evidence, f.path
  from review_cases x join edition e on e.id=x.edition_id
  join finding f using (edition_id, offer_id, revision_id, reason_hash)`;

export function blocksCatalogOffer(status: SQL) {
  return sql`${status} <> 'readmitted'`;
}
