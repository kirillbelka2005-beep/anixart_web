import { NextRequest } from "next/server";
import { readSession } from "@/lib/anixart/session";
import { browser_user_agent } from "@/lib/anixart/upstream";
import { isGatewayStreamUrl } from "@/lib/anixart/safeUrl";

function profileTokenHeader(auth_token: string, profile_id: number | null): string | null {
  if (profile_id != null && profile_id > 0) {
    return JSON.stringify({ id: profile_id, token: auth_token });
  }
  return JSON.stringify({ token: auth_token });
}

async function fetchGateway(url: string, token: string, profile_id: number | null): Promise<Response> {
  const headers: Record<string, string> = {
    "User-Agent": browser_user_agent,
    Referer: "https://anixart.one/",
    Origin: "https://anixart.one",
    Accept: "*/*",
    Authorization: `Bearer ${token}`,
    Cookie: `auth_token=${token}`,
  };
  const profile_header = profileTokenHeader(token, profile_id);
  if (profile_header) headers["X-Profile-Token"] = profile_header;

  return fetch(url, { headers, cache: "no-store", redirect: "follow" });
}

export async function GET(request: NextRequest) {
  const raw_url = request.nextUrl.searchParams.get("url");
  if (!raw_url || !isGatewayStreamUrl(raw_url)) {
    return new Response("forbidden url", { status: 400 });
  }
  const session = await readSession();
  if (!session?.token) {
    return new Response("auth required", { status: 401 });
  }

  const upstream = await fetchGateway(raw_url, session.token, session.profile_id);
  if (!upstream.ok) {
    return new Response("upstream error", { status: upstream.status || 502 });
  }

  const content_type = upstream.headers.get("content-type") || "application/octet-stream";
  if (content_type.includes("mpegurl") || raw_url.includes(".m3u8") || raw_url.includes("manifest")) {
    const text = await upstream.text();
    const base = raw_url.split("?")[0];
    const rewritten = text
      .split("\n")
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) return line;
        try {
          const absolute = new URL(trimmed, raw_url).toString();
          if (isGatewayStreamUrl(absolute)) {
            return `/api/gateway/hls?url=${encodeURIComponent(absolute)}`;
          }
          return trimmed;
        } catch {
          return line;
        }
      })
      .join("\n");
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