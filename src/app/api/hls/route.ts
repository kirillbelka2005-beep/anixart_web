import { NextRequest } from "next/server";
import { isAllowedKodikUrl } from "@/lib/anixart/safeUrl";
import { browser_user_agent } from "@/lib/anixart/upstream";

function proxyLine(absolute: string): string {
  if (!isAllowedKodikUrl(absolute)) return "";
  return `/api/hls?url=${encodeURIComponent(absolute)}`;
}

function rewritePlaylist(body: string, base_url: string): string {
  return body
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) {
        if (trimmed.startsWith("#EXT-X-KEY") || trimmed.includes("URI=")) {
          return line.replace(/URI="([^"]+)"/g, (_match, uri: string) => {
            const absolute = new URL(uri, base_url).toString();
            const proxied = proxyLine(absolute);
            return proxied ? `URI="${proxied}"` : `URI=""`;
          });
        }
        return line;
      }
      const absolute = new URL(trimmed, base_url).toString();
      const rewritten = proxyLine(absolute);
      return rewritten || trimmed;
    })
    .join("\n");
}

async function fetchAllowed(url: string): Promise<Response> {
  let current = url;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (!isAllowedKodikUrl(current)) {
      return new Response("forbidden url", { status: 400 });
    }
    const upstream = await fetch(current, {
      redirect: "manual",
      headers: {
        "User-Agent": browser_user_agent,
        Referer: "https://kodik.info/",
        Origin: "https://kodik.info",
      },
      cache: "no-store",
    });
    if (upstream.status >= 300 && upstream.status < 400) {
      const location = upstream.headers.get("location");
      if (!location) return upstream;
      current = new URL(location, current).toString();
      continue;
    }
    return upstream;
  }
  return new Response("too many redirects", { status: 502 });
}

export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get("url");
  if (!url || !isAllowedKodikUrl(url)) return new Response("forbidden url", { status: 400 });
  const upstream = await fetchAllowed(url);
  if (!upstream.ok) {
    return new Response("upstream error", { status: upstream.status || 502 });
  }
  const content_type = upstream.headers.get("content-type") || "application/octet-stream";
  if (content_type.includes("mpegurl") || url.includes(".m3u8") || url.includes("manifest")) {
    const text = await upstream.text();
    const rewritten = rewritePlaylist(text, url);
    return new Response(rewritten, {
      headers: {
        "Content-Type": "application/vnd.apple.mpegurl",
        "Cache-Control": "no-store",
      },
    });
  }
  const buffer = await upstream.arrayBuffer();
  return new Response(buffer, {
    headers: {
      "Content-Type": content_type,
      "Cache-Control": "public, max-age=60",
    },
  });
}
