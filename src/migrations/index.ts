import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import { config } from "dotenv";
import pg from "pg";

import { documentProcessing } from "@migrations/document-processing";
import { assessmentHistory } from "@migrations/assessment-history";
import { policySearch } from "@migrations/policy-search";
import { investigationRuns } from "@migrations/investigation-runs";
import { evidenceRequests } from "@migrations/evidence-requests";
import { statementDocuments } from "@migrations/statement-documents";
import { statementExtractions } from "@migrations/statement-extractions";
import { statementVerifications } from "@migrations/statement-verifications";
import { uploadDocuments } from "@migrations/upload-documents";
import { underwritingPolicies } from "@migrations/underwriting-policies";
import { underwriting } from "@migrations/underwriting";
import { schema } from "@migrations/schema";
import { seed } from "@migrations/seed";
import { seedPolicies } from "@migrations/policies";

config({
  path: fileURLToPath(new URL("../../.env", import.meta.url)),
  quiet: true,
});

const run = async () => {
  const command = process.argv[2];
  if (!["migrate", "seed", "reset-demo", "policies"].includes(command ?? ""))
    throw new Error("Use migrate, seed, reset-demo, or policies");
  const connectionString = process.env.DATABASE_URL_UNPOOLED;
  if (!connectionString) throw new Error("DATABASE_URL_UNPOOLED is required");
  const client = new pg.Client({
    connectionString,
    connectionTimeoutMillis: 10000,
  });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(20840904)");
    await client.query(
      "CREATE TABLE IF NOT EXISTS public.credit_risk_migrations (version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    if (command === "migrate") {
      for (const [version, sql] of [
        ["001", schema],
        ["002", assessmentHistory],
        ["003", policySearch],
        ["004", investigationRuns],
        ["005", evidenceRequests],
        ["006", statementDocuments],
        ["007", statementExtractions],
        ["008", statementVerifications],
        ["009", underwriting],
        ["010", underwritingPolicies],
        ["011", uploadDocuments],
        ["012", documentProcessing],
      ]) {
        const checksum = createHash("sha256").update(sql!).digest("hex");
        const existing = await client.query(
          "SELECT checksum FROM public.credit_risk_migrations WHERE version = $1",
          [version],
        );
        if (existing.rows.length && existing.rows[0].checksum !== checksum)
          throw new Error("Migration checksum changed");
        if (!existing.rows.length) {
          await client.query(sql!);
          await client.query(
            "INSERT INTO public.credit_risk_migrations(version, checksum) VALUES ($1, $2)",
            [version, checksum],
          );
        }
      }
    } else if (command === "policies") {
      await seedPolicies(client);
    } else {
      const exists = await client.query(
        "SELECT id FROM credit_risk.borrowers WHERE id = $1",
        ["B-2084"],
      );
      if (command === "reset-demo") {
        if (
          process.env.NODE_ENV === "production" ||
          process.env.RESET_DEMO !== "yes"
        )
          throw new Error(
            "Demo reset requires RESET_DEMO=yes outside production",
          );
        const history = await client.query(
          "SELECT id FROM credit_risk.assessments WHERE case_id = $1 UNION ALL SELECT id FROM credit_risk.investigations WHERE case_id = $1",
          ["C-2084"],
        );
        if (history.rows.length)
          throw new Error(
            "Demo reset refused: investigation or assessment history exists",
          );
        await client.query(
          "DELETE FROM credit_risk.borrowers WHERE id = $1 AND synthetic = true",
          ["B-2084"],
        );
      }
      if (command === "reset-demo" || !exists.rows.length)
        await client.query(seed);
    }
    await client.query("COMMIT");
    console.info(`${command} completed`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
};

run().catch(() => {
  console.error(
    "Database setup failed; verify the direct connection, migration version, and reset guard.",
  );
  process.exitCode = 1;
});
