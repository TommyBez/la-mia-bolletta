import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../db/client";
import {
  attempts,
  editions,
  exclusions,
  findings,
  offers,
  parameters,
  presences,
  revisions,
  sections,
  slots,
  sourceBlobs,
} from "../db/schema";
import { type Fuel, parseOffers, parseParameters } from "./parse";

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
type CatalogSource = { data: Buffer; url: string };
type ParsedOffer = ReturnType<typeof parseOffers>["offers"][number];
type Identity = { vat: string; code: string };
type Slot = "primary" | "retry";

function digest(bytes: Buffer | string) {
  return createHash("sha256").update(bytes).digest("hex");
}

function identityKey(offer: Identity) {
  return JSON.stringify([offer.vat, offer.code]);
}

function lockFuel(tx: Tx, fuel: Fuel) {
  // Transaction-scoped, including with Neon's transaction-mode pooler.
  return tx.execute(
    sql`select pg_advisory_xact_lock(183052, ${fuel === "E" ? 1 : 2})`,
  );
}

export async function hasEdition(day: string, fuel: Fuel) {
  const match = await getDb()
    .select({ id: editions.id })
    .from(editions)
    .where(and(eq(editions.day, day), eq(editions.fuel, fuel)))
    .limit(1);
  return match.length > 0;
}

export async function claimSlot(day: string, fuel: Fuel, slot: Slot) {
  return getDb().transaction(async (tx) => {
    await lockFuel(tx, fuel);
    if (slot === "retry") {
      const match = await tx
        .select({ id: editions.id })
        .from(editions)
        .where(and(eq(editions.day, day), eq(editions.fuel, fuel)))
        .limit(1);
      if (match.length) return false;
    }
    const claimed = await tx
      .insert(slots)
      .values({ day, fuel, slot })
      .onConflictDoNothing()
      .returning({ fuel: slots.fuel });
    return claimed.length > 0;
  });
}

export async function recordFailure(day: string, fuel: Fuel, detail: string) {
  await getDb()
    .insert(attempts)
    .values({ day, fuel, detail, outcome: "failed" });
}

type OfferGroup = Identity & { variants: Map<string, ParsedOffer> };

function collectVariants(records: ParsedOffer[]): OfferGroup[] {
  const groups = new Map<string, OfferGroup>();
  for (const record of records) {
    const key = identityKey(record);
    let group = groups.get(key);
    if (!group) {
      group = { vat: record.vat, code: record.code, variants: new Map() };
      groups.set(key, group);
    }
    group.variants.set(record.fingerprint, record);
  }
  return [...groups.values()];
}

async function storeOffers(
  tx: Tx,
  editionId: number,
  fuel: Fuel,
  groups: OfferGroup[],
  active: boolean,
) {
  const identities = groups.map(({ vat, code }) => ({ fuel, vat, code }));
  await tx.insert(offers).values(identities).onConflictDoNothing();
  const ids = await tx
    .select({ id: offers.id, vat: offers.vat, code: offers.code })
    .from(offers)
    .where(
      and(
        eq(offers.fuel, fuel),
        inArray(
          offers.code,
          identities.map((o) => o.code),
        ),
      ),
    );
  const offerIds = new Map(ids.map((row) => [identityKey(row), row.id]));
  const candidates = groups.flatMap((group) => {
    const offerId = offerIds.get(identityKey(group));
    if (offerId === undefined)
      throw new Error("Identità offerta assente dopo l'inserimento");
    return [...group.variants.values()].map(
      ({ fingerprint, name, priceType }) => ({
        offerId,
        fingerprint,
        name,
        priceType,
      }),
    );
  });
  const added = await tx
    .insert(revisions)
    .values(candidates)
    .onConflictDoNothing()
    .returning({ id: revisions.id });
  const newIds = new Set(added.map((r) => r.id));
  const saved = await tx
    .select({
      id: revisions.id,
      offerId: revisions.offerId,
      fingerprint: revisions.fingerprint,
    })
    .from(revisions)
    .where(
      and(
        inArray(
          revisions.offerId,
          candidates.map((r) => r.offerId),
        ),
        inArray(
          revisions.fingerprint,
          candidates.map((r) => r.fingerprint),
        ),
      ),
    );
  const revisionIds = new Map(
    saved.map((r) => [`${r.offerId}:${r.fingerprint}`, r.id]),
  );

  const presentRows: (typeof presences.$inferInsert)[] = [];
  const evidence: (typeof findings.$inferInsert)[] = [];
  const newSections: (typeof sections.$inferInsert)[] = [];
  for (const group of groups) {
    const offerId = offerIds.get(identityKey(group));
    if (offerId === undefined)
      throw new Error("Identità offerta assente dopo l'inserimento");
    for (const record of group.variants.values()) {
      const revisionId = revisionIds.get(`${offerId}:${record.fingerprint}`);
      if (revisionId === undefined)
        throw new Error("Revisione assente dopo l'inserimento");
      presentRows.push({ editionId, offerId, revisionId });
      if (newIds.has(revisionId)) {
        for (const section of record.sections)
          newSections.push({ revisionId, ...section });
      }
      const reasons = new Set(record.reasons);
      if (group.variants.size > 1)
        reasons.add(
          "Versioni discordanti della stessa offerta nella stessa edizione",
        );
      for (const reason of reasons)
        evidence.push({
          editionId,
          offerId,
          revisionId,
          reasonHash: digest(reason),
          reason,
        });
    }
  }

  // Send compact batches, keeping XML values as strings and FK order as read.
  // A single serialized recordset avoids constructing thousands of SQL placeholders per section.
  for (let i = 0; i < newSections.length; i += 2500) {
    const batch = JSON.stringify(newSections.slice(i, i + 2500));
    await tx.execute(sql`
      insert into ${sections} (revision_id,key,parent_key,path,position,fields)
      select "revisionId", key, "parentKey", path, position, fields
      from jsonb_to_recordset(${batch}::jsonb) as s("revisionId" integer, key text,
        "parentKey" text, path text, position integer, fields jsonb)
    `);
  }
  await tx.insert(presences).values(presentRows);
  for (let i = 0; i < evidence.length; i += 1000) {
    const batch = evidence.slice(i, i + 1000);
    await tx.insert(findings).values(batch);
    if (active) {
      await tx
        .insert(exclusions)
        .values(
          batch.map(({ offerId, reasonHash, editionId, revisionId }) => ({
            offerId,
            reasonHash,
            editionId,
            revisionId,
          })),
        )
        .onConflictDoNothing();
    }
  }
}

export async function importCatalog(
  day: string,
  fuel: Fuel,
  sources: { xml: CatalogSource; csv: CatalogSource },
) {
  const { xml, csv } = sources;
  const xmlSha = digest(xml.data);
  const csvSha = digest(csv.data);
  return getDb().transaction(async (tx) => {
    await lockFuel(tx, fuel);
    const [saved] = await tx
      .select({ id: editions.id })
      .from(editions)
      .where(
        and(
          eq(editions.fuel, fuel),
          eq(editions.day, day),
          eq(editions.xmlSha, xmlSha),
          eq(editions.csvSha, csvSha),
        ),
      );
    if (saved) {
      await tx
        .insert(attempts)
        .values({ day, fuel, outcome: "unchanged", editionId: saved.id });
      return { fuel, day, edition_id: saved.id, outcome: "unchanged" as const };
    }
    const parsed = parseOffers(xml.data, fuel);
    const params = parseParameters(csv.data, fuel);
    if (!parsed.offers.length || !params.length)
      throw new Error("Edizione priva di offerte domestiche o parametri");
    const [current] = await tx
      .select({ day: editions.day })
      .from(editions)
      .where(eq(editions.fuel, fuel))
      .orderBy(desc(editions.day))
      .limit(1);
    await tx
      .insert(sourceBlobs)
      .values([
        {
          sha: xmlSha,
          byteCount: xml.data.length,
          compressed: deflateSync(xml.data, { level: 1 }),
        },
        {
          sha: csvSha,
          byteCount: csv.data.length,
          compressed: deflateSync(csv.data, { level: 1 }),
        },
      ])
      .onConflictDoNothing();
    const [edition] = await tx
      .insert(editions)
      .values({
        fuel,
        day,
        xmlSha,
        csvSha,
        xmlUrl: xml.url,
        csvUrl: csv.url,
        totalRecords: parsed.total,
        domesticRecords: parsed.offers.length,
      })
      .returning({ id: editions.id });
    await tx
      .insert(parameters)
      .values(params.map((p) => ({ editionId: edition.id, ...p })));
    const groups = collectVariants(parsed.offers);
    for (let i = 0; i < groups.length; i += 1000) {
      await storeOffers(
        tx,
        edition.id,
        fuel,
        groups.slice(i, i + 1000),
        !current || current.day <= day,
      );
    }
    await tx
      .insert(attempts)
      .values({ day, fuel, outcome: "imported", editionId: edition.id });
    return { fuel, day, edition_id: edition.id, outcome: "imported" as const };
  });
}

export async function catalogStatus() {
  const result = await getDb().execute<{
    fuel: Fuel;
    day: string;
    edition_id: number;
    total_records: number;
    domestic_records: number;
    offers: number;
    excluded: number;
    pending: number;
  }>(sql`
    select e.fuel, e.day, e.id as edition_id, e.total_records, e.domestic_records,
           count(*)::int as offers, (count(*) filter (where c.state='excluded'))::int as excluded,
           (count(*) filter (where c.state='pending'))::int as pending
    from current_editions e join current_offers c on c.edition_id=e.id
    group by e.fuel, e.day, e.id, e.total_records, e.domestic_records order by e.fuel`);
  return result.rows;
}

export async function catalogDiff(day: string, fuel: Fuel) {
  const result = await getDb().execute<{
    previous_day: string | null;
    added: Identity[];
    changed: Identity[];
    removed: Identity[];
  }>(sql`
    with target as (select id from edition where fuel=${fuel} and day=${day} order by id desc limit 1),
    prior as (select id,day from edition where fuel=${fuel} and day<${day} order by day desc,id desc limit 1),
    before as (select offer_id,array_agg(revision_id order by revision_id) revisions from presence
               where edition_id=(select id from prior) group by offer_id),
    after as (select offer_id,array_agg(revision_id order by revision_id) revisions from presence
              where edition_id=(select id from target) group by offer_id),
    changes as (
      select o.vat,o.code,case when b.offer_id is null then 'added' when a.offer_id is null then 'removed'
                               when a.revisions<>b.revisions then 'changed' end kind
      from before b full join after a using(offer_id) join offer o on o.id=coalesce(a.offer_id,b.offer_id)
    ), grouped as (
      select kind,jsonb_agg(jsonb_build_object('vat',vat,'code',code) order by vat,code) identities
      from changes where kind is not null group by kind
    )
    select (select day::text from prior) previous_day,
      coalesce((select identities from grouped where kind='added'),'[]'::jsonb) added,
      coalesce((select identities from grouped where kind='removed'),'[]'::jsonb) removed,
      coalesce((select identities from grouped where kind='changed'),'[]'::jsonb) changed
    from target`);
  if (!result.rows.length)
    throw new Error(`Nessuna edizione ${fuel} per il ${day}`);
  const changes = result.rows[0];
  return {
    fuel,
    day,
    ...changes,
    counts: {
      added: changes.added.length,
      removed: changes.removed.length,
      changed: changes.changed.length,
    },
  };
}

export async function catalogExclusions(fuel: Fuel) {
  const result = await getDb().execute<{
    fuel: Fuel;
    vat: string;
    code: string;
    day: string;
    reason: string;
    observed_day: string;
    revision_id: number;
  }>(sql`
    select c.fuel,c.vat,c.code,c.day,f.reason,e.day as observed_day,x.revision_id
    from current_offers c join exclusion x on x.offer_id=c.offer_id
    join edition e on e.id=x.edition_id join finding f on f.offer_id=x.offer_id and f.revision_id=x.revision_id
      and f.reason_hash=x.reason_hash and f.edition_id=x.edition_id
    where c.fuel=${fuel} order by c.vat,c.code,f.reason`);
  return result.rows;
}
