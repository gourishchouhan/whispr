import { getApiUrl } from "./api";

export type AuthUser = {
  id: string;
  username: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

type AuthResponse = {
  user: AuthUser;
  wsToken?: string;
};

type SessionListResponse = {
  sessions: Array<{
    id: string;
    createdAt: string;
    expiresAt: string;
  }>;
};

async function readResponse<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => null)) as { error?: string } | T | null;

  if (!response.ok) {
    const message = data && typeof data === "object" && "error" in data ? data.error : "Request failed.";
    throw new Error(message);
  }

  return data as T;
}

export async function register(payload: {
  username: string;
  displayName: string;
  email: string;
  password: string;
}) {
  const response = await fetch(getApiUrl("/auth/register"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  return readResponse<AuthResponse>(response);
}

export async function login(payload: { emailOrUsername: string; password: string }) {
  const response = await fetch(getApiUrl("/auth/login"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify(payload),
  });

  return readResponse<AuthResponse>(response);
}

export async function logout() {
  const response = await fetch(getApiUrl("/auth/logout"), {
    method: "POST",
    credentials: "include",
  });

  return readResponse<{ ok: true }>(response);
}

export async function getCurrentUser() {
  const response = await fetch(getApiUrl("/auth/me"), {
    credentials: "include",
    cache: "no-store",
  });

  return readResponse<AuthResponse>(response);
}

export async function getSessions() {
  const response = await fetch(getApiUrl("/auth/sessions"), {
    credentials: "include",
    cache: "no-store",
  });

  return readResponse<SessionListResponse>(response);
}

export function getSessionTokenFromDocument(cookieName = "whispr_session") {
  if (typeof document === "undefined") {
    return null;
  }

  const cookies = document.cookie.split(";");

  for (const cookie of cookies) {
    const [name, ...rest] = cookie.trim().split("=");

    if (name === cookieName) {
      return rest.join("=");
    }
  }

  return null;
}
