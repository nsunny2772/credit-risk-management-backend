import { z } from "zod";

import type { StatementExtractionRepository } from "@repositories/statement-extraction.repository";
import type { LocalOcr } from "@services/local-ocr.service";
import { AppError } from "@utils/app-error";

const createStatementExtractionService = (
  repository: StatementExtractionRepository,
  ocr: LocalOcr,
  enabled: boolean,
  configured: boolean,
) => {
  const validate = (caseId: string, documentId: string) => {
    if (!enabled)
      throw new AppError(
        503,
        "EVIDENCE_DISABLED",
        "Synthetic evidence workflow is disabled",
      );
    if (!/^C-\d{4}$/.test(caseId) || !z.uuid().safeParse(documentId).success)
      throw new AppError(
        400,
        "INVALID_ID",
        "Invalid case or document reference",
      );
  };

  const list = (caseId: string, documentId: string) => {
    validate(caseId, documentId);
    return repository.list(caseId, documentId);
  };

  const create = async (
    caseId: string,
    documentId: string,
    requestKey: string | undefined,
    body: unknown,
  ) => {
    validate(caseId, documentId);
    if (!configured)
      throw new AppError(
        503,
        "OCR_UNAVAILABLE",
        "Local OCR runtime is not configured",
      );
    if (
      !z.uuid().safeParse(requestKey).success ||
      !z.object({}).strict().safeParse(body).success
    )
      throw new AppError(
        400,
        "INVALID_REQUEST",
        "Send an empty object and UUID Idempotency-Key; source bytes are loaded from this case",
      );
    const result = await repository.create(caseId, documentId, requestKey!);
    if (result.content) {
      void ocr
        .extract(result.content)
        .then((parsed) =>
          repository.finish(caseId, result.extraction.id, parsed, null),
        )
        .catch(async (error: unknown) => {
          const failure =
            error instanceof AppError && error.code === "UNSUPPORTED_STATEMENT"
              ? { code: error.code, message: error.message }
              : {
                  code: "OCR_FAILED",
                  message:
                    "Local extraction failed; check the image and OCR runtime, then retry",
                };
          await repository.finish(caseId, result.extraction.id, null, failure);
        })
        .catch(() => undefined);
    }
    return { extraction: result.extraction, replayed: result.replayed };
  };

  return { list, create };
};

export type StatementExtractionService = ReturnType<
  typeof createStatementExtractionService
>;

export default createStatementExtractionService;
