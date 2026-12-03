import { z } from "zod";
import {
  catalogStatus,
  claimSlot,
  hasEdition,
  importCatalog,
  recordFailure,
} from "@/lib/importer/catalog";
import { importErrorDetail } from "@/lib/importer/error";
import type { Fuel } from "@/lib/importer/parse";
import { loadSources } from "@/lib/importer/sources";

export type Slot = "primary" | "retry";
export type CheckResult = { fuel: Fuel; error: string | null };

export async function checkCatalog(
  day: string,
  fuel: Fuel,
  slot: Slot,
): Promise<CheckResult> {
  "use step";
  try {
    if (!(await claimSlot(day, fuel, slot))) {
      const complete = await hasEdition(day, fuel);
      return {
        fuel,
        error: complete ? null : "Tentativo già avviato, edizione incompleta",
      };
    }
  } catch (error) {
    throw new Error(importErrorDetail(error));
  }
  try {
    const sources = await loadSources(day, fuel);
    await importCatalog(day, fuel, sources);
    return { fuel, error: null };
  } catch (error) {
    const detail = importErrorDetail(error);
    try {
      await recordFailure(day, fuel, detail);
    } catch (logError) {
      throw new Error(importErrorDetail(logError));
    }
    return { fuel, error: detail };
  }
}

export async function lastCatalogDates(): Promise<
  Partial<Record<Fuel, string>>
> {
  "use step";
  try {
    const rows = await catalogStatus();
    return Object.fromEntries(rows.map((row) => [row.fuel, row.day]));
  } catch (error) {
    throw new Error(importErrorDetail(error));
  }
}

const mailConfig = z.object({
  RESEND_API_KEY: z.string().min(1),
  IMPORT_ALERT_FROM: z.string().min(1),
  IMPORT_ALERT_TO: z.email(),
});

export async function notifyIncomplete(
  day: string,
  failures: CheckResult[],
  dates: Partial<Record<Fuel, string>>,
) {
  "use step";
  const config = mailConfig.parse(process.env);
  const lines = failures.map(({ fuel, error }) => {
    const name = fuel === "E" ? "Luce" : "Gas";
    return `${name} — ${error}. Ultima edizione disponibile: ${dates[fuel] ?? "dato non disponibile"}.`;
  });
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `catalogo-incompleto/${day}`,
    },
    body: JSON.stringify({
      from: config.IMPORT_ALERT_FROM,
      to: [config.IMPORT_ALERT_TO],
      subject: `Catalogo incompleto per il ${day}`,
      text: lines.join("\n\n"),
    }),
  });
  if (!response.ok)
    throw new Error(`Invio email al gestore fallito (HTTP ${response.status})`);
}
