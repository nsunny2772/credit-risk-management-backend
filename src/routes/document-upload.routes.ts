import { raw, Router } from "express";
import { z } from "zod";

import type { Config } from "@config";
import createDocumentUploadController from "@controllers/document-upload.controller";
import { maxDocumentBytes } from "@models/document.model";
import createDocumentRepository from "@repositories/document.repository";
import type { AppDatabase } from "@repositories/borrower.repository";
import createDocumentUploadService from "@services/document-upload.service";
import createS3Storage, {
  type DocumentStorage,
} from "@services/s3-storage.service";
import { AppError } from "@utils/app-error";

export const createDocumentUploadRoutes = (
  database: AppDatabase,
  config: Config,
  storage: DocumentStorage = createS3Storage(config),
) => {
  const router = Router({ mergeParams: true });
  const service = createDocumentUploadService(
    createDocumentRepository(database),
    storage,
  );
  const controller = createDocumentUploadController(service);
  let activeUploads = 0;
  router.param("documentId", (_request, _response, next, id: string) => {
    if (!z.string().uuid().safeParse(id).success)
      return next(new AppError(400, "INVALID_ID", "Invalid document ID"));
    next();
  });
  router.get("/capabilities", controller.capabilities);
  router.get("/", controller.list);
  router.post("/", controller.reserve);
  router.put(
    "/:documentId/content",
    async (request, response, next) => {
      await service.uploadAccess(
        response.locals.identity,
        String(request.params.organizationId),
        String(request.params.documentId),
      );
      if (!request.is("application/octet-stream"))
        throw new AppError(
          415,
          "INVALID_DOCUMENT_CONTENT",
          "Upload bytes as application/octet-stream",
        );
      if (activeUploads >= 2)
        throw new AppError(
          429,
          "UPLOAD_CAPACITY",
          "Upload capacity reached. Retry shortly.",
        );
      activeUploads++;
      let released = false;
      const release = () => {
        if (!released) {
          released = true;
          activeUploads--;
        }
      };
      response.once("finish", release);
      response.once("close", release);
      next();
    },
    raw({
      type: "application/octet-stream",
      limit: maxDocumentBytes,
      inflate: false,
    }),
    controller.upload,
  );
  router.get("/:documentId/download", controller.download);
  return router;
};
