import { catalogDates } from "@/lib/importer/catalog-queries";
import { importErrorDetail } from "@/lib/importer/error";
import type { Fuel } from "@/lib/importer/fuel";
import { claimSlot } from "@/lib/importer/import-slots";
import { recheckCurrentCatalog } from "@/lib/importer/recheck";
import { runCatalogImport } from "@/lib/importer/run-import";
import type { Slot } from "@/lib/importer/slot";
import { type CatalogFailure, sendIncompleteAlert } from "./catalog-alert";

export type CheckResult = { fuel: Fuel; error: null } | CatalogFailure;

export async function recheckCatalogEdition(fuel: Fuel) {
  "use step";
  return recheckCurrentCatalog(fuel);
}

export async function checkCatalog(
  day: string,
  fuel: Fuel,
  slot: Slot,
): Promise<CheckResult> {
  "use step";
  try {
    const claim = await claimSlot(day, fuel, slot);
    if (claim === "incomplete") {
      return { fuel, error: "Tentativo già avviato, edizione incompleta" };
    }
    if (claim === "claimed") {
      const result = await runCatalogImport(day, fuel);
      if (result.outcome === "failed") return { fuel, error: result.error };
    }
    return { fuel, error: null };
  } catch (error) {
    throw new Error(importErrorDetail(error));
  }
}

export async function lastCatalogDates() {
  "use step";
  try {
    return await catalogDates();
  } catch (error) {
    throw new Error(importErrorDetail(error));
  }
}

export async function notifyIncomplete(
  day: string,
  failures: CatalogFailure[],
  dates: Partial<Record<Fuel, string>>,
) {
  "use step";
  await sendIncompleteAlert(day, failures, dates);
}
