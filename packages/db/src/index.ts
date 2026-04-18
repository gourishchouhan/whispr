const DATABASE_PACKAGE_NAME = "@whispr/db";

export function getDatabasePackageName() {
  return DATABASE_PACKAGE_NAME;
}

export const databaseNotes = {
  purpose: "Shared database layer for web, API, and a future mobile app.",
  nextStep: "Add your ORM, schema, and migrations in packages/db.",
} as const;
