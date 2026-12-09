import { fileURLToPath } from "node:url";

import { config } from "dotenv";

import { createDataSource } from "@connection/data-source";
import { createDatabase } from "@connection/database";
import { seed } from "@migrations/seed";
import { seedPolicies } from "@migrations/policies";

config({
  path: fileURLToPath(new URL("../../.env", import.meta.url)),
  quiet: true,
});
const run = async () => {
  const command = process.argv[2];
  if (!["migrate", "seed", "reset-demo", "policies"].includes(command ?? ""))
    throw new Error("Use migrate, seed, reset-demo, or policies");
  const connectionString = process.env.DATABASE_URL_UNPOOLED;
  if (!connectionString) throw new Error("DATABASE_URL_UNPOOLED is required");
  if (command === "migrate") {
    const source = createDataSource({ connectionString });
    try {
      await source.initialize();
      await source.runMigrations({ transaction: "all" });
    } finally {
      if (source.isInitialized) await source.destroy();
    }
  } else {
    const database = createDatabase(connectionString);
    try {
      await database.transaction(async (client) => {
        await client.query("SELECT pg_advisory_xact_lock(20840904)");
        if (command === "policies") {
          await seedPolicies(client);
          return;
        }
        const exists = await client.query(
          "SELECT id FROM credit_risk.borrowers WHERE id = $1",
          ["B-2084"],
        );
        if (command === "reset-demo") {
          if (
            process.env.NODE_ENV === "production" ||
            process.env.RESET_DEMO !== "yes"
          )
            throw new Error(
              "Demo reset requires RESET_DEMO=yes outside production",
            );
          const history = await client.query(
            "SELECT id FROM credit_risk.assessments WHERE case_id = $1 UNION ALL SELECT id FROM credit_risk.investigations WHERE case_id = $1",
            ["C-2084"],
          );
          if (history.rows.length)
            throw new Error(
              "Demo reset refused: investigation or assessment history exists",
            );
          await client.query(
            "DELETE FROM credit_risk.borrowers WHERE id = $1 AND synthetic = true",
            ["B-2084"],
          );
        }
        if (command === "reset-demo" || !exists.rows.length)
          await client.query(seed);
      });
    } finally {
      await database.close();
    }
  }
  console.info(`${command} completed`);
};
run().catch(() => {
  console.error(
    "Database setup failed; verify the direct connection, migration version, and reset guard.",
  );
  process.exitCode = 1;
});
