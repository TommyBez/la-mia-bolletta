import { z } from "zod";

const clauseSchema = z.object({
  kind: z.enum([
    "purchase_for_supply",
    "discount_condition",
    "charge",
    "economic_term",
    "eligibility",
    "optional",
  ]),
  sourceId: z
    .number()
    .int()
    .describe("ID del campo notes contenente la citazione"),
  quote: z
    .string()
    .describe("Passaggio continuo e letterale copiato dal campo notes"),
  targetId: z
    .number()
    .int()
    .describe(
      "ID della sezione XML a cui si applica; per lo sconto il nodo Sconto[n]",
    ),
  object: z
    .string()
    .describe("Nome del prodotto, sconto, addebito o requisito"),
  discountRequirement: z
    .object({
      kind: z.enum([
        "direct_debit",
        "electronic_billing",
        "other_customer_requirement",
      ]),
      evidence: z
        .string()
        .describe(
          "Parole testuali che identificano l'azione o lo status del cliente necessario per il beneficio, es. pagamento automatico SDD. Non importo, calendario o scaglione dello sconto.",
        ),
    })
    .nullable()
    .describe(
      "Null se manca un requisito concreto del cliente, anche se il beneficio matura in mesi precisi o viene ripartito in fattura.",
    ),
  purchaseProof: z
    .object({
      product: z
        .string()
        .describe(
          "Nome testuale del distinto bene/servizio, copiato dal passaggio",
        ),
      requirement: z
        .string()
        .describe(
          "Passaggio letterale che include il bene e rende il suo acquisto o possesso condizione per aderire",
        ),
    })
    .nullable()
    .describe(
      "Obbligatorio per purchase_for_supply; null per tutti gli altri tipi",
    ),
  comparison: z.enum(["consistent", "conflict", "material_doubt"]),
  explanation: z
    .string()
    .describe(
      "Spiegazione concisa in italiano del confronto con i campi XML del medesimo oggetto",
    ),
});
const extractedClauseSchema = z.union([
  clauseSchema,
  clauseSchema.extend({
    kind: z.literal("initial_economic_duration"),
    months: z
      .union([z.number().int().positive(), z.literal(-1)])
      .describe(
        "Durata iniziale complessiva delle condizioni economiche, in mesi; -1 se esplicitamente indeterminata.",
      ),
  }),
]);
export const extractionSchema = z.object({
  clauses: z.array(extractedClauseSchema),
});
type WithXmlPaths<T> = T extends { sourceId: number; targetId: number }
  ? Omit<T, "sourceId" | "targetId"> & { source: string; target: string }
  : never;
export type ExtractedClause = WithXmlPaths<
  z.infer<typeof extractedClauseSchema>
>;

export const purchaseReviewSchema = z.object({
  reviews: z.array(
    clauseSchema.omit({ sourceId: true }).extend({
      candidateId: z.number().int(),
    }),
  ),
});

export type ReviewedPurchase = Omit<
  z.infer<typeof purchaseReviewSchema>["reviews"][number],
  "targetId"
> & { target: string };
