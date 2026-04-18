import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  checkDatabaseConnection,
  getDatabaseSummary,
  getDatabasePackageName,
} from "@whispr/db";

const app = new Hono();

app.use("*", cors());

app.get("/health", async (c) => {
  const databaseConnected = await checkDatabaseConnection();

  return c.json({
    ok: true,
    service: "api",
    databasePackage: getDatabasePackageName(),
    databaseConnected,
  });
});

app.get("/", (c) => {
  return c.json({
    message: "Whispr backend is running.",
    nextStep: "Add auth, servers, and messaging routes under apps/api/src.",
  });
});

app.get("/setup/summary", async (c) => {
  return c.json(await getDatabaseSummary());
});

const port = Number(process.env.PORT ?? 3001);

console.log(`API server listening on http://localhost:${port}`);

export default {
  port,
  fetch: app.fetch,
};
