import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtractedClause } from "../lib/admission/clause-schema";
import { offerEvidence, verifyClauses } from "../lib/admission/clauses";
import type { Section } from "../lib/importer/sections";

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
  const sections: Section[] = [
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
  return verifyClauses(offerEvidence(sections), [clause]);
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

test("il periodo di uno sconto classificato come economic_term conserva il giudizio estratto", () => {
  const text = "Lo sconto vale per i primi 12 mesi.";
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
  const conflict = {
    ...clause,
    comparison: "conflict" as const,
    explanation:
      "La durata dello sconto supera il periodo dichiarato nel suo nodo.",
  };
  assert.equal(
    check("24", text, conflict).exclusion?.reason,
    conflict.explanation,
  );
});
