import { and, eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { attempts, currentEditions, editions, parameters } from "../db/schema";
import {
  type CatalogTransaction,
  withCatalogLock,
} from "./catalog-transaction";
import { storeEditionOffers } from "./edition-offers";
import { readEditionOffers } from "./edition-revisions";
import type { Fuel } from "./fuel";
import { parseParameters } from "./parameters";
import {
  archiveSources,
  type IdentifiedSources,
  identifySources,
} from "./source-archive";
import type { CatalogSources } from "./sources";

export async function recordFailure(day: string, fuel: Fuel, detail: string) {
  await getDb()
    .insert(attempts)
    .values({ day, fuel, detail, outcome: "failed" });
}

async function storeEdition(
  tx: CatalogTransaction,
  day: string,
  fuel: Fuel,
  sources: IdentifiedSources,
) {
  const { xml, csv } = sources;
  const { totalRecords, domesticRecords, offers } = readEditionOffers(
    xml.data,
    fuel,
  );
  const params = parseParameters(csv.data, fuel);
  const [current] = await tx
    .select({ day: currentEditions.day })
    .from(currentEditions)
    .where(eq(currentEditions.fuel, fuel));
  await archiveSources(tx, sources);
  const [edition] = await tx
    .insert(editions)
    .values({
      fuel,
      day,
      xmlSha: xml.sha,
      csvSha: csv.sha,
      xmlUrl: xml.url,
      csvUrl: csv.url,
      totalRecords,
      domesticRecords,
    })
    .returning({ id: editions.id });
  await tx
    .insert(parameters)
    .values(params.map((p) => ({ editionId: edition.id, ...p })));
  await storeEditionOffers(
    tx,
    edition.id,
    fuel,
    offers,
    !current || current.day <= day,
  );
  return edition;
}

export async function importCatalog(
  day: string,
  fuel: Fuel,
  sources: CatalogSources,
) {
  const identified = identifySources(sources);
  return withCatalogLock(fuel, async (tx) => {
    const [saved] = await tx
      .select({ id: editions.id })
      .from(editions)
      .where(
        and(
          eq(editions.fuel, fuel),
          eq(editions.day, day),
          eq(editions.xmlSha, identified.xml.sha),
          eq(editions.csvSha, identified.csv.sha),
        ),
      );
    const edition = saved ?? (await storeEdition(tx, day, fuel, identified));
    const outcome = saved ? "unchanged" : "imported";
    await tx
      .insert(attempts)
      .values({ day, fuel, outcome, editionId: edition.id });
    return { fuel, day, edition_id: edition.id, outcome } as const;
  });
}
