import { Hono } from "hono";
import { cors } from "hono/cors";
import { getDatabasePackageName } from "@whispr/db";

const app = new Hono();

app.use("*", cors());

app.get("/health", (c) => {
  return c.json({
    ok: true,
    service: "api",
    databasePackage: getDatabasePackageName(),
  });
});

app.get("/", (c) => {
  return c.json({
    message: "Whispr backend is running.",
    nextStep: "Add your auth and chat routes under apps/api/src.",
  });
});

const port = Number(process.env.PORT ?? 3001);

console.log(`API server listening on http://localhost:${port}`);

export default {
  port,
  fetch: app.fetch,
};
