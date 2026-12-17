import { browser_user_agent } from "./upstream";
import { parseStreamOptions } from "./kodik";
import { parseSkipFromDict } from "./skipTimings";
import { mergeSkip } from "./skipTimings";
import type { SkipTimings, StreamOption } from "./types";

const default_gateway_base = "https://anixart.one/api/";

function gatewayBase(): string {
  const raw = process.env.ANIXART_GATEWAY_BASE || default_gateway_base;
  return raw.endsWith("/") ? raw : `${raw}/`;
}

function profileTokenHeader(auth_token: string, profile_id: number | null): string | null {
  if (profile_id != null && profile_id > 0) {
    return JSON.stringify({ id: profile_id, token: auth_token });
  }
  return JSON.stringify({ token: auth_token });
}

type GatewayResult = {
  options: StreamOption[];
  skip_timings: SkipTimings;
};

async function gatewayRequest(
  path: string,
  query: Record<string, string>,
  auth_token: string,
  profile_id: number | null,
  header_mode: "profile" | "bearer_only" | "omit",
): Promise<GatewayResult | null> {
  const url = new URL(path.replace(/^\//, ""), gatewayBase());
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);

  const headers: Record<string, string> = {
    "User-Agent": browser_user_agent,
    Referer: "https://anixart.one/",
    Origin: "https://anixart.one",
    Accept: "application/json, text/plain, */*",
  };
  if (header_mode !== "omit" && auth_token) {
    headers.Authorization = `Bearer ${auth_token}`;
    headers.Cookie = `auth_token=${auth_token}`;
    if (header_mode === "profile") {
      const profile_header = profileTokenHeader(auth_token, profile_id);
      if (profile_header) headers["X-Profile-Token"] = profile_header;
    }
  }

  const response = await fetch(url.toString(), { headers, cache: "no-store" });
  const text = await response.text();
  if (!response.ok || text.includes("<html") || text.includes("<!DOCTYPE")) return null;
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
  const root = (json.data && typeof json.data === "object" ? json.data : json) as Record<string, unknown>;
  const parsed_options = parseStreamOptions(root);
  const options = parsed_options.length ? parsed_options : parseStreamOptions(json);
  if (options.length === 0) return null;
  const skip = mergeSkip(parseSkipFromDict(root), parseSkipFromDict(json));
  return { options, skip_timings: skip };
}

export async function resolveKodikViaGateway(
  page_urls: string[],
  auth_token: string | null | undefined,
  profile_id: number | null,
): Promise<GatewayResult | null> {
  const token = auth_token?.trim() ?? "";
  const modes: Array<"profile" | "bearer_only" | "omit"> = token
    ? ["profile", "bearer_only", "omit"]
    : ["omit"];

  for (const page_url of page_urls) {
    if (!page_url.trim()) continue;
    const query = {
      url: page_url,
      fresh: String(Math.floor(Date.now() / 1000)),
      force_proxy: "1",
    };
    for (const mode of modes) {
      if (mode !== "omit" && !token) continue;
      const result = await gatewayRequest("anime/kodik-download-links", query, token, profile_id, mode);
      if (result) return result;
    }
  }
  return null;
}

export function proxyGatewayStreamUrl(absolute: string): string {
  return `/api/gateway/hls?url=${encodeURIComponent(absolute)}`;
}

export async function resolveLibriaViaGateway(page_url: string): Promise<GatewayResult | null> {
  const trimmed = page_url.trim();
  if (!trimmed) return null;
  return gatewayRequest("anime/libria-download-links", { url: trimmed }, "", null, "omit");
}