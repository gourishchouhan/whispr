const DEFAULT_API_URL = "http://localhost:3001";

export function getApiBaseUrl() {
  return process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_API_URL;
}

export function getApiUrl(path: string) {
  return `${getApiBaseUrl()}${path}`;
}

export function getWebSocketBaseUrl() {
  const apiUrl = getApiBaseUrl();
  const url = new URL(apiUrl);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";

  return url.toString().replace(/\/$/, "");
}
