import { apiGet, apiPost } from "./client";
import { emptyFilterBody } from "./feed";
import { parseList, parseReleaseSummary, splitGenres } from "./parsers";
import type { JsonDict, ReleaseSummary } from "./types";

export async function fetchRelatedReleases(
  release_id: number,
  related_id: number | null,
  embedded: ReleaseSummary[],
): Promise<ReleaseSummary[]> {
  let collected = embedded.filter((item) => item.id !== release_id);
  if (collected.length > 0) return collected;

  if (related_id != null) {
    try {
      const json = await apiGet<JsonDict>(`related/${related_id}/0`);
      collected = parseList(json, parseReleaseSummary).filter((item) => item.id !== release_id);
      if (collected.length > 0) return collected;
    } catch {
      /* fallback */
    }
  }

  try {
    const json = await apiGet<JsonDict>(`related/release/${release_id}/0`);
    collected = parseList(json, parseReleaseSummary).filter((item) => item.id !== release_id);
    if (collected.length > 0) return collected;
  } catch {
    /* fallback */
  }

  try {
    const json = await apiGet<JsonDict>(`release/${release_id}/related`);
    return parseList(json, parseReleaseSummary).filter((item) => item.id !== release_id);
  } catch {
    return [];
  }
}

export async function fetchSimilarReleases(release: ReleaseSummary): Promise<ReleaseSummary[]> {
  const genres = splitGenres(release.genres).slice(0, 3);
  if (genres.length === 0) return [];
  const body = {
    ...emptyFilterBody(),
    genres,
    sort: 1,
  };
  const json = await apiPost<JsonDict>("filter/0", body, "json", { extended_mode: "false" });
  return parseList(json, parseReleaseSummary)
    .filter((item) => item.id !== release.id)
    .slice(0, 18);
}

export async function fetchDiscoverRecommendations(release_id: number): Promise<ReleaseSummary[]> {
  try {
    const json = await apiPost<JsonDict>("discover/recommendations/0", {}, "json", { previous_page: "0" });
    return parseList(json, parseReleaseSummary)
      .filter((item) => item.id !== release_id)
      .slice(0, 18);
  } catch {
    return [];
  }
}