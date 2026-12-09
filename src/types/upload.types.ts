import type createUploadService from "@services/uploadService/uploadFiles.service";
import type { DocumentRepository } from "@repositories/document.repository";
import type { ObjectStorageService } from "@services/object-storage.service";

export interface UploadServiceDependencies {
  repository: DocumentRepository;
  storage: ObjectStorageService;
}

export type UploadService = ReturnType<typeof createUploadService>;
