import { createHash } from "node:crypto";
import { deflateSync, inflateSync } from "node:zlib";
import { eq } from "drizzle-orm";
import { currentEditions, editions, sourceBlobs } from "../db/schema";
import type { CatalogTransaction } from "./catalog-transaction";
import type { Fuel } from "./fuel";
import type { CatalogSource, CatalogSources } from "./sources";

type IdentifiedSource = CatalogSource & { sha: string };
export type IdentifiedSources = {
  xml: IdentifiedSource;
  csv: IdentifiedSource;
};

export function identifySources({
  xml,
  csv,
}: CatalogSources): IdentifiedSources {
  function identify(source: CatalogSource) {
    return {
      ...source,
      sha: createHash("sha256").update(source.data).digest("hex"),
    };
  }
  return { xml: identify(xml), csv: identify(csv) };
}

export async function archiveSources(
  tx: CatalogTransaction,
  { xml, csv }: IdentifiedSources,
) {
  await tx
    .insert(sourceBlobs)
    .values(
      [xml, csv].map(({ data, sha }) => ({
        sha,
        byteCount: data.length,
        compressed: deflateSync(data, { level: 1 }),
      })),
    )
    .onConflictDoNothing();
}

export async function readCurrentEditionXml(
  tx: CatalogTransaction,
  fuel: Fuel,
) {
  const [edition] = await tx
    .select({
      id: currentEditions.id,
      day: currentEditions.day,
      compressed: sourceBlobs.compressed,
    })
    .from(currentEditions)
    .innerJoin(editions, eq(editions.id, currentEditions.id))
    .innerJoin(sourceBlobs, eq(sourceBlobs.sha, editions.xmlSha))
    .where(eq(currentEditions.fuel, fuel));
  if (!edition) return null;
  return {
    id: edition.id,
    day: edition.day,
    xml: inflateSync(edition.compressed),
  };
}
