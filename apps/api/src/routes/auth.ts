import { sessions, users } from "@whispr/db";
import { eq, or } from "drizzle-orm";
import { Hono } from "hono";
import {
  clearSessionCookie,
  createSession,
  deleteSessionByToken,
  findUserByEmailOrUsername,
  getSessionTokenFromCookie,
  hashPassword,
  setSessionCookie,
  verifyPassword,
} from "../lib/auth";
import { db } from "../lib/db";
import { requireAuth, type AuthVariables } from "../middleware/auth";
import { createWebSocketToken } from "../lib/realtime";

type AppContext = {
  Variables: AuthVariables;
};

const auth = new Hono<AppContext>();

function sanitizeUser(user: typeof users.$inferSelect) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    email: user.email,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function isValidUsername(username: string) {
  return /^[a-z0-9_]{3,24}$/.test(username);
}

auth.post("/register", async (c) => {
  const body = await c.req.json().catch(() => null);

  if (!body || typeof body !== "object") {
    return c.json({ error: "Invalid request body." }, 400);
  }

  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!isValidUsername(username)) {
    return c.json({ error: "Username must be 3-24 characters using lowercase letters, numbers, or underscores." }, 400);
  }

  if (displayName.length < 2 || displayName.length > 50) {
    return c.json({ error: "Display name must be between 2 and 50 characters." }, 400);
  }

  if (!email.includes("@")) {
    return c.json({ error: "A valid email is required." }, 400);
  }

  if (password.length < 8) {
    return c.json({ error: "Password must be at least 8 characters." }, 400);
  }

  const existingUser = await db.query.users.findFirst({
    where: or(eq(users.email, email), eq(users.username, username)),
  });

  if (existingUser) {
    return c.json({ error: "A user with that email or username already exists." }, 409);
  }

  const passwordHash = await hashPassword(password);
  const createdUsers = await db
    .insert(users)
    .values({
      username,
      displayName,
      email,
      passwordHash,
    })
    .returning();

  const createdUser = createdUsers[0];

  if (!createdUser) {
    return c.json({ error: "Failed to create user." }, 500);
  }

  const session = await createSession(createdUser.id);
  setSessionCookie(c, session);

  return c.json({ user: sanitizeUser(createdUser) }, 201);
});

auth.post("/login", async (c) => {
  const body = await c.req.json().catch(() => null);

  if (!body || typeof body !== "object") {
    return c.json({ error: "Invalid request body." }, 400);
  }

  const emailOrUsername = typeof body.emailOrUsername === "string" ? body.emailOrUsername : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!emailOrUsername.trim() || !password) {
    return c.json({ error: "Email or username and password are required." }, 400);
  }

  const user = await findUserByEmailOrUsername(emailOrUsername);

  if (!user) {
    return c.json({ error: "Invalid credentials." }, 401);
  }

  const passwordMatches = await verifyPassword(password, user.passwordHash);

  if (!passwordMatches) {
    return c.json({ error: "Invalid credentials." }, 401);
  }

  const session = await createSession(user.id);
  setSessionCookie(c, session);

  return c.json({ user: sanitizeUser(user) });
});

auth.post("/logout", async (c) => {
  const sessionToken = getSessionTokenFromCookie(c);

  if (sessionToken) {
    await deleteSessionByToken(sessionToken);
  }

  clearSessionCookie(c);

  return c.json({ ok: true });
});

auth.get("/me", requireAuth, async (c) => {
  const authUser = c.get("authUser");
  const wsToken = createWebSocketToken(authUser.id);

  return c.json({ user: authUser, wsToken });
});

auth.get("/sessions", requireAuth, async (c) => {
  const activeSessions = await db.query.sessions.findMany({
    where: eq(sessions.userId, c.get("authUser").id),
    columns: {
      id: true,
      expiresAt: true,
      createdAt: true,
    },
  });

  return c.json({ sessions: activeSessions });
});

export { auth };
