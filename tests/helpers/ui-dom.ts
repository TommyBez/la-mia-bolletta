import type { TestContext } from "node:test";
import { JSDOM } from "jsdom";
import type { ReactNode } from "react";

function installTestDom() {
  const dom = new JSDOM("<!doctype html><html lang='it'><body></body></html>", {
    pretendToBeVisual: true,
    url: "http://localhost/",
  });
  const { window } = dom;
  const globals = {
    window,
    document: window.document,
    navigator: window.navigator,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    HTMLTextAreaElement: window.HTMLTextAreaElement,
    HTMLSelectElement: window.HTMLSelectElement,
    HTMLButtonElement: window.HTMLButtonElement,
    HTMLFormElement: window.HTMLFormElement,
    HTMLFieldSetElement: window.HTMLFieldSetElement,
    HTMLLabelElement: window.HTMLLabelElement,
    ShadowRoot: window.ShadowRoot,
    NodeFilter: window.NodeFilter,
    Element: window.Element,
    Node: window.Node,
    Event: window.Event,
    MouseEvent: window.MouseEvent,
    MutationObserver: window.MutationObserver,
    FormData: window.FormData,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  window.Element.prototype.checkVisibility = () => true;
  window.Element.prototype.scrollIntoView = () => {};
  const saved = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries(globals)) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value,
    });
  }
  return () => {
    window.close();
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  };
}

export function setupFormTest(t: TestContext) {
  const cleanup = installTestDom();
  const { act }: typeof import("react") = require("react");
  const {
    createRoot,
  }: typeof import("react-dom/client") = require("react-dom/client");
  const {
    createAgent,
  }: typeof import("@ui-sdk/react/agent") = require("@ui-sdk/react/agent");
  const agent = createAgent({ allow: () => true });
  const root = createRoot(
    document.body.appendChild(document.createElement("div")),
  );
  t.after(async () => {
    try {
      await act(async () => root.unmount());
    } finally {
      cleanup();
    }
  });
  return {
    agent,
    render: (form: ReactNode) => act(async () => root.render(form)),
    async interact(steps: Parameters<typeof agent.act>[0]["steps"]) {
      let action!: ReturnType<typeof agent.act>;
      await act(async () => {
        action = agent.act({ steps });
      });
      return action;
    },
  };
}
