import { count, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { channels, messages, servers, users } from "./schema";
import * as schema from "./schema";

export function getDatabaseUrl() {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set.");
  }

  return databaseUrl;
}

export function createSqlClient(connectionString = getDatabaseUrl()) {
  return postgres(connectionString, {
    max: 10,
    prepare: false,
  });
}

export function createDb(connectionString = getDatabaseUrl()) {
  const client = createSqlClient(connectionString);

  return drizzle(client, { schema });
}

export async function checkDatabaseConnection(connectionString = getDatabaseUrl()) {
  const db = createDb(connectionString);
  const result = await db.execute<{ connected: number }>(sql`select 1 as connected`);

  return result[0]?.connected === 1;
}

export async function getDatabaseSummary(connectionString = getDatabaseUrl()) {
  const db = createDb(connectionString);
  const [userCountRow, serverCountRow, channelCountRow, messageCountRow] = await Promise.all([
    db.select({ count: count() }).from(users),
    db.select({ count: count() }).from(servers),
    db.select({ count: count() }).from(channels),
    db.select({ count: count() }).from(messages),
  ]);

  return {
    users: userCountRow[0]?.count ?? 0,
    servers: serverCountRow[0]?.count ?? 0,
    channels: channelCountRow[0]?.count ?? 0,
    messages: messageCountRow[0]?.count ?? 0,
  };
}
