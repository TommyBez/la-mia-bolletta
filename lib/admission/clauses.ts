import { z } from "zod";
import type { Section } from "../importer/sections";

export type AdmissionSection = Section;
const freeTextField =
  /^(DESCRIZIONE(?:_.*)?|DETTAGLIO|DETTAGLI_MACROAREA|GARANZIE|ALTRO|NOT[AE](?:_.*)?|NOME(?:_OFFERTA)?)$/;

export function offerNotes(sections: Section[]) {
  const notes: Record<string, string> = {};
  for (const section of sections) {
    for (const [field, value] of Object.entries(section.fields)) {
      if (typeof value !== "string" || !value.trim()) continue;
      const isLeaf = field === "#text";
      const fieldName = isLeaf ? section.path.split("/").at(-1) : field;
      if (!fieldName || !freeTextField.test(fieldName)) continue;
      // Il solo nome di un prodotto censito non implica alcuna condizione.
      if (
        section.path.split("/")[0] === "ProdottiServiziAggiuntivi" &&
        fieldName === "NOME"
      )
        continue;
      notes[isLeaf ? section.key : `${section.key}/${field}`] = value;
    }
  }
  return notes;
}

export const extractionSchema = z.object({
  clauses: z.array(
    z.object({
      kind: z.enum([
        "purchase_for_supply",
        "discount_condition",
        "charge",
        "eligibility",
        "optional",
      ]),
      source: z
        .string()
        .describe(
          "Percorso esatto del campo testuale che contiene la citazione",
        ),
      quote: z
        .string()
        .describe(
          "Un solo passaggio letterale continuo, sufficiente a documentare la clausola",
        ),
      target: z
        .string()
        .describe(
          "Chiave esatta della sezione XML a cui si applica, per uno sconto usare Sconto[n]",
        ),
      object: z
        .string()
        .describe("Nome del prodotto, sconto, addebito o requisito"),
      comparison: z.enum(["consistent", "conflict", "material_doubt"]),
      explanation: z
        .string()
        .describe(
          "Spiegazione concisa in italiano del confronto con i campi XML del medesimo oggetto",
        ),
    }),
  ),
});
export type ExtractedClause = z.infer<
  typeof extractionSchema
>["clauses"][number];

export function verifyClauses(
  sections: Section[],
  notes: Record<string, string>,
  clauses: ExtractedClause[],
) {
  let exclusion: { reason: string; evidence: string; path: string } | undefined;
  const sectionKeys = new Set(sections.map((s) => s.key));
  for (const clause of clauses) {
    if (
      !clause.quote.trim() ||
      !clause.object.trim() ||
      !clause.explanation.trim() ||
      !Object.hasOwn(notes, clause.source) ||
      !notes[clause.source].includes(clause.quote) ||
      !sectionKeys.has(clause.target)
    )
      throw new Error(
        "Clausola priva di una citazione o di un riferimento XML verificabile.",
      );

    const discount = clause.source.match(/^(Sconto\[\d+\])\//)?.[1];
    if (
      clause.kind === "discount_condition" &&
      discount &&
      clause.target !== discount
    )
      throw new Error(
        "La citazione della condizione appartiene a un altro sconto.",
      );

    let reason: string | undefined;
    if (clause.kind === "purchase_for_supply")
      reason = `L'adesione alla fornitura richiede un altro prodotto o servizio: ${clause.object}.`;
    else if (
      clause.kind === "discount_condition" &&
      sections.some(
        (section) =>
          section.path === "Sconto/Condizione" &&
          section.parentKey === clause.target &&
          section.fields.CONDIZIONE_APPLICAZIONE === "00",
      )
    )
      reason = `Lo sconto "${clause.object}" risulta incondizionato nel campo XML ma la nota pone un requisito.`;
    else if (clause.comparison !== "consistent") reason = clause.explanation;

    if (reason && !exclusion)
      exclusion = { reason, evidence: clause.quote, path: clause.source };
  }
  return exclusion;
}
