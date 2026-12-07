import { and, eq, inArray, sql } from "drizzle-orm";
import { batches } from "../db/batches";
import { offers, presences, revisions, sections } from "../db/schema";
import type { CatalogTransaction } from "./catalog-transaction";
import { storeEditionFindings } from "./edition-findings";
import { type EditionOffer, identityKey } from "./edition-revisions";
import type { Fuel } from "./fuel";
import type { ParsedOffer } from "./parse";

type ObservedRevision = {
  offerId: number;
  offer: ParsedOffer;
};

function revisionKey(offerId: number, fingerprint: string) {
  return `${offerId}:${fingerprint}`;
}

async function resolveOffers(
  tx: CatalogTransaction,
  fuel: Fuel,
  groups: EditionOffer[],
): Promise<ObservedRevision[]> {
  await tx
    .insert(offers)
    .values(groups.map(({ vat, code }) => ({ fuel, vat, code })))
    .onConflictDoNothing();
  const saved = await tx
    .select({ id: offers.id, vat: offers.vat, code: offers.code })
    .from(offers)
    .where(
      and(
        eq(offers.fuel, fuel),
        inArray(
          offers.code,
          groups.map((o) => o.code),
        ),
      ),
    );
  const ids = new Map(saved.map((row) => [identityKey(row), row.id]));
  return groups.flatMap((group) => {
    const offerId = ids.get(identityKey(group));
    if (offerId === undefined)
      throw new Error("Identità offerta assente dopo l'inserimento");
    return group.revisions.map((offer) => ({ offerId, offer }));
  });
}

async function storeRevisions(
  tx: CatalogTransaction,
  editionId: number,
  observed: ObservedRevision[],
  applyExclusions: boolean,
) {
  const candidates = observed.map(({ offerId, offer }) => ({
    offerId,
    fingerprint: offer.fingerprint,
    name: offer.name,
    priceType: offer.priceType,
  }));
  const added = await tx
    .insert(revisions)
    .values(candidates)
    .onConflictDoNothing()
    .returning({ id: revisions.id });
  const newIds = new Set(added.map((r) => r.id));
  const saved = await tx
    .select({
      id: revisions.id,
      offerId: revisions.offerId,
      fingerprint: revisions.fingerprint,
    })
    .from(revisions)
    .where(
      and(
        inArray(
          revisions.offerId,
          candidates.map((r) => r.offerId),
        ),
        inArray(
          revisions.fingerprint,
          candidates.map((r) => r.fingerprint),
        ),
      ),
    );
  const ids = new Map(
    saved.map((r) => [revisionKey(r.offerId, r.fingerprint), r.id]),
  );

  const editionRows: (typeof presences.$inferInsert)[] = [];
  const checks = [];
  const newSections: (typeof sections.$inferInsert)[] = [];
  for (const { offerId, offer } of observed) {
    const revisionId = ids.get(revisionKey(offerId, offer.fingerprint));
    if (revisionId === undefined)
      throw new Error("Revisione assente dopo l'inserimento");
    const presence = { editionId, offerId, revisionId };
    editionRows.push(presence);
    if (newIds.has(revisionId)) {
      for (const section of offer.sections)
        newSections.push({ revisionId, ...section });
    }
    if (offer.reasons.length)
      checks.push({ ...presence, reasons: offer.reasons });
  }

  // One JSONB parameter avoids a PostgreSQL bind parameter per field in the XML tree.
  for (const rows of batches(newSections, 2500)) {
    await tx.execute(sql`
      insert into ${sections} (revision_id,key,parent_key,path,position,fields)
      select "revisionId", key, "parentKey", path, position, fields
      from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as s("revisionId" integer, key text,
        "parentKey" text, path text, position integer, fields jsonb)
    `);
  }
  await tx.insert(presences).values(editionRows);
  await storeEditionFindings(tx, checks, applyExclusions);
}

export async function storeEditionOffers(
  tx: CatalogTransaction,
  editionId: number,
  fuel: Fuel,
  offers: EditionOffer[],
  applyExclusions: boolean,
) {
  for (const groups of batches(offers, 1000)) {
    const observed = await resolveOffers(tx, fuel, groups);
    for (const variants of batches(observed, 1000))
      await storeRevisions(tx, editionId, variants, applyExclusions);
  }
}
