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

export type Section = {
  path: string;
  key: string;
  position: number;
  parentKey: string | null;
  fields: Record<string, unknown>;
};

// Paths declared as repeated in the SII format also have their own row when
// this particular offer contains only one element or an empty section.
const sectionFields: Record<string, string> = {
  IdentificativiOfferta: "PIVA_UTENTE COD_OFFERTA",
  DettaglioOfferta:
    "TIPO_MERCATO OFFERTA_SINGOLA TIPO_CLIENTE DOMESTICO_RESIDENTE TIPO_OFFERTA NOME_OFFERTA DESCRIZIONE DURATA GARANZIE OFFERTA_ONNICOMPRENSIVA CONSUMO_CANONE",
  "DettaglioOfferta/TIPOLOGIA_ATT_CONTR": "",
  "DettaglioOfferta/Contatti": "TELEFONO URL_OFFERTA URL_SITO_VENDITORE",
  "DettaglioOfferta/ModalitaAttivazione": "DESCRIZIONE",
  "DettaglioOfferta/ModalitaAttivazione/MODALITA": "",
  ValiditaOfferta: "DATA_INIZIO DATA_FINE",
  ZoneOfferta: "",
  "ZoneOfferta/REGIONE": "",
  "ZoneOfferta/PROVINCIA": "",
  "ZoneOfferta/COMUNE": "",
  MetodoPagamento: "MODALITA_PAGAMENTO DESCRIZIONE",
  OffertaDual: "",
  "OffertaDual/OFFERTE_CONGIUNTE_EE": "",
  "OffertaDual/OFFERTE_CONGIUNTE_GAS": "",
  CaratteristicheOfferta: "CONSUMO_MIN CONSUMO_MAX POTENZA_MIN POTENZA_MAX",
  CondizioniContrattuali: "TIPOLOGIA_CONDIZIONE LIMITANTE ALTRO DESCRIZIONE",
  ProdottiServiziAggiuntivi: "NOME DETTAGLIO MACROAREA DETTAGLI_MACROAREA",
  RiferimentiPrezzoEnergia:
    "IDX_PREZZO_ENERGIA COEFFICIENTE ALTRO FASCIA_PREZZO",
  TipoPrezzo: "TIPOLOGIA_FASCE",
  FasceOrarieSettimanale:
    "F_LUNEDI F_MARTEDI F_MERCOLEDI F_GIOVEDI F_VENERDI F_SABATO F_DOMENICA F_FESTIVITA",
  ComponentiRegolate: "",
  "ComponentiRegolate/CODICE": "",
  Dispacciamento: "TIPO_DISPACCIAMENTO NOME DESCRIZIONE VALORE_DISP",
  ComponenteImpresa: "NOME DESCRIZIONE MACROAREA TIPOLOGIA",
  "ComponenteImpresa/IntervalloPrezzi":
    "FASCIA_COMPONENTE CONSUMO_DA CONSUMO_A UNITA_MISURA PREZZO TIPO_PREZZO",
  "ComponenteImpresa/IntervalloPrezzi/PeriodoValidita": "DURATA VALIDO_FINO",
  "ComponenteImpresa/IntervalloPrezzi/PeriodoValidita/MESE_VALIDITA": "",
  Sconto: "NOME DESCRIZIONE VALIDITA IVA_SCONTO",
  "Sconto/CODICE_COMPONENTE_FASCIA": "",
  "Sconto/Condizione": "CONDIZIONE_APPLICAZIONE DESCRIZIONE_CONDIZIONE",
  "Sconto/PrezziSconto": "TIPOLOGIA VALIDO_DA VALIDO_FINO UNITA_MISURA PREZZO",
  "Sconto/PeriodoValidita": "DURATA VALIDO_FINO",
  "Sconto/PeriodoValidita/MESE_VALIDITA": "",
};
const blocks = new Map(
  Object.entries(sectionFields).map(([path, names]) => [
    path,
    new Set(names.split(" ")),
  ]),
);

export function children(node: XmlElement, tag: string) {
  return node.children.filter((child) => child.tag === tag);
}
export function value(node: XmlElement, field: string) {
  return node.children.find((child) => child.tag === field)?.text.trim();
}

function byName(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function hasMixedContent(node: XmlElement) {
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

export function normalize(offer: XmlElement, reasons: string[]): Section[] {
  const sections: Section[] = [];
  function visit(
    node: XmlElement,
    path: string,
    key: string,
    position: number,
    parentKey: string | null,
  ) {
    const fields: Record<string, unknown> = Object.create(null);
    const section: Section = { path, key, position, parentKey, fields };
    if (path) sections.push(section);
    if (node.attributes.length)
      fields["@attributes"] = Object.fromEntries(node.attributes);
    if (node.text.trim() || !node.children.length) fields["#text"] = node.text;
    if (node.tail.trim()) fields["#tail"] = node.tail;
    if (hasMixedContent(node))
      fields["#order"] = node.children.map((child) => child.tag);
    const counts = new Map<string, number>();
    for (const child of node.children)
      counts.set(child.tag, (counts.get(child.tag) ?? 0) + 1);
    const positions = new Map<string, number>();
    for (const child of node.children) {
      const tag = child.tag;
      const childPath = path ? `${path}/${tag}` : tag;
      const index = (positions.get(tag) ?? 0) + 1;
      positions.set(tag, index);
      const repeated = (counts.get(tag) ?? 0) > 1;
      if (
        blocks.get(path)?.has(tag) &&
        ((repeated && index === 1) || child.children.length)
      ) {
        reasons.push(`${key}/${tag}: campo scalare ambiguo`);
      }
      if (
        blocks.has(childPath) ||
        repeated ||
        child.children.length ||
        child.attributes.length ||
        child.tail.trim()
      ) {
        const part = `${tag}[${index}]`;
        visit(
          child,
          childPath,
          key ? `${key}/${part}` : part,
          index,
          key || null,
        );
      } else {
        fields[tag] = child.text;
      }
    }
    if (!path && Object.keys(fields).length) {
      sections.unshift({ ...section, key: "offerta", path: "offerta" });
    }
  }
  visit(offer, "", "", 1, null);
  return sections;
}

// Consume one offer at a time. Namespace-qualified extensions remain distinct
// from official fields even if they reuse the same local name.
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
