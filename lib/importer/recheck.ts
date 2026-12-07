import { eq } from "drizzle-orm";
import { offers, presences, revisions } from "../db/schema";
import { withCatalogLock } from "./catalog-transaction";
import { storeEditionFindings } from "./edition-findings";
import { readEditionOffers } from "./edition-revisions";
import type { Fuel } from "./fuel";
import type { ParsedOffer } from "./parse";
import { readCurrentEditionXml } from "./source-archive";

export function recheckCurrentCatalog(fuel: Fuel) {
  return withCatalogLock(fuel, async (tx) => {
    const edition = await readCurrentEditionXml(tx, fuel);
    if (!edition) return null;

    const parsed = readEditionOffers(edition.xml, fuel);
    const byFingerprint = new Map<string, ParsedOffer>();
    for (const group of parsed.offers) {
      for (const revision of group.revisions) {
        byFingerprint.set(revision.fingerprint, revision);
      }
    }
    const saved = await tx
      .select({
        offerId: presences.offerId,
        revisionId: presences.revisionId,
        fingerprint: revisions.fingerprint,
        code: offers.code,
        vat: offers.vat,
      })
      .from(presences)
      .innerJoin(revisions, eq(revisions.id, presences.revisionId))
      .innerJoin(offers, eq(offers.id, presences.offerId))
      .where(eq(presences.editionId, edition.id));
    if (saved.length !== byFingerprint.size)
      throw new Error(
        `Numero di revisioni diverso dall'XML dell'edizione ${edition.id}`,
      );
    const checks = saved.map(
      ({ offerId, revisionId, fingerprint, code, vat }) => {
        const offer = byFingerprint.get(fingerprint);
        if (!offer || offer.code !== code || offer.vat !== vat)
          throw new Error(
            `Revisione ${revisionId} non corrispondente all'XML dell'edizione ${edition.id}`,
          );
        return {
          editionId: edition.id,
          offerId,
          revisionId,
          reasons: offer.reasons,
        };
      },
    );
    const added = await storeEditionFindings(tx, checks, true);
    return { fuel, day: edition.day, edition_id: edition.id, ...added };
  });
}
