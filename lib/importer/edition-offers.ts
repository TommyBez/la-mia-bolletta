import { createHash } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  exclusions,
  findings,
  offers,
  presences,
  revisions,
  sections,
} from "../db/schema";
import type { CatalogTransaction } from "./catalog-transaction";
import type { Fuel } from "./fuel";
import type { ParsedOffer } from "./parse";

type Identity = Pick<ParsedOffer, "vat" | "code">;
type OfferGroup = Identity & { variants: Map<string, ParsedOffer> };
type ObservedRevision = {
  offerId: number;
  offer: ParsedOffer;
  conflicting: boolean;
};

function identityKey({ vat, code }: Identity) {
  return JSON.stringify([vat, code]);
}

function revisionKey(offerId: number, fingerprint: string) {
  return `${offerId}:${fingerprint}`;
}

function groupOffers(records: ParsedOffer[]) {
  const groups = new Map<string, OfferGroup>();
  for (const offer of records) {
    const key = identityKey(offer);
    let group = groups.get(key);
    if (!group) {
      group = { vat: offer.vat, code: offer.code, variants: new Map() };
      groups.set(key, group);
    }
    group.variants.set(offer.fingerprint, offer);
  }
  return [...groups.values()];
}

function* batches<T>(rows: T[], size: number) {
  for (let i = 0; i < rows.length; i += size) yield rows.slice(i, i + size);
}

async function resolveOffers(
  tx: CatalogTransaction,
  fuel: Fuel,
  groups: OfferGroup[],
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
    return [...group.variants.values()].map((offer) => ({
      offerId,
      offer,
      conflicting: group.variants.size > 1,
    }));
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
  const evidence: (typeof findings.$inferInsert)[] = [];
  const newSections: (typeof sections.$inferInsert)[] = [];
  for (const { offerId, offer, conflicting } of observed) {
    const revisionId = ids.get(revisionKey(offerId, offer.fingerprint));
    if (revisionId === undefined)
      throw new Error("Revisione assente dopo l'inserimento");
    const presence = { editionId, offerId, revisionId };
    editionRows.push(presence);
    if (newIds.has(revisionId)) {
      for (const section of offer.sections)
        newSections.push({ revisionId, ...section });
    }
    const reasons = new Set(offer.reasons);
    if (conflicting)
      reasons.add(
        "Versioni discordanti della stessa offerta nella stessa edizione",
      );
    for (const reason of reasons)
      evidence.push({
        ...presence,
        reasonHash: createHash("sha256").update(reason).digest("hex"),
        reason,
      });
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
  for (const rows of batches(evidence, 1000)) {
    await tx.insert(findings).values(rows);
    if (applyExclusions) {
      await tx
        .insert(exclusions)
        .values(
          rows.map(({ offerId, reasonHash, editionId, revisionId }) => ({
            offerId,
            reasonHash,
            editionId,
            revisionId,
          })),
        )
        .onConflictDoNothing();
    }
  }
}

export async function storeEditionOffers(
  tx: CatalogTransaction,
  editionId: number,
  fuel: Fuel,
  records: ParsedOffer[],
  applyExclusions: boolean,
) {
  for (const groups of batches(groupOffers(records), 1000)) {
    const observed = await resolveOffers(tx, fuel, groups);
    for (const variants of batches(observed, 1000))
      await storeRevisions(tx, editionId, variants, applyExclusions);
  }
}
