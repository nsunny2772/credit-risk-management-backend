import { createHash } from "node:crypto";

import type { DatabaseSession } from "@src/types/database.types";

const policies = [
  {
    id: "rbi-commercial-irac-2026-07-01-42-1",
    issuer: "RBI",
    title:
      "Commercial Banks – Income Recognition, Asset Classification and Provisioning Directions, 2025",
    version: "Updated 2026-07-01; RBI/DOR/2025-26/164",
    sourceUrl:
      "https://www.rbi.org.in/SCRIPTS/NotificationPreVersion.aspx?Histid=274&id=13146",
    effectiveFrom: "2026-07-01",
    assessmentDate: "2026-09-04",
    clauseRef: "Chapter III, paragraph 42(1)",
    passage:
      "interest and / or instalment of principal remains overdue for a period of more than 90 days in respect of a term loan",
    scope:
      "Demo criterion only: ordinary non-agricultural term loans of a commercial bank under paragraph 3. Excludes SFBs, payment banks and local area banks; the seed has no restructuring or government guarantee. Paragraph 5(8) defines overdue by the contractual due date. Paragraphs 43–45 require additional classification considerations, including borrower-wide treatment. This single criterion is not a complete NPA classification. Archived July version selected for 4 September 2026; not asserted to be current policy for other dates. Bank approval and executable check are pending.",
    status: "source_verified",
  },
  {
    id: "axis-msme-public-reference-2026-11-29",
    issuer: "Axis Bank",
    title: "Policy for lending to Micro Small & Medium Enterprises",
    version: "Undated public PDF; retrieved 2026-11-29",
    sourceUrl:
      "https://www.axis.bank.in/docs/default-source/default-document-library/msmepolicy.pdf?sfvrsn=e878415f_1",
    effectiveFrom: null,
    assessmentDate: null,
    clauseRef: "Page 2, Account monitoring",
    passage:
      "Public reference describes monitoring of account activity and portfolio warning signals. It does not supply an approved cash-flow deterioration threshold for this demo.",
    scope:
      "Reference only. Publication/effective date and bank approval are unavailable. Contains historical MSME definitions; do not use those as current eligibility rules. Axis-specific checks remain Not configured.",
    status: "not_configured",
  },
];

export const seedPolicies = async (client: Pick<DatabaseSession, "query">) => {
  for (const policy of policies) {
    const checksum = createHash("sha256").update(policy.passage).digest("hex");
    const existing = await client.query(
      "SELECT content_sha256 FROM credit_risk.policy_versions WHERE id = $1",
      [policy.id],
    );
    if (existing.rows.length && existing.rows[0]!.content_sha256 !== checksum)
      throw new Error("Policy passage changed; create a new policy version");
    await client.query(
      `INSERT INTO credit_risk.policy_versions
      (id, issuer, title, version, source_url, retrieved_on, effective_from, assessment_date, clause_ref, passage, scope, configuration_status, content_sha256)
      VALUES ($1, $2, $3, $4, $5, '2026-11-29', $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (id) DO NOTHING`,
      [
        policy.id,
        policy.issuer,
        policy.title,
        policy.version,
        policy.sourceUrl,
        policy.effectiveFrom,
        policy.assessmentDate,
        policy.clauseRef,
        policy.passage,
        policy.scope,
        policy.status,
        checksum,
      ],
    );
  }
};
