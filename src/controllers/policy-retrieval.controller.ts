import type { Request, Response } from "express";
import { z } from "zod";

import {
  POLICY_RETRIEVAL,
  RETRIEVAL_ERRORS,
} from "@constants/policy-retrieval.constants";
import type { PolicyRetrievalService } from "@src/types/policy-retrieval.types";
import { throwError } from "@utils/throw-error";

const createPolicyRetrievalController = (service: PolicyRetrievalService) => {
  const search = async (request: Request, response: Response) => {
    const input = z
      .object({
        query: z.string().trim().min(1).max(2000),
        policyVersionId: z.uuid(),
        productCode: z.string().trim().min(1).max(100),
        assessmentDate: z.iso.date(),
        topK: z
          .number()
          .int()
          .min(1)
          .max(POLICY_RETRIEVAL.MAX_TOP_K)
          .optional(),
      })
      .strict()
      .safeParse(request.body);
    if (!input.success) {
      const { code, message } = RETRIEVAL_ERRORS.INVALID;
      throwError(400, code, message);
    }
    const result = await service.search({
      ...input.data,
      identity: response.locals.identity,
      organizationId: String(request.params.organizationId),
    });
    response.set("Cache-Control", "private, no-store").json(result);
  };
  return { search };
};
export default createPolicyRetrievalController;
