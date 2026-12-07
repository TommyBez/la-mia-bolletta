import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { setupFormTest } from "./helpers/ui-dom";

test("il revisore motiva la decisione e il modulo invia l’azione scelta", async (t) => {
  const { agent, render, interact } = setupFormTest(t);
  const { DecisionForm } = await import(
    "../app/interno/revisioni/[id]/decision-form"
  );
  const received: [FormDataEntryValue | null, FormDataEntryValue | null][] = [];
  await render(
    createElement(DecisionForm, {
      status: "open",
      hasOtherExclusions: false,
      decisionAction: async (_, data) => {
        received.push([data.get("azione"), data.get("motivazione")]);
        return {
          kind: "saved",
          message: "Decisione registrata nella cronologia.",
        };
      },
    }),
  );
  const controls = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "more");
  for (const control of controls) assert.ok(control.label);
  for (const label of [
    "Motivazione",
    "Conferma esclusione",
    "Riammetti offerta",
  ]) {
    assert.ok(
      controls.some((control) => control.label === label),
      `Controllo mancante: ${label}`,
    );
  }
  const reason = "La manutenzione è facoltativa.";
  const edit = await interact([
    { ref: "Motivazione", action: "setValue", args: [reason] },
  ]);
  assert.ok(edit.ok, edit.error?.message);
  const save = await interact([{ ref: "Riammetti offerta", action: "press" }]);
  assert.ok(save.ok, save.error?.message);
  assert.deepEqual(received, [["readmitted", reason]]);
  assert.equal(document.querySelector("textarea")?.value, "");
  assert.match(
    document.body.textContent,
    /Decisione registrata nella cronologia\./,
  );
});
