import { Router } from "express";

import type { Config } from "@config";
import createStatementExtractionController from "@controllers/statement-extraction.controller";
import type { AppDatabase } from "@repositories/borrower.repository";
import createStatementExtractionRepository from "@repositories/statement-extraction.repository";
import createLocalOcr from "@services/local-ocr.service";
import createStatementExtractionService from "@services/statement-extraction.service";

export const createStatementExtractionRoutes = (
  database: AppDatabase,
  config: Config,
) => {
  const router = Router();
  const controller = createStatementExtractionController(
    createStatementExtractionService(
      createStatementExtractionRepository(database),
      createLocalOcr(config.ocrPython, config.ocrCacheDirectory),
      config.evidenceEnabled,
      Boolean(config.ocrPython),
    ),
  );
  router.get(
    "/cases/:caseId/documents/:documentId/extractions",
    controller.list,
  );
  router.post(
    "/cases/:caseId/documents/:documentId/extractions",
    controller.create,
  );
  return router;
};
