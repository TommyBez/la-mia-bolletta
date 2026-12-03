import { parse as readCsv } from "csv-parse/sync";
import Decimal from "decimal.js";
import { z } from "zod";
import {
  children,
  fingerprint,
  normalize,
  readOfferXml,
  type Section,
  signature,
  value,
  type XmlElement,
} from "./xml";

export const fuelSchema = z.enum(["E", "G"]);
export type Fuel = z.infer<typeof fuelSchema>;
export type { Section } from "./xml";
export type ParsedOffer = {
  vat: string;
  code: string;
  name: string;
  priceType: string;
  fingerprint: string;
  reasons: string[];
  sections: Section[];
};
export type Parameter = { name: string; value: string; description: string };

const nonEmpty = z.string().trim().min(1);
const identitySchema = z.object({
  vat: z.string().regex(/^[0-9]{11}$/),
  code: nonEmpty,
});
const scopeSchema = z.object({
  market: z.enum(["01", "02"]),
  customer: z.enum(["01", "02", "03"]),
});
const commercialSchema = z.object({
  NOME_OFFERTA: nonEmpty,
  TIPO_OFFERTA: z.enum(["01", "02", "03", "04"]),
  OFFERTA_SINGOLA: z.enum(["SI", "NO"]),
  TIPOLOGIA_ATT_CONTR: z.array(z.enum(["01", "02", "03", "04", "99"])).min(1),
});
const xmlDecimal = z
  .string()
  .trim()
  .regex(/^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/)
  .transform((raw) => new Decimal(raw));
const parameterSchema = z.tuple([
  nonEmpty,
  z
    .string()
    .refine((raw) =>
      /^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:e[+-]?[0-9]+)?$/i.test(
        raw.trim(),
      ),
    ),
  z.string(),
]);
const headerSchema = z.tuple([
  z.literal("nome_parametro"),
  z.literal("valore"),
  z.literal("descrizione"),
]);
const wrongFuel: Record<Fuel, Set<string>> = {
  E: new Set(["qvd_f_d", "qvd_v_d"]),
  G: new Set(["arim_dr", "asos_dr"]),
};

export function parseParameters(data: Buffer, fuel: Fuel): Parameter[] {
  fuelSchema.parse(fuel);
  const csv: unknown[] = readCsv(
    new TextDecoder("utf-8", { fatal: true }).decode(data),
    { bom: true },
  );
  if (!headerSchema.safeParse(csv[0]).success)
    throw new Error("Intestazione del CSV parametri non riconosciuta");
  const names = new Set<string>();
  const parameters = csv.slice(1).map((row, i) => {
    const result = parameterSchema.safeParse(row);
    if (!result.success) throw new Error(`Riga parametri ${i + 2} non valida`);
    const [name, value, description] = result.data;
    if (names.has(name)) throw new Error(`Parametro duplicato: ${name}`);
    if (wrongFuel[fuel].has(name))
      throw new Error(
        `Parametro ${name} incompatibile con la fornitura ${fuel}`,
      );
    names.add(name);
    return { name, value, description };
  });
  if (!parameters.length)
    throw new Error("Il CSV parametri non contiene valori");
  return parameters;
}

function unique(node: XmlElement, field: string) {
  const values = children(node, field);
  if (values.length !== 1)
    throw new Error(`${field} mancante o ripetuto nell'identità/perimetro`);
  return values[0];
}

function identityValue(node: XmlElement, field: string) {
  const element = unique(node, field);
  if (element.children.length)
    throw new Error(`${field} ambiguo nell'identità/perimetro`);
  return element.text.trim();
}

function decimal(text: string | undefined) {
  const result = xmlDecimal.safeParse(text);
  return result.success ? result.data : null;
}

const validityDate = z
  .string()
  .regex(/^\d{2}\/\d{2}\/\d{4}_\d{2}:\d{2}:\d{2}$/)
  .transform((raw) =>
    raw.replace(/^(\d{2})\/(\d{2})\/(\d{4})_(.*)$/, "$3-$2-$1T$4Z"),
  )
  .pipe(z.iso.datetime({ precision: 0 }));

type Tier = { position: number; low: Decimal; high: Decimal; price: Decimal };
function checkPrices(
  owner: XmlElement,
  tag: "IntervalloPrezzi" | "PrezziSconto",
  path: string,
  fuel: Fuel,
  reasons: string[],
) {
  const rows = children(owner, tag);
  if (!rows.length) reasons.push(`${path}/${tag} mancante`);
  const tiers = new Map<string, Tier[]>();
  const discount = tag === "PrezziSconto";
  const allowedUnits =
    fuel === "E" ? ["01", "02", "03", "05"] : ["01", "04", "05"];
  if (discount) allowedUnits.push("06");
  for (const [index, row] of rows.entries()) {
    const position = index + 1;
    const where = `${path}/${tag}[${position}]`;
    const raw = value(row, "PREZZO");
    const price = decimal(raw);
    if (!price)
      reasons.push(
        `${where}/PREZZO mancante o non decimale: ${raw ?? "(assente)"}`,
      );
    const unit = value(row, "UNITA_MISURA") ?? "";
    if (!allowedUnits.includes(unit))
      reasons.push(`${where}/UNITA_MISURA assente o incompatibile: ${unit}`);
    const from = value(row, discount ? "VALIDO_DA" : "CONSUMO_DA");
    const to = value(row, discount ? "VALIDO_FINO" : "CONSUMO_A");
    // The ordinary price covers gaps in explicit tiers; it is not itself a tier.
    if (from === undefined && to === undefined) continue;
    const low = from === undefined ? new Decimal(0) : decimal(from);
    const high = to === undefined ? new Decimal(Infinity) : decimal(to);
    if (!low || !high || low.lt(0) || low.gt(high)) {
      reasons.push(`${where}: scaglione non valido ${from}–${to}`);
      continue;
    }
    if (!price) continue;
    const group = JSON.stringify([
      unit,
      value(row, "FASCIA_COMPONENTE"),
      value(row, "TIPO_PREZZO"),
      value(row, "TIPOLOGIA"),
      children(row, "PeriodoValidita").map(signature),
    ]);
    const prior = tiers.get(group) ?? [];
    for (const tier of prior) {
      if (low.lte(tier.high) && high.gte(tier.low) && !price.eq(tier.price)) {
        reasons.push(
          `${path}/${tag}[${tier.position}] e [${position}]: scaglioni ${tier.low}–${tier.high} e ${low}–${high} con prezzi incompatibili ${tier.price} e ${price}`,
        );
      }
    }
    prior.push({ position, low, high, price });
    tiers.set(group, prior);
  }
}

function inspectOffer(
  offer: XmlElement,
  detail: XmlElement,
  fuel: Fuel,
): string[] {
  const reasons = new Set<string>();
  const priceType = value(detail, "TIPO_OFFERTA");
  const header = commercialSchema.safeParse({
    NOME_OFFERTA: value(detail, "NOME_OFFERTA"),
    TIPO_OFFERTA: priceType,
    OFFERTA_SINGOLA: value(detail, "OFFERTA_SINGOLA"),
    TIPOLOGIA_ATT_CONTR: children(detail, "TIPOLOGIA_ATT_CONTR").map((e) =>
      e.text.trim(),
    ),
  });
  if (!header.success)
    for (const issue of header.error.issues) {
      reasons.add(
        `DettaglioOfferta/${issue.path.join("/")}: valore assente o non valido`,
      );
    }
  const validity = offer.children.find((e) => e.tag === "ValiditaOfferta");
  const dates = ["DATA_INIZIO", "DATA_FINE"].map((field) => {
    const raw = validity && value(validity, field);
    const parsed = validityDate.safeParse(raw);
    if (parsed.success) return parsed.data;
    reasons.add(
      `ValiditaOfferta/${field} assente o non valida: ${raw ?? "(assente)"}`,
    );
    return undefined;
  });
  if (dates[0] && dates[1] && dates[0] > dates[1])
    reasons.add("ValiditaOfferta: DATA_INIZIO successiva a DATA_FINE");
  const indices = new Set<string>();
  for (const [i, index] of children(
    offer,
    "RiferimentiPrezzoEnergia",
  ).entries()) {
    const label = `RiferimentiPrezzoEnergia[${i + 1}]`;
    const kind = value(index, "IDX_PREZZO_ENERGIA");
    if (!kind) reasons.add(`${label}/IDX_PREZZO_ENERGIA mancante`);
    else {
      indices.add(kind);
      if (priceType === "01")
        reasons.add(
          `TIPO_OFFERTA=01 (fissa) con ${label}/IDX_PREZZO_ENERGIA=${kind}`,
        );
    }
    const coeff = value(index, "COEFFICIENTE");
    if (coeff !== undefined && !decimal(coeff))
      reasons.add(`${label}/COEFFICIENTE non decimale`);
  }
  for (const [i, limits] of children(
    offer,
    "CaratteristicheOfferta",
  ).entries()) {
    for (const field of ["CONSUMO", "POTENZA"]) {
      const from = value(limits, `${field}_MIN`);
      const to = value(limits, `${field}_MAX`);
      const low = decimal(from);
      const high = decimal(to);
      if (
        (from !== undefined && (!low || low.lt(0))) ||
        (to !== undefined && (!high || high.lt(0))) ||
        (low && high && low.gt(high))
      ) {
        reasons.add(
          `CaratteristicheOfferta[${i + 1}]/${field}: limiti non validi ${from}–${to}`,
        );
      }
    }
  }
  for (const [i, fee] of children(offer, "Dispacciamento").entries()) {
    const raw = value(fee, "VALORE_DISP");
    if (
      (raw !== undefined || value(fee, "TIPO_DISPACCIAMENTO") === "99") &&
      !decimal(raw)
    ) {
      reasons.add(
        `Dispacciamento[${i + 1}]/VALORE_DISP assente o non decimale`,
      );
    }
  }
  const issues = [...reasons];
  const components = children(offer, "ComponenteImpresa");
  if (!components.length) issues.push("ComponenteImpresa mancante");
  for (const [i, component] of components.entries()) {
    checkPrices(
      component,
      "IntervalloPrezzi",
      `ComponenteImpresa[${i + 1}]`,
      fuel,
      issues,
    );
  }
  let tutela = false;
  for (const [i, discount] of children(offer, "Sconto").entries()) {
    const path = `Sconto[${i + 1}]`;
    checkPrices(discount, "PrezziSconto", path, fuel, issues);
    const conditions = children(discount, "Condizione");
    const code =
      conditions[0] && value(conditions[0], "CONDIZIONE_APPLICAZIONE");
    if (!code) issues.push(`${path}/Condizione mancante`);
    if (
      conditions.some(
        (c) =>
          value(c, "CONDIZIONE_APPLICAZIONE") === "99" &&
          !value(c, "DESCRIZIONE_CONDIZIONE"),
      )
    ) {
      issues.push(`${path}/Condizione: codice 99 senza descrizione`);
    }
    for (const price of children(discount, "PrezziSconto")) {
      if (value(price, "TIPOLOGIA") !== "04") continue;
      tutela = true;
      if (code !== "00")
        issues.push(`${path} tutela (04) con condizione ${code}, atteso 00`);
      if (
        !["06", fuel === "E" ? "03" : "04"].includes(
          value(price, "UNITA_MISURA") ?? "",
        ) ||
        children(discount, "PeriodoValidita").length
      ) {
        issues.push(`${path} tutela (04) con unità o periodo incompatibile`);
      }
    }
  }
  if (priceType === "02" && !indices.size && !tutela)
    issues.push("Offerta variabile senza indice né sconto tutela");
  if (fuel === "G" && indices.has("06") && tutela) {
    for (const [i, component] of components.entries()) {
      if (
        value(component, "MACROAREA") !== "04" ||
        value(component, "TIPOLOGIA") !== "01"
      )
        continue;
      for (const row of children(component, "IntervalloPrezzi")) {
        const price = decimal(value(row, "PREZZO"));
        if (value(row, "UNITA_MISURA") === "04" && price?.gt(0)) {
          issues.push(
            `ComponenteImpresa[${i + 1}]: spread ${price} €/Smc omesso dalla formula sconto tutela Cmem`,
          );
          break;
        }
      }
    }
  }
  return issues;
}

export function parseOffers(
  data: Buffer,
  fuel: Fuel,
): { total: number; offers: ParsedOffer[] } {
  fuelSchema.parse(fuel);
  const offers: ParsedOffer[] = [];
  const total = readOfferXml(data, (element) => {
    const detail = unique(element, "DettaglioOfferta");
    const scope = scopeSchema.safeParse({
      market: identityValue(detail, "TIPO_MERCATO"),
      customer: identityValue(detail, "TIPO_CLIENTE"),
    });
    if (
      !scope.success ||
      scope.data.market !== (fuel === "E" ? "01" : "02") ||
      (fuel === "E" && scope.data.customer === "03")
    ) {
      throw new Error(
        `Mercato o tipo cliente incompatibile con il catalogo ${fuel}`,
      );
    }
    if (scope.data.customer !== "01") return;
    const id = unique(element, "IdentificativiOfferta");
    const identity = identitySchema.safeParse({
      vat: identityValue(id, "PIVA_UTENTE"),
      code: identityValue(id, "COD_OFFERTA"),
    });
    if (!identity.success)
      throw new Error("P.IVA o codice offerta mancante o illeggibile");
    const reasons = inspectOffer(element, detail, fuel);
    const sections = normalize(element, reasons);
    offers.push({
      ...identity.data,
      name: value(detail, "NOME_OFFERTA") ?? "",
      priceType: value(detail, "TIPO_OFFERTA") ?? "",
      fingerprint: fingerprint(element),
      reasons: [...new Set(reasons)],
      sections,
    });
  });
  if (!offers.length) throw new Error("Nessuna offerta domestica nel catalogo");
  return { total, offers };
}
