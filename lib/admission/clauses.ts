import type { Section } from "../importer/sections";
import type { ExtractedClause, ReviewedPurchase } from "./clause-schema";
import { compareEconomicDuration } from "./economic-duration";

const freeTextField =
  /^(DESCRIZIONE(?:_.*)?|DETTAGLIO|DETTAGLI_MACROAREA|GARANZIE|ALTRO|NOT[AE](?:_.*)?|NOME(?:_OFFERTA)?)$/;

export function offerEvidence(sections: Section[]) {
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
  return { sections, notes };
}

export type OfferEvidence = ReturnType<typeof offerEvidence>;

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

type PurchaseCandidate = {
  id: number;
  source: string;
  quote: string;
  fieldText: string;
};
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
  const decisions: Pick<
    ExtractedClause,
    "source" | "quote" | "kind" | "comparison"
  >[] = [];
  if (!candidates.length) return { clauses, decisions };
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
    decisions.push({
      source,
      quote: evidence,
      kind: clause.kind,
      comparison: clause.comparison,
    });
  }
  return { clauses: result, decisions };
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
  { sections, notes }: OfferEvidence,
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
