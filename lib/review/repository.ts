import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db/client";
import { blocksCatalogOffer, casesWithEvidence } from "../db/review-cases";
import {
  exclusions,
  reviewCases,
  reviewDecisions,
  sections,
} from "../db/schema";
import type { Fuel } from "../importer/fuel";
import { canApplyDecision, type ReviewStatus, reviewActions } from "./status";

type ReviewCase = {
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
  o.fuel, o.vat, o.code, r.name, x.observed_day::text as "observedDay", x.reason, x.evidence, x.path,
  x.status, x.last_decision_id as "lastDecisionId"`;
const caseTables = sql`from (${casesWithEvidence}) x join offer o on o.id=x.offer_id
  join revision r on r.id=x.revision_id`;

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
    const pages = Math.ceil(total / pageSize);
    const currentPage = Math.max(1, Math.min(requestedPage, pages));
    const list =
      await tx.execute<ReviewCase>(sql`select ${caseFields} ${caseTables} ${where}
      order by x.observed_day desc, x.id desc limit ${pageSize} offset ${(currentPage - 1) * pageSize}`);
    return { cases: list.rows, total, page: currentPage, pages, pageSize };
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
    >(sql`select ${caseFields}, x.xml_url as "xmlUrl", c.state as "currentState",
      (select count(*)::int from review_cases other where other.offer_id=x.offer_id and other.id<>x.id
        and ${blocksCatalogOffer(sql`other.status`)}) as "otherBlockingCases"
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
  expectedDecisionId: caseId.nullable(),
  action: z.enum(reviewActions),
  reason: z.string().trim().min(1),
  reviewer: z.string().trim().min(1),
});

export async function decideReviewCase(
  input: Omit<z.input<typeof decisionSchema>, "action" | "reason"> & {
    action: unknown;
    reason: unknown;
  },
): Promise<"saved" | "conflict" | "not_found"> {
  const { id, expectedDecisionId, action, reason, reviewer } =
    decisionSchema.parse(input);
  return getDb().transaction(async (tx) => {
    const [entry] = await tx
      .select({ id: exclusions.id })
      .from(exclusions)
      .where(eq(exclusions.id, id))
      .for("update");
    if (!entry) return "not_found";
    const [current] = await tx
      .select({
        status: reviewCases.status,
        lastDecisionId: reviewCases.lastDecisionId,
      })
      .from(reviewCases)
      .where(eq(reviewCases.id, id));
    if (
      current.lastDecisionId !== expectedDecisionId ||
      !canApplyDecision(current.status, action)
    )
      return "conflict";
    await tx
      .insert(reviewDecisions)
      .values({ exclusionId: id, action, reason, reviewer });
    return "saved";
  });
}
