import type { Fuel } from "./fuel";
import { type ParsedOffer, parseOffers } from "./parse";

type Identity = Pick<ParsedOffer, "vat" | "code">;
export type EditionOffer = Identity & { revisions: ParsedOffer[] };

export function identityKey({ vat, code }: Identity) {
  return JSON.stringify([vat, code]);
}

export function readEditionOffers(xml: Buffer, fuel: Fuel) {
  const { offers: records, total } = parseOffers(xml, fuel);
  const groups = new Map<string, Map<string, ParsedOffer>>();
  for (const offer of records) {
    const key = identityKey(offer);
    let revisions = groups.get(key);
    if (!revisions) {
      revisions = new Map();
      groups.set(key, revisions);
    }
    revisions.set(offer.fingerprint, offer);
  }
  const offers: EditionOffer[] = Array.from(groups.values(), (variants) => {
    const revisions = Array.from(variants.values(), (offer) =>
      variants.size === 1
        ? offer
        : {
            ...offer,
            reasons: [
              ...offer.reasons,
              "Versioni discordanti della stessa offerta nella stessa edizione",
            ],
          },
    );
    const { vat, code } = revisions[0];
    return { vat, code, revisions };
  });
  return { totalRecords: total, domesticRecords: records.length, offers };
}
