import type { Request, Response } from "express";

import type { StatementExtractionService } from "@services/statement-extraction.service";

const createStatementExtractionController = (
  service: StatementExtractionService,
) => {
  const list = async (
    request: Request<{ caseId: string; documentId: string }>,
    response: Response,
  ) =>
    response.json({
      extractions: await service.list(
        request.params.caseId,
        request.params.documentId,
      ),
    });

  const create = async (
    request: Request<{ caseId: string; documentId: string }>,
    response: Response,
  ) => {
    const result = await service.create(
      request.params.caseId,
      request.params.documentId,
      request.get("Idempotency-Key"),
      request.body,
    );
    response.status(result.replayed ? 200 : 202).json(result.extraction);
  };

  return { list, create };
};

export default createStatementExtractionController;
