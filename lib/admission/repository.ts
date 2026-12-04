import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "../db/client";
import {
  currentOffers,
  exclusions,
  findings,
  noteChecks,
  offers,
  revisions,
  sections,
} from "../db/schema";
import { withCatalogLock } from "../importer/catalog-transaction";
import type { Fuel } from "../importer/fuel";
import type { AdmissionResult, AdmissionSection } from "./analyze";

export async function pendingRevisionIds(
  fuel: Fuel,
  limit: number,
  afterId: number,
): Promise<number[]> {
  const { rows } = await getDb().execute<{ revision_id: number }>(sql`
    select revision_id from ${currentOffers}
    where fuel=${fuel} and state='pending' and revision_id>${afterId}
    order by revision_id limit ${limit}
  `);
  return rows.map(({ revision_id }) => revision_id);
}

export async function loadCurrentRevision(
  id: number,
  includeReviewed = false,
): Promise<AdmissionSection[] | null> {
  const rows = await getDb()
    .select({
      key: sections.key,
      parentKey: sections.parentKey,
      path: sections.path,
      position: sections.position,
      fields: sections.fields,
    })
    .from(sections)
    .innerJoin(revisions, eq(revisions.id, sections.revisionId))
    .innerJoin(
      currentOffers,
      and(
        eq(currentOffers.offerId, revisions.offerId),
        eq(currentOffers.revisionId, revisions.id),
      ),
    )
    .where(
      and(
        eq(revisions.id, id),
        includeReviewed ? undefined : eq(currentOffers.state, "pending"),
      ),
    )
    .orderBy(sections.key);
  return rows.length ? rows : null;
}

export async function saveAdmission(
  id: number,
  result: AdmissionResult,
): Promise<boolean> {
  const [offer] = await getDb()
    .select({ fuel: offers.fuel, id: offers.id })
    .from(revisions)
    .innerJoin(offers, eq(offers.id, revisions.offerId))
    .where(eq(revisions.id, id));
  if (!offer) return false;

  // L'edizione corrente può cambiare durante la chiamata ai modelli.
  return withCatalogLock(offer.fuel, async (tx) => {
    const [current] = await tx
      .select({ editionId: currentOffers.editionId })
      .from(currentOffers)
      .where(
        and(
          eq(currentOffers.fuel, offer.fuel),
          eq(currentOffers.offerId, offer.id),
          eq(currentOffers.revisionId, id),
          eq(currentOffers.state, "pending"),
        ),
      );
    if (!current) return false;
    await tx.insert(noteChecks).values({
      revisionId: id,
      outcome: result.status,
      audit: result.audit,
    });
    if (result.status === "excluded") {
      const { reason, path, evidence } = result;
      const reasonHash = createHash("sha256")
        .update(JSON.stringify([path, evidence, reason]))
        .digest("hex");
      const source = {
        editionId: current.editionId,
        offerId: offer.id,
        revisionId: id,
        reasonHash,
      };
      await tx.insert(findings).values({ ...source, reason, path, evidence });
      await tx.insert(exclusions).values(source);
    }
    return true;
  });
}
