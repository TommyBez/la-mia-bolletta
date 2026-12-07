import { sleep } from "workflow";
import { start } from "workflow/api";
import { type Fuel, fuels } from "@/lib/importer/fuel";
import type { CatalogSchedule } from "@/lib/importer/schedule";
import type { Slot } from "@/lib/importer/slot";
import {
  type CheckResult,
  checkCatalog,
  lastCatalogDates,
  notifyIncomplete,
  recheckCatalogEdition,
} from "./import-steps";
import { reviewCatalogNotes } from "./review-notes";

export async function recheckCatalogs() {
  "use workflow";
  return Promise.all(fuels.map((fuel) => recheckCatalogEdition(fuel)));
}

async function checkCatalogsAndStartReviews(
  day: string,
  pending: readonly Fuel[],
  slot: Slot,
) {
  const results = await Promise.all(
    pending.map(async (fuel): Promise<CheckResult> => {
      try {
        return await checkCatalog(day, fuel, slot);
      } catch {
        // The step can exhaust its retries even before the DB accepts a claim.
        // The other fuel and the morning recovery must still run.
        return {
          fuel,
          error:
            "Il controllo del catalogo si è interrotto prima del completamento",
        };
      }
    }),
  );
  await Promise.all(
    results
      .filter((result) => result.error === null)
      .map(async ({ fuel }) => {
        try {
          await start(reviewCatalogNotes, [{ fuel }]);
        } catch {
          // The next daily import will pick up reviews that are still pending.
          console.error(
            `Avvio del controllo note fallito per ${fuel} del ${day}`,
          );
        }
      }),
  );
  return results.filter((result) => result.error !== null);
}

export async function importDailyCatalog(schedule: CatalogSchedule) {
  "use workflow";
  const { day, primaryAt, retryAt } = schedule;
  let pending: readonly Fuel[] = fuels;
  if (Date.now() < primaryAt) await sleep(new Date(primaryAt));
  if (Date.now() < retryAt) {
    const failures = await checkCatalogsAndStartReviews(
      day,
      pending,
      "primary",
    );
    if (!failures.length) return { day };
    pending = failures.map((result) => result.fuel);
  }
  if (Date.now() < retryAt) await sleep(new Date(retryAt));
  const failures = await checkCatalogsAndStartReviews(day, pending, "retry");
  if (failures.length) {
    const dates = await lastCatalogDates().catch(() => ({}));
    await notifyIncomplete(day, failures, dates);
    throw new Error(
      `Edizione incompleta del ${day}: ${failures.map((r) => `${r.fuel}: ${r.error}`).join("; ")}`,
    );
  }
  return { day };
}
