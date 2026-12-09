import type { JobProducer, ProcessingRepository } from "@src/types/job.types";
import type createUploadService from "@services/uploadService/uploadFiles.service";
import type { DocumentRepository } from "@repositories/document.repository";
import type { ObjectStorageService } from "@src/types/storage.types";

export interface UploadServiceDependencies {
  repository: DocumentRepository;
  storage: ObjectStorageService;
  producer: JobProducer;
  processingRepository: ProcessingRepository;
}

export type UploadService = ReturnType<typeof createUploadService>;
