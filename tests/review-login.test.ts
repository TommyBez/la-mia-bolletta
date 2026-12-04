import assert from "node:assert/strict";
import test from "node:test";
import { installTestDom } from "./helpers/ui-dom";

test("the operator can fill the access key by label and UI SDK redacts its value", async (t) => {
  const cleanup = installTestDom();
  const { act, createElement } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const {
    createAgent,
  }: typeof import("@ui-sdk/react/agent") = require("@ui-sdk/react/agent");
  const { LoginForm } = await import("../app/interno/accesso/login-form");
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  t.after(async () => {
    await act(async () => root.unmount());
    cleanup();
  });
  const agent = createAgent();
  await act(async () => {
    root.render(
      createElement(LoginForm, {
        signInAction: async () => "Chiave non valida.",
      }),
    );
  });
  const controls = agent.snapshot();
  assert.ok(controls.some((control) => control.label === "Accedi"));
  const key = "test-form-secret";
  await act(async () => {
    const result = await agent.act({
      steps: [{ ref: "Chiave di accesso", action: "setValue", args: [key] }],
    });
    assert.ok(result.ok);
  });
  const form = host.querySelector("form");
  assert.ok(form);
  assert.equal(new window.FormData(form).get("token"), key);
  assert.ok(!JSON.stringify(agent.snapshot()).includes(key));
});
