import type { Section } from "../importer/sections";

// Confronta solo una dichiarazione esplicita sulla durata delle condizioni economiche.
// Il periodo di uno sconto, del contratto o del rinnovo può essere diverso.
const declaration =
  /(?:^|[.!?\n]\s*)((?:le\s+)?(?:presenti\s+)?condizioni\s+economiche\s+(?:hanno\s+(?:una\s+)?durata\s+di|sono\s+valide\s+per)\s+(\d{1,3})(?:\s*\([\p{L}\s]+\))?\s+mesi)/giu;
const endOfStatement =
  /^\s*(?:$|[.!?]|\((?:vedi|vedasi|cfr|si veda|consultare|controllare|verificare|fare riferimento)\b[^()]*\)\s*(?:$|[.!?]))/iu;

export function conflictingEconomicDuration(sections: Section[]) {
  const detail = sections.find((s) => s.path === "DettaglioOfferta");
  const duration = detail?.fields.DURATA;
  if (typeof duration !== "string" || !/^\d{1,3}$/.test(duration.trim()))
    return null;
  const months = Number(duration);
  if (months <= 0) return null;

  for (const section of sections) {
    if (
      section.path !== "CondizioniContrattuali" &&
      section.path !== "DettaglioOfferta"
    )
      continue;
    const text = section.fields.DESCRIZIONE;
    if (typeof text !== "string") continue;
    for (const match of text.matchAll(declaration)) {
      const restOfStatement = text.slice(match.index + match[0].length);
      if (!endOfStatement.test(restOfStatement)) continue;
      const [, quote, statedMonths] = match;
      if (Number(statedMonths) !== months) {
        return {
          reason: `Il campo DURATA indica ${months} mesi per le condizioni economiche, la descrizione ne dichiara ${statedMonths}.`,
          path: `${section.key}/DESCRIZIONE`,
          evidence: quote,
        };
      }
    }
  }
  return null;
}
