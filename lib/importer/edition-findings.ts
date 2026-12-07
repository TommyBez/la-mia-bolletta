import { createHash } from "node:crypto";
import { batches } from "../db/batches";
import { exclusions, findings, type presences } from "../db/schema";
import type { CatalogTransaction } from "./catalog-transaction";

type Finding = string | { reason: string; path: string; evidence: string };
type Check = typeof presences.$inferInsert & { reasons: Iterable<Finding> };

export async function storeEditionFindings(
  tx: CatalogTransaction,
  checks: Check[],
  applyExclusions: boolean,
) {
  const evidence = checks.flatMap(({ reasons, ...presence }) =>
    Array.from(reasons, (finding) => {
      const details =
        typeof finding === "string" ? { reason: finding } : finding;
      // Persisted hashes identify the same case across editions and manual reviews.
      const identity =
        typeof finding === "string"
          ? finding
          : JSON.stringify([finding.path, finding.evidence, finding.reason]);
      return {
        ...presence,
        ...details,
        reasonHash: createHash("sha256").update(identity).digest("hex"),
      };
    }),
  );
  let findingsAdded = 0;
  let exclusionsAdded = 0;
  for (const rows of batches(evidence, 1000)) {
    const saved = await tx.insert(findings).values(rows).onConflictDoNothing();
    findingsAdded += saved.rowCount ?? 0;
    if (applyExclusions) {
      const cases = await tx
        .insert(exclusions)
        .values(
          rows.map(({ editionId, offerId, revisionId, reasonHash }) => ({
            editionId,
            offerId,
            revisionId,
            reasonHash,
          })),
        )
        .onConflictDoNothing();
      exclusionsAdded += cases.rowCount ?? 0;
    }
  }
  return { findingsAdded, exclusionsAdded };
}
