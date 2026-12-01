import pg, { type QueryResult, type QueryResultRow } from "pg";

export interface DatabaseSession {
  configured: boolean;
  check: () => Promise<boolean>;
  query: <Row extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ) => Promise<QueryResult<Row>>;
}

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

  const transaction = async <T>(
    run: (session: DatabaseSession) => Promise<T>,
  ) => {
    if (!pool) throw new Error("Database is not configured");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const sessionQuery: DatabaseSession["query"] = (text, params) =>
        client.query(text, params);
      const result = await run({
        configured: true,
        query: sessionQuery,
        check: async () => true,
      });
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  };

  return { configured, query, check, close, transaction };
};

export type Database = ReturnType<typeof createDatabase>;
export type HealthDatabase = Pick<Database, "configured" | "check">;
