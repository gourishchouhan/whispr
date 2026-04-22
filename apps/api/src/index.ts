import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  checkDatabaseConnection,
  getDatabaseSummary,
  getDatabasePackageName,
} from "@whispr/db";
import { auth } from "./routes/auth";
import { serverRoutes } from "./routes/servers";

const app = new Hono();
const frontendOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:3000";

app.use(
  "*",
  cors({
    origin: frontendOrigin,
    credentials: true,
  }),
);

app.route("/auth", auth);
app.route("/servers", serverRoutes);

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
    nextStep: "Build server, channel, and messaging routes on top of the auth layer.",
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
