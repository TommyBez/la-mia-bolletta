import { z } from "zod";
import type { Fuel } from "./fuel";
import { fuelSchema } from "./fuel-schema";
import { readCommercialTerms } from "./offer-checks";
import { normalizeSections, type Section } from "./sections";
import { children, fingerprint, readOfferXml, type XmlElement } from "./xml";

export type ParsedOffer = {
  vat: string;
  code: string;
  name: string;
  priceType: string;
  fingerprint: string;
  reasons: string[];
  sections: Section[];
};
const identitySchema = z.object({
  vat: z.string().regex(/^[0-9]{11}$/),
  code: z.string().trim().min(1),
});
const scopeSchema = z.object({
  market: z.enum(["01", "02"]),
  customer: z.enum(["01", "02", "03"]),
});
function unique(node: XmlElement, field: string) {
  const values = children(node, field);
  if (values.length !== 1)
    throw new Error(`${field} mancante o ripetuto nell'identità/perimetro`);
  return values[0];
}

function identityValue(node: XmlElement, field: string) {
  const element = unique(node, field);
  if (element.children.length)
    throw new Error(`${field} ambiguo nell'identità/perimetro`);
  return element.text.trim();
}

export function parseOffers(
  data: Buffer,
  fuel: Fuel,
): { total: number; offers: ParsedOffer[] } {
  fuelSchema.parse(fuel);
  const offers: ParsedOffer[] = [];
  const total = readOfferXml(data, (element) => {
    const detail = unique(element, "DettaglioOfferta");
    const scope = scopeSchema.safeParse({
      market: identityValue(detail, "TIPO_MERCATO"),
      customer: identityValue(detail, "TIPO_CLIENTE"),
    });
    if (
      !scope.success ||
      scope.data.market !== (fuel === "E" ? "01" : "02") ||
      (fuel === "E" && scope.data.customer === "03")
    ) {
      throw new Error(
        `Mercato o tipo cliente incompatibile con il catalogo ${fuel}`,
      );
    }
    if (scope.data.customer !== "01") return;
    const id = unique(element, "IdentificativiOfferta");
    const identity = identitySchema.safeParse({
      vat: identityValue(id, "PIVA_UTENTE"),
      code: identityValue(id, "COD_OFFERTA"),
    });
    if (!identity.success)
      throw new Error("P.IVA o codice offerta mancante o illeggibile");
    const terms = readCommercialTerms(element, detail, fuel);
    const normalized = normalizeSections(element);
    offers.push({
      ...identity.data,
      name: terms.name,
      priceType: terms.priceType,
      fingerprint: fingerprint(element),
      reasons: [...terms.reasons.union(normalized.reasons)],
      sections: normalized.sections,
    });
  });
  if (!offers.length) throw new Error("Nessuna offerta domestica nel catalogo");
  return { total, offers };
}
