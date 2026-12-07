import { importCatalog, recordFailure } from "./catalog";
import { importErrorDetail } from "./error";
import type { Fuel } from "./fuel";
import { loadSources } from "./sources";

export async function runCatalogImport(
  day: string,
  fuel: Fuel,
  sourceDir?: string,
) {
  try {
    const sources = await loadSources(day, fuel, sourceDir);
    return await importCatalog(day, fuel, sources);
  } catch (error) {
    const detail = importErrorDetail(error);
    await recordFailure(day, fuel, detail);
    return { fuel, day, outcome: "failed" as const, error: detail };
  }
}
