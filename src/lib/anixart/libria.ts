import { browser_user_agent } from "./upstream";
import { normalizeMediaUrl, playableMediaUrl } from "./kodik";
import { parseSkipFromHtml } from "./skipTimings";
import { resolveLibriaViaGateway } from "./mediaGateway";
import type { SkipTimings, StreamOption } from "./types";

export function isLibriaPage(url_string: string): boolean {
  const lower = url_string.toLowerCase();
  return (
    lower.includes("libria.fun") ||
    lower.includes("anilibria") ||
    lower.includes("anilib.one") ||
    lower.includes("anixart.libria")
  );
}

export function isLibriaSourceName(name: string | null | undefined): boolean {
  if (!name) return false;
  const lower = name.toLowerCase();
  return lower.includes("libria") || lower.includes("liberty") || lower.includes("anilibria");
}

export function libriaEpisodeIndex(page_url: string): number {
  try {
    const url = new URL(page_url);
    const ep = url.searchParams.get("ep") ?? url.searchParams.get("episode");
    return ep ? Number.parseInt(ep, 10) || 1 : 1;
  } catch {
    return 1;
  }
}

function extractFileLists(html: string): string[] {
  const pattern = /file\s*:\s*"([^"]+)"/g;
  const lists: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null) {
    const value = match[1];
    if (value.includes("m3u8") || value.includes("[")) lists.push(value);
  }
  return lists;
}

export function parseLibriaQualityList(raw: string): StreamOption[] {
  const unescaped = raw.replace(/\\\//g, "/").replace(/\\u0026/g, "&");
  const pattern = /\[(\d+p?)\](https?:\/\/[^\s,"]+)/g;
  const options: StreamOption[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(unescaped)) !== null) {
    let label = match[1];
    if (/^\d+$/.test(label)) label = `${label}p`;
    const stream_url = playableMediaUrl(normalizeMediaUrl(match[2]));
    if (!stream_url) continue;
    options.push({ id: label, label, stream_url });
  }
  return options.sort((a, b) => {
    const ha = Number.parseInt(a.label.replace(/\D/g, ""), 10) || 0;
    const hb = Number.parseInt(b.label.replace(/\D/g, ""), 10) || 0;
    return hb - ha;
  });
}

function parseLibriaPlaylist(html: string, episode_index: number): StreamOption[] {
  const lists = extractFileLists(html);
  if (lists.length === 0) return [];
  const index = Math.min(Math.max(episode_index - 1, 0), lists.length - 1);
  return parseLibriaQualityList(lists[index] ?? lists[0] ?? "");
}

export async function resolveLibriaFromIframe(page_url: string): Promise<{
  options: StreamOption[];
  skip_timings: SkipTimings;
} | null> {
  try {
    const response = await fetch(page_url, {
      headers: {
        "User-Agent": browser_user_agent,
        Referer: "https://anixart.libria.fun/",
        Origin: "https://anixart.libria.fun",
      },
      cache: "no-store",
    });
    const html = await response.text();
    if (!response.ok) return null;
    const options = parseLibriaPlaylist(html, libriaEpisodeIndex(page_url));
    if (options.length === 0) return null;
    return { options, skip_timings: parseSkipFromHtml(html) };
  } catch {
    return null;
  }
}

export function pickLibriaPageUrl(
  ...candidates: Array<string | null | undefined>
): string | null {
  const list = candidates
    .map((item) => item?.trim())
    .filter((item): item is string => Boolean(item));
  return list.find((url) => isLibriaPage(url)) ?? list[0] ?? null;
}

export async function resolveLibriaPlayback(page_urls: string[]): Promise<{
  options: StreamOption[];
  skip_timings: SkipTimings;
} | null> {
  const seen = new Set<string>();
  for (const raw of page_urls) {
    const page_url = raw.trim();
    if (!page_url || seen.has(page_url)) continue;
    seen.add(page_url);

    const gateway = await resolveLibriaViaGateway(page_url);
    if (gateway?.options.length) return gateway;

    if (isLibriaPage(page_url)) {
      const iframe = await resolveLibriaFromIframe(page_url);
      if (iframe?.options.length) return iframe;
    }
  }
  return null;
}