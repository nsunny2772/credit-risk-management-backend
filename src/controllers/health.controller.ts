import type { Request, Response } from "express";

import type { HealthService } from "@services/health.service";

const createHealthController = (service: HealthService) => {
  const live = (_request: Request, response: Response) =>
    response.json(service.live());

  const ready = async (_request: Request, response: Response) => {
    const result = await service.ready();
    response.status(result.status === "ok" ? 200 : 503).json(result);
  };

  return { live, ready };
};

export default createHealthController;
