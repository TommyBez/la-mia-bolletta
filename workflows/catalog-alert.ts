import { z } from "zod";
import type { Fuel } from "@/lib/importer/fuel";

export type CatalogFailure = { fuel: Fuel; error: string };

const mailConfig = z.object({
  RESEND_API_KEY: z.string().min(1),
  IMPORT_ALERT_FROM: z.string().min(1),
  IMPORT_ALERT_TO: z.email(),
});

export async function sendIncompleteAlert(
  day: string,
  failures: CatalogFailure[],
  dates: Partial<Record<Fuel, string>>,
) {
  if (process.env.VERCEL_TARGET_ENV !== "production") return;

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
