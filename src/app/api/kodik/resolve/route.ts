import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { token_cookie, profile_id_cookie } from "@/lib/anixart/constants";
import { anixartFetch } from "@/lib/anixart/upstream";
import { asDict, pageRows } from "@/lib/anixart/json";
import { parseEpisode, parseList, parseSource } from "@/lib/anixart/parsers";
import { mergeSkip, parseSkipFromDict } from "@/lib/anixart/skipTimings";
import {
  kodikWebPageUrl,
  looksLikeKodikPage,
  stripAccessSignature,
  unwrapAnixmirai,
} from "@/lib/anixart/kodik";
import {
  isLibriaPage,
  isLibriaSourceName,
  pickLibriaPageUrl,
  resolveLibriaPlayback,
} from "@/lib/anixart/libria";
import { mapStreamOptionsForClient, resolveKodikPlayback, tryDirectPlayback } from "@/lib/anixart/resolveKodik";

function mapGatewayResponse(
  gateway: { options: import("@/lib/anixart/types").StreamOption[]; skip_timings: import("@/lib/anixart/types").SkipTimings },
  skip_from_episode: ReturnType<typeof parseSkipFromDict>,
  episode_name: string | null,
  source_page: string,
) {
  const options = mapStreamOptionsForClient(gateway.options);
  if (options.length === 0) return null;
  return NextResponse.json({
    options,
    skip_timings: mergeSkip(gateway.skip_timings, skip_from_episode),
    episode_name,
    source_page,
  });
}

export async function POST(request: NextRequest) {
  let body: {
    release_id?: number;
    source_id?: number;
    position?: number;
    page_url?: string;
    type_id?: number;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Некорректное тело запроса" }, { status: 400 });
  }

  const store = await cookies();
  const token = store.get(token_cookie)?.value;
  const profile_id_raw = store.get(profile_id_cookie)?.value;
  const profile_id = profile_id_raw ? Number.parseInt(profile_id_raw, 10) || null : null;

  const release_id = Number(body.release_id);
  const source_id = Number(body.source_id);
  const position = Number(body.position);

  if (!Number.isFinite(release_id) || !Number.isFinite(source_id) || !Number.isFinite(position)) {
    return NextResponse.json({ error: "Укажите release_id, source_id и position" }, { status: 400 });
  }

  let page_url = body.page_url ?? "";
  let list_episode_url: string | null = null;
  let episode_name: string | null = null;
  let skip_from_episode = parseSkipFromDict(null);
  let use_iframe = false;
  let source_name: string | null = null;

  try {
    const target = await anixartFetch({
      path: `episode/target/${release_id}/${source_id}/${position}`,
      token,
    });
    const episode_dict = asDict(target.json.episode) ?? target.json;
    const episode = parseEpisode(episode_dict);
    page_url = episode?.url || page_url;
    episode_name = episode?.name ?? null;
    skip_from_episode = parseSkipFromDict(episode_dict);
    use_iframe = episode?.iframe === true;

    if (body.type_id) {
      try {
        const sources_json = await anixartFetch({
          path: `episode/${release_id}/${body.type_id}`,
          token,
        });
        source_name =
          parseList(sources_json.json, parseSource).find((item) => item.id === source_id)?.name ?? null;

        const list = await anixartFetch({
          path: `episode/${release_id}/${body.type_id}/${source_id}`,
          token,
        });
        for (const row of pageRows(list.json)) {
          const dict = asDict(row);
          if (!dict) continue;
          const item = parseEpisode(dict);
          if (item?.position === position && item.url) {
            list_episode_url = item.url;
            break;
          }
        }
      } catch {
        /* optional */
      }
    }
  } catch {
    return NextResponse.json({ error: "Не удалось получить URL серии" }, { status: 502 });
  }

  if (!page_url) {
    return NextResponse.json({ error: "Нет URL серии" }, { status: 400 });
  }

  const cleaned = unwrapAnixmirai(page_url);
  const unsigned = stripAccessSignature(cleaned);

  const direct = tryDirectPlayback(unsigned, skip_from_episode);
  if (direct) {
    return NextResponse.json({ ...direct, episode_name });
  }

  const libria_candidates = [...new Set([unsigned, list_episode_url, cleaned].filter(Boolean))] as string[];
  const libria_mode =
    isLibriaSourceName(source_name) || libria_candidates.some((url) => isLibriaPage(url));

  if (libria_mode) {
    const libria_page =
      pickLibriaPageUrl(list_episode_url, unsigned, cleaned, page_url) ?? unsigned;
    const resolve_urls = [...new Set([libria_page, ...libria_candidates])];
    const libria = await resolveLibriaPlayback(resolve_urls);
    if (!libria) {
      return NextResponse.json(
        { error: "Не удалось открыть поток AniLiberty / Libria" },
        { status: 502 },
      );
    }
    const response = mapGatewayResponse(libria, skip_from_episode, episode_name, libria_page);
    if (response) return response;
    return NextResponse.json({ error: "Libria: нет доступных потоков" }, { status: 502 });
  }

  const page_urls = kodikWebPageUrl(list_episode_url, unsigned);
  const kodik_hint =
    use_iframe || looksLikeKodikPage(unsigned) || page_urls.some((url) => looksLikeKodikPage(url));
  if (!kodik_hint) {
    return NextResponse.json({ error: "Источник не поддерживается в веб-плеере" }, { status: 502 });
  }

  try {
    const resolved = await resolveKodikPlayback({
      page_urls: [unsigned, cleaned, ...page_urls],
      list_episode_url,
      token,
      profile_id,
      skip_from_episode,
      force_iframe: use_iframe,
    });
    const options = mapStreamOptionsForClient(resolved.options);
    if (options.length === 0) {
      return NextResponse.json({ error: "Kodik: нет доступных потоков" }, { status: 502 });
    }
    return NextResponse.json({
      options,
      skip_timings: resolved.skip_timings,
      episode_name,
      source_page: resolved.source_page,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Kodik: нет потока";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}