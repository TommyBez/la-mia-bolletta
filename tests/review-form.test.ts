import assert from "node:assert/strict";
import { test } from "node:test";
import { installTestDom } from "./helpers/ui-dom";

test("il revisore motiva la decisione e il modulo invia l’azione scelta", async (t) => {
  t.after(installTestDom());
  const { act, createElement }: typeof import("react") = require("react");
  const {
    createRoot,
  }: typeof import("react-dom/client") = require("react-dom/client");
  const {
    createAgent,
  }: typeof import("@ui-sdk/react/agent") = require("@ui-sdk/react/agent");
  const {
    DecisionForm,
  }: typeof import("../app/interno/revisioni/[id]/decision-form") = require("../app/interno/revisioni/[id]/decision-form");
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  const received: [string, string][] = [];
  try {
    await act(async () =>
      root.render(
        createElement(DecisionForm, {
          status: "open",
          hasOtherExclusions: false,
          decisionAction: async (_, data) => {
            received.push([
              String(data.get("azione")),
              String(data.get("motivazione")),
            ]);
            return {
              kind: "saved",
              message: "Decisione registrata nella cronologia.",
            };
          },
        }),
      ),
    );
    const agent = createAgent();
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
    let update!: ReturnType<typeof agent.act>;
    await act(async () => {
      update = agent.act({
        steps: [{ ref: "Motivazione", action: "setValue", args: [reason] }],
      });
    });
    const result = await update;
    assert.equal(result.ok, true, result.error?.message);
    const submit = document.querySelector<HTMLButtonElement>(
      'button[value="readmitted"]',
    );
    assert.ok(submit);
    await act(async () => submit.click());
    assert.deepEqual(received, [["readmitted", reason]]);
    assert.equal(document.querySelector("textarea")?.value, "");
    assert.equal(
      document.getElementById("decision-feedback")?.textContent,
      "Decisione registrata nella cronologia.",
    );
  } finally {
    await act(async () => root.unmount());
  }
});
