import type { HealthDatabase } from "@connection/database";

const createHealthService = (database: HealthDatabase) => {
  const live = () => ({ status: "ok", service: "credit-risk-api" });

  const ready = async () => {
    if (!database.configured)
      return { status: "ok", database: "not_configured" };
    try {
      await database.check();
      return { status: "ok", database: "connected" };
    } catch {
      return { status: "unavailable", database: "disconnected" };
    }
  };

  return { live, ready };
};

export default createHealthService;

export type HealthService = ReturnType<typeof createHealthService>;
