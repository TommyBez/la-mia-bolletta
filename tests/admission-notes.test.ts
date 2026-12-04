import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeNotes } from "../lib/admission/analyze";
import {
  type AdmissionSection,
  type ExtractedClause,
  offerNotes,
  verifyClauses,
} from "../lib/admission/clauses";

function section(
  key: string,
  fields: AdmissionSection["fields"],
): AdmissionSection {
  const segments = key.split("/");
  return {
    key,
    fields,
    path: key.replace(/\[\d+\]/g, ""),
    parentKey: segments.length > 1 ? segments.slice(0, -1).join("/") : null,
    position: Number(segments.at(-1)?.match(/\[(\d+)\]$/)?.[1]),
  };
}

test("un nome di prodotto strutturato, da solo, non richiede chiamate ai modelli", async () => {
  const result = await analyzeNotes([
    section("ProdottiServiziAggiuntivi[1]", {
      NOME: "Polizza Casa",
      MACROAREA: "06",
    }),
  ]);
  assert.equal(result.status, "admitted");
  assert.equal(result.audit.extraction, null);
  assert.equal(result.audit.screen, null);
});

test("l’obbligo di acquisto nelle note esclude l’offerta con una citazione verificabile", () => {
  const quote =
    "sottoscrivono contestualmente al contratto commodity anche un contratto per l'acquisto di pannelli fotovoltaici";
  const revision = [
    section("DettaglioOfferta[1]", {
      DESCRIZIONE: `Trend Casa Plus è l’offerta luce riservata ai clienti che ${quote} con Plenitude Energy Services.`,
    }),
  ];
  const clause: ExtractedClause = {
    discountRequirement: null,
    purchaseProof: { product: "pannelli fotovoltaici", requirement: quote },
    kind: "purchase_for_supply",
    source: "DettaglioOfferta[1]/DESCRIZIONE",
    quote,
    target: "DettaglioOfferta[1]",
    object: "pannelli fotovoltaici",
    comparison: "consistent",
    explanation: "Sottoscrizione contestuale.",
  };
  const notes = offerNotes(revision);
  assert.equal(
    verifyClauses(revision, notes, [clause]).exclusion?.evidence,
    quote,
  );
  assert.throws(
    () =>
      verifyClauses(revision, notes, [
        { ...clause, quote: "Installazione obbligatoria di pannelli solari." },
      ]),
    /citazione/i,
  );
});

test("la condizione riguarda il singolo sconto anche se un altro sconto ha codice 00", () => {
  const quote = "Solo con fattura elettronica e domiciliazione bancaria.";
  const revision = [
    section("Sconto[1]", { NOME: "Benvenuto" }),
    section("Sconto[1]/Condizione[1]", { CONDIZIONE_APPLICAZIONE: "00" }),
    section("Sconto[2]", { NOME: "Digitale", DESCRIZIONE: quote }),
    section("Sconto[2]/Condizione[1]", { CONDIZIONE_APPLICAZIONE: "03" }),
  ];
  const clause: ExtractedClause = {
    discountRequirement: {
      kind: "direct_debit",
      evidence: "domiciliazione bancaria",
    },
    purchaseProof: null,
    kind: "discount_condition",
    source: "Sconto[2]/DESCRIZIONE",
    quote,
    target: "Sconto[2]",
    object: "Digitale",
    comparison: "consistent",
    explanation: "I requisiti corrispondono al codice 03.",
  };
  const notes = offerNotes(revision);
  assert.equal(verifyClauses(revision, notes, [clause]).exclusion, undefined);
  assert.throws(
    () => verifyClauses(revision, notes, [{ ...clause, target: "Sconto[1]" }]),
    /altro sconto/,
  );
  revision[3].fields.CONDIZIONE_APPLICAZIONE = "00";
  assert.match(
    verifyClauses(revision, notes, [clause]).exclusion?.reason ?? "",
    /incondizionato/,
  );
});

test("il requisito di provenienza Illumia non prova l'acquisto di un secondo prodotto", () => {
  const quote = "Offerta riservata ai clienti provenienti da altro fornitore";
  const revision = [
    section("DettaglioOfferta[1]", { NOME_OFFERTA: "Energia Lunga Gas" }),
    section("CondizioniContrattuali[1]", { DESCRIZIONE: quote }),
    section("ProdottiServiziAggiuntivi[1]", {
      NOME: "MANUTENZIONE CALDAIA",
      DETTAGLIO:
        "Con il presente Servizio opzionale Illumia ti offre la Manutenzione della Caldaia",
    }),
  ];
  const bad: ExtractedClause = {
    kind: "purchase_for_supply",
    quote,
    object: "Energia Lunga Gas",
    source: "CondizioniContrattuali[1]/DESCRIZIONE",
    target: "DettaglioOfferta[1]",
    comparison: "consistent",
    explanation:
      "La nota indica un requisito di provenienza da altro fornitore per aderire all'offerta; il blocco strutturato riporta la stessa limitazione con LIMITANTE=02.",
    discountRequirement: null,
    purchaseProof: null,
  };
  const notes = offerNotes(revision);
  for (const purchaseProof of [
    null,
    { product: "Energia Lunga Gas", requirement: quote },
    { product: "altro fornitore", requirement: quote },
    { product: "Manutenzione della Caldaia", requirement: quote },
  ]) {
    assert.throws(
      () => verifyClauses(revision, notes, [{ ...bad, purchaseProof }]),
      /prova dell'obbligo/,
    );
  }
  assert.equal(
    verifyClauses(revision, notes, [{ ...bad, kind: "eligibility" }]).exclusion,
    undefined,
  );
});

test("l’esclusione provata mantiene il passaggio originale e scarta le citazioni non verificabili", () => {
  const quote = "Per aderire è richiesto l’acquisto  della polizza casa.";
  const revision = [section("DettaglioOfferta[1]", { DESCRIZIONE: quote })];
  const extracted = "Per aderire è richiesto l'acquisto della polizza casa.";
  const proved: ExtractedClause = {
    kind: "purchase_for_supply",
    quote: extracted,
    object: "polizza casa",
    target: "DettaglioOfferta[1]",
    source: "DettaglioOfferta[1]/DESCRIZIONE",
    comparison: "consistent",
    explanation: "È richiesta una polizza.",
    discountRequirement: null,
    purchaseProof: { product: "polizza casa", requirement: extracted },
  };
  const invalid = {
    ...proved,
    quote: "Un secondo servizio disattivabile in ogni momento.",
  };
  const { exclusion, verified } = verifyClauses(
    revision,
    offerNotes(revision),
    [invalid, proved],
  );
  assert.equal(verified.length, 1);
  assert.equal(verified[0].quote, quote);
  assert.equal(verified[0].purchaseProof?.requirement, quote);
  assert.equal(exclusion?.evidence, quote);
});

test("un servizio facoltativo e il semplice acquisto della stessa offerta non provano il vincolo", () => {
  for (const [quote, product] of [
    [
      "Per aderire a Energia Lunga Gas è possibile scegliere un servizio opzionale di manutenzione.",
      "manutenzione",
    ],
    [
      "Per aderire occorre sottoscrivere Energia Lunga Gas.",
      "Energia Lunga Gas",
    ],
  ]) {
    const revision = [
      section("DettaglioOfferta[1]", {
        NOME_OFFERTA: "Energia Lunga Gas",
        DESCRIZIONE: quote,
      }),
    ];
    const clause: ExtractedClause = {
      kind: "purchase_for_supply",
      object: product,
      source: "DettaglioOfferta[1]/DESCRIZIONE",
      target: "DettaglioOfferta[1]",
      quote,
      discountRequirement: null,
      purchaseProof: { product, requirement: quote },
      comparison: "consistent",
      explanation: "L'estrattore sostiene che l'adesione comporti un acquisto.",
    };
    assert.throws(
      () => verifyClauses(revision, offerNotes(revision), [clause]),
      /prova dell'obbligo/,
    );
  }
});

test("viviplan: lo sconto automatico per sei mesi è compatibile con 00; la domiciliazione è incompatibile con 01", () => {
  const calendar =
    "Sconto percentuale su corrispettivo annuo, 10% per i primi 6 mesi, riconsciuto in ciascuna bolletta.";
  const direct =
    "Sconto per domiciliazione diretta con pagamento automatico SDD, valido su ciascuna fornitura per tutta la durata del servizio.";
  const revision = [
    section("Sconto[1]", { DESCRIZIONE: calendar }),
    section("Sconto[1]/Condizione[1]", { CONDIZIONE_APPLICAZIONE: "00" }),
    section("Sconto[4]", { DESCRIZIONE: direct }),
    section("Sconto[4]/Condizione[1]", { CONDIZIONE_APPLICAZIONE: "01" }),
  ];
  const temporal: ExtractedClause = {
    kind: "discount_condition",
    source: "Sconto[1]/DESCRIZIONE",
    quote: calendar,
    target: "Sconto[1]",
    object: "Sconto 10% su corr. annuo",
    comparison: "consistent",
    explanation: "Sconto valido nei primi sei mesi.",
    purchaseProof: null,
    discountRequirement: null,
  };
  const debit: ExtractedClause = {
    ...temporal,
    source: "Sconto[4]/DESCRIZIONE",
    quote: direct,
    target: "Sconto[4]",
    object: "Sconto SDD",
    discountRequirement: {
      kind: "direct_debit",
      evidence: "domiciliazione diretta con pagamento automatico SDD",
    },
  };
  const notes = offerNotes(revision);
  assert.equal(verifyClauses(revision, notes, [temporal]).exclusion, undefined);
  const { exclusion } = verifyClauses(revision, notes, [temporal, debit]);
  assert.equal(exclusion?.path, "Sconto[4]/DESCRIZIONE");
  assert.match(exclusion?.reason ?? "", /domiciliazione.*codice 01/);
});
