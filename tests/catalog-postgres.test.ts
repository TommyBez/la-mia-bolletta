import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import {
  loadCurrentRevision,
  pendingRevisionIds,
  saveAdmission,
} from "../lib/admission/repository";
import { closeDb } from "../lib/db/client";
import { importCatalog } from "../lib/importer/catalog";
import {
  catalogDiff,
  catalogExclusions,
  catalogStatus,
} from "../lib/importer/catalog-queries";
import { claimSlot } from "../lib/importer/import-slots";
import { recheckCurrentCatalog } from "../lib/importer/recheck";
import { runCatalogImport } from "../lib/importer/run-import";
import {
  decideReviewCase,
  getReviewCase,
  listReviewCases,
} from "../lib/review/repository";

const adminUrl = process.env.CATALOG_TEST_ADMIN_URL;
type TestOffer = {
  code: string;
  name?: string;
  price?: string;
  secondPrice?: string;
  standalone?: "SI" | "NO";
  conflicting?: boolean;
};

function files(offers: TestOffer[]) {
  const rows = offers
    .map(
      ({
        code,
        name,
        price,
        secondPrice,
        standalone,
        conflicting,
      }) => `<offerta>
    <IdentificativiOfferta><PIVA_UTENTE>01234567890</PIVA_UTENTE><COD_OFFERTA>${code}</COD_OFFERTA></IdentificativiOfferta>
    <DettaglioOfferta><NOME_OFFERTA>${name ?? code}</NOME_OFFERTA><TIPO_CLIENTE>01</TIPO_CLIENTE><TIPO_MERCATO>01</TIPO_MERCATO>
    <OFFERTA_SINGOLA>${standalone ?? "SI"}</OFFERTA_SINGOLA><TIPO_OFFERTA>01</TIPO_OFFERTA><TIPOLOGIA_ATT_CONTR>01</TIPOLOGIA_ATT_CONTR></DettaglioOfferta>
    <ValiditaOfferta><DATA_INIZIO>01/12/2026_00:00:00</DATA_INIZIO><DATA_FINE>31/12/2026_23:59:59</DATA_FINE></ValiditaOfferta>
    ${conflicting ? "<RiferimentiPrezzoEnergia><IDX_PREZZO_ENERGIA>12</IDX_PREZZO_ENERGIA></RiferimentiPrezzoEnergia>" : ""}
    <ComponenteImpresa>${[price ?? "0.210000", secondPrice]
      .filter((p) => p !== undefined)
      .map(
        (p) =>
          `<IntervalloPrezzi><PREZZO>${p}</PREZZO><UNITA_MISURA>03</UNITA_MISURA></IntervalloPrezzi>`,
      )
      .join("")}</ComponenteImpresa>
  </offerta>`,
    )
    .join("");
  return {
    xml: {
      url: "fixture:xml",
      data: Buffer.from(
        `<ListaOfferteMercatoLibero xmlns="http://www.acquirenteunico.it/schemas/SII_AU/OffertaRetail/01">${rows}</ListaOfferteMercatoLibero>`,
      ),
    },
    csv: {
      url: "fixture:csv",
      data: Buffer.from("nome_parametro,valore,descrizione\nacc,0.20,Accisa\n"),
    },
  };
}

async function withTestDatabase(
  verify: (connection: Client, name: string) => Promise<void>,
) {
  if (!adminUrl) throw new Error("CATALOG_TEST_ADMIN_URL assente");
  const previousUrl = process.env.DATABASE_URL;
  const name = `catalogo_test_${randomUUID().replaceAll("-", "")}`;
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  let created = false;
  try {
    await admin.query(`create database "${name}"`);
    created = true;
    const url = new URL(adminUrl);
    url.pathname = `/${name}`;
    process.env.DATABASE_URL = url.href;
    const connection = new Client({ connectionString: url.href });
    await connection.connect();
    try {
      await verify(connection, name);
    } finally {
      await closeDb();
      await connection.end();
    }
  } finally {
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    try {
      if (created) await admin.query(`drop database "${name}"`);
    } finally {
      await admin.end();
    }
  }
}

test(
  "PostgreSQL: atomicità, concorrenza, storico ed esclusioni persistenti",
  { skip: !adminUrl },
  () =>
    withTestDatabase(async (connection, name) => {
      await migrate(drizzle(connection), { migrationsFolder: "./drizzle" });
      const first = files([{ code: "A", conflicting: true }, { code: "B" }]);
      const day1 = "2026-12-01",
        day2 = "2026-12-02",
        day3 = "2026-12-03";
      const concurrent = await Promise.all([
        importCatalog(day1, "E", first),
        importCatalog(day1, "E", first),
      ]);
      assert.deepEqual(concurrent.map((r) => r.outcome).sort(), [
        "imported",
        "unchanged",
      ]);
      assert.deepEqual(
        (await catalogExclusions("E")).map((r) => r.code),
        ["A"],
      );
      const [oldB] = await pendingRevisionIds("E", 10, 0);
      assert.ok(
        (await loadCurrentRevision(oldB))?.some(
          (section) => section.fields.NOME_OFFERTA === "B",
        ),
      );
      await importCatalog(
        day2,
        "E",
        files([{ code: "B", price: "0.18" }, { code: "C" }]),
      );
      const changes = await catalogDiff(day2, "E");
      const identity = (code: string) => ({ vat: "01234567890", code });
      assert.deepEqual(changes.added, [identity("C")]);
      assert.deepEqual(changes.removed, [identity("A")]);
      assert.deepEqual(changes.changed, [identity("B")]);
      assert.equal(changes.previous_day, day1);
      const audit = {
        version: "notes-v6",
        screen: null,
        extraction: null,
      } as const;
      const excluded = {
        status: "excluded",
        reason: "Prezzo da verificare",
        path: "ComponenteImpresa[1]/IntervalloPrezzi[1]/PREZZO",
        evidence: "0.18",
        audit,
      } as const;
      assert.equal(await saveAdmission(oldB, excluded), false);
      assert.equal(await loadCurrentRevision(oldB), null);
      const pending = await pendingRevisionIds("E", 10, 0);
      const codes = await Promise.all(
        pending.map(async (id) => {
          const sections = await loadCurrentRevision(id);
          return sections?.find((s) => s.path === "IdentificativiOfferta")
            ?.fields.COD_OFFERTA;
        }),
      );
      assert.deepEqual(codes.toSorted(), ["B", "C"]);
      assert.ok(pending[0] < pending[1]);
      const b = pending[codes.indexOf("B")];
      const c = pending[codes.indexOf("C")];
      assert.deepEqual(await pendingRevisionIds("E", 1, pending[0]), [
        pending[1],
      ]);
      const saved = await Promise.all([
        saveAdmission(c, { status: "admitted", audit }),
        saveAdmission(c, { status: "admitted", audit }),
      ]);
      assert.deepEqual(saved.sort(), [false, true]);
      assert.equal(await saveAdmission(b, excluded), true);
      assert.equal(await loadCurrentRevision(b), null);
      assert.ok((await loadCurrentRevision(b, true))?.length);
      assert.equal(
        await saveAdmission(b, { status: "admitted", audit }),
        false,
      );
      const reason = await connection.query(
        "select reason,path,evidence from finding where revision_id=$1",
        [b],
      );
      assert.deepEqual(reason.rows, [
        {
          reason: excluded.reason,
          path: excluded.path,
          evidence: excluded.evidence,
        },
      ]);
      const check = await connection.query(
        "select outcome,audit from revision_note_check where revision_id=$1",
        [c],
      );
      assert.deepEqual(check.rows, [{ outcome: "admitted", audit }]);
      assert.deepEqual(await pendingRevisionIds("E", 10, 0), []);
      const latest = files([{ code: "A" }, { code: "C" }]);
      await assert.rejects(
        importCatalog(day3, "E", {
          ...latest,
          csv: { url: "fixture:bad", data: Buffer.from("<html/>") },
        }),
      );
      assert.equal((await catalogStatus())[0].day, day2);
      await importCatalog(day3, "E", latest);
      await importCatalog(
        "2026-11-30",
        "E",
        files([{ code: "C", conflicting: true }]),
      );
      assert.equal((await catalogStatus())[0].day, day3);
      assert.deepEqual(
        (await catalogExclusions("E")).map((r) => r.code),
        ["A"],
      );
      assert.equal(await claimSlot(day3, "E", "retry"), "complete");
      assert.deepEqual(
        (
          await Promise.all([
            claimSlot(day3, "G", "retry"),
            claimSlot(day3, "G", "retry"),
          ])
        ).sort(),
        ["claimed", "incomplete"],
      );
      assert.equal(await claimSlot(day3, "E", "primary"), "claimed");
      assert.equal(await claimSlot(day3, "E", "primary"), "complete");
      const corrected = files([
        { code: "A" },
        { code: "D" },
        { code: "D", price: "0.11" },
      ]);
      await importCatalog(day3, "E", corrected);
      assert.deepEqual(
        (await catalogExclusions("E")).map((r) => r.code),
        ["A", "D", "D"],
      );
      assert.equal((await catalogStatus())[0].offers, 2);
      const failed = await runCatalogImport(
        "2026-12-04",
        "E",
        `/missing/${name}`,
      );
      assert.equal(failed.outcome, "failed");
      assert.equal((await catalogStatus())[0].day, day3);
      const failures = await connection.query(
        "select detail from import_attempt where day=$1 and outcome='failed'",
        ["2026-12-04"],
      );
      assert.equal(failures.rowCount, 1);
      assert.equal(failures.rows[0].detail, failed.error);
      const joined =
        await connection.query(`select child.fields->>'PREZZO' price from section child
        join section parent on parent.revision_id=child.revision_id and parent.key=child.parent_key
        where child.path='ComponenteImpresa/IntervalloPrezzi' and parent.path='ComponenteImpresa'`);
      assert.ok(joined.rows.some((r) => r.price === "0.210000"));
      await importCatalog(
        "2026-12-04",
        "E",
        files([{ code: "B" }, { code: "C" }]),
      );
      assert.deepEqual(
        (
          await connection.query(
            "select code,state from current_offers order by code",
          )
        ).rows,
        [
          { code: "B", state: "excluded" },
          { code: "C", state: "admitted" },
        ],
      );
    }),
);

test(
  "PostgreSQL: conferma, riammissione e nuovi riscontri sulla stessa offerta",
  { skip: !adminUrl },
  () =>
    withTestDatabase(async (connection) => {
      await migrate(drizzle(connection), { migrationsFolder: "./drizzle" });
      const original = files([
        {
          code: "COD_42",
          name: "Casa Solare",
          price: "non decimale",
          conflicting: true,
        },
      ]);
      await importCatalog("2026-12-01", "E", original);
      const open = await listReviewCases({ query: "sOlArE" });
      assert.equal(open.total, 2);
      assert.deepEqual(
        (await listReviewCases({ query: "cod_42" })).cases,
        open.cases,
      );
      assert.equal((await listReviewCases({ query: "%" })).total, 0);
      const [first, second] = open.cases;
      const decision = {
        id: first.id,
        expectedDecisionId: null,
        action: "confirmed",
        reason: "Il riscontro è confermato",
        reviewer: "revisore",
      } as const;
      await assert.rejects(decideReviewCase({ ...decision, reason: "   " }));
      assert.deepEqual(
        (
          await Promise.all([
            decideReviewCase(decision),
            decideReviewCase(decision),
          ])
        ).sort(),
        ["conflict", "saved"],
      );
      assert.equal((await listReviewCases({ status: "confirmed" })).total, 1);
      const confirmed = await getReviewCase(first.id);
      assert.ok(confirmed);
      assert.equal(confirmed.decisions[0].reason, decision.reason);
      assert.equal(confirmed.decisions[0].reviewer, decision.reviewer);
      assert.ok(confirmed.decisions[0].decidedAt instanceof Date);
      assert.ok(
        confirmed.sections.some((s) => s.fields.PREZZO === "non decimale"),
      );
      const readmit = {
        ...decision,
        action: "readmitted",
        reason: "Esaminata la documentazione dello stesso codice",
      } as const;
      assert.equal(
        await decideReviewCase({
          ...readmit,
          expectedDecisionId: confirmed.lastDecisionId,
        }),
        "saved",
      );
      assert.equal((await getReviewCase(first.id))?.otherBlockingCases, 1);
      assert.equal((await getReviewCase(first.id))?.currentState, "excluded");
      assert.deepEqual(
        (await catalogExclusions("E")).map((row) => row.reason),
        [second.reason],
      );
      assert.equal(
        await decideReviewCase({ ...readmit, id: second.id }),
        "saved",
      );
      assert.equal((await getReviewCase(second.id))?.currentState, "pending");
      const audit = {
        version: "notes-v6",
        screen: null,
        extraction: null,
      } as const;
      assert.equal(
        await saveAdmission(first.revisionId, {
          status: "excluded",
          reason: "Vincolo nelle note",
          path: "DettaglioOfferta[1]/DESCRIZIONE",
          evidence: "Adesione riservata",
          audit,
        }),
        true,
      );
      const notes = (await listReviewCases()).cases;
      assert.equal(notes.length, 1);
      assert.equal(notes[0].evidence, "Adesione riservata");
      assert.equal(
        await decideReviewCase({ ...readmit, id: notes[0].id }),
        "saved",
      );
      assert.equal(
        (await getReviewCase(notes[0].id))?.currentState,
        "admitted",
      );
      await importCatalog("2026-12-02", "E", original);
      assert.deepEqual(await catalogExclusions("E"), []);
      assert.equal((await listReviewCases({ status: "readmitted" })).total, 3);
      assert.equal(
        (await getReviewCase(notes[0].id))?.currentState,
        "admitted",
      );
      await importCatalog(
        "2026-12-03",
        "E",
        files([{ code: "COD_42", price: "0.205", conflicting: true }]),
      );
      const [changed] = (await listReviewCases()).cases;
      assert.ok(changed && changed.revisionId !== first.revisionId);
      assert.ok(open.cases.some((c) => c.reason === changed.reason));
      assert.equal((await getReviewCase(changed.id))?.currentState, "excluded");
      assert.deepEqual(
        (await getReviewCase(first.id))?.decisions.map((d) => d.action),
        ["readmitted", "confirmed"],
      );
      await assert.rejects(
        connection.query(
          "update review_decision set reason='MOTIVO SOSTITUITO'",
        ),
        /immutabili/,
      );
      await assert.rejects(
        connection.query("delete from review_decision"),
        /immutabili/,
      );
      await importCatalog(
        "2026-12-04",
        "E",
        files(
          Array.from({ length: open.pageSize + 1 }, (_, i) => ({
            code: `SERIE-${i}`,
            conflicting: true,
          })),
        ),
      );
      assert.equal((await getReviewCase(first.id))?.currentState, null);
      const page1 = await listReviewCases({ query: "serie" });
      const page2 = await listReviewCases({ query: "serie", page: 2 });
      assert.equal(page1.cases.length, page1.pageSize);
      assert.equal(page2.cases.length, 1);
      assert.ok(!page1.cases.some((c) => c.id === page2.cases[0].id));
    }),
);

test(
  "PostgreSQL: il ricontrollo strutturato recupera solo le offerte correnti e conserva la riammissione",
  { skip: !adminUrl },
  () =>
    withTestDatabase(async (connection) => {
      await migrate(drizzle(connection), { migrationsFolder: "./drizzle" });
      const current = files([
        { code: "DUAL", standalone: "NO" },
        { code: "PREZZI", secondPrice: "0.32" },
        { code: "VALIDA" },
        { code: "VALIDA" },
        { code: "VARIANTI", price: "0.20" },
        { code: "VARIANTI", price: "0.25" },
        { code: "VARIANTI", price: "0.25" },
      ]);
      const day = "2026-12-04";
      const { edition_id } = await importCatalog(day, "E", current);
      await importCatalog(
        "2026-12-03",
        "E",
        files([{ code: "VALIDA", standalone: "NO" }]),
      );

      // L'edizione storica precede i controlli che il ricontrollo deve recuperare.
      await connection.query("delete from exclusion where edition_id=$1", [
        edition_id,
      ]);
      await connection.query("delete from finding where edition_id=$1", [
        edition_id,
      ]);
      await connection.query(`insert into revision_note_check (revision_id,outcome,audit)
        select revision_id,'admitted','{"version":"notes-v4"}'::jsonb from current_offers
        where revision_id is not null`);

      assert.deepEqual(await recheckCurrentCatalog("E"), {
        fuel: "E",
        day,
        edition_id,
        findingsAdded: 4,
        exclusionsAdded: 4,
      });
      const states = () =>
        connection
          .query<{ code: string; state: string }>(
            "select code,state from current_offers order by code",
          )
          .then(({ rows }) => rows);
      assert.deepEqual(await states(), [
        { code: "DUAL", state: "excluded" },
        { code: "PREZZI", state: "excluded" },
        { code: "VALIDA", state: "admitted" },
        { code: "VARIANTI", state: "excluded" },
      ]);
      const variants = await listReviewCases({ query: "VARIANTI" });
      assert.equal(variants.total, 2);
      assert.equal(
        new Set(variants.cases.map((entry) => entry.revisionId)).size,
        2,
      );
      for (const entry of variants.cases) {
        assert.equal(
          entry.reason,
          "Versioni discordanti della stessa offerta nella stessa edizione",
        );
      }

      const [dual] = (await listReviewCases({ query: "DUAL" })).cases;
      assert.equal(
        await decideReviewCase({
          id: dual.id,
          action: "readmitted",
          expectedDecisionId: null,
          reviewer: "test",
          reason: "Esaminato il vincolo di fornitura",
        }),
        "saved",
      );
      assert.deepEqual(await recheckCurrentCatalog("E"), {
        fuel: "E",
        day,
        edition_id,
        findingsAdded: 0,
        exclusionsAdded: 0,
      });
      await importCatalog("2026-12-05", "E", current);
      assert.deepEqual(await states(), [
        { code: "DUAL", state: "admitted" },
        { code: "PREZZI", state: "excluded" },
        { code: "VALIDA", state: "admitted" },
        { code: "VARIANTI", state: "excluded" },
      ]);
      assert.equal((await listReviewCases({ status: "all" })).total, 4);
      assert.equal((await getReviewCase(dual.id))?.status, "readmitted");
    }),
);

test(
  "PostgreSQL: la migrazione apre i casi già registrati e distingue le edizioni storiche",
  { skip: !adminUrl },
  () =>
    withTestDatabase(async (connection) => {
      for (const migration of [
        "0000_catalogo-domestico",
        "0001_controlli-note",
      ]) {
        await connection.query(
          await readFile(`drizzle/${migration}.sql`, "utf8"),
        );
      }
      await connection.query(`
      insert into source_blob values ('xml',1,'x');
      insert into edition (fuel,day,xml_sha,csv_sha,xml_url,csv_url,total_records,domestic_records)
        select 'E',day,'xml','xml','url-xml','url-csv',1,1
        from unnest(array['2026-12-01','2026-12-02','2026-11-30']::date[]) as day;
      insert into offer(fuel,vat,code) values ('E','01234567890','LEGACY');
      insert into revision(offer_id,fingerprint,name,price_type) select 1,id::text,'Legacy','01' from generate_series(1,3) as id;
      insert into presence(edition_id,offer_id,revision_id) select id,1,id from edition;
      insert into finding(edition_id,offer_id,revision_id,reason_hash,reason)
        select edition_id,offer_id,revision_id,'same','Motivo originale' from presence;
      insert into exclusion (edition_id,offer_id,revision_id,reason_hash) values (1,1,1,'same');
    `);
      await connection.query(
        await readFile("drizzle/0002_revisione-esclusioni.sql", "utf8"),
      );
      const cases = await listReviewCases();
      assert.equal(cases.total, 2);
      assert.deepEqual(
        cases.cases.map((c) => c.observedDay),
        ["2026-12-02", "2026-12-01"],
      );
      assert.ok(
        cases.cases.every(
          (c) => c.lastDecisionId === null && c.reason === "Motivo originale",
        ),
      );
      assert.equal(
        (await getReviewCase(cases.cases[0].id))?.currentState,
        "excluded",
      );
    }),
);
