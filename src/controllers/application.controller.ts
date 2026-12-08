import type { Request, Response } from "express";
import { z } from "zod";

import {
  applicationSchema,
  underwritingAgents,
  type Identity,
} from "@models/underwriting.model";
import type { ApplicationRepository } from "@repositories/application.repository";
import { AppError } from "@utils/app-error";

const createApplicationController = (repository: ApplicationRepository) => {
  const identity = (response: Response) => response.locals.identity as Identity;
  const organizationId = (request: Request) =>
    z.string().uuid().parse(request.params.organizationId);
  const organizations = async (_request: Request, response: Response) =>
    response.json({
      organizations: await repository.organizations(identity(response)),
    });
  const createOrganization = async (request: Request, response: Response) => {
    const input = z
      .object({ name: z.string().trim().min(1).max(200) })
      .strict()
      .safeParse(request.body);
    if (!input.success)
      throw new AppError(
        400,
        "INVALID_ORGANIZATION",
        "Provide an organization name",
      );
    response
      .status(201)
      .json(
        await repository.createOrganization(
          identity(response),
          input.data.name,
        ),
      );
  };
  const list = async (request: Request, response: Response) => {
    const cursor = z
      .object({ after: z.string().uuid().optional() })
      .strict()
      .safeParse(request.query);
    if (!cursor.success)
      throw new AppError(
        400,
        "INVALID_CURSOR",
        "Use a valid application cursor",
      );
    response.json(
      await repository.list(
        identity(response),
        organizationId(request),
        cursor.data.after,
      ),
    );
  };
  const create = async (request: Request, response: Response) => {
    const input = applicationSchema.safeParse(request.body);
    const key = z.string().uuid().safeParse(request.header("Idempotency-Key"));
    if (!input.success || !key.success)
      throw new AppError(
        400,
        "INVALID_APPLICATION",
        "Provide valid loan details and a UUID Idempotency-Key",
      );
    response
      .status(201)
      .json(
        await repository.create(
          identity(response),
          organizationId(request),
          input.data,
          key.data,
        ),
      );
  };
  const find = async (request: Request, response: Response) => {
    const id = z.string().uuid().parse(request.params.applicationId);
    const application = await repository.find(
      identity(response),
      organizationId(request),
      id,
    );
    response.json({
      application,
      score: {
        status: "not_configured",
        value: null,
        reason: "No approved organization scoring methodology",
      },
      eligibility: { status: "not_evaluated", recommendation: null },
      agents: underwritingAgents.map((agent) => ({
        ...agent,
        status: "not_configured",
      })),
      limitations: [
        "Financial documents and verified metrics are required before assessment",
        "Four-agent underwriting execution is not configured yet",
        "Final lending decisions require authorized human review",
      ],
    });
  };
  return { organizations, createOrganization, list, create, find };
};
export default createApplicationController;
