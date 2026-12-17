import { android_user_agent, default_api_base } from "./constants";
import { encodeForm } from "./form";
import { anixartRequestPath } from "./safeUrl";
import type { JsonDict } from "./types";

export function apiBase(): string {
  const raw = process.env.ANIXART_API_BASE || default_api_base;
  return raw.endsWith("/") ? raw : `${raw}/`;
}

export async function anixartFetch(options: {
  path: string;
  method?: string;
  token?: string | null;
  query?: Record<string, string>;
  json_body?: unknown;
  form_body?: Record<string, string>;
}): Promise<{ status: number; json: JsonDict; text: string }> {
  const method = options.method ?? "GET";
  const base = apiBase();
  const url = new URL(anixartRequestPath(options.path), base);
  if (url.origin !== new URL(base).origin) {
    throw new Error("bad path");
  }
  const is_auth = options.path.replace(/^\//, "").startsWith("auth/");
  if (options.token && !is_auth) {
    url.searchParams.set("token", options.token);
  }
  for (const [key, value] of Object.entries(options.query ?? {})) {
    url.searchParams.set(key, value);
  }
  const headers: Record<string, string> = {
    "User-Agent": android_user_agent,
    Accept: "application/json, text/plain, */*",
  };
  let body: string | undefined;
  if (options.form_body) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = encodeForm(options.form_body);
  } else if (options.json_body != null) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json_body);
  }
  const response = await fetch(url.toString(), {
    method,
    headers,
    body,
    cache: "no-store",
  });
  const text = await response.text();
  let json: JsonDict = {};
  try {
    json = JSON.parse(text) as JsonDict;
  } catch {
    json = { code: -1, raw: text.slice(0, 200) };
  }
  return { status: response.status, json, text };
}

export const browser_user_agent =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
