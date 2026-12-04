import { sql } from "drizzle-orm";
import { getDb } from "../db/client";
import type { Fuel } from "./fuel";

export type CatalogTransaction = Parameters<
  Parameters<ReturnType<typeof getDb>["transaction"]>[0]
>[0];

// Keep the lock in the transaction so it also works with Neon's transaction-mode pooler.
export function withCatalogLock<T>(
  fuel: Fuel,
  write: (tx: CatalogTransaction) => Promise<T>,
) {
  return getDb().transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(183052, ${fuel === "E" ? 1 : 2})`,
    );
    return write(tx);
  });
}
