import { start } from "workflow/api";
import { analyzeNotes } from "@/lib/admission/analyze";
import {
  loadCurrentRevision,
  pendingRevisionIds,
  saveAdmission,
} from "@/lib/admission/repository";
import type { Fuel } from "@/lib/importer/fuel";

type ReviewTarget =
  | { fuel: Fuel; afterId?: number }
  | { revisionId: number; dryRun?: boolean };
const pageSize = 32;
const concurrency = 4;

async function listPending(fuel: Fuel, afterId: number) {
  "use step";
  return pendingRevisionIds(fuel, pageSize, afterId);
}

async function reviewRevision(id: number, dryRun = false) {
  "use step";
  const sections = await loadCurrentRevision(id, dryRun);
  if (!sections) return "skipped";
  const result = await analyzeNotes(sections);
  if (dryRun) return result;
  return (await saveAdmission(id, result)) ? result.status : "skipped";
}

export async function reviewCatalogNotes(target: ReviewTarget) {
  "use workflow";
  if ("revisionId" in target)
    return reviewRevision(target.revisionId, target.dryRun);
  const ids = await listPending(target.fuel, target.afterId ?? 0);
  let deferred = 0;
  for (let i = 0; i < ids.length; i += concurrency) {
    const results = await Promise.allSettled(
      ids.slice(i, i + concurrency).map((id) => reviewRevision(id)),
    );
    deferred += results.filter((result) => result.status === "rejected").length;
  }
  if (ids.length === pageSize) {
    await start(reviewCatalogNotes, [
      { fuel: target.fuel, afterId: ids[ids.length - 1] },
    ]);
  }
  return { processed: ids.length - deferred, deferred };
}
