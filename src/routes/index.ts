import { Router } from "express";

import type { AppDatabase } from "@repositories/borrower.repository";
import { createBorrowerRoutes } from "@routes/borrower.routes";
import { createHealthRoutes } from "@routes/health.routes";

export const createRoutes = (database: AppDatabase) => {
  const router = Router();
  router.use("/health", createHealthRoutes(database));
  router.use("/api", createBorrowerRoutes(database));
  return router;
};
