import { sessions, users } from "@whispr/db";
import { and, eq, gt, or } from "drizzle-orm";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Context } from "hono";
import { db } from "./db";

const DEFAULT_SESSION_COOKIE_NAME = "whispr_session";
const DEFAULT_SESSION_TTL_DAYS = 30;

type SessionRecord = {
  token: string;
  expiresAt: Date;
};

function getSessionCookieName() {
  return process.env.SESSION_COOKIE_NAME ?? DEFAULT_SESSION_COOKIE_NAME;
}

function getSessionTtlDays() {
  const rawValue = Number(process.env.SESSION_TTL_DAYS ?? DEFAULT_SESSION_TTL_DAYS);

  return Number.isFinite(rawValue) && rawValue > 0 ? rawValue : DEFAULT_SESSION_TTL_DAYS;
}

function getFrontendOrigin() {
  return process.env.FRONTEND_ORIGIN ?? "http://localhost:3000";
}

function isSecureCookie() {
  return getFrontendOrigin().startsWith("https://");
}

function generateSessionToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));

  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function getSessionExpiry() {
  const expiresAt = new Date();

  expiresAt.setDate(expiresAt.getDate() + getSessionTtlDays());

  return expiresAt;
}

export function getAuthCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    sameSite: "Lax" as const,
    secure: isSecureCookie(),
    path: "/",
    expires: expiresAt,
  };
}

export async function hashPassword(password: string) {
  return Bun.password.hash(password);
}

export async function verifyPassword(password: string, passwordHash: string) {
  return Bun.password.verify(password, passwordHash);
}

export async function createSession(userId: string): Promise<SessionRecord> {
  const token = generateSessionToken();
  const expiresAt = getSessionExpiry();

  await db.insert(sessions).values({
    userId,
    token,
    expiresAt,
  });

  return { token, expiresAt };
}

export function setSessionCookie(c: Context, session: SessionRecord) {
  setCookie(c, getSessionCookieName(), session.token, getAuthCookieOptions(session.expiresAt));
}

export function clearSessionCookie(c: Context) {
  deleteCookie(c, getSessionCookieName(), {
    path: "/",
  });
}

export function getSessionTokenFromCookie(c: Context) {
  return getCookie(c, getSessionCookieName());
}

export async function deleteSessionByToken(token: string) {
  await db.delete(sessions).where(eq(sessions.token, token));
}

export async function findUserByEmailOrUsername(emailOrUsername: string) {
  const normalizedValue = emailOrUsername.trim().toLowerCase();

  return db.query.users.findFirst({
    where: or(eq(users.email, normalizedValue), eq(users.username, normalizedValue)),
  });
}

export async function findActiveSessionUser(token: string) {
  const now = new Date();

  return db
    .select({
      user: {
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        email: users.email,
        avatarUrl: users.avatarUrl,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      },
      session: {
        id: sessions.id,
        userId: sessions.userId,
        token: sessions.token,
        expiresAt: sessions.expiresAt,
        createdAt: sessions.createdAt,
      },
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.token, token), gt(sessions.expiresAt, now)))
    .then((rows) => rows[0]);
}
