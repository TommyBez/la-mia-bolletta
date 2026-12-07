import { createHash } from "node:crypto";
import { exclusions, findings, type presences } from "../db/schema";
import type { CatalogTransaction } from "./catalog-transaction";

type Check = typeof presences.$inferInsert & { reasons: Iterable<string> };

export async function storeEditionFindings(
  tx: CatalogTransaction,
  checks: Check[],
  applyExclusions: boolean,
) {
  const evidence = checks.flatMap(({ reasons, ...presence }) =>
    Array.from(reasons, (reason) => ({
      ...presence,
      reason,
      reasonHash: createHash("sha256").update(reason).digest("hex"),
    })),
  );
  let findingsAdded = 0;
  let exclusionsAdded = 0;
  for (let offset = 0; offset < evidence.length; offset += 1000) {
    const rows = evidence.slice(offset, offset + 1000);
    const saved = await tx.insert(findings).values(rows).onConflictDoNothing();
    findingsAdded += saved.rowCount ?? 0;
    if (applyExclusions) {
      const cases = await tx
        .insert(exclusions)
        .values(rows.map(({ reason: _reason, ...identity }) => identity))
        .onConflictDoNothing();
      exclusionsAdded += cases.rowCount ?? 0;
    }
  }
  return { findingsAdded, exclusionsAdded };
}
