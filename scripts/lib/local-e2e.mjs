import fs from "node:fs";
import path from "node:path";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Ensures an E2E target URL is strictly loopback HTTP without embedded credentials or path.
 * Never allows external or production hosts.
 */
export function assertLocalBaseUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") {
    throw new Error("E2E_BASE_URL_MISSING");
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("E2E_BASE_URL_INVALID");
  }

  if (parsed.protocol !== "http:") {
    throw new Error("E2E_BASE_URL_PROTOCOL_NOT_LOCAL_HTTP");
  }

  if (!LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error("E2E_BASE_URL_NOT_LOOPBACK");
  }

  if (parsed.username || parsed.password) {
    throw new Error("E2E_BASE_URL_HAS_CREDENTIALS");
  }

  if (parsed.pathname !== "/" && parsed.pathname !== "") {
    throw new Error("E2E_BASE_URL_HAS_PATH");
  }

  return parsed.origin;
}

/**
 * Reads fictitious local development accounts from .env.local.accounts without logging values.
 */
export function loadFictitiousAccounts(cwd = process.cwd()) {
  const filePath = path.join(cwd, ".env.local.accounts");
  if (!fs.existsSync(filePath)) {
    return null;
  }

  const map = {};
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    map[key] = val;
  }

  return {
    titular:
      map.E2E_TITULAR_EMAIL && map.E2E_TITULAR_PASSWORD
        ? { email: map.E2E_TITULAR_EMAIL, password: map.E2E_TITULAR_PASSWORD }
        : null,
    secretary:
      map.E2E_SECRETARY_EMAIL && map.E2E_SECRETARY_PASSWORD
        ? { email: map.E2E_SECRETARY_EMAIL, password: map.E2E_SECRETARY_PASSWORD }
        : null,
    patient:
      map.E2E_PATIENT_EMAIL && map.E2E_PATIENT_PASSWORD
        ? { email: map.E2E_PATIENT_EMAIL, password: map.E2E_PATIENT_PASSWORD }
        : null,
    accountTest:
      map.E2E_ACCOUNT_EMAIL && map.E2E_ACCOUNT_PASSWORD
        ? { email: map.E2E_ACCOUNT_EMAIL, password: map.E2E_ACCOUNT_PASSWORD }
        : map.E2E_PATIENT_EMAIL && map.E2E_PATIENT_PASSWORD
          ? { email: map.E2E_PATIENT_EMAIL, password: map.E2E_PATIENT_PASSWORD }
          : null,
  };
}

/**
 * Minimal HTTP client with in-memory cookie jar and optional Retry-After backoff on 429.
 */
export function createCookieClient(baseOrigin) {
  const origin = assertLocalBaseUrl(baseOrigin);
  const cookies = new Map();

  function captureCookies(headers) {
    const setCookies =
      typeof headers.getSetCookie === "function"
        ? headers.getSetCookie()
        : headers.get("set-cookie")
          ? [headers.get("set-cookie")]
          : [];

    for (const raw of setCookies) {
      if (!raw) continue;
      const firstPart = raw.split(";")[0];
      const eq = firstPart.indexOf("=");
      if (eq <= 0) continue;
      const name = firstPart.slice(0, eq).trim();
      const value = firstPart.slice(eq + 1).trim();
      if (!value || raw.toLowerCase().includes("max-age=0")) {
        cookies.delete(name);
      } else {
        cookies.set(name, value);
      }
    }
  }

  function cookieHeader() {
    return Array.from(cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }

  async function request(pathname, options = {}) {
    const {
      method = "GET",
      body,
      includeOrigin = true,
      redirect = "manual",
      retryOn429 = false,
      extraHeaders = {},
    } = options;

    let attempts = 0;
    while (true) {
      attempts += 1;
      const headers = new Headers(extraHeaders);
      if (includeOrigin && method !== "GET" && method !== "HEAD") {
        headers.set("Origin", origin);
      }
      const jar = cookieHeader();
      if (jar) {
        headers.set("Cookie", jar);
      }
      let payload;
      if (body !== undefined) {
        headers.set("Content-Type", "application/json");
        payload = typeof body === "string" ? body : JSON.stringify(body);
      }

      const response = await fetch(`${origin}${pathname}`, {
        method,
        headers,
        body: payload,
        redirect,
      });

      captureCookies(response.headers);

      if (response.status === 429 && retryOn429 && attempts <= 3) {
        const rawRetry =
          response.headers.get("x-retry-after") ??
          response.headers.get("retry-after") ??
          "61";
        const retryHeader = Number(rawRetry);
        const waitMs = Math.min(65_000, Math.max(2000, (Number.isFinite(retryHeader) ? retryHeader : 61) * 1000 + 1000));
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        continue;
      }

      return response;
    }
  }

  return { origin, request, hasCookies: () => cookies.size > 0 };
}
