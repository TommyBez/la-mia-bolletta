import type { Section } from "../importer/sections";
import { offerEvidence, verifyClauses } from "./clauses";
import { readSellerNotes } from "./note-models";

const auditVersion = "notes-v6";

type Audit = { version: typeof auditVersion } & Awaited<
  ReturnType<typeof readSellerNotes>
>;
export type AdmissionResult = { audit: Audit } & (
  | { status: "admitted" }
  | { status: "excluded"; reason: string; evidence: string; path: string }
);

export async function analyzeNotes(
  sections: Section[],
): Promise<AdmissionResult> {
  const evidence = offerEvidence(sections);
  const audit: Audit = {
    version: auditVersion,
    ...(await readSellerNotes(evidence)),
  };
  if (!audit.extraction) return { status: "admitted", audit };

  const { exclusion, verified } = verifyClauses(
    evidence,
    audit.extraction.clauses,
  );
  audit.extraction.clauses = verified;
  return exclusion
    ? { status: "excluded", ...exclusion, audit }
    : { status: "admitted", audit };
}
