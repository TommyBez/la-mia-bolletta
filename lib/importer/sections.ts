import { hasMixedContent, type XmlElement } from "./xml";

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

export function normalizeSections(offer: XmlElement) {
  const reasons = new Set<string>();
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
        reasons.add(`${key}/${tag}: campo scalare ambiguo`);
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
  return { sections, reasons };
}
