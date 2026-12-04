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
    kind: "purchase_for_supply",
    source: "DettaglioOfferta[1]/DESCRIZIONE",
    quote,
    target: "DettaglioOfferta[1]",
    object: "pannelli fotovoltaici",
    comparison: "consistent",
    explanation: "Sottoscrizione contestuale.",
  };
  const notes = offerNotes(revision);
  assert.equal(verifyClauses(revision, notes, [clause])?.evidence, quote);
  assert.throws(
    () =>
      verifyClauses(revision, notes, [
        { ...clause, quote: "Installazione obbligatoria di pannelli solari." },
      ]),
    /citazione/,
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
    kind: "discount_condition",
    source: "Sconto[2]/DESCRIZIONE",
    quote,
    target: "Sconto[2]",
    object: "Digitale",
    comparison: "consistent",
    explanation: "I requisiti corrispondono al codice 03.",
  };
  const notes = offerNotes(revision);
  assert.equal(verifyClauses(revision, notes, [clause]), undefined);
  assert.throws(
    () => verifyClauses(revision, notes, [{ ...clause, target: "Sconto[1]" }]),
    /altro sconto/,
  );
  revision[3].fields.CONDIZIONE_APPLICAZIONE = "00";
  assert.match(
    verifyClauses(revision, notes, [clause])?.reason ?? "",
    /incondizionato/,
  );
});
