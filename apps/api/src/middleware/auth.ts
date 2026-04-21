import type { MiddlewareHandler } from "hono";
import { clearSessionCookie, findActiveSessionUser, getSessionTokenFromCookie } from "../lib/auth";

export type AuthUser = {
  id: string;
  username: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type AuthVariables = {
  authUser: AuthUser;
  sessionToken: string;
};

export const requireAuth: MiddlewareHandler<{ Variables: AuthVariables }> = async (c, next) => {
  const sessionToken = getSessionTokenFromCookie(c);

  if (!sessionToken) {
    return c.json({ error: "Authentication required." }, 401);
  }

  const sessionUser = await findActiveSessionUser(sessionToken);

  if (!sessionUser) {
    clearSessionCookie(c);
    return c.json({ error: "Session is invalid or expired." }, 401);
  }

  c.set("authUser", sessionUser.user);
  c.set("sessionToken", sessionToken);

  await next();
};
