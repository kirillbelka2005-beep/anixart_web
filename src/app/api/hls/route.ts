import { NextRequest } from "next/server";
import { browser_user_agent } from "@/lib/anixart/upstream";

function rewritePlaylist(body: string, base_url: string): string {
  return body
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) {
        if (trimmed.startsWith("#EXT-X-KEY") || trimmed.includes("URI=")) {
          return line.replace(/URI="([^"]+)"/g, (_match, uri: string) => {
            const absolute = new URL(uri, base_url).toString();
            return `URI="/api/hls?url=${encodeURIComponent(absolute)}"`;
          });
        }
        return line;
      }
      const absolute = new URL(trimmed, base_url).toString();
      return `/api/hls?url=${encodeURIComponent(absolute)}`;
    })
    .join("\n");
}

export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get("url");
  if (!url) return new Response("missing url", { status: 400 });
  const upstream = await fetch(url, {
    headers: {
      "User-Agent": browser_user_agent,
      Referer: "https://kodik.info/",
      Origin: "https://kodik.info",
    },
    cache: "no-store",
  });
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
