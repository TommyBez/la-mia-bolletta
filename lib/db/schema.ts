import { sql } from "drizzle-orm";
import {
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  pgView,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

import { fuels } from "../importer/fuel";
import { catalogSlots } from "../importer/slot";
import { type ReviewStatus, reviewActions } from "../review/status";
import { blocksCatalogOffer } from "./review-cases";

export const fuelType = pgEnum("catalog_fuel", fuels);
export const slotType = pgEnum("catalog_slot", catalogSlots);
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});
const timestampNow = (name: string) =>
  timestamp(name, { withTimezone: true }).defaultNow().notNull();

export const sourceBlobs = pgTable("source_blob", {
  sha: text("sha").primaryKey(),
  byteCount: integer("byte_count").notNull(),
  compressed: bytea("zlib_data").notNull(),
});

export const editions = pgTable(
  "edition",
  {
    id: serial("id").primaryKey(),
    fuel: fuelType("fuel").notNull(),
    day: date("day").notNull(),
    xmlSha: text("xml_sha")
      .notNull()
      .references(() => sourceBlobs.sha),
    csvSha: text("csv_sha")
      .notNull()
      .references(() => sourceBlobs.sha),
    xmlUrl: text("xml_url").notNull(),
    csvUrl: text("csv_url").notNull(),
    importedAt: timestampNow("imported_at"),
    totalRecords: integer("total_records").notNull(),
    domesticRecords: integer("domestic_records").notNull(),
  },
  (t) => [
    unique("edition_content").on(t.fuel, t.day, t.xmlSha, t.csvSha),
    index("edition_by_day").on(t.fuel, t.day.desc(), t.id.desc()),
  ],
);

export const parameters = pgTable(
  "parameter",
  {
    editionId: integer("edition_id")
      .notNull()
      .references(() => editions.id),
    name: text("name").notNull(),
    value: text("value").notNull(),
    description: text("description").notNull(),
  },
  (t) => [primaryKey({ columns: [t.editionId, t.name] })],
);

export const offers = pgTable(
  "offer",
  {
    id: serial("id").primaryKey(),
    fuel: fuelType("fuel").notNull(),
    vat: text("vat").notNull(),
    code: text("code").notNull(),
  },
  (t) => [unique("offer_identity").on(t.fuel, t.vat, t.code)],
);

export const revisions = pgTable(
  "revision",
  {
    id: serial("id").primaryKey(),
    offerId: integer("offer_id")
      .notNull()
      .references(() => offers.id),
    fingerprint: text("fingerprint").notNull(),
    name: text("name").notNull(),
    priceType: text("price_type").notNull(),
  },
  (t) => [
    unique("revision_fingerprint").on(t.offerId, t.fingerprint),
    unique("revision_offer_id").on(t.offerId, t.id),
  ],
);

export const noteChecks = pgTable("revision_note_check", {
  revisionId: integer("revision_id")
    .primaryKey()
    .references(() => revisions.id),
  checkedAt: timestampNow("checked_at"),
  outcome: text("outcome").$type<"admitted" | "excluded">().notNull(),
  audit: jsonb("audit").$type<Record<string, unknown>>().notNull(),
});

export const sections = pgTable(
  "section",
  {
    revisionId: integer("revision_id")
      .notNull()
      .references(() => revisions.id),
    key: text("key").notNull(),
    parentKey: text("parent_key"),
    path: text("path").notNull(),
    position: integer("position").notNull(),
    fields: jsonb("fields").$type<Record<string, unknown>>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.revisionId, t.key] }),
    foreignKey({
      name: "section_parent_fk",
      columns: [t.revisionId, t.parentKey],
      foreignColumns: [t.revisionId, t.key],
    }),
  ],
);

export const presences = pgTable(
  "presence",
  {
    editionId: integer("edition_id")
      .notNull()
      .references(() => editions.id),
    offerId: integer("offer_id").notNull(),
    revisionId: integer("revision_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.editionId, t.offerId, t.revisionId] }),
    foreignKey({
      name: "presence_revision_fk",
      columns: [t.offerId, t.revisionId],
      foreignColumns: [revisions.offerId, revisions.id],
    }),
  ],
);

export const findings = pgTable(
  "finding",
  {
    editionId: integer("edition_id").notNull(),
    offerId: integer("offer_id").notNull(),
    revisionId: integer("revision_id").notNull(),
    reasonHash: text("reason_hash").notNull(),
    reason: text("reason").notNull(),
    evidence: text("evidence"),
    path: text("path"),
  },
  (t) => [
    primaryKey({
      columns: [t.editionId, t.offerId, t.revisionId, t.reasonHash],
    }),
    foreignKey({
      name: "finding_presence_fk",
      columns: [t.editionId, t.offerId, t.revisionId],
      foreignColumns: [
        presences.editionId,
        presences.offerId,
        presences.revisionId,
      ],
    }),
  ],
);

export const exclusions = pgTable(
  "exclusion",
  {
    id: serial("id").primaryKey(),
    offerId: integer("offer_id").notNull(),
    reasonHash: text("reason_hash").notNull(),
    editionId: integer("edition_id").notNull(),
    revisionId: integer("revision_id").notNull(),
  },
  (t) => [
    unique("exclusion_revision_reason").on(
      t.offerId,
      t.revisionId,
      t.reasonHash,
    ),
    foreignKey({
      name: "exclusion_finding_fk",
      columns: [t.editionId, t.offerId, t.revisionId, t.reasonHash],
      foreignColumns: [
        findings.editionId,
        findings.offerId,
        findings.revisionId,
        findings.reasonHash,
      ],
    }),
  ],
);

export const reviewAction = pgEnum("review_action", reviewActions);
export const reviewDecisions = pgTable(
  "review_decision",
  {
    id: serial("id").primaryKey(),
    exclusionId: integer("exclusion_id")
      .notNull()
      .references(() => exclusions.id),
    action: reviewAction("action").notNull(),
    reason: text("reason").notNull(),
    reviewer: text("reviewer").notNull(),
    decidedAt: timestampNow("decided_at"),
  },
  (t) => [
    index("review_decision_by_case").on(t.exclusionId, t.id.desc()),
    check("review_reason_required", sql`btrim(${t.reason}) <> ''`),
    check("review_reviewer_required", sql`btrim(${t.reviewer}) <> ''`),
  ],
);

export const reviewCases = pgView("review_cases", {
  id: integer("id").notNull(),
  offerId: integer("offer_id").notNull(),
  revisionId: integer("revision_id").notNull(),
  editionId: integer("edition_id").notNull(),
  reasonHash: text("reason_hash").notNull(),
  status: text("status").$type<ReviewStatus>().notNull(),
  lastDecisionId: integer("last_decision_id"),
}).as(sql`select x.id, x.offer_id, x.revision_id, x.edition_id, x.reason_hash,
          coalesce(d.action::text, 'open') as status, d.id as last_decision_id
          from exclusion x left join lateral (
            select id, action from review_decision where exclusion_id=x.id order by id desc limit 1
          ) d on true`);

export const attempts = pgTable("import_attempt", {
  id: serial("id").primaryKey(),
  day: date("day").notNull(),
  fuel: fuelType("fuel").notNull(),
  finishedAt: timestampNow("finished_at"),
  outcome: text("outcome").notNull(),
  detail: text("detail"),
  editionId: integer("edition_id").references(() => editions.id),
});

export const slots = pgTable(
  "import_slot",
  {
    day: date("day").notNull(),
    fuel: fuelType("fuel").notNull(),
    slot: slotType("slot").notNull(),
    claimedAt: timestampNow("claimed_at"),
  },
  (t) => [primaryKey({ columns: [t.day, t.fuel, t.slot] })],
);

export const currentEditions = pgView("current_editions", {
  id: integer("id").notNull(),
  fuel: fuelType("fuel").notNull(),
  day: date("day").notNull(),
  totalRecords: integer("total_records").notNull(),
  domesticRecords: integer("domestic_records").notNull(),
}).as(sql`select distinct on (fuel) id, fuel, day, total_records, domestic_records
         from edition order by fuel, day desc, id desc`);

export const currentOffers = pgView("current_offers", {
  fuel: fuelType("fuel").notNull(),
  day: date("day").notNull(),
  editionId: integer("edition_id").notNull(),
  offerId: integer("offer_id").notNull(),
  vat: text("vat").notNull(),
  code: text("code").notNull(),
  revisionId: integer("revision_id"),
  state: text("state").notNull(),
}).as(sql`select e.fuel, e.day, e.id as edition_id, o.id as offer_id, o.vat, o.code,
         case when count(*)=1 then min(p.revision_id) end as revision_id,
         case when exists(select 1 from review_cases x where x.offer_id=o.id and ${blocksCatalogOffer(sql`x.status`)}) then 'excluded'
              when count(*)=1 and count(c.revision_id)=1 then 'admitted'
              else 'pending' end as state
         from current_editions e join presence p on p.edition_id=e.id
         left join revision_note_check c on c.revision_id=p.revision_id
         join offer o on o.id=p.offer_id group by e.fuel, e.day, e.id, o.id`);
