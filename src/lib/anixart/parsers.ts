import {
  apiCode,
  asDict,
  asDictArray,
  pageRows,
  parseBoolValue,
  parseDouble,
  parseIntValue,
  parsePlaybackSeconds,
  releaseDictionary,
  screenshotUrl,
} from "./json";
import { qr_sign_in_origin } from "./constants";
import type {
  CollectionSummary,
  DubberType,
  EpisodeItem,
  EpisodeSource,
  JsonDict,
  ProfileSummary,
  QrAuthSession,
  ReleaseDetail,
  ReleaseSummary,
  WatchHistoryItem,
} from "./types";

export function displayTitle(release: ReleaseSummary): string {
  if (release.title_ru) return release.title_ru;
  return release.title_original ?? "Без названия";
}

export function parseReleaseSummary(item: JsonDict): ReleaseSummary | null {
  const dict = releaseDictionary(item);
  const id = parseIntValue(dict.id);
  if (id == null) return null;
  const status = asDict(dict.status);
  return {
    id,
    title_ru: typeof dict.title_ru === "string" ? dict.title_ru : null,
    title_original: typeof dict.title_original === "string" ? dict.title_original : null,
    image: typeof dict.image === "string" ? dict.image : null,
    description: typeof dict.description === "string" ? dict.description : null,
    grade: parseDouble(dict.grade),
    episodes_total: parseIntValue(dict.episodes_total),
    episodes_released: parseIntValue(dict.episodes_released),
    year: typeof dict.year === "string" ? dict.year : dict.year != null ? String(dict.year) : null,
    genres: typeof dict.genres === "string" ? dict.genres : null,
    country: typeof dict.country === "string" ? dict.country : null,
    studio: typeof dict.studio === "string" ? dict.studio : null,
    status_name: typeof status?.name === "string" ? status.name : null,
  };
}

export function parseReleaseDetail(dict: JsonDict): ReleaseDetail | null {
  const summary = parseReleaseSummary(dict);
  if (!summary) return null;
  const hashes = Array.isArray(dict.screenshots)
    ? dict.screenshots.filter((item): item is string => typeof item === "string")
    : [];
  return {
    summary,
    screenshots: hashes.map(screenshotUrl),
    director: typeof dict.director === "string" ? dict.director : null,
    author: typeof dict.author === "string" ? dict.author : null,
    is_favorite: parseBoolValue(dict.is_favorite) ?? false,
    profile_list_status: parseIntValue(dict.profile_list_status ?? dict.list_status ?? dict.profileListStatus),
  };
}

export function parseProfile(dict: JsonDict): ProfileSummary | null {
  const id = parseIntValue(dict.id);
  if (id == null) return null;
  return {
    id,
    login: typeof dict.login === "string" ? dict.login : null,
    avatar: typeof dict.avatar === "string" ? dict.avatar : null,
    status: typeof dict.status === "string" ? dict.status : null,
    watching_count: parseIntValue(dict.watching_count),
    plan_count: parseIntValue(dict.plan_count),
    completed_count: parseIntValue(dict.completed_count),
    hold_on_count: parseIntValue(dict.hold_on_count),
    dropped_count: parseIntValue(dict.dropped_count),
    favorite_count: parseIntValue(dict.favorite_count),
  };
}

export function parseWatchHistoryItem(dict: JsonDict): WatchHistoryItem | null {
  const release = parseReleaseSummary(dict);
  if (!release) return null;
  const release_dict = releaseDictionary(dict);
  const episode =
    asDict(dict.episode) ??
    asDict(dict.last_view_episode) ??
    asDict(dict.lastViewEpisode) ??
    asDict(release_dict.last_view_episode) ??
    asDict(release_dict.lastViewEpisode) ??
    asDict(release_dict.episode);
  const source = asDict(dict.source) ?? asDict(episode?.source);
  const type = asDict(dict.type) ?? asDict(dict.dubber);
  return {
    release,
    episode_position: parseIntValue(
      episode?.position ?? dict.episode_position ?? dict.position ?? release_dict.last_view_episode_position,
    ),
    episode_name: typeof episode?.name === "string" ? episode.name : null,
    dubber_name: typeof type?.name === "string" ? type.name : null,
    source_name: typeof source?.name === "string" ? source.name : null,
    playback_seconds: parsePlaybackSeconds(dict.playback_seconds ?? dict.time ?? episode?.time),
  };
}

export function parseCollection(dict: JsonDict): CollectionSummary | null {
  const id = parseIntValue(dict.id);
  if (id == null) return null;
  return {
    id,
    title: typeof dict.title === "string" ? dict.title : typeof dict.name === "string" ? dict.name : null,
    image: typeof dict.image === "string" ? dict.image : typeof dict.poster === "string" ? dict.poster : null,
    description: typeof dict.description === "string" ? dict.description : null,
    releases_count: parseIntValue(dict.releases_count ?? dict.count),
  };
}

export function parseDubber(dict: JsonDict): DubberType | null {
  const id = parseIntValue(dict.id);
  if (id == null) return null;
  return { id, name: typeof dict.name === "string" ? dict.name : null };
}

export function parseSource(dict: JsonDict): EpisodeSource | null {
  const id = parseIntValue(dict.id);
  if (id == null) return null;
  return {
    id,
    name: typeof dict.name === "string" ? dict.name : null,
    episodes_count: parseIntValue(dict.episodes_count),
  };
}

export function parseEpisode(dict: JsonDict): EpisodeItem | null {
  const position = parseIntValue(dict.position);
  if (position == null) return null;
  const release_id = parseIntValue(dict.releaseId) ?? 0;
  const source_id = parseIntValue(dict.sourceId) ?? 0;
  return {
    id: parseIntValue(dict.id) ?? release_id * 100_000 + source_id * 1_000 + position,
    position,
    name: typeof dict.name === "string" ? dict.name : null,
    url: typeof dict.url === "string" ? dict.url : null,
    is_watched: parseBoolValue(dict.is_watched ?? dict.watched),
    iframe: parseBoolValue(dict.iframe),
  };
}

export function parseList<T>(root: JsonDict, map: (item: JsonDict) => T | null): T[] {
  return pageRows(root).map(map).filter((item): item is T => item != null);
}

export function parseQrSession(root: JsonDict): Omit<QrAuthSession, "qr_data_url" | "sign_in_url"> {
  if (apiCode(root) !== 0) {
    throw new Error(qrAuthMessage(apiCode(root)));
  }
  const key = typeof root.key === "string" ? root.key : "";
  const secret = typeof root.secret === "string" ? root.secret : "";
  const pin = typeof root.pin === "string" ? root.pin : "";
  if (!key || !secret || !pin) throw new Error("QR session без key/secret/pin");
  return {
    key,
    secret,
    pin,
    expires_in: parseIntValue(root.expires_in) ?? 600,
    poll_interval: parseIntValue(root.poll_interval) ?? 3,
  };
}

export function qrSignInUrl(key: string): string {
  return `${qr_sign_in_origin}?key=${encodeURIComponent(key)}`;
}

export function qrAuthMessage(code: number): string {
  switch (code) {
    case 2:
      return "QR-сессия истекла. Создай код заново.";
    case 3:
      return "Вход по QR отклонён на другом устройстве.";
    case 4:
      return "Слишком много попыток PIN.";
    case 5:
      return "Неверный PIN.";
    case 6:
      return "Слишком много запросов QR.";
    default:
      return `Ошибка QR-входа (${code})`;
  }
}

export function parseSignInToken(root: JsonDict): {
  token: string;
  profile: ProfileSummary | null;
} | null {
  if (apiCode(root) !== 0) return null;
  const token_dict = asDict(root.profileToken) ?? asDict(root.profile_token);
  const token = typeof token_dict?.token === "string" ? token_dict.token.trim() : "";
  if (!token) return null;
  const profile = asDict(root.profile);
  return { token, profile: profile ? parseProfile(profile) : null };
}

export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function historyCaption(item: WatchHistoryItem): string {
  const parts: string[] = [];
  if (item.episode_position != null) parts.push(`Серия ${item.episode_position}`);
  else if (item.episode_name) parts.push(item.episode_name);
  if (item.playback_seconds && item.playback_seconds > 0) parts.push(formatTime(item.playback_seconds));
  return parts.join(" • ");
}

export function asDictSafe(value: unknown): JsonDict {
  return asDict(value) ?? {};
}
