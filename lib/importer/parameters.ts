import { parse as readCsv } from "csv-parse/sync";
import { z } from "zod";
import type { Fuel } from "./fuel";
import { fuelSchema } from "./fuel-schema";

const parameterSchema = z.tuple([
  z.string().trim().min(1),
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

export function parseParameters(data: Buffer, fuel: Fuel) {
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
