import type { Identity } from "@models/underwriting.model";
import { publicDocument, type NewDocument } from "@models/document.model";
import type { DocumentRepository } from "@repositories/document.repository";
import type { ObjectStorageService } from "@services/object-storage.service";
import { createLogger } from "@utils/logger";
import { AppError } from "@utils/app-error";

const createDocumentUploadService = (
  repository: DocumentRepository,
  storage: ObjectStorageService,
) => {
  const logger = createLogger("info");
  const checkedDocument = async (
    identity: Identity,
    organizationId: string,
    id: string,
    write = false,
  ) => {
    const document = await repository.find(identity, organizationId, id, write);
    if (document.storageNamespace !== storage.namespace)
      throw new AppError(
        503,
        "STORAGE_MISMATCH",
        "Document storage configuration does not match",
      );
    return document;
  };
  const verifyObject = async (
    document: Awaited<ReturnType<typeof repository.find>>,
  ) => {
    const object = await storage.getObjectMetadata(document.objectKey);
    if (!object)
      throw new AppError(
        409,
        "UPLOAD_NOT_FOUND",
        "The uploaded object is not available; upload the file before completing",
      );
    if (
      object.byteSize !== document.byteSize ||
      object.contentType !== document.mediaType ||
      object.checksumSha256 !==
        Buffer.from(document.sha256, "hex").toString("base64") ||
      object.metadata.documentid !== document.id ||
      object.metadata.organizationid !== document.organizationId ||
      object.metadata.sha256 !== document.sha256
    )
      throw new AppError(
        409,
        "UPLOAD_METADATA_MISMATCH",
        "The uploaded object does not match the reserved document",
      );
  };
  const capabilities = async (identity: Identity, organizationId: string) => {
    await repository.access(identity, organizationId);
    return {
      storage: storage.configured ? "configured" : "not_configured",
      maxBytes: 20 * 1024 * 1024,
      policyFormats: ["application/pdf"],
      borrowerFormats: [],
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
    if (input.kind !== "policy")
      throw new AppError(
        400,
        "UPLOAD_KIND_DISABLED",
        "Only policy uploads are connected in this phase",
      );
    const document = await repository.reserve(
      identity,
      organizationId,
      input,
      key,
      storage.namespace,
    );
    if (document.storageNamespace !== storage.namespace)
      throw new AppError(
        503,
        "STORAGE_MISMATCH",
        "Document storage configuration does not match",
      );
    if (document.status === "stored")
      return { ...publicDocument(document), upload: null };
    let exists = false;
    try {
      exists = await storage.objectExists(document.objectKey);
    } catch (error) {
      if (!(error instanceof AppError) || error.code !== "STORAGE_UNAVAILABLE")
        throw error;
      logger.warn("document_upload", {
        operation: "probe",
        tenantId: organizationId,
        documentId: document.id,
        status: "HEAD_UNAVAILABLE",
      });
    }
    if (exists) {
      await verifyObject(document);
      return {
        ...publicDocument(
          await repository.complete(identity, organizationId, document.id),
        ),
        upload: null,
      };
    }
    const upload = await storage.createPresignedUploadUrl({
      key: document.objectKey,
      contentType: document.mediaType,
      byteSize: document.byteSize,
      sha256: document.sha256,
      metadata: {
        documentid: document.id,
        organizationid: document.organizationId,
        sha256: document.sha256,
      },
    });
    logger.info("document_upload", {
      operation: "initialize",
      tenantId: organizationId,
      documentId: document.id,
      policyId: document.policyKey,
      policyVersionId: document.id,
      s3Key: document.objectKey,
      status: "UPLOAD_PENDING",
    });
    return { ...publicDocument(document), upload };
  };
  const complete = async (
    identity: Identity,
    organizationId: string,
    id: string,
  ) => {
    const document = await checkedDocument(identity, organizationId, id, true);
    await verifyObject(document);
    const stored = await repository.complete(identity, organizationId, id);
    logger.info("document_upload", {
      operation: "complete",
      tenantId: organizationId,
      documentId: id,
      policyVersionId: document.kind === "policy" ? id : null,
      s3Key: document.objectKey,
      status: "UPLOADED",
    });
    return publicDocument(stored);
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
    const document = await checkedDocument(identity, organizationId, id);
    if (document.status !== "stored")
      throw new AppError(
        409,
        "DOCUMENT_NOT_STORED",
        "Finish uploading the document first",
      );
    await verifyObject(document);
    return storage.createPresignedDownloadUrl(
      document.objectKey,
      document.fileName,
    );
  };
  return { capabilities, reserve, complete, list, download };
};
export type DocumentUploadService = ReturnType<
  typeof createDocumentUploadService
>;
export default createDocumentUploadService;
