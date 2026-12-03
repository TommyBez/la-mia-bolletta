import { sleep } from "workflow";
import type { Fuel } from "@/lib/importer/parse";
import type { CatalogSchedule } from "@/lib/importer/schedule";
import {
  type CheckResult,
  checkCatalog,
  lastCatalogDates,
  notifyIncomplete,
  type Slot,
} from "./import-steps";

async function checkFuels(day: string, fuels: Fuel[], slot: Slot) {
  return Promise.all(
    fuels.map(async (fuel): Promise<CheckResult> => {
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
}

export async function importDailyCatalog(schedule: CatalogSchedule) {
  "use workflow";
  const { day, primaryAt, retryAt } = schedule;
  let pending: Fuel[] = ["E", "G"];
  if (Date.now() < primaryAt) await sleep(new Date(primaryAt));
  if (Date.now() < retryAt) {
    const results = await checkFuels(day, pending, "primary");
    pending = results
      .filter((result) => result.error !== null)
      .map((result) => result.fuel);
  }
  if (!pending.length) return { day };
  if (Date.now() < retryAt) await sleep(new Date(retryAt));
  const results = await checkFuels(day, pending, "retry");
  const failures = results.filter((result) => result.error !== null);
  if (failures.length) {
    const dates = await lastCatalogDates().catch(() => ({}));
    await notifyIncomplete(day, failures, dates);
    throw new Error(
      `Edizione incompleta del ${day} per ${failures.map((r) => r.fuel).join(", ")}`,
    );
  }
  return { day };
}
