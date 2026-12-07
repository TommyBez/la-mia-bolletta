import { parseArgs } from "node:util";
import { z } from "zod";
import { closeDb } from "../lib/db/client";
import {
  catalogDiff,
  catalogExclusions,
  catalogStatus,
} from "../lib/importer/catalog-queries";
import { importErrorDetail } from "../lib/importer/error";
import { fuels } from "../lib/importer/fuel";
import { fuelSchema } from "../lib/importer/fuel-schema";
import { runCatalogImport } from "../lib/importer/run-import";

const day = z.iso.date();
const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("import"),
    date: day,
    fuel: fuelSchema.optional(),
    "source-dir": z.string().min(1).optional(),
  }),
  z.strictObject({ action: z.literal("status") }),
  z.strictObject({ action: z.literal("diff"), date: day, fuel: fuelSchema }),
  z.strictObject({ action: z.literal("exclusions"), fuel: fuelSchema }),
]);

async function main() {
  const [action, ...args] = process.argv.slice(2);
  const { values } = parseArgs({
    args,
    options: {
      date: { type: "string" },
      fuel: { type: "string" },
      "source-dir": { type: "string" },
    },
  });
  const input = command.parse({ action, ...values });
  if (input.action === "status") return catalogStatus();
  if (input.action === "exclusions") return catalogExclusions(input.fuel);
  if (input.action === "diff") return catalogDiff(input.date, input.fuel);
  const results = [];
  for (const fuel of input.fuel ? [input.fuel] : fuels) {
    const result = await runCatalogImport(
      input.date,
      fuel,
      input["source-dir"],
    );
    results.push(result);
    if (result.outcome === "failed") process.exitCode = 1;
  }
  return results;
}

main()
  .finally(closeDb)
  .then((result) => console.log(JSON.stringify(result, null, 2)))
  .catch((error) => {
    console.error(importErrorDetail(error));
    process.exitCode = 1;
  });
