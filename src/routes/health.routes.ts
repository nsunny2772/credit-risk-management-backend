import { Router } from "express";

import type { HealthDatabase } from "@connection/database";
import createHealthController from "@controllers/health.controller";
import createHealthService from "@services/health.service";

export const createHealthRoutes = (database: HealthDatabase) => {
  const router = Router();
  const health = createHealthController(createHealthService(database));

  router.get("/", health.live);
  router.get("/live", health.live);
  router.get("/ready", health.ready);

  return router;
};
