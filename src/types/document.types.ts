import type createDocumentService from "@services/documentService/document.service";
import type { DocumentRecord } from "@models/document.model";
import type { DocumentRepository } from "@repositories/document.repository";
import type { ObjectStorageService } from "@services/object-storage.service";

export interface DocumentServiceDependencies {
  repository: DocumentRepository;
  storage: ObjectStorageService;
}

export interface VerifyDocumentObjectInput {
  document: DocumentRecord;
  storage: ObjectStorageService;
}

export type DocumentService = ReturnType<typeof createDocumentService>;
