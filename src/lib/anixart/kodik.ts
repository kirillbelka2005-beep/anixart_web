import { isAllowedKodikUrl } from "./safeUrl";
import { parseSkipFromDict, parseSkipFromHtml, mergeSkip, emptySkipTimings } from "./skipTimings";
import type { SkipTimings, StreamOption } from "./types";

const kodik_hosts = ["kodikplayer", "kodik.biz", "aniqit"];

export function canonicalPlayerUrl(page_url: string): string {
  try {
    const url = new URL(page_url);
    const host = url.host.toLowerCase();
    if (kodik_hosts.some((item) => host.includes(item))) {
      url.protocol = "https:";
      url.host = "kodik.info";
    }
    return url.toString();
  } catch {
    return page_url;
  }
}

export function stripAccessSignature(page_url: string): string {
  try {
    const url = new URL(page_url);
    for (const key of ["d", "s", "ip"]) url.searchParams.delete(key);
    return url.toString();
  } catch {
    return page_url;
  }
}

export function playerPageCandidates(page_url: string): string[] {
  const signed = page_url.trim();
  const unsigned = stripAccessSignature(signed);
  const canonical = canonicalPlayerUrl(unsigned);
  return [...new Set([signed, unsigned, canonical].filter(Boolean))];
}

/** Страница плеера Kodik (как в iOS EpisodeRouter), не путать с allowlist CDN. */
export function looksLikeKodikPage(url: string): boolean {
  const lower = url.toLowerCase();
  return lower.includes("kodik") || lower.includes("aniqit") || lower.includes("kodikplayer");
}

export function isKodikPage(url: string): boolean {
  return looksLikeKodikPage(url);
}

export function unwrapAnixmirai(page_url: string): string {
  try {
    const parsed = new URL(page_url);
    const host = parsed.hostname.toLowerCase();
    if (!host.includes("anixmirai.com")) return page_url;
    const inner = parsed.searchParams.get("url");
    return inner && inner.trim() ? inner.trim() : page_url;
  } catch {
    return page_url;
  }
}

export function webPlayerUrl(page_url: string): string | null {
  let page = unwrapAnixmirai(page_url.trim());
  if (!page) return null;
  const stripped = stripAccessSignature(page);
  return canonicalPlayerUrl(stripped);
}

export function kodikWebPageUrl(episode_url: string | null | undefined, target_url: string | null | undefined): string[] {
  const raw = [episode_url, target_url].filter((item): item is string => Boolean(item?.trim()));
  const result: string[] = [];
  for (const item of raw) {
    const player = webPlayerUrl(item);
    if (player) result.push(player);
    result.push(stripAccessSignature(unwrapAnixmirai(item)));
  }
  return [...new Set(result.filter(Boolean))];
}

export function collectKodikPageCandidates(...pages: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const page of pages) {
    if (!page?.trim()) continue;
    for (const candidate of kodikWebPageUrl(page, page)) {
      for (const expanded of playerPageCandidates(candidate)) {
        if (seen.has(expanded)) continue;
        seen.add(expanded);
        out.push(expanded);
      }
    }
  }
  return out;
}

export function directStreamUrl(raw: string): string | null {
  const lower = raw.toLowerCase();
  if (
    !lower.includes(".m3u8") &&
    !lower.includes(".mp4") &&
    !lower.includes("manifest.m3u8") &&
    !lower.includes(":hls:")
  ) {
    return null;
  }
  return playableMediaUrl(raw);
}

export function rot(value: string, amount: number): string {
  return [...value]
    .map((character) => {
      const code = character.charCodeAt(0);
      const is_upper = code >= 65 && code <= 90;
      const is_lower = code >= 97 && code <= 122;
      if (!is_upper && !is_lower) return character;
      const base = is_upper ? 65 : 97;
      return String.fromCharCode(base + ((code - base + amount) % 26));
    })
    .join("");
}

export function decodeBase64String(value: string): string | null {
  const cleaned = value.replace(/-/g, "+").replace(/_/g, "/").replace(/\s/g, "");
  const pad = (4 - (cleaned.length % 4)) % 4;
  try {
    const text = Buffer.from(cleaned + "=".repeat(pad), "base64").toString("utf8").trim();
    return text || null;
  } catch {
    return null;
  }
}

export function normalizeMediaUrl(raw: string): string {
  let value = raw.trim();
  if (value.startsWith("//")) value = `https:${value}`;
  return value.replace(/\\\//g, "/");
}

export function playableMediaUrl(raw: string): string | null {
  let normalized = normalizeMediaUrl(raw);
  if (normalized.includes("kodik-proxy") || normalized.includes("hls-proxy")) {
    if (normalized.startsWith("/")) {
      normalized = `https://anixart.one${normalized}`;
    } else if (!normalized.includes("://")) {
      normalized = `https://anixart.one/${normalized.replace(/^\/+/, "")}`;
    }
  }
  try {
    const url = new URL(normalized);
    if (url.protocol === "http:" || url.protocol === "https:") return url.toString();
  } catch {
    return null;
  }
  return null;
}

export function decodeKodikSrc(raw: string): string {
  const trimmed = normalizeMediaUrl(raw);
  if (playableMediaUrl(trimmed)) return trimmed;
  for (const shifted of [rot(trimmed, 18), rot(trimmed, 8), rot(trimmed, 13), trimmed]) {
    const decoded = decodeBase64String(shifted);
    if (decoded && playableMediaUrl(decoded)) return playableMediaUrl(decoded)!;
  }
  return trimmed;
}

function stringValue(dict: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = dict[key];
    if (typeof value === "string" && value) return value;
  }
  return null;
}

function srcFromLinkValue(value: unknown): string | null {
  if (typeof value === "string" && value) return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const nested = srcFromLinkValue(item);
      if (nested) return nested;
    }
  }
  if (value && typeof value === "object") {
    const dict = value as Record<string, unknown>;
    return (
      stringValue(dict, ["ProxySrc", "proxySrc", "proxy_src", "ProxyURL", "src", "Src", "url", "URL", "href"])
    );
  }
  return null;
}

export function parseStreamOptions(dict: Record<string, unknown>): StreamOption[] {
  const collected: StreamOption[] = [];
  const links = dict.links;
  if (links && typeof links === "object" && !Array.isArray(links)) {
    const entries = Object.entries(links as Record<string, unknown>).sort((a, b) => {
      const num = (key: string) => Number.parseInt(key.replace(/p$/i, ""), 10) || 0;
      return num(b[0]) - num(a[0]);
    });
    for (const [key, value] of entries) {
      const src = srcFromLinkValue(value);
      if (!src) continue;
      const decoded = playableMediaUrl(decodeKodikSrc(src));
      if (!decoded) continue;
      collected.push({
        id: key,
        label: /^\d+$/.test(key) ? `${key}p` : key,
        stream_url: decoded,
      });
    }
  }
  return collected.filter((option, index, all) => all.findIndex((item) => item.stream_url === option.stream_url) === index);
}

export type KodikFtorParams = {
  type: string;
  id: string;
  hash: string;
  d: string;
  d_sign: string;
  pd: string;
  pd_sign: string;
  ref: string;
  ref_sign: string;
  origin: string;
};

function firstCapture(html: string, pattern: RegExp): string | null {
  const match = html.match(pattern);
  const value = match?.[1]?.trim();
  return value || null;
}

export function parsePlayerPath(page_url: string): { kind: string; id: string; hash: string } | null {
  try {
    const parts = new URL(page_url).pathname.split("/").filter(Boolean);
    if (parts.length < 3) return null;
    const kind = parts[0];
    if (!["seria", "serial", "video", "film"].includes(kind)) return null;
    return { kind, id: parts[1], hash: parts[2] };
  } catch {
    return null;
  }
}

export function parseFtorParams(html: string, page_url: string): KodikFtorParams | null {
  const path = parsePlayerPath(page_url);
  const type = firstCapture(html, /vInfo\.type\s*=\s*'([^']+)'/) ?? firstCapture(html, /videoInfo\.type\s*=\s*'([^']+)'/) ?? path?.kind;
  const id = firstCapture(html, /vInfo\.id\s*=\s*'([^']+)'/) ?? firstCapture(html, /videoInfo\.id\s*=\s*'([^']+)'/) ?? path?.id;
  const hash = firstCapture(html, /vInfo\.hash\s*=\s*'([^']+)'/) ?? firstCapture(html, /videoInfo\.hash\s*=\s*'([^']+)'/) ?? path?.hash;
  if (!type || !id || !hash) return null;
  let origin = "https://kodik.info";
  try {
    origin = `https://${new URL(page_url).host}`;
  } catch {
    /* keep default */
  }
  const ref_raw = firstCapture(html, /(?<![a-z_])ref\s*=\s*"([^"]+)"/) ?? firstCapture(html, /"ref"\s*:\s*"([^"]+)"/) ?? "";
  return {
    type,
    id,
    hash,
    d: firstCapture(html, /domain\s*=\s*"([^"]+)"/) ?? firstCapture(html, /"d"\s*:\s*"([^"]+)"/) ?? "",
    d_sign: firstCapture(html, /d_sign\s*=\s*"([^"]+)"/) ?? firstCapture(html, /"d_sign"\s*:\s*"([^"]+)"/) ?? "",
    pd:
      firstCapture(html, /(?<![a-z_])pd\s*=\s*"([^"]+)"/) ??
      firstCapture(html, /"pd"\s*:\s*"([^"]+)"/) ??
      (() => {
        try {
          return new URL(page_url).host;
        } catch {
          return "kodik.info";
        }
      })(),
    pd_sign: firstCapture(html, /pd_sign\s*=\s*"([^"]+)"/) ?? firstCapture(html, /"pd_sign"\s*:\s*"([^"]+)"/) ?? "",
    ref: decodeURIComponent(ref_raw),
    ref_sign: firstCapture(html, /ref_sign\s*=\s*"([^"]+)"/) ?? firstCapture(html, /"ref_sign"\s*:\s*"([^"]+)"/) ?? "",
    origin,
  };
}

export function parseFtorResponse(data: unknown, html: string): { options: StreamOption[]; skip_timings: SkipTimings } {
  const json = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const root = (json.data && typeof json.data === "object" ? json.data : json) as Record<string, unknown>;
  let skip = mergeSkip(parseSkipFromDict(root), parseSkipFromDict(json));
  skip = mergeSkip(skip, parseSkipFromHtml(html));
  return {
    options: parseStreamOptions(root).length ? parseStreamOptions(root) : parseStreamOptions(json),
    skip_timings: skip,
  };
}

export { emptySkipTimings };
