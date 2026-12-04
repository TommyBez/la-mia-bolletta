import assert from "node:assert/strict";
import { test } from "node:test";
import { conflictingEconomicDuration } from "../lib/admission/economic-duration";
import type { Section } from "../lib/importer/sections";

test("confronta DURATA con i mesi dichiarati per le condizioni economiche", () => {
  const offer: Section = {
    path: "DettaglioOfferta",
    key: "DettaglioOfferta[1]",
    parentKey: null,
    position: 1,
    fields: { DURATA: "24" },
  };
  const quote =
    "Le presenti condizioni economiche hanno una durata di 12 (dodici) mesi";
  const check = (text: string) =>
    conflictingEconomicDuration([
      offer,
      {
        ...offer,
        path: "CondizioniContrattuali",
        key: "CondizioniContrattuali[2]",
        fields: { DESCRIZIONE: text },
      },
    ]);
  const conflict = check(
    `${quote} (controllare sempre quanto scritto nelle condizioni di contratto o offerta economica).`,
  );
  assert.equal(conflict?.evidence, quote);
  assert.equal(conflict?.path, "CondizioniContrattuali[2]/DESCRIZIONE");
  assert.equal(
    check("Le condizioni economiche sono valide per 24 mesi."),
    null,
  );
  assert.equal(
    check(
      "Le condizioni economiche sono valide per 12 mesi in caso di rinnovo.",
    ),
    null,
  );
  assert.equal(check("Lo sconto ha una durata di 12 mesi."), null);
});
