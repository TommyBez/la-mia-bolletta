import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import { and, eq } from "drizzle-orm";
import { getDb } from "../db/client";
import {
  attempts,
  currentEditions,
  editions,
  parameters,
  sourceBlobs,
} from "../db/schema";
import {
  type CatalogTransaction,
  withCatalogLock,
} from "./catalog-transaction";
import { storeEditionOffers } from "./edition-offers";
import type { Fuel } from "./fuel";
import { parseParameters } from "./parameters";
import { parseOffers } from "./parse";
import type { CatalogSources } from "./sources";

export async function recordFailure(day: string, fuel: Fuel, detail: string) {
  await getDb()
    .insert(attempts)
    .values({ day, fuel, detail, outcome: "failed" });
}

function identifySource(source: CatalogSources["xml"]) {
  return {
    ...source,
    sha: createHash("sha256").update(source.data).digest("hex"),
  };
}

async function storeEdition(
  tx: CatalogTransaction,
  day: string,
  fuel: Fuel,
  xml: ReturnType<typeof identifySource>,
  csv: ReturnType<typeof identifySource>,
) {
  const parsed = parseOffers(xml.data, fuel);
  const params = parseParameters(csv.data, fuel);
  const [current] = await tx
    .select({ day: currentEditions.day })
    .from(currentEditions)
    .where(eq(currentEditions.fuel, fuel));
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
  const [edition] = await tx
    .insert(editions)
    .values({
      fuel,
      day,
      xmlSha: xml.sha,
      csvSha: csv.sha,
      xmlUrl: xml.url,
      csvUrl: csv.url,
      totalRecords: parsed.total,
      domesticRecords: parsed.offers.length,
    })
    .returning({ id: editions.id });
  await tx
    .insert(parameters)
    .values(params.map((p) => ({ editionId: edition.id, ...p })));
  await storeEditionOffers(
    tx,
    edition.id,
    fuel,
    parsed.offers,
    !current || current.day <= day,
  );
  return edition;
}

export async function importCatalog(
  day: string,
  fuel: Fuel,
  sources: CatalogSources,
) {
  const xml = identifySource(sources.xml);
  const csv = identifySource(sources.csv);
  return withCatalogLock(fuel, async (tx) => {
    const [saved] = await tx
      .select({ id: editions.id })
      .from(editions)
      .where(
        and(
          eq(editions.fuel, fuel),
          eq(editions.day, day),
          eq(editions.xmlSha, xml.sha),
          eq(editions.csvSha, csv.sha),
        ),
      );
    const edition = saved ?? (await storeEdition(tx, day, fuel, xml, csv));
    const outcome = saved ? "unchanged" : "imported";
    await tx
      .insert(attempts)
      .values({ day, fuel, outcome, editionId: edition.id });
    return { fuel, day, edition_id: edition.id, outcome } as const;
  });
}
