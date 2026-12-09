import type { Request, Response } from "express";
import { z } from "zod";

import { documentSchema } from "@models/document.model";
import type { Identity } from "@models/underwriting.model";
import type { DocumentUploadService } from "@services/document-upload.service";
import { AppError } from "@utils/app-error";

const createDocumentUploadController = (service: DocumentUploadService) => {
  const context = (request: Request, response: Response) => ({
    identity: response.locals.identity as Identity,
    organizationId: String(request.params.organizationId),
    id: String(request.params.documentId),
  });
  const capabilities = async (request: Request, response: Response) => {
    const { identity, organizationId } = context(request, response);
    response.json(await service.capabilities(identity, organizationId));
  };
  const reserve = async (request: Request, response: Response) => {
    const input = documentSchema.safeParse(request.body);
    const key = z.string().uuid().safeParse(request.header("Idempotency-Key"));
    if (!input.success || !key.success)
      throw new AppError(
        400,
        "INVALID_DOCUMENT",
        "Provide valid document metadata and a UUID Idempotency-Key",
      );
    const { identity, organizationId } = context(request, response);
    response
      .status(201)
      .json(
        await service.reserve(identity, organizationId, input.data, key.data),
      );
  };
  const list = async (request: Request, response: Response) => {
    const input = z
      .discriminatedUnion("kind", [
        z
          .object({
            kind: z.literal("policy"),
            after: z.string().uuid().optional(),
          })
          .strict(),
        z
          .object({
            kind: z.literal("borrower"),
            applicationId: z.string().uuid(),
            after: z.string().uuid().optional(),
          })
          .strict(),
      ])
      .safeParse(request.query);
    if (!input.success)
      throw new AppError(
        400,
        "INVALID_DOCUMENT_QUERY",
        "Select policy documents or an application and a valid cursor",
      );
    const { identity, organizationId } = context(request, response);
    const query = input.data;
    response.json(
      await service.list(
        identity,
        organizationId,
        query.kind,
        query.kind === "borrower" ? query.applicationId : undefined,
        query.after,
      ),
    );
  };
  const upload = async (request: Request, response: Response) => {
    if (!Buffer.isBuffer(request.body))
      throw new AppError(
        415,
        "INVALID_DOCUMENT_CONTENT",
        "Upload the original bytes as application/octet-stream",
      );
    const { identity, organizationId, id } = context(request, response);
    response.json(
      await service.upload(identity, organizationId, id, request.body),
    );
  };
  const download = async (request: Request, response: Response) => {
    const { identity, organizationId, id } = context(request, response);
    response.set("Cache-Control", "private, no-store");
    response.json(await service.download(identity, organizationId, id));
  };
  return { capabilities, reserve, list, upload, download };
};
export default createDocumentUploadController;
