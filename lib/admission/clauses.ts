import { z } from "zod";
import type { Section } from "../importer/sections";
import { compareEconomicDuration } from "./economic-duration";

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
const extractedClauseSchema = z.union([
  clauseSchema,
  clauseSchema.extend({
    kind: z.literal("initial_economic_duration"),
    months: z
      .union([z.number().int().positive(), z.literal(-1)])
      .describe(
        "Durata iniziale complessiva delle condizioni economiche, in mesi; -1 se esplicitamente indeterminata.",
      ),
  }),
]);
export const extractionSchema = z.object({
  clauses: z.array(extractedClauseSchema),
});
type WithXmlPaths<T> = T extends { sourceId: number; targetId: number }
  ? Omit<T, "sourceId" | "targetId"> & { source: string; target: string }
  : never;
export type ExtractedClause = WithXmlPaths<
  z.infer<typeof extractedClauseSchema>
>;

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
  return { product, requirement: obligation };
}

export const purchaseReviewSchema = z.object({
  reviews: z.array(
    clauseSchema.omit({ sourceId: true }).extend({
      candidateId: z.number().int(),
    }),
  ),
});

type PurchaseCandidate = {
  id: number;
  source: string;
  quote: string;
  fieldText: string;
};
type ReviewedPurchase = Omit<
  z.infer<typeof purchaseReviewSchema>["reviews"][number],
  "targetId"
> & { target: string };

function additionalProduct(key: string) {
  return key.startsWith("ProdottiServiziAggiuntivi[");
}

export async function reviewPurchaseClauses(
  notes: Record<string, string>,
  clauses: ExtractedClause[],
  classify: (candidates: PurchaseCandidate[]) => Promise<ReviewedPurchase[]>,
  productFlagged = false,
) {
  const candidates: PurchaseCandidate[] = [];
  for (const [id, clause] of clauses.entries()) {
    const productCharge =
      clause.kind === "charge" &&
      (additionalProduct(clause.source) || additionalProduct(clause.target));
    const possibleProductRequirement =
      clause.kind === "eligibility" && productFlagged;
    if (
      clause.kind !== "purchase_for_supply" &&
      !productCharge &&
      !possibleProductRequirement
    )
      continue;
    const source = Object.hasOwn(notes, clause.source) && notes[clause.source];
    const quote = source && sourceSpan(source, clause.quote);
    if (quote)
      candidates.push({ id, source: clause.source, quote, fieldText: source });
  }
  if (!candidates.length) return { clauses, candidates };
  const reviewed = await classify(candidates);
  const byId = new Map(reviewed.map((review) => [review.candidateId, review]));
  const result = clauses.slice();
  if (reviewed.length !== candidates.length)
    throw new Error("Conferma degli acquisti incompleta.");
  for (const { id, source, quote, fieldText } of candidates) {
    const review = byId.get(id);
    if (!review) throw new Error("Conferma degli acquisti incompleta.");
    const { candidateId: _, quote: reviewedQuote, ...clause } = review;
    const evidence = sourceSpan(quote, reviewedQuote)
      ? quote
      : sourceSpan(fieldText, reviewedQuote);
    if (!evidence || !sourceSpan(evidence, quote))
      throw new Error(
        `La citazione confermata deve contenere il passaggio originale dello stesso campo (${source}).`,
      );
    result[id] = { ...clause, source, quote: evidence };
  }
  return { clauses: result, candidates };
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

  if (clause.kind === "initial_economic_duration") {
    const detail = sections.find(
      (section) => section.path === "DettaglioOfferta",
    );
    if (!detail || clause.target !== detail.key)
      throw new Error(
        "La durata delle condizioni economiche deve riferirsi al dettaglio dell'offerta.",
      );
    const reason = compareEconomicDuration(detail.fields.DURATA, clause.months);
    const comparison: ExtractedClause["comparison"] = reason
      ? "conflict"
      : "consistent";
    return {
      clause: {
        ...clause,
        quote,
        comparison,
        explanation:
          reason ??
          "La durata iniziale dichiarata coincide con il campo DURATA.",
        discountRequirement: null,
        purchaseProof: null,
      },
      reason,
    };
  }

  let reason: string | undefined;
  let purchaseProof: ExtractedClause["purchaseProof"] = null;
  let discountRequirement: ExtractedClause["discountRequirement"] = null;
  if (clause.kind === "purchase_for_supply") {
    const citesTarget =
      clause.source === clause.target ||
      clause.source.startsWith(`${clause.target}/`);
    if (
      !citesTarget &&
      !sections.some(
        (s) => s.key === clause.target && s.path === "DettaglioOfferta",
      )
    )
      throw new Error(
        "Il vincolo di acquisto deve riferirsi all’adesione alla fornitura.",
      );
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
    if (!evidence)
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
