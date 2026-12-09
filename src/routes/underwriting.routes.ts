import { Router } from "express";
import { z } from "zod";

import type { Config } from "@config";
import createApplicationController from "@controllers/application.controller";
import createApplicationRepository from "@repositories/application.repository";
import type { AppDatabase } from "@repositories/borrower.repository";
import createTenantPolicyRepository from "@repositories/tenant-policy.repository";
import createEmbeddingService from "@services/embedding.service";
import createIdentityService, {
  type VerifyIdentity,
} from "@services/identity.service";
import { createDocumentUploadRoutes } from "@routes/document-upload.routes";
import type { ObjectStorageService } from "@services/object-storage.service";
import { AppError } from "@utils/app-error";

export const createUnderwritingRoutes = (
  database: AppDatabase,
  config: Config,
  verify: VerifyIdentity = createIdentityService(config),
  storage?: ObjectStorageService,
) => {
  const router = Router();
  const controller = createApplicationController(
    createApplicationRepository(database),
  );
  router.use(async (request, response, next) => {
    response.locals.identity = await verify(request.header("Authorization"));
    next();
  });
  router.param("organizationId", (request, _response, next, id: string) => {
    if (!z.string().uuid().safeParse(id).success)
      return next(new AppError(400, "INVALID_ID", "Invalid organization ID"));
    void request;
    next();
  });
  router.param("applicationId", (_request, _response, next, id: string) => {
    if (!z.string().uuid().safeParse(id).success)
      return next(new AppError(400, "INVALID_ID", "Invalid application ID"));
    next();
  });
  router.get("/organizations", controller.organizations);
  router.post("/organizations", controller.createOrganization);
  router.get("/organizations/:organizationId/applications", controller.list);
  router.post("/organizations/:organizationId/applications", controller.create);
  router.get(
    "/organizations/:organizationId/applications/:applicationId",
    controller.find,
  );
  const policies = createTenantPolicyRepository(
    database,
    createEmbeddingService(config),
  );
  router.post(
    "/organizations/:organizationId/policies/search",
    async (request, response) => {
      const input = z
        .object({
          query: z.string().trim().min(1).max(500),
          productCode: z.string().trim().min(1).max(100),
          assessmentDate: z.string().date(),
          policyVersionId: z.string().uuid().optional(),
        })
        .strict()
        .safeParse(request.body);
      if (!input.success)
        throw new AppError(
          400,
          "INVALID_SEARCH",
          "Provide a query, loan product and assessment date",
        );
      const { query, productCode, assessmentDate, policyVersionId } =
        input.data;
      response.json({
        passages: await policies.search(
          response.locals.identity,
          String(request.params.organizationId),
          query,
          productCode,
          assessmentDate,
          policyVersionId,
        ),
      });
    },
  );
  router.use(
    "/organizations/:organizationId/documents",
    createDocumentUploadRoutes({ database, config, storage }),
  );
  return router;
};
