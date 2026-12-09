import { createHash } from "node:crypto";

import type { MigrationInterface, QueryRunner } from "typeorm";

import type { MigrationChecksumRow } from "@src/types/database.types";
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

const definitions = [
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
] as const;
const createHistoricalMigration = ([
  version,
  sql,
]: (typeof definitions)[number]) =>
  class implements MigrationInterface {
    name = `SchemaVersion${version}${1700000000000 + Number(version)}`;
    up = async (runner: QueryRunner) => {
      await runner.query(
        "CREATE TABLE IF NOT EXISTS public.credit_risk_migrations (version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())",
      );
      await runner.query("SELECT pg_advisory_xact_lock(20840904)");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const result = await runner.query(
        "SELECT checksum FROM public.credit_risk_migrations WHERE version=$1",
        [version],
        true,
      );
      const existing = result.records as MigrationChecksumRow[];
      if (existing[0] && existing[0].checksum !== checksum)
        throw new Error("Migration checksum changed");
      if (!existing.length) {
        await runner.query(sql);
        await runner.query(
          "INSERT INTO public.credit_risk_migrations(version,checksum) VALUES ($1,$2)",
          [version, checksum],
        );
      }
    };
    down = async () => {
      throw new Error(
        "Historical migrations require an explicitly reviewed forward correction",
      );
    };
  };
export const databaseMigrations = definitions.map(createHistoricalMigration);
