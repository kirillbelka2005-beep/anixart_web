import { browser_user_agent, anixartFetch } from "./upstream";
import {
  collectKodikPageCandidates,
  directStreamUrl,
  looksLikeKodikPage,
  parseFtorParams,
  parseFtorResponse,
  parseStreamOptions,
  stripAccessSignature,
  unwrapAnixmirai,
} from "./kodik";
import { encodeForm as encode_form } from "./form";
import { mergeSkip, parseSkipFromDict } from "./skipTimings";
import { isAllowedStreamUrl, isGatewayStreamUrl } from "./safeUrl";
import { isLibriaPage } from "./libria";
import { proxyGatewayStreamUrl, resolveKodikViaGateway } from "./mediaGateway";
import type { SkipTimings, StreamOption } from "./types";

export function mapStreamOptionsForClient(options: StreamOption[]): StreamOption[] {
  const mapped: StreamOption[] = [];
  for (const item of options) {
    try {
      mapped.push({ ...item, stream_url: rewritePlaybackStreamUrl(item.stream_url) });
    } catch {
      /* skip bad CDN */
    }
  }
  return mapped;
}

function proxyCdnStreamUrl(url: string): string {
  return `/api/hls?url=${encodeURIComponent(url)}`;
}

export function rewritePlaybackStreamUrl(raw: string): string {
  let normalized = unwrapAnixmirai(raw);
  if (normalized.startsWith("/api/anime/kodik-proxy") || normalized.startsWith("/api/anime/hls-proxy")) {
    normalized = `https://anixart.one${normalized}`;
  }
  if (isGatewayStreamUrl(normalized)) return proxyGatewayStreamUrl(normalized);
  if (!isAllowedStreamUrl(normalized)) {
    throw new Error(`CDN не в allowlist: ${new URL(normalized).hostname}`);
  }
  return proxyCdnStreamUrl(normalized);
}

async function fetchHtml(page_url: string): Promise<string> {
  const response = await fetch(page_url, {
    headers: {
      "User-Agent": browser_user_agent,
      Referer: "https://anixart.one/",
      Accept: "text/html,application/xhtml+xml",
    },
    cache: "no-store",
  });
  return response.text();
}

async function postFtor(params: NonNullable<ReturnType<typeof parseFtorParams>>, page_url: string): Promise<unknown> {
  const body = encode_form({
    d: params.d,
    d_sign: params.d_sign,
    pd: params.pd,
    pd_sign: params.pd_sign,
    ref: params.ref,
    ref_sign: params.ref_sign,
    bad_user: "false",
    cdn_is_working: "true",
    info: "{}",
    type: params.type,
    hash: params.hash,
    id: params.id,
  });
  const response = await fetch(`${params.origin}/ftor`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      Accept: "application/json, text/javascript, */*; q=0.01",
      "X-Requested-With": "XMLHttpRequest",
      "User-Agent": browser_user_agent,
      Origin: params.origin,
      Referer: page_url,
    },
    body,
    cache: "no-store",
  });
  const text = await response.text();
  if (text.includes("<html")) throw new Error("Kodik /ftor вернул HTML");
  return JSON.parse(text);
}

async function kodikVideoInfoEndpoint(token: string | null | undefined): Promise<string> {
  try {
    const toggles = await anixartFetch({ path: "config/toggles", token });
    const root = toggles.json;
    const keys = ["kodikVideoLinksUrl", "kodik_video_links_url", "kodikVideoInfoUrl"] as const;
    for (const key of keys) {
      const value = root[key];
      if (typeof value === "string" && value.startsWith("http")) return value;
    }
  } catch {
    /* default */
  }
  return "https://kodik.info/get-video-info";
}

async function fetchVideoInfo(endpoint: string, page_url: string): Promise<{ options: StreamOption[]; skip_timings: SkipTimings } | null> {
  const attempts: Array<{ method: string; url: string; body?: string }> = [
    {
      method: "POST",
      url: endpoint,
      body: encode_form({ link: page_url }),
    },
    {
      method: "GET",
      url: `${endpoint}${endpoint.includes("?") ? "&" : "?"}link=${encodeURIComponent(page_url)}`,
    },
  ];

  for (const attempt of attempts) {
    try {
      const response = await fetch(attempt.url, {
        method: attempt.method,
        headers: {
          "User-Agent": browser_user_agent,
          Referer: page_url,
          Origin: (() => {
            try {
              return new URL(page_url).origin;
            } catch {
              return "https://kodik.info";
            }
          })(),
          ...(attempt.body
            ? { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }
            : { Accept: "application/json" }),
        },
        body: attempt.body,
        cache: "no-store",
      });
      const text = await response.text();
      if (!response.ok || text.includes("<html")) continue;
      const json = JSON.parse(text) as Record<string, unknown>;
      const root = (json.data && typeof json.data === "object" ? json.data : json) as Record<string, unknown>;
      const options = parseStreamOptions(root).length ? parseStreamOptions(root) : parseStreamOptions(json);
      if (options.length === 0) continue;
      const skip = mergeSkip(parseSkipFromDict(root), parseSkipFromDict(json));
      return { options, skip_timings: skip };
    } catch {
      continue;
    }
  }
  return null;
}

export async function resolveKodikPlayback(options: {
  page_urls: string[];
  list_episode_url?: string | null;
  token?: string | null;
  profile_id?: number | null;
  skip_from_episode: SkipTimings;
  force_iframe?: boolean;
}): Promise<{ options: StreamOption[]; skip_timings: SkipTimings; source_page: string }> {
  const candidates = collectKodikPageCandidates(
    ...options.page_urls,
    options.list_episode_url ?? undefined,
  ).filter((page) => !isLibriaPage(page));
  if (candidates.length === 0) throw new Error("Нет URL Kodik");

  let last_error = "Kodik: нет потока";

  for (const page of candidates) {
    try {
      const html = await fetchHtml(page);
      const params = parseFtorParams(html, page);
      if (!params) throw new Error("Kodik: нет vInfo в HTML");
      const json = await postFtor(params, page);
      const parsed = parseFtorResponse(json, html);
      if (!parsed.options.length) throw new Error("Kodik /ftor без ссылок");
      if (parsed.options.length === 0) throw new Error("Kodik /ftor без доступных CDN");
      return {
        options: parsed.options,
        skip_timings: mergeSkip(parsed.skip_timings, options.skip_from_episode),
        source_page: page,
      };
    } catch (error) {
      last_error = error instanceof Error ? error.message : String(error);
    }
  }

  const endpoint = await kodikVideoInfoEndpoint(options.token);
  for (const page of candidates) {
    const via_info = await fetchVideoInfo(endpoint, stripAccessSignature(page));
    if (!via_info) continue;
    if (via_info.options.length === 0) continue;
    return {
      options: via_info.options,
      skip_timings: mergeSkip(via_info.skip_timings, options.skip_from_episode),
      source_page: page,
    };
  }

  const gateway = await resolveKodikViaGateway(candidates, options.token, options.profile_id ?? null);
  if (gateway) {
    if (gateway.options.length === 0) throw new Error("Шлюз: нет доступных потоков");
    return {
      options: gateway.options,
      skip_timings: mergeSkip(gateway.skip_timings, options.skip_from_episode),
      source_page: candidates[0] ?? "",
    };
  }

  throw new Error(last_error);
}

export function tryDirectPlayback(page_url: string, skip_from_episode: SkipTimings): {
  options: StreamOption[];
  skip_timings: SkipTimings;
  source_page: string;
} | null {
  const direct = directStreamUrl(unwrapAnixmirai(page_url));
  if (!direct || !isAllowedStreamUrl(direct)) return null;
  return {
    options: [{ id: "auto", label: "Авто", stream_url: proxyCdnStreamUrl(direct) }],
    skip_timings: skip_from_episode,
    source_page: page_url,
  };
}

export function shouldTryKodik(page_url: string, iframe: boolean): boolean {
  if (iframe) return true;
  const normalized = stripAccessSignature(unwrapAnixmirai(page_url));
  return looksLikeKodikPage(normalized);
}