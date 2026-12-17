import type { ReleaseSummary } from "./types";

export type OngoingFilterBody = {
  genres: string[];
  is_genres_exclude_mode_enabled: boolean;
  profile_list_exclusions: number[];
  types: number[];
  country: string;
  category_id: number;
  status_id: number;
  sort: number;
};

export function ongoingFilterBody(): OngoingFilterBody {
  return {
    genres: [],
    is_genres_exclude_mode_enabled: false,
    profile_list_exclusions: [],
    types: [],
    country: "Япония",
    category_id: 1,
    status_id: 2,
    sort: 1,
  };
}

export function emptyFilterBody(): Record<string, unknown> {
  return {
    genres: [],
    is_genres_exclude_mode_enabled: false,
    profile_list_exclusions: [],
    types: [],
  };
}

export function mergeUniqueReleases(...lists: ReleaseSummary[][]): ReleaseSummary[] {
  const seen = new Set<number>();
  const result: ReleaseSummary[] = [];
  for (const list of lists) {
    for (const item of list) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      result.push(item);
    }
  }
  return result;
}

export function appendUnique(existing: ReleaseSummary[], batch: ReleaseSummary[]): ReleaseSummary[] {
  const seen = new Set(existing.map((item) => item.id));
  const unique = batch.filter((item) => !seen.has(item.id));
  return unique.length > 0 ? [...existing, ...unique] : existing;
}

export const feed_page_size_hint = 20;