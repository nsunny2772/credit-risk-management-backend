import { Router } from "express";

import { loadConfig, type Config } from "@config";
import type { AppDatabase } from "@repositories/borrower.repository";
import { createUnderwritingRoutes } from "@routes/underwriting.routes";
import { createAssessmentRoutes } from "@routes/assessment.routes";
import { createBorrowerRoutes } from "@routes/borrower.routes";
import { createEvidenceRequestRoutes } from "@routes/evidence-request.routes";
import { createStatementDocumentRoutes } from "@routes/statement-document.routes";
import { createStatementExtractionRoutes } from "@routes/statement-extraction.routes";
import { createStatementVerificationRoutes } from "@routes/statement-verification.routes";
import { createWorkbenchRoutes } from "@routes/workbench.routes";
import { createHealthRoutes } from "@routes/health.routes";
import { createInvestigationRoutes } from "@routes/investigation.routes";

export const createRoutes = (
  database: AppDatabase,
  config: Config = loadConfig(),
) => {
  const router = Router();
  router.use("/health", createHealthRoutes(database));
  router.get("/api/platform", (_request, response) =>
    response.json({
      mode: config.applicationMode,
      authentication:
        config.authIssuer && config.authJwksUrl
          ? "configured"
          : "not_configured",
      retrieval: "pgvector",
    }),
  );
  if (config.applicationMode === "underwriting") {
    router.use("/api/underwriting", createUnderwritingRoutes(database, config));
    return router;
  }
  router.use("/api", createBorrowerRoutes(database));
  router.use("/api", createAssessmentRoutes(database));
  router.use("/api", createInvestigationRoutes(database, config));
  router.use(
    "/api",
    createEvidenceRequestRoutes(database, config.evidenceEnabled),
  );
  router.use(
    "/api",
    createStatementDocumentRoutes(database, config.evidenceEnabled),
  );
  router.use("/api", createStatementExtractionRoutes(database, config));
  router.use(
    "/api",
    createStatementVerificationRoutes(database, config.evidenceEnabled),
  );
  router.use("/api", createWorkbenchRoutes(database));
  return router;
};
