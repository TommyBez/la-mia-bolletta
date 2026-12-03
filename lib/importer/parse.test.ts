import assert from "node:assert/strict";
import { test } from "node:test";
import { parseOffers, parseParameters } from "./parse";
import { loadSources } from "./sources";

const ns = "http://www.acquirenteunico.it/schemas/SII_AU/OffertaRetail/01";
const offer = (extras = "", code = "001") => `<offerta>
  <IdentificativiOfferta><PIVA_UTENTE>01234567890</PIVA_UTENTE><COD_OFFERTA>${code}</COD_OFFERTA></IdentificativiOfferta>
  <DettaglioOfferta><TIPO_MERCATO>02</TIPO_MERCATO><TIPO_CLIENTE>01</TIPO_CLIENTE><TIPO_OFFERTA>01</TIPO_OFFERTA>
  <OFFERTA_SINGOLA>SI</OFFERTA_SINGOLA><TIPOLOGIA_ATT_CONTR>01</TIPOLOGIA_ATT_CONTR><NOME_OFFERTA>Luce &amp; Gas &#38; Casa</NOME_OFFERTA></DettaglioOfferta>
  <ValiditaOfferta><DATA_INIZIO>01/12/2026_00:00:00</DATA_INIZIO><DATA_FINE>31/12/2026_23:59:59</DATA_FINE></ValiditaOfferta>
  <ComponenteImpresa><NOME>Tariffa</NOME><IntervalloPrezzi><UNITA_MISURA>04</UNITA_MISURA><PREZZO>0.00010000000000000000001</PREZZO></IntervalloPrezzi></ComponenteImpresa>
  ${extras}
</offerta>`;
const wrap = (body: string) =>
  Buffer.from(
    `<ListaOfferteMercatoLibero xmlns="${ns}">${body}</ListaOfferteMercatoLibero>`,
  );
const discount = (
  name: string,
  condition: string,
  amount: string,
) => `<Sconto><NOME>${name}</NOME>
  <Condizione><CONDIZIONE_APPLICAZIONE>${condition}</CONDIZIONE_APPLICAZIONE></Condizione>
  <PrezziSconto><UNITA_MISURA>01</UNITA_MISURA><PREZZO>${amount}</PREZZO><TIPOLOGIA>01</TIPOLOGIA></PrezziSconto>
</Sconto>`;

test("sconti, valori testuali e campi estesi conservano la posizione nella revisione", () => {
  const ext =
    '<v:extra xmlns:v="urn:venditore" v:lang="it">prima<nota><![CDATA[senza <IVA>]]></nota>dopo</v:extra>';
  const {
    offers: [record],
    total,
  } = parseOffers(
    wrap(
      offer(
        discount("Base", "00", "50.00") + discount("Mail", "01", "6.00") + ext,
      ),
    ),
    "G",
  );
  assert.equal(total, 1);
  assert.deepEqual(record.reasons, []);
  assert.equal(record.vat, "01234567890");
  assert.equal(record.code, "001");
  assert.equal(record.name, "Luce & Gas & Casa");
  const field = (key: string, name: string) =>
    record.sections.find((s) => s.key === key)?.fields[name];
  assert.equal(
    field("ComponenteImpresa[1]/IntervalloPrezzi[1]", "PREZZO"),
    "0.00010000000000000000001",
  );
  const parents = record.sections.filter((s) => s.path === "Sconto");
  assert.deepEqual(
    parents.map((parent) => {
      const child = (path: string) =>
        record.sections.find(
          (s) => s.path === path && s.parentKey === parent.key,
        );
      return [
        parent.fields.NOME,
        child("Sconto/Condizione")?.fields.CONDIZIONE_APPLICAZIONE,
        child("Sconto/PrezziSconto")?.fields.PREZZO,
      ];
    }),
    [
      ["Base", "00", "50.00"],
      ["Mail", "01", "6.00"],
    ],
  );
  assert.equal(field("{urn:venditore}extra[1]", "#text"), "prima");
  assert.deepEqual(field("{urn:venditore}extra[1]", "@attributes"), {
    "{urn:venditore}lang": "it",
  });
  assert.equal(
    field("{urn:venditore}extra[1]/nota[1]", "#text"),
    "senza <IVA>",
  );
  assert.equal(field("{urn:venditore}extra[1]/nota[1]", "#tail"), "dopo");
});

test("l'errore sul prezzo o sulla data isola solo la singola offerta", () => {
  const draft = offer(
    "<RiferimentiPrezzoEnergia><IDX_PREZZO_ENERGIA>14</IDX_PREZZO_ENERGIA></RiferimentiPrezzoEnergia>",
  )
    .replace("0.00010000000000000000001", "NaN")
    .replace("31/12/2026", "31/02/2026");
  const { offers } = parseOffers(wrap(draft + offer("", "002")), "G");
  assert(
    offers[0].reasons.some((r) => r.includes("PREZZO") && r.includes("NaN")),
  );
  assert(offers[0].reasons.some((r) => r.includes("DATA_FINE")));
  assert(offers[0].reasons.some((r) => r.includes("IDX_PREZZO")));
  assert.deepEqual(offers[1].reasons, []);
});

test("il prezzo ordinario, la fascia e il periodo delimitano gli scaglioni da confrontare", () => {
  const tier = (low: number, high: number, value: string) =>
    `<IntervalloPrezzi><CONSUMO_DA>${low}</CONSUMO_DA><CONSUMO_A>${high}</CONSUMO_A><PREZZO>${value}</PREZZO><UNITA_MISURA>04</UNITA_MISURA></IntervalloPrezzi>`;
  const inspect = (tiers: string) =>
    parseOffers(
      wrap(
        offer().replace("</ComponenteImpresa>", `${tiers}</ComponenteImpresa>`),
      ),
      "G",
    ).offers[0].reasons;
  const second = tier(501, 1000, "0.00010000000000000000002");
  assert.deepEqual(
    inspect(tier(0, 500, "0.00010000000000000000001") + second),
    [],
  );
  assert(
    inspect(tier(0, 1000, "0.00010000000000000000001") + second).some(
      (reason) => reason.includes("scaglioni"),
    ),
  );
  assert.deepEqual(
    inspect(
      tier(0, 1000, "0.00010000000000000000001") +
        second.replace(
          "</IntervalloPrezzi>",
          "<PeriodoValidita><DURATA>2</DURATA></PeriodoValidita></IntervalloPrezzi>",
        ),
    ),
    [],
  );
});

test("XML incompleto, perimetro errato o identità ambigua impediscono l'avanzamento del catalogo", () => {
  const xml = wrap(offer());
  assert.throws(() => parseOffers(xml.subarray(0, -5), "G"));
  assert.throws(() => parseOffers(xml, "E"));
  assert.throws(() =>
    parseOffers(
      wrap(
        offer().replace(
          "</COD_OFFERTA>",
          "</COD_OFFERTA><COD_OFFERTA>ALTRO</COD_OFFERTA>",
        ),
      ),
      "G",
    ),
  );
  assert.throws(() =>
    parseOffers(Buffer.from(`<!DOCTYPE root>${xml.toString()}`), "G"),
  );
  const changed = offer().replace("0.00010000000000000000001", "0.2");
  const check = (raw: string) =>
    parseOffers(wrap(raw), "G").offers[0].fingerprint;
  assert.equal(check(offer()), check(offer().replaceAll(">\n", ">\n    ")));
  assert.notEqual(check(offer()), check(changed));
});

test("CSV con decimali esatti e descrizioni CSV tra virgolette", () => {
  const header = "nome_parametro,valore,descrizione\r\n";
  const parsed = parseParameters(
    Buffer.from(`\uFEFF${header}cpr,0.010000,"Testo, con virgola"\r\n`),
    "G",
  );
  assert.deepEqual(parsed, [
    { name: "cpr", value: "0.010000", description: "Testo, con virgola" },
  ]);
  for (const rows of [
    "cpr,NaN,test",
    "cpr,0,x\ncpr,1,y",
    "arim_dr,1,x",
    'x,2,"testo',
  ]) {
    assert.throws(() => parseParameters(Buffer.from(header + rows), "G"));
  }
});

test("la sorgente rifiuta date impossibili prima del download", async () => {
  await assert.rejects(loadSources("2026-02-31", "E"));
});
