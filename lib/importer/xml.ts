import { createHash } from "node:crypto";
import { SaxesParser } from "saxes";

const namespace =
  "http://www.acquirenteunico.it/schemas/SII_AU/OffertaRetail/01";
export type XmlElement = {
  tag: string;
  attributes: [string, string][];
  text: string;
  tail: string;
  children: XmlElement[];
};

export function children(node: XmlElement, tag: string) {
  return node.children.filter((child) => child.tag === tag);
}
export function value(node: XmlElement, field: string) {
  return node.children.find((child) => child.tag === field)?.text.trim();
}

function byName(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function hasMixedContent(node: XmlElement) {
  return (
    node.children.length > 0 &&
    (node.text.trim() !== "" ||
      node.children.some((child) => child.tail.trim() !== ""))
  );
}

export function signature(node: XmlElement): unknown[] {
  const elements = hasMixedContent(node)
    ? node.children
    : [...node.children].sort((a, b) => byName(a.tag, b.tag));
  return [
    node.tag,
    node.attributes,
    node.children.length && !node.text.trim() ? "" : node.text,
    elements.map((child) => [
      signature(child),
      child.tail.trim() ? child.tail : "",
    ]),
  ];
}

export function fingerprint(node: XmlElement) {
  return createHash("sha256")
    .update(JSON.stringify(signature(node)))
    .digest("hex");
}

export function readOfferXml(
  data: Buffer,
  receive: (offer: XmlElement) => void,
) {
  const parser = new SaxesParser({ xmlns: true });
  const stack: XmlElement[] = [];
  let depth = 0;
  let total = 0;
  parser.on("doctype", () => {
    throw new Error("DOCTYPE non previsto nel catalogo XML");
  });
  parser.on("opentag", (tag) => {
    depth++;
    if (depth === 1) {
      if (tag.uri !== namespace || tag.local !== "ListaOfferteMercatoLibero") {
        throw new Error(
          "Radice o namespace del mercato libero non riconosciuti",
        );
      }
      return;
    }
    if (
      !tag.uri ||
      (depth === 2 && (tag.uri !== namespace || tag.local !== "offerta"))
    ) {
      throw new Error(`Elemento fuori dal tracciato XML: ${tag.name}`);
    }
    const attributes: [string, string][] = [];
    for (const attribute of Object.values(tag.attributes)) {
      if (attribute.uri !== "http://www.w3.org/2000/xmlns/") {
        attributes.push([
          attribute.uri
            ? `{${attribute.uri}}${attribute.local}`
            : attribute.local,
          attribute.value,
        ]);
      }
    }
    const node: XmlElement = {
      tag: tag.uri === namespace ? tag.local : `{${tag.uri}}${tag.local}`,
      attributes: attributes.sort(([a], [b]) => byName(a, b)),
      text: "",
      tail: "",
      children: [],
    };
    stack.at(-1)?.children.push(node);
    stack.push(node);
  });
  const addText = (content: string) => {
    const node = stack.at(-1);
    if (!node) return;
    const last = node.children.at(-1);
    if (last) last.tail += content;
    else node.text += content;
  };
  parser.on("text", addText);
  parser.on("cdata", addText);
  parser.on("closetag", () => {
    if (depth > 1) {
      const node = stack.pop();
      if (depth === 2 && node) {
        total++;
        receive(node);
      }
    }
    depth--;
  });
  parser.write(new TextDecoder("utf-8", { fatal: true }).decode(data)).close();
  return total;
}
