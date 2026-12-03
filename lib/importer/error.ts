import { DrizzleQueryError } from "drizzle-orm";

/** I parametri SQL possono contenere un intero file sorgente. */
export function importErrorDetail(error: unknown): string {
  if (error instanceof DrizzleQueryError)
    return "Errore PostgreSQL durante l'importazione";
  if (!(error instanceof Error)) return "Errore durante l'importazione";
  return error.message
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[connessione PostgreSQL]")
    .slice(0, 1000);
}
