import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client";
import { exclusions, reviewDecisions, sections } from "../db/schema";
import type { Fuel } from "../importer/fuel";

type ReviewAction = typeof reviewDecisions.$inferInsert.action;
export type ReviewStatus = "open" | ReviewAction;
export type ReviewCase = {
  id: number;
  offerId: number;
  revisionId: number;
  fuel: Fuel;
  vat: string;
  code: string;
  name: string;
  observedDay: string;
  reason: string;
  evidence: string | null;
  path: string | null;
  status: ReviewStatus;
  lastDecisionId: number | null;
};

const caseFields = sql`x.id, x.offer_id as "offerId", x.revision_id as "revisionId",
  o.fuel, o.vat, o.code, r.name, e.day::text as "observedDay", f.reason, f.evidence, f.path,
  x.status, x.last_decision_id as "lastDecisionId"`;
const caseTables = sql`from review_cases x join offer o on o.id=x.offer_id
  join revision r on r.id=x.revision_id join edition e on e.id=x.edition_id
  join finding f on (f.edition_id,f.offer_id,f.revision_id,f.reason_hash)=
    (x.edition_id,x.offer_id,x.revision_id,x.reason_hash)`;

const snapshot = {
  isolationLevel: "repeatable read",
  accessMode: "read only",
} as const;
const pageSize = 25;
const caseId = z.int32().positive();

export async function listReviewCases({
  status = "open",
  query = "",
  page = 1,
}: {
  status?: ReviewStatus | "all";
  query?: string;
  page?: number;
} = {}) {
  const search = query.trim();
  const where = sql`where ${status === "all" ? sql`true` : sql`x.status=${status}`}
    ${search ? sql`and (strpos(lower(o.code),lower(${search}))>0 or strpos(lower(r.name),lower(${search}))>0)` : sql``}`;
  return getDb().transaction(async (tx) => {
    const count = await tx.execute<{ total: number }>(
      sql`select count(*)::int as total ${caseTables} ${where}`,
    );
    const { total } = count.rows[0];
    const requestedPage = Number.isSafeInteger(page) ? page : 1;
    const currentPage = Math.max(
      1,
      Math.min(requestedPage, Math.ceil(total / pageSize)),
    );
    const list =
      await tx.execute<ReviewCase>(sql`select ${caseFields} ${caseTables} ${where}
      order by e.day desc, x.id desc limit ${pageSize} offset ${(currentPage - 1) * pageSize}`);
    return { cases: list.rows, total, page: currentPage, pageSize };
  }, snapshot);
}

export async function getReviewCase(id: number) {
  if (!caseId.safeParse(id).success) return null;
  return getDb().transaction(async (tx) => {
    const result = await tx.execute<
      ReviewCase & {
        xmlUrl: string;
        currentState: "admitted" | "pending" | "excluded" | null;
        otherBlockingCases: number;
      }
    >(sql`select ${caseFields}, e.xml_url as "xmlUrl", c.state as "currentState",
      (select count(*)::int from review_cases other where other.offer_id=x.offer_id and other.id<>x.id
        and other.status<>'readmitted') as "otherBlockingCases"
      ${caseTables} left join current_offers c on c.offer_id=x.offer_id where x.id=${id}`);
    const entry = result.rows[0];
    if (!entry) return null;
    const decisions = await tx
      .select({
        id: reviewDecisions.id,
        action: reviewDecisions.action,
        reason: reviewDecisions.reason,
        reviewer: reviewDecisions.reviewer,
        decidedAt: reviewDecisions.decidedAt,
      })
      .from(reviewDecisions)
      .where(eq(reviewDecisions.exclusionId, id))
      .orderBy(desc(reviewDecisions.id));
    const source = await tx
      .select({ key: sections.key, fields: sections.fields })
      .from(sections)
      .where(eq(sections.revisionId, entry.revisionId))
      .orderBy(sections.key);
    return { ...entry, decisions, sections: source };
  }, snapshot);
}

export type ReviewCaseDetail = NonNullable<
  Awaited<ReturnType<typeof getReviewCase>>
>;
const decisionSchema = z.object({
  id: caseId,
  expectedDecisionId: z.int32().positive().nullable(),
  action: z.enum(["confirmed", "readmitted"]),
  reason: z.string().trim().min(1),
  reviewer: z.string().trim().min(1),
});

export async function decideReviewCase(
  input: z.input<typeof decisionSchema>,
): Promise<"saved" | "conflict" | "not_found"> {
  const { id, expectedDecisionId, action, reason, reviewer } =
    decisionSchema.parse(input);
  return getDb().transaction(async (tx) => {
    // Serialize decisions on the same exclusion before checking the version the reviewer saw.
    const [entry] = await tx
      .select({ id: exclusions.id })
      .from(exclusions)
      .where(eq(exclusions.id, id))
      .for("update");
    if (!entry) return "not_found";
    const [last] = await tx
      .select({ id: reviewDecisions.id, action: reviewDecisions.action })
      .from(reviewDecisions)
      .where(eq(reviewDecisions.exclusionId, id))
      .orderBy(desc(reviewDecisions.id))
      .limit(1);
    if ((last?.id ?? null) !== expectedDecisionId || last?.action === action)
      return "conflict";
    await tx
      .insert(reviewDecisions)
      .values({ exclusionId: id, action, reason, reviewer });
    return "saved";
  });
}
