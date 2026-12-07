import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { setupFormTest } from "./helpers/ui-dom";

test("the operator submits the access key by label and sees a sign-in error", async (t) => {
  const { agent, render, interact } = setupFormTest(t);
  const { LoginForm } = await import("../app/interno/accesso/login-form");
  const received: (FormDataEntryValue | null)[] = [];
  await render(
    createElement(LoginForm, {
      signInAction: async (_, data) => {
        received.push(data.get("token"));
        return "Chiave non valida.";
      },
    }),
  );
  const key = "test-form-secret";
  const fill = await interact([
    { ref: "Chiave di accesso", action: "setValue", args: [key] },
  ]);
  assert.ok(fill.ok, fill.error?.message);
  assert.ok(!JSON.stringify(agent.snapshot()).includes(key));
  const submit = await interact([{ ref: "Accedi", action: "press" }]);
  assert.ok(submit.ok, submit.error?.message);
  assert.deepEqual(received, [key]);
  assert.match(document.body.textContent, /Chiave non valida\./);
});
