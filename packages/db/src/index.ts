const DATABASE_PACKAGE_NAME = "@whispr/db";

export {
  checkDatabaseConnection,
  createDb,
  createSqlClient,
  getDatabaseSummary,
  getDatabaseUrl,
} from "./client";
export * from "./schema";

export function getDatabasePackageName() {
  return DATABASE_PACKAGE_NAME;
}

export const databaseNotes = {
  purpose: "Shared PostgreSQL database layer for web, API, and a future mobile app.",
  orm: "Drizzle ORM",
  nextStep: "Generate the first migration and connect the API to the schema.",
} as const;
