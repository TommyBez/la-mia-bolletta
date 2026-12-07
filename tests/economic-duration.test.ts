import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type AdmissionSection,
  type ExtractedClause,
  offerNotes,
  verifyClauses,
} from "../lib/admission/clauses";

const source = "CondizioniContrattuali[2]/DESCRIZIONE";
const target = "DettaglioOfferta[1]";
const quote =
  "Le presenti condizioni economiche hanno una durata di 12 (dodici) mesi (controllare sempre quanto scritto nelle condizioni di contratto o offerta economica).";

function durationClause(text: string, months: number): ExtractedClause {
  return {
    kind: "initial_economic_duration",
    object: "Durata iniziale delle condizioni economiche",
    target,
    source,
    quote: text,
    months,
    comparison: "consistent",
    explanation: "La nota dichiara la durata iniziale della tariffa.",
    purchaseProof: null,
    discountRequirement: null,
  };
}

function check(duration: string, text: string, clause: ExtractedClause) {
  const sections: AdmissionSection[] = [
    {
      key: target,
      path: "DettaglioOfferta",
      fields: { DURATA: duration },
      position: 1,
      parentKey: null,
    },
    {
      key: "CondizioniContrattuali[2]",
      path: "CondizioniContrattuali",
      fields: { DESCRIZIONE: text },
      position: 2,
      parentKey: null,
    },
  ];
  return verifyClauses(sections, offerNotes(sections), [clause]);
}

test("Super Casa Smart: la nota di 12 mesi è coerente con la variante da 12 e contraddice quella da 24", () => {
  for (const text of [
    quote,
    "Le tariffe qui indicate si applicano per un anno dall'attivazione.",
  ]) {
    const clause = durationClause(text, 12);
    const conflict = check("24", text, clause);
    assert.deepEqual(conflict.exclusion, {
      evidence: text,
      path: source,
      reason:
        "Il campo DURATA indica 24 mesi per le condizioni economiche iniziali, la nota dichiara 12 mesi.",
    });
    assert.equal(conflict.verified[0].comparison, "conflict");
    assert.equal(
      check("12", text, { ...clause, comparison: "conflict" }).exclusion,
      undefined,
    );
  }
});

test("la durata indeterminata ha valore -1 e deve essere riferita allo stesso dettaglio offerta", () => {
  const text = "Il prezzo concordato alla partenza si applica senza scadenza.";
  const clause = durationClause(text, -1);
  assert.equal(check("-1", text, clause).exclusion, undefined);
  assert.match(
    check("12", text, clause).exclusion?.reason ?? "",
    /12 mesi.*indeterminata/,
  );
  assert.throws(
    () => check("-1", text, { ...clause, target: "CondizioniContrattuali[2]" }),
    /dettaglio dell'offerta/,
  );
  assert.throws(
    () =>
      check("12", text, { ...clause, quote: "Condizioni valide per sempre." }),
    /Citazione/,
  );
});

test("i periodi attribuiti a sconto, servizio o rinnovo non entrano nel confronto con DURATA", () => {
  for (const text of [
    "Lo sconto vale per i primi 12 mesi.",
    "La manutenzione facoltativa dura un anno.",
    "Al rinnovo, le condizioni economiche si applicheranno per dodici mesi.",
  ]) {
    const clause: ExtractedClause = {
      kind: "economic_term",
      object: "Periodo",
      quote: text,
      target,
      source,
      comparison: "consistent",
      explanation: "Il periodo riguarda una clausola distinta.",
      purchaseProof: null,
      discountRequirement: null,
    };
    assert.equal(check("24", text, clause).exclusion, undefined);
  }
});
