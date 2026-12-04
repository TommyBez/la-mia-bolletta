import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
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
import { runCatalogImport } from "../lib/importer/run-import";

const adminUrl = process.env.CATALOG_TEST_ADMIN_URL;
type TestOffer = { code: string; price?: string; conflicting?: boolean };

function files(offers: TestOffer[]) {
  const rows = offers
    .map(
      ({ code, price, conflicting }) => `<offerta>
    <IdentificativiOfferta><PIVA_UTENTE>01234567890</PIVA_UTENTE><COD_OFFERTA>${code}</COD_OFFERTA></IdentificativiOfferta>
    <DettaglioOfferta><NOME_OFFERTA>${code}</NOME_OFFERTA><TIPO_CLIENTE>01</TIPO_CLIENTE><TIPO_MERCATO>01</TIPO_MERCATO>
    <OFFERTA_SINGOLA>SI</OFFERTA_SINGOLA><TIPO_OFFERTA>01</TIPO_OFFERTA><TIPOLOGIA_ATT_CONTR>01</TIPOLOGIA_ATT_CONTR></DettaglioOfferta>
    <ValiditaOfferta><DATA_INIZIO>01/12/2026_00:00:00</DATA_INIZIO><DATA_FINE>31/12/2026_23:59:59</DATA_FINE></ValiditaOfferta>
    ${conflicting ? "<RiferimentiPrezzoEnergia><IDX_PREZZO_ENERGIA>12</IDX_PREZZO_ENERGIA></RiferimentiPrezzoEnergia>" : ""}
    <ComponenteImpresa><IntervalloPrezzi><PREZZO>${price ?? "0.210000"}</PREZZO><UNITA_MISURA>03</UNITA_MISURA></IntervalloPrezzi></ComponenteImpresa>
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

test(
  "PostgreSQL: atomicità, concorrenza, storico ed esclusioni persistenti",
  { skip: !adminUrl },
  async () => {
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
          version: "notes-v3",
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
        const pending = await connection.query(
          "select code,revision_id from current_offers where state='pending' order by revision_id",
        );
        assert.deepEqual(
          await pendingRevisionIds("E", 10, 0),
          pending.rows.map((r) => r.revision_id),
        );
        const b = pending.rows.find((r) => r.code === "B").revision_id;
        const c = pending.rows.find((r) => r.code === "C").revision_id;
        assert.deepEqual(
          await pendingRevisionIds("E", 1, pending.rows[0].revision_id),
          [pending.rows[1].revision_id],
        );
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
          ["A", "D"],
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
  },
);
