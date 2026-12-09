import type { Identity } from "@models/underwriting.model";
import { publicDocument, type NewDocument } from "@models/document.model";
import type { DocumentRepository } from "@repositories/document.repository";
import type { DocumentStorage } from "@services/s3-storage.service";
import validateDocument from "@services/document-validation.service";
import { AppError } from "@utils/app-error";

const createDocumentUploadService = (
  repository: DocumentRepository,
  storage: DocumentStorage,
) => {
  const capabilities = async (identity: Identity, organizationId: string) => {
    await repository.access(identity, organizationId);
    return {
      storage: storage.configured ? "configured" : "not_configured",
      maxBytes: 20 * 1024 * 1024,
      policyFormats: ["application/pdf"],
      borrowerFormats: [
        "application/pdf",
        "image/png",
        "image/jpeg",
        "text/csv",
      ],
    };
  };
  const reserve = async (
    identity: Identity,
    organizationId: string,
    input: NewDocument,
    key: string,
  ) => {
    await repository.access(identity, organizationId);
    if (!storage.configured)
      throw new AppError(
        503,
        "STORAGE_NOT_CONFIGURED",
        "AWS S3 is not configured",
      );
    return publicDocument(
      await repository.reserve(
        identity,
        organizationId,
        input,
        key,
        storage.namespace,
      ),
    );
  };
  const uploadAccess = (
    identity: Identity,
    organizationId: string,
    id: string,
  ) => repository.find(identity, organizationId, id, true);
  const upload = async (
    identity: Identity,
    organizationId: string,
    id: string,
    body: Buffer,
  ) => {
    const document = await uploadAccess(identity, organizationId, id);
    validateDocument(document, body);
    await storage.putImmutable(document, body);
    return publicDocument(
      await repository.complete(identity, organizationId, id),
    );
  };
  const list = async (
    identity: Identity,
    organizationId: string,
    kind: string,
    applicationId?: string,
    after?: string,
  ) => {
    const result = await repository.list(
      identity,
      organizationId,
      kind,
      applicationId,
      after,
    );
    return {
      documents: result.documents.map(publicDocument),
      nextCursor: result.nextCursor,
    };
  };
  const download = async (
    identity: Identity,
    organizationId: string,
    id: string,
  ) => {
    const document = await repository.find(identity, organizationId, id);
    if (document.status !== "stored")
      throw new AppError(
        409,
        "DOCUMENT_NOT_STORED",
        "Finish uploading the document first",
      );
    return storage.download(document);
  };
  return { capabilities, reserve, uploadAccess, upload, list, download };
};
export type DocumentUploadService = ReturnType<
  typeof createDocumentUploadService
>;
export default createDocumentUploadService;
