import { Router } from "express";
import { z } from "zod";

import type { Config } from "@config";
import createDocumentUploadController from "@controllers/document-upload.controller";
import createDocumentRepository from "@repositories/document.repository";
import type { AppDatabase } from "@repositories/borrower.repository";
import createDocumentUploadService from "@services/document-upload.service";
import createS3Storage from "@services/s3-storage.service";
import type { ObjectStorageService } from "@services/object-storage.service";
import { AppError } from "@utils/app-error";

export const createDocumentUploadRoutes = (
  database: AppDatabase,
  config: Config,
  storage: ObjectStorageService = createS3Storage(config),
) => {
  const router = Router({ mergeParams: true });
  const service = createDocumentUploadService(
    createDocumentRepository(database),
    storage,
  );
  const controller = createDocumentUploadController(service);
  router.param("documentId", (_request, _response, next, id: string) => {
    if (!z.string().uuid().safeParse(id).success)
      return next(new AppError(400, "INVALID_ID", "Invalid document ID"));
    next();
  });
  router.get("/capabilities", controller.capabilities);
  router.get("/", controller.list);
  router.post("/", controller.reserve);
  router.post("/:documentId/complete", controller.complete);
  router.get("/:documentId/download", controller.download);
  return router;
};
