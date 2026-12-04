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

const clauseSchema = z.object({
  kind: z.enum([
    "purchase_for_supply",
    "discount_condition",
    "charge",
    "economic_term",
    "eligibility",
    "optional",
  ]),
  sourceId: z
    .number()
    .int()
    .describe("ID del campo notes contenente la citazione"),
  quote: z
    .string()
    .describe("Passaggio continuo e letterale copiato dal campo notes"),
  targetId: z
    .number()
    .int()
    .describe(
      "ID della sezione XML a cui si applica; per lo sconto il nodo Sconto[n]",
    ),
  object: z
    .string()
    .describe("Nome del prodotto, sconto, addebito o requisito"),
  discountRequirement: z
    .object({
      kind: z.enum([
        "direct_debit",
        "electronic_billing",
        "other_customer_requirement",
      ]),
      evidence: z
        .string()
        .describe(
          "Parole testuali che identificano l'azione o lo status del cliente necessario per il beneficio, es. pagamento automatico SDD. Non importo, calendario o scaglione dello sconto.",
        ),
    })
    .nullable()
    .describe(
      "Null se manca un requisito concreto del cliente, anche se il beneficio matura in mesi precisi o viene ripartito in fattura.",
    ),
  purchaseProof: z
    .object({
      product: z
        .string()
        .describe(
          "Nome testuale del distinto bene/servizio, copiato dal passaggio",
        ),
      requirement: z
        .string()
        .describe(
          "Passaggio letterale che include il bene e rende il suo acquisto o possesso condizione per aderire",
        ),
    })
    .nullable()
    .describe(
      "Obbligatorio per purchase_for_supply; null per tutti gli altri tipi",
    ),
  comparison: z.enum(["consistent", "conflict", "material_doubt"]),
  explanation: z
    .string()
    .describe(
      "Spiegazione concisa in italiano del confronto con i campi XML del medesimo oggetto",
    ),
});
export const extractionSchema = z.object({ clauses: z.array(clauseSchema) });
export type ExtractedClause = Omit<
  z.infer<typeof clauseSchema>,
  "sourceId" | "targetId"
> & { source: string; target: string };

// Consente differenze tipografiche, restituendo sempre il testo originale del venditore.
function sourceSpan(text: string, quote: string) {
  if (!quote.trim()) return null;
  if (text.includes(quote)) return quote;
  const pieces = quote.trim().split(/(\s+|['’‘]|[-‐‑–—])/u);
  const pattern = pieces
    .map((piece) => {
      if (/^\s+$/u.test(piece)) return "\\s+";
      if (/^['’‘]$/u.test(piece)) return "['’‘]";
      if (/^[-‐‑–—]$/u.test(piece)) return "[-‐‑–—]";
      return piece.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("");
  return text.match(new RegExp(pattern, "u"))?.[0] ?? null;
}

function purchaseEvidence(
  sections: Section[],
  quote: string,
  proof: ExtractedClause["purchaseProof"],
) {
  const obligation = proof && sourceSpan(quote, proof.requirement);
  const product = obligation && sourceSpan(obligation, proof.product);
  const offerName = sections.find((s) => s.path === "DettaglioOfferta")?.fields
    .NOME_OFFERTA;
  if (
    !product ||
    !obligation ||
    (typeof offerName === "string" &&
      product.trim().toLowerCase() === offerName.trim().toLowerCase())
  )
    return null;
  // Le due prove devono nominare anche l'atto di acquisto/possesso e il legame con l'adesione.
  const transaction =
    /\b(?:acquist|acquis|sottoscri|sottoscriz|abbon|attiv|aderi|adesion|possess|possied|titol[ao]r|deten|detien|abbina|congiunt|dotat|install|nolegg|nolegi|stipul)\p{L}*/iu;
  const required =
    /\b(?:riservat|esclusiv|obblig|necessar|richie|richiesto|contestual|congiunt|abbin|unitamente|subordinat|condizion|requisit|debb|deve|devono|solo|soltanto|già|previa|previo)\p{L}*|\bper (?:chi|coloro|i clienti che|aderire)\b/iu;
  const optional =
    /\b(?:opzional|facoltativ)\p{L}*|\bsu (?:esplicita )?richiesta\b|\bnon (?:è |e['’] )?(?:obbligatori|necessari)\p{L}*/iu;
  if (
    !transaction.test(obligation) ||
    !required.test(obligation) ||
    optional.test(obligation)
  )
    return null;
  return { product, requirement: obligation };
}

function verifyClause(
  sections: Section[],
  notes: Record<string, string>,
  sectionKeys: Set<string>,
  clause: ExtractedClause,
) {
  const source = Object.hasOwn(notes, clause.source) && notes[clause.source];
  const quote = source && sourceSpan(source, clause.quote);
  if (!quote)
    throw new Error(`Citazione assente dal campo indicato (${clause.source}).`);
  if (
    !clause.object.trim() ||
    !clause.explanation.trim() ||
    !sectionKeys.has(clause.target)
  )
    throw new Error(
      `Oggetto o nodo destinatario della clausola non verificabile (${clause.target}).`,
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
  let purchaseProof: ExtractedClause["purchaseProof"] = null;
  let discountRequirement: ExtractedClause["discountRequirement"] = null;
  if (clause.kind === "purchase_for_supply") {
    purchaseProof = purchaseEvidence(sections, quote, clause.purchaseProof);
    if (!purchaseProof)
      throw new Error(
        `Manca la prova dell'obbligo di acquistare un secondo prodotto (${clause.source}).`,
      );
    reason = `L'adesione alla fornitura richiede un altro prodotto o servizio: ${purchaseProof.product}.`;
  } else if (
    clause.kind === "discount_condition" &&
    clause.discountRequirement
  ) {
    const { kind } = clause.discountRequirement;
    const evidence = sourceSpan(quote, clause.discountRequirement.evidence);
    if (
      !evidence ||
      (kind === "direct_debit" &&
        !/domiciliazion|addebito diretto|\b(?:sdd|rid)\b/iu.test(evidence))
    )
      throw new Error(
        `Requisito dello sconto privo di riscontro (${clause.source}).`,
      );
    discountRequirement = { kind, evidence };
    const codes = sections
      .filter(
        (section) =>
          section.path === "Sconto/Condizione" &&
          section.parentKey === clause.target,
      )
      .map((section) => section.fields.CONDIZIONE_APPLICAZIONE);
    if (codes.includes("00"))
      reason = `Lo sconto "${clause.object}" risulta incondizionato nel campo XML ma la nota richiede: ${evidence}.`;
    else if (
      kind === "direct_debit" &&
      codes.length &&
      codes.every((code) => code === "01")
    )
      reason = `Lo sconto "${clause.object}" richiede la domiciliazione, ma il codice 01 indica la sola fatturazione elettronica.`;
  } else if (
    clause.kind === "discount_condition" &&
    clause.comparison !== "consistent"
  ) {
    throw new Error(
      `Manca il requisito del cliente per motivare il conflitto sullo sconto (${clause.source}).`,
    );
  }
  if (!reason && clause.comparison !== "consistent")
    reason = clause.explanation;
  return {
    clause: {
      ...clause,
      object: purchaseProof?.product ?? clause.object,
      quote,
      purchaseProof,
      discountRequirement,
    },
    reason,
  };
}

export function verifyClauses(
  sections: Section[],
  notes: Record<string, string>,
  clauses: ExtractedClause[],
) {
  let exclusion: { reason: string; evidence: string; path: string } | undefined;
  let firstError: unknown;
  const sectionKeys = new Set(sections.map((s) => s.key));
  const verified: ExtractedClause[] = [];
  for (const candidate of clauses) {
    try {
      const { clause, reason } = verifyClause(
        sections,
        notes,
        sectionKeys,
        candidate,
      );
      verified.push(clause);
      if (reason && !exclusion)
        exclusion = { reason, evidence: clause.quote, path: clause.source };
    } catch (error) {
      firstError ??= error;
    }
  }
  if (firstError && !exclusion) throw firstError;
  return { exclusion, verified };
}
