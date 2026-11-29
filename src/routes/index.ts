import { Router } from "express";

import type { HealthDatabase } from "@connection/database";
import { createHealthRoutes } from "@routes/health.routes";

export const createRoutes = (database: HealthDatabase) => {
  const router = Router();
  router.use("/health", createHealthRoutes(database));
  return router;
};
