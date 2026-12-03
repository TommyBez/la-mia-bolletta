import { parseArgs } from "node:util";
import { z } from "zod";
import { closeDb } from "../lib/db/client";
import {
  catalogDiff,
  catalogExclusions,
  catalogStatus,
  importCatalog,
  recordFailure,
} from "../lib/importer/catalog";
import { importErrorDetail } from "../lib/importer/error";
import { loadSources } from "../lib/importer/sources";

const day = z.iso.date();
const fuel = z.enum(["E", "G"]);
const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("import"),
    date: day,
    fuel: fuel.optional(),
    "source-dir": z.string().min(1).optional(),
  }),
  z.strictObject({ action: z.literal("status") }),
  z.strictObject({ action: z.literal("diff"), date: day, fuel }),
  z.strictObject({ action: z.literal("exclusions"), fuel }),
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
  for (const market of input.fuel ? [input.fuel] : fuel.options) {
    try {
      const files = await loadSources(input.date, market, input["source-dir"]);
      results.push(await importCatalog(input.date, market, files));
    } catch (error) {
      const detail = importErrorDetail(error);
      await recordFailure(input.date, market, detail);
      results.push({
        fuel: market,
        day: input.date,
        outcome: "failed",
        error: detail,
      });
      process.exitCode = 1;
    }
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
