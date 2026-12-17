import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { token_cookie } from "@/lib/anixart/constants";
import { anixartFetch, browser_user_agent } from "@/lib/anixart/upstream";
import { asDict } from "@/lib/anixart/json";
import { parseEpisode } from "@/lib/anixart/parsers";
import {
  directStreamUrl,
  isKodikPage,
  parseFtorParams,
  parseFtorResponse,
  playerPageCandidates,
} from "@/lib/anixart/kodik";
import { mergeSkip, parseSkipFromDict } from "@/lib/anixart/skipTimings";
import { isAllowedStreamUrl } from "@/lib/anixart/safeUrl";
import { encodeForm as encode_form } from "@/lib/anixart/form";
import type { StreamOption } from "@/lib/anixart/types";

function proxyStreamUrl(url: string): string {
  return `/api/hls?url=${encodeURIComponent(url)}`;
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

async function postFtor(params: ReturnType<typeof parseFtorParams>, page_url: string): Promise<unknown> {
  if (!params) throw new Error("no ftor params");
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

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    release_id?: number;
    source_id?: number;
    position?: number;
    page_url?: string;
  };
  const store = await cookies();
  const token = store.get(token_cookie)?.value;
  let page_url = body.page_url ?? "";
  let episode_name: string | null = null;
  let skip_from_episode = parseSkipFromDict(null);
  let use_iframe = false;
  if (body.release_id && body.source_id && body.position != null) {
    const target = await anixartFetch({
      path: `episode/target/${body.release_id}/${body.source_id}/${body.position}`,
      token,
    });
    const episode_dict = asDict(target.json.episode) ?? target.json;
    const episode = parseEpisode(episode_dict);
    page_url = episode?.url || page_url;
    episode_name = episode?.name ?? null;
    skip_from_episode = parseSkipFromDict(episode_dict);
    use_iframe = episode?.iframe === true;
  }
  if (!page_url) {
    return NextResponse.json({ error: "Нет URL серии" }, { status: 400 });
  }

  const direct = directStreamUrl(page_url);
  if (direct && isAllowedStreamUrl(direct)) {
    const options: StreamOption[] = [
      { id: "auto", label: "Авто", stream_url: proxyStreamUrl(direct) },
    ];
    return NextResponse.json({
      options,
      skip_timings: skip_from_episode,
      episode_name,
      source_page: page_url,
    });
  }

  const should_kodik = isKodikPage(page_url) || use_iframe;
  if (!should_kodik) {
    return NextResponse.json(
      { error: "Источник не поддерживается в веб-плеере (нужен Kodik или прямой HLS)" },
      { status: 502 },
    );
  }
  let last_error = "Kodik: нет потока";
  for (const page of playerPageCandidates(page_url)) {
    try {
      const html = await fetchHtml(page);
      const params = parseFtorParams(html, page);
      if (!params) throw new Error("Kodik: нет vInfo в HTML");
      const json = await postFtor(params, page);
      const parsed = parseFtorResponse(json, html);
      if (!parsed.options.length) throw new Error("Kodik /ftor без ссылок");
      const options: StreamOption[] = parsed.options.map((option) => ({
        ...option,
        stream_url: proxyStreamUrl(option.stream_url),
      }));
      return NextResponse.json({
        options,
        skip_timings: mergeSkip(parsed.skip_timings, skip_from_episode),
        episode_name,
        source_page: page,
      });
    } catch (error) {
      last_error = error instanceof Error ? error.message : String(error);
    }
  }
  return NextResponse.json({ error: last_error }, { status: 502 });
}
