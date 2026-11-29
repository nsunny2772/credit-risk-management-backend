import pg, { type QueryResultRow } from "pg";

export const createDatabase = (connectionString: string) => {
  const pool = connectionString
    ? new pg.Pool({
        connectionString,
        max: 10,
        connectionTimeoutMillis: 10000,
        idleTimeoutMillis: 30000,
        query_timeout: 10000,
      })
    : undefined;
  pool?.on("error", () =>
    console.error("Unexpected idle database connection error"),
  );

  const configured = Boolean(pool);

  const query = <Row extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ) => {
    if (!pool) throw new Error("Database is not configured");
    return pool.query<Row>(text, params);
  };

  const check = async () => {
    if (!pool) return false;
    await pool.query("SELECT 1");
    return true;
  };

  const close = async () => {
    await pool?.end();
  };

  return { configured, query, check, close };
};

export type Database = ReturnType<typeof createDatabase>;
export type HealthDatabase = Pick<Database, "configured" | "check">;
