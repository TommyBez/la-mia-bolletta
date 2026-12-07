import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeNotes } from "../lib/admission/analyze";
import type { ExtractedClause } from "../lib/admission/clause-schema";
import {
  offerEvidence,
  reviewPurchaseClauses,
  verifyClauses,
} from "../lib/admission/clauses";
import type { Section } from "../lib/importer/sections";

function section(key: string, fields: Section["fields"]): Section {
  const segments = key.split("/");
  return {
    key,
    fields,
    path: key.replace(/\[\d+\]/g, ""),
    parentKey: segments.length > 1 ? segments.slice(0, -1).join("/") : null,
    position: Number(segments.at(-1)?.match(/\[(\d+)\]$/)?.[1]),
  };
}

test("un nome di prodotto strutturato, da solo, non richiede chiamate ai modelli", async () => {
  const result = await analyzeNotes([
    section("ProdottiServiziAggiuntivi[1]", {
      NOME: "Polizza Casa",
      MACROAREA: "06",
    }),
  ]);
  assert.equal(result.status, "admitted");
  assert.equal(result.audit.extraction, null);
  assert.equal(result.audit.screen, null);
});

test("l’obbligo di acquisto nelle note esclude l’offerta con una citazione verificabile", () => {
  const quote =
    "sottoscrivono contestualmente al contratto commodity anche un contratto per l'acquisto di pannelli fotovoltaici";
  const revision = [
    section("DettaglioOfferta[1]", {
      DESCRIZIONE: `Trend Casa Plus è l’offerta luce riservata ai clienti che ${quote} con Plenitude Energy Services.`,
    }),
  ];
  const clause: ExtractedClause = {
    discountRequirement: null,
    purchaseProof: { product: "pannelli fotovoltaici", requirement: quote },
    kind: "purchase_for_supply",
    source: "DettaglioOfferta[1]/DESCRIZIONE",
    quote,
    target: "DettaglioOfferta[1]",
    object: "pannelli fotovoltaici",
    comparison: "consistent",
    explanation: "Sottoscrizione contestuale.",
  };
  const evidence = offerEvidence(revision);
  assert.equal(verifyClauses(evidence, [clause]).exclusion?.evidence, quote);
  assert.throws(
    () =>
      verifyClauses(evidence, [
        { ...clause, quote: "Installazione obbligatoria di pannelli solari." },
      ]),
    /citazione/i,
  );
});

test("la condizione riguarda il singolo sconto anche se un altro sconto ha codice 00", () => {
  const quote =
    "Per chi riceve la fattura elettronica e paga con addebito automatico.";
  const revision = [
    section("Sconto[1]", { NOME: "Benvenuto" }),
    section("Sconto[1]/Condizione[1]", { CONDIZIONE_APPLICAZIONE: "00" }),
    section("Sconto[2]", { NOME: "Digitale", DESCRIZIONE: quote }),
    section("Sconto[2]/Condizione[1]", { CONDIZIONE_APPLICAZIONE: "03" }),
  ];
  const clause: ExtractedClause = {
    discountRequirement: {
      kind: "direct_debit",
      evidence: "paga con addebito automatico",
    },
    purchaseProof: null,
    kind: "discount_condition",
    source: "Sconto[2]/DESCRIZIONE",
    quote,
    target: "Sconto[2]",
    object: "Digitale",
    comparison: "consistent",
    explanation: "I requisiti corrispondono al codice 03.",
  };
  const evidence = offerEvidence(revision);
  assert.equal(verifyClauses(evidence, [clause]).exclusion, undefined);
  assert.throws(
    () =>
      verifyClauses(evidence, [
        {
          ...clause,
          discountRequirement: {
            kind: "direct_debit",
            evidence: "pagamento con SDD",
          },
        },
      ]),
    /Requisito dello sconto privo di riscontro/,
  );
  assert.throws(
    () => verifyClauses(evidence, [{ ...clause, target: "Sconto[1]" }]),
    /altro sconto/,
  );
  revision[3].fields.CONDIZIONE_APPLICAZIONE = "00";
  assert.match(
    verifyClauses(evidence, [clause]).exclusion?.reason ?? "",
    /incondizionato/,
  );
});

test("il requisito di provenienza Illumia non prova l'acquisto di un secondo prodotto", async () => {
  const quote = "Offerta riservata ai clienti provenienti da altro fornitore";
  const revision = [
    section("DettaglioOfferta[1]", { NOME_OFFERTA: "Energia Lunga Gas" }),
    section("CondizioniContrattuali[1]", { DESCRIZIONE: quote }),
    section("ProdottiServiziAggiuntivi[1]", {
      NOME: "MANUTENZIONE CALDAIA",
      DETTAGLIO:
        "Con il presente Servizio opzionale Illumia ti offre la Manutenzione della Caldaia",
    }),
  ];
  const bad: ExtractedClause = {
    kind: "purchase_for_supply",
    quote,
    object: "Energia Lunga Gas",
    source: "CondizioniContrattuali[1]/DESCRIZIONE",
    target: "DettaglioOfferta[1]",
    comparison: "consistent",
    explanation:
      "La nota indica un requisito di provenienza da altro fornitore per aderire all'offerta; il blocco strutturato riporta la stessa limitazione con LIMITANTE=02.",
    discountRequirement: null,
    purchaseProof: null,
  };
  const evidence = offerEvidence(revision);
  for (const purchaseProof of [
    null,
    { product: "Energia Lunga Gas", requirement: quote },
    { product: "Manutenzione della Caldaia", requirement: quote },
  ]) {
    assert.throws(
      () => verifyClauses(evidence, [{ ...bad, purchaseProof }]),
      /prova dell'obbligo/,
    );
  }
  const review = await reviewPurchaseClauses(
    evidence.notes,
    [bad],
    async ([candidate]) => {
      assert.equal(candidate.source, bad.source);
      assert.equal(candidate.quote, quote);
      return [
        {
          ...bad,
          candidateId: candidate.id,
          kind: "eligibility",
          purchaseProof: null,
        },
      ];
    },
  );
  assert.equal(verifyClauses(evidence, review.clauses).exclusion, undefined);
  const unproved = await reviewPurchaseClauses(
    evidence.notes,
    [bad],
    async ([candidate]) => [
      { ...bad, candidateId: candidate.id, purchaseProof: null },
    ],
  );
  assert.throws(
    () => verifyClauses(evidence, unproved.clauses),
    /prova dell'obbligo/,
  );
});

test("l’esclusione provata mantiene il passaggio originale e scarta le citazioni non verificabili", () => {
  const quote = "Per aderire è richiesto l’acquisto  della polizza casa.";
  const revision = [section("DettaglioOfferta[1]", { DESCRIZIONE: quote })];
  const extracted = "Per aderire è richiesto l'acquisto della polizza casa.";
  const proved: ExtractedClause = {
    kind: "purchase_for_supply",
    quote: extracted,
    object: "polizza casa",
    target: "DettaglioOfferta[1]",
    source: "DettaglioOfferta[1]/DESCRIZIONE",
    comparison: "consistent",
    explanation: "È richiesta una polizza.",
    discountRequirement: null,
    purchaseProof: { product: "polizza casa", requirement: extracted },
  };
  const invalid = {
    ...proved,
    quote: "Un secondo servizio disattivabile in ogni momento.",
  };
  const { exclusion, verified } = verifyClauses(offerEvidence(revision), [
    invalid,
    proved,
  ]);
  assert.equal(verified.length, 1);
  assert.equal(verified[0].quote, quote);
  assert.equal(verified[0].purchaseProof?.requirement, quote);
  assert.equal(exclusion?.evidence, quote);
});

test("riclassifica un servizio facoltativo e uno addebitato per default con una verifica per offerta", async () => {
  const optional =
    "Il cliente può scegliere separatamente il servizio di manutenzione.";
  const charged =
    "Il servizio di assistenza costa 6 euro al mese dalla sottoscrizione fino alla disdetta.";
  const revision = [
    section("DettaglioOfferta[1]", { DESCRIZIONE: `${optional} ${charged}` }),
  ];
  const clauses: ExtractedClause[] = [
    [optional, "manutenzione"],
    [charged, "assistenza"],
  ].map(([quote, product]) => ({
    kind: "purchase_for_supply",
    object: product,
    source: "DettaglioOfferta[1]/DESCRIZIONE",
    target: "DettaglioOfferta[1]",
    quote,
    discountRequirement: null,
    purchaseProof: { product, requirement: quote },
    comparison: "consistent",
    explanation: "L’estrattore identifica un acquisto obbligatorio.",
  }));
  const evidence = offerEvidence(revision);
  const review = await reviewPurchaseClauses(
    evidence.notes,
    clauses,
    async (candidates) => {
      assert.deepEqual(
        candidates.map((c) => c.quote),
        [optional, charged],
      );
      return [
        {
          ...clauses[1],
          candidateId: 1,
          kind: "charge",
          purchaseProof: null,
          comparison: "conflict",
          explanation:
            "Il servizio è addebitato per default e il suo costo manca dall'XML.",
        },
        {
          ...clauses[0],
          candidateId: 0,
          kind: "optional",
          purchaseProof: null,
          comparison: "consistent",
          explanation: "Il cliente sceglie separatamente.",
        },
      ];
    },
  );
  const result = verifyClauses(evidence, review.clauses);
  assert.deepEqual(
    result.verified.map((c) => c.kind),
    ["optional", "charge"],
  );
  assert.equal(result.exclusion?.evidence, charged);
  await assert.rejects(
    () => reviewPurchaseClauses(evidence.notes, clauses, async () => []),
    /incompleta/,
  );
});

test("Logicard e Stai Sereno sono prodotti obbligatori anche con la prova nel nodo del prodotto", async () => {
  const productKey = "ProdottiServiziAggiuntivi[1]";
  for (const [product, kind, quote] of [
    [
      "Logicard Casa",
      "purchase_for_supply",
      "Sottoscrivendo la proposta di contratto con Nexicom Spa nel mercato libero, Lei aderisce alla promozione Nexicom Logicard Casa: con soli 168,00 €/anno oltre IVA per ciascuna utenza attivata, pagabili in bolletta a 14,00 €/mese oltre IVA, acquisterà la Logicard Casa",
    ],
    [
      "Stai Sereno LUCE",
      "charge",
      "L'offerta include un servizio di assistenza ai locali (non opzionale) della durata di 12 mesi, denominato Stai Sereno LUCE, del valore di EUR 29,88/anno, addebitato in bolletta in 12 rate mensili di EUR 2,49 cadauna.",
    ],
  ] as const) {
    const revision = [
      section("DettaglioOfferta[1]", {}),
      section(productKey, { NOME: product, DETTAGLIO: quote }),
      section("ProdottiServiziAggiuntivi[2]", { NOME: "Altro servizio" }),
    ];
    const clause: ExtractedClause = {
      kind,
      object: product,
      quote,
      source: `${productKey}/DETTAGLIO`,
      target: productKey,
      discountRequirement: null,
      purchaseProof: null,
      comparison: "consistent",
      explanation: "L'importo è dichiarato nel dettaglio del prodotto.",
    };
    const evidence = offerEvidence(revision);
    const review = await reviewPurchaseClauses(
      evidence.notes,
      [clause],
      async ([candidate]) => [
        {
          ...clause,
          candidateId: candidate.id,
          kind: "purchase_for_supply",
          purchaseProof: { product, requirement: candidate.quote },
        },
      ],
    );
    assert.equal(
      verifyClauses(evidence, review.clauses).exclusion?.evidence,
      quote,
    );
    assert.throws(
      () =>
        verifyClauses(evidence, [
          { ...review.clauses[0], target: "ProdottiServiziAggiuntivi[2]" },
        ]),
      /vincolo di acquisto/,
    );
  }
});

test("il segnale prodotto di Jev estende la rilettura ai requisiti di accesso Coop e Iren", async () => {
  const coop =
    "L'offerta  è dedicata al Cliente finale domestico titolare di un Punto di Prelievo in bassa tensione per Uso Domestico anche Socio Coop Alleanza 3.0 e titolare del libretto nominativo di prestito sociale che scelga come modalità di pagamento la Cessione del credito a Coop Alleanza 3.0 e contestualmente anche la periodicità di fatturazione mensile.";
  const iren =
    "La presente offerta richiede l’obbligatorietà del pagamento tramite domiciliazione bancaria e l’adesione al servizio Bolletta Facile. Iren Mercato provvederà ad inviare una e-mail all’indirizzo di posta elettronica indicato ogni qualvolta verrà emessa una fattura a carico del Cliente.";
  const revision = [
    section("DettaglioOfferta[1]", { DESCRIZIONE: coop, GARANZIE: iren }),
  ];
  const evidence = offerEvidence(revision);
  const irenQuote = iren.slice(0, iren.indexOf(".") + 1);
  const base: ExtractedClause = {
    kind: "eligibility",
    source: "DettaglioOfferta[1]/DESCRIZIONE",
    target: "DettaglioOfferta[1]",
    quote: "anche Socio Coop Alleanza 3.0",
    object: "Requisiti di accesso",
    discountRequirement: null,
    purchaseProof: null,
    comparison: "consistent",
    explanation: "È richiesto lo status di socio.",
  };
  const clauses = [
    base,
    { ...base, source: "DettaglioOfferta[1]/GARANZIE", quote: irenQuote },
  ];
  const skipped = await reviewPurchaseClauses(
    evidence.notes,
    clauses,
    async () =>
      assert.fail(
        "Un requisito di accesso ordinario non richiede un altro modello.",
      ),
  );
  assert.deepEqual(skipped.decisions, []);
  const reviewed = await reviewPurchaseClauses(
    evidence.notes,
    clauses,
    async ([a, b]) => {
      assert.equal(a.fieldText, coop);
      assert.equal(b.fieldText, iren);
      return [
        {
          ...base,
          candidateId: a.id,
          kind: "purchase_for_supply",
          quote: coop,
          purchaseProof: {
            product: "libretto nominativo di prestito sociale",
            requirement: coop,
          },
        },
        {
          ...base,
          candidateId: b.id,
          kind: "eligibility",
          quote: iren,
          explanation:
            "Il servizio consente di ricevere le fatture della stessa fornitura.",
        },
      ];
    },
    true,
  );
  assert.equal(
    verifyClauses(evidence, [reviewed.clauses[0]]).exclusion?.evidence,
    coop,
  );
  assert.equal(
    verifyClauses(evidence, [reviewed.clauses[1]]).exclusion,
    undefined,
  );
  await assert.rejects(
    () =>
      reviewPurchaseClauses(
        evidence.notes,
        [base],
        async ([c]) => [{ ...base, candidateId: c.id, quote: iren }],
        true,
      ),
    /stesso campo/,
  );
});

test("il vincolo dual citato nelle condizioni contrattuali conserva il testo originale se la conferma lo accorcia", async () => {
  const quote =
    "L'offerta indicata è attivabile esclusivamente in modalità dual, ovvero con la sottoscrizione congiunta delle forniture di energia elettrica e gas naturale. In assenza dell’attivazione di entrambe le forniture, l’offerta non potrà essere applicata.";
  const target = "CondizioniContrattuali[1]";
  const revision = [section(target, { DESCRIZIONE: quote })];
  const evidence = offerEvidence(revision);
  const proof = quote.slice(0, quote.indexOf(".") + 1);
  const clause: ExtractedClause = {
    kind: "purchase_for_supply",
    source: `${target}/DESCRIZIONE`,
    target,
    quote,
    object: "energia elettrica",
    discountRequirement: null,
    purchaseProof: { product: "energia elettrica", requirement: proof },
    comparison: "consistent",
    explanation: "Sottoscrizione congiunta.",
  };
  const reviewed = await reviewPurchaseClauses(
    evidence.notes,
    [clause],
    async ([c]) => [{ ...clause, candidateId: c.id, quote: proof }],
  );
  assert.equal(
    verifyClauses(evidence, reviewed.clauses).exclusion?.evidence,
    quote,
  );
});

test("la conferma conserva il testo del venditore e registra soltanto il candidato riesaminato", async () => {
  const quote =
    "La tariffa va di pari passo con il noleggio della batteria: senza l'una non si può avere l'altra.";
  const revision = [section("DettaglioOfferta[1]", { DESCRIZIONE: quote })];
  const evidence = offerEvidence(revision);
  const clause: ExtractedClause = {
    kind: "purchase_for_supply",
    object: "batteria",
    source: "DettaglioOfferta[1]/DESCRIZIONE",
    target: "DettaglioOfferta[1]",
    quote,
    discountRequirement: null,
    purchaseProof: { product: "batteria", requirement: quote },
    comparison: "consistent",
    explanation: "La tariffa è accessibile insieme al noleggio.",
  };
  const reviewed = await reviewPurchaseClauses(
    evidence.notes,
    [{ ...clause, kind: "optional", purchaseProof: null }, clause],
    async ([candidate]) => [{ ...clause, candidateId: candidate.id }],
  );
  assert.deepEqual(reviewed.decisions, [
    {
      source: clause.source,
      quote,
      kind: "purchase_for_supply",
      comparison: "consistent",
    },
  ]);
  assert.equal(
    verifyClauses(evidence, reviewed.clauses).exclusion?.evidence,
    quote,
  );
});

test("viviplan: lo sconto automatico per sei mesi è compatibile con 00; la domiciliazione è incompatibile con 01", () => {
  const calendar =
    "Sconto percentuale su corrispettivo annuo, 10% per i primi 6 mesi, riconsciuto in ciascuna bolletta.";
  const direct =
    "Sconto per domiciliazione diretta con pagamento automatico SDD, valido su ciascuna fornitura per tutta la durata del servizio.";
  const revision = [
    section("Sconto[1]", { DESCRIZIONE: calendar }),
    section("Sconto[1]/Condizione[1]", { CONDIZIONE_APPLICAZIONE: "00" }),
    section("Sconto[4]", { DESCRIZIONE: direct }),
    section("Sconto[4]/Condizione[1]", { CONDIZIONE_APPLICAZIONE: "01" }),
  ];
  const temporal: ExtractedClause = {
    kind: "discount_condition",
    source: "Sconto[1]/DESCRIZIONE",
    quote: calendar,
    target: "Sconto[1]",
    object: "Sconto 10% su corr. annuo",
    comparison: "consistent",
    explanation: "Sconto valido nei primi sei mesi.",
    purchaseProof: null,
    discountRequirement: null,
  };
  const debit: ExtractedClause = {
    ...temporal,
    source: "Sconto[4]/DESCRIZIONE",
    quote: direct,
    target: "Sconto[4]",
    object: "Sconto SDD",
    discountRequirement: {
      kind: "direct_debit",
      evidence: "domiciliazione diretta con pagamento automatico SDD",
    },
  };
  const evidence = offerEvidence(revision);
  assert.equal(verifyClauses(evidence, [temporal]).exclusion, undefined);
  const { exclusion } = verifyClauses(evidence, [temporal, debit]);
  assert.equal(exclusion?.path, "Sconto[4]/DESCRIZIONE");
  assert.match(exclusion?.reason ?? "", /domiciliazione.*codice 01/);
});
