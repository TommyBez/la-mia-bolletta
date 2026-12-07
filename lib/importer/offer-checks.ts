import Decimal from "decimal.js";
import { z } from "zod";
import type { Fuel } from "./fuel";
import { children, value, type XmlElement } from "./xml";

const commercialSchema = z.object({
  NOME_OFFERTA: z.string().trim().min(1),
  TIPO_OFFERTA: z.enum(["01", "02", "03", "04"]),
  OFFERTA_SINGOLA: z.enum(["SI", "NO"]),
  TIPOLOGIA_ATT_CONTR: z.array(z.enum(["01", "02", "03", "04", "99"])).min(1),
});
const xmlDecimal = z
  .string()
  .trim()
  .regex(/^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/)
  .transform((raw) => new Decimal(raw));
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

function priceGroup(row: XmlElement, unit: string) {
  const periods = children(row, "PeriodoValidita").map((period) =>
    JSON.stringify([
      value(period, "DURATA"),
      value(period, "VALIDO_FINO"),
      children(period, "MESE_VALIDITA")
        .map((month) => month.text.trim())
        .sort(),
    ]),
  );
  return JSON.stringify([
    unit,
    value(row, "FASCIA_COMPONENTE"),
    value(row, "TIPO_PREZZO"),
    value(row, "TIPOLOGIA"),
    periods.sort(),
  ]);
}

function checkPrices(
  owner: XmlElement,
  tag: "IntervalloPrezzi" | "PrezziSconto",
  path: string,
  fuel: Fuel,
  reasons: Set<string>,
) {
  const rows = children(owner, tag);
  if (!rows.length) reasons.add(`${path}/${tag} mancante`);
  const tiers = new Map<string, Tier[]>();
  const ordinaryPrices = new Map<
    string,
    { position: number; price: Decimal }
  >();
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
      reasons.add(
        `${where}/PREZZO mancante o non decimale: ${raw ?? "(assente)"}`,
      );
    const unit = value(row, "UNITA_MISURA") ?? "";
    if (!allowedUnits.includes(unit))
      reasons.add(`${where}/UNITA_MISURA assente o incompatibile: ${unit}`);
    const from = value(row, discount ? "VALIDO_DA" : "CONSUMO_DA");
    const to = value(row, discount ? "VALIDO_FINO" : "CONSUMO_A");
    const group = priceGroup(row, unit);
    if (from === undefined && to === undefined) {
      if (discount || !price) continue;
      const prior = ordinaryPrices.get(group);
      if (!prior) ordinaryPrices.set(group, { position, price });
      else if (!price.eq(prior.price))
        reasons.add(
          `${path}/${tag}[${prior.position}] e [${position}]: prezzi ordinari incompatibili ${prior.price} e ${price} (UNITA_MISURA=${unit})`,
        );
      continue;
    }
    const low = from === undefined ? new Decimal(0) : decimal(from);
    const high = to === undefined ? new Decimal(Infinity) : decimal(to);
    if (!low || !high || low.lt(0) || low.gt(high)) {
      reasons.add(`${where}: scaglione non valido ${from}–${to}`);
      continue;
    }
    if (!price) continue;
    const prior = tiers.get(group) ?? [];
    for (const tier of prior) {
      if (low.lte(tier.high) && high.gte(tier.low) && !price.eq(tier.price)) {
        reasons.add(
          `${path}/${tag}[${tier.position}] e [${position}]: scaglioni ${tier.low}–${tier.high} e ${low}–${high} con prezzi incompatibili ${tier.price} e ${price}`,
        );
      }
    }
    prior.push({ position, low, high, price });
    tiers.set(group, prior);
  }
}

function checkValidity(offer: XmlElement, reasons: Set<string>) {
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
}

function checkIndices(
  offer: XmlElement,
  priceType: string | undefined,
  reasons: Set<string>,
) {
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
  return indices;
}

function checkSupplyLimits(offer: XmlElement, reasons: Set<string>) {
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
}

function checkDispatching(offer: XmlElement, reasons: Set<string>) {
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
}

function checkDiscounts(offer: XmlElement, fuel: Fuel, reasons: Set<string>) {
  let tutela = false;
  for (const [i, discount] of children(offer, "Sconto").entries()) {
    const path = `Sconto[${i + 1}]`;
    checkPrices(discount, "PrezziSconto", path, fuel, reasons);
    const conditions = children(discount, "Condizione");
    const code =
      conditions[0] && value(conditions[0], "CONDIZIONE_APPLICAZIONE");
    if (!code) reasons.add(`${path}/Condizione mancante`);
    if (
      conditions.some(
        (c) =>
          value(c, "CONDIZIONE_APPLICAZIONE") === "99" &&
          !value(c, "DESCRIZIONE_CONDIZIONE"),
      )
    ) {
      reasons.add(`${path}/Condizione: codice 99 senza descrizione`);
    }
    for (const price of children(discount, "PrezziSconto")) {
      if (value(price, "TIPOLOGIA") !== "04") continue;
      tutela = true;
      if (code !== "00")
        reasons.add(`${path} tutela (04) con condizione ${code}, atteso 00`);
      if (
        !["06", fuel === "E" ? "03" : "04"].includes(
          value(price, "UNITA_MISURA") ?? "",
        ) ||
        children(discount, "PeriodoValidita").length
      ) {
        reasons.add(`${path} tutela (04) con unità o periodo incompatibile`);
      }
    }
  }
  return tutela;
}

export function readCommercialTerms(
  offer: XmlElement,
  detail: XmlElement,
  fuel: Fuel,
) {
  const reasons = new Set<string>();
  const name = value(detail, "NOME_OFFERTA");
  const priceType = value(detail, "TIPO_OFFERTA");
  const standalone = value(detail, "OFFERTA_SINGOLA");
  const header = commercialSchema.safeParse({
    NOME_OFFERTA: name,
    TIPO_OFFERTA: priceType,
    OFFERTA_SINGOLA: standalone,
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
  if (standalone === "NO")
    reasons.add(
      "DettaglioOfferta/OFFERTA_SINGOLA=NO: offerta sottoscrivibile solo in abbinamento con l’altra fornitura",
    );
  checkValidity(offer, reasons);
  const indices = checkIndices(offer, priceType, reasons);
  checkSupplyLimits(offer, reasons);
  checkDispatching(offer, reasons);
  const components = children(offer, "ComponenteImpresa");
  if (!components.length) reasons.add("ComponenteImpresa mancante");
  for (const [i, component] of components.entries()) {
    checkPrices(
      component,
      "IntervalloPrezzi",
      `ComponenteImpresa[${i + 1}]`,
      fuel,
      reasons,
    );
  }
  const tutela = checkDiscounts(offer, fuel, reasons);
  if (priceType === "02" && !indices.size && !tutela)
    reasons.add("Offerta variabile senza indice né sconto tutela");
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
          reasons.add(
            `ComponenteImpresa[${i + 1}]: spread ${price} €/Smc omesso dalla formula sconto tutela Cmem`,
          );
          break;
        }
      }
    }
  }
  return { name: name ?? "", priceType: priceType ?? "", reasons };
}
