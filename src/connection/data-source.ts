import "reflect-metadata";
import { DataSource } from "typeorm";

import { databaseMigrations } from "@migrations/history";
import { underwritingEntities } from "@src/entities/index";
import type { DataSourceInput } from "@src/types/database.types";

export const createDataSource = ({ connectionString }: DataSourceInput) =>
  new DataSource({
    type: "postgres",
    url: connectionString,
    entities: underwritingEntities,
    synchronize: false,
    dropSchema: false,
    migrationsRun: false,
    migrations: databaseMigrations,
    migrationsTableName: "credit_risk_typeorm_migrations",
    migrationsTransactionMode: "all",
    logging: false,
    poolSize: 10,
    connectTimeoutMS: 10000,
    parseInt8: false,
    invalidWhereValuesBehavior: { null: "throw", undefined: "throw" },
    extra: { idleTimeoutMillis: 30000, query_timeout: 10000 },
    poolErrorHandler: () =>
      console.error("Unexpected idle database connection error"),
  });
