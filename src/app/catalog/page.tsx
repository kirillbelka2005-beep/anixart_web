"use client";

import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { apiGet, apiPost } from "@/lib/anixart/client";
import { appendUnique, emptyFilterBody, feed_page_size_hint } from "@/lib/anixart/feed";
import { parseCollection, parseList, parseReleaseSummary } from "@/lib/anixart/parsers";
import type { CollectionSummary, JsonDict, ReleaseSummary } from "@/lib/anixart/types";
import { CollectionCard } from "@/components/CollectionCard";
import { PageShell } from "@/components/PageShell";
import { ReleaseCard } from "@/components/ReleaseCard";
import { Section } from "@/components/Section";
import { useInfiniteScrollSentinel } from "@/hooks/useInfiniteScrollSentinel";
import { useTranslations } from "@/lib/intl/useTranslations";
import ui from "@/components/ui.module.scss";
import styles from "./catalog.module.scss";

export default function CatalogPage() {
  return (
    <Suspense
      fallback={
        <PageShell>
          <p className={ui.muted}>…</p>
        </PageShell>
      }
    >
      <CatalogContent />
    </Suspense>
  );
}

function CatalogContent() {
  const t = useTranslations();
  const search_params = useSearchParams();
  const initial_query = search_params.get("q") ?? search_params.get("query") ?? "";
  const [query, set_query] = useState(initial_query);
  const [results, set_results] = useState<ReleaseSummary[]>([]);
  const [results_page, set_results_page] = useState(0);
  const [results_can_more, set_results_can_more] = useState(false);
  const [searched, set_searched] = useState(Boolean(initial_query.trim()));
  const [collections, set_collections] = useState<CollectionSummary[]>([]);
  const [collections_page, set_collections_page] = useState(0);
  const [collections_can_more, set_collections_can_more] = useState(true);
  const [loading, set_loading] = useState(false);
  const [loading_more, set_loading_more] = useState(false);

  const run_search = useCallback(async (text: string, page: number, append: boolean) => {
    const trimmed = text.trim();
    if (trimmed.length < 2 && trimmed.length > 0) return;
    if (append) set_loading_more(true);
    else set_loading(true);
    try {
      let batch: ReleaseSummary[] = [];
      if (trimmed.length >= 2) {
        const json = await apiPost<JsonDict>(`search/releases/${page}`, { query: trimmed });
        batch = parseList(json, parseReleaseSummary);
      } else if (page === 0) {
        const json = await apiPost<JsonDict>(`filter/${page}`, emptyFilterBody(), "json", {
          extended_mode: "false",
        });
        batch = parseList(json, parseReleaseSummary);
      }
      set_results((prev) => (append ? appendUnique(prev, batch) : batch));
      set_results_page(page);
      set_results_can_more(batch.length >= feed_page_size_hint);
      set_searched(true);
    } catch {
      if (!append) set_results([]);
      set_results_can_more(false);
    } finally {
      set_loading(false);
      set_loading_more(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const json = await apiGet<JsonDict>("collection/all/0");
      set_collections(parseList(json, parseCollection));
      set_collections_page(0);
      set_collections_can_more(parseList(json, parseCollection).length >= feed_page_size_hint);
    })();
  }, []);

  useEffect(() => {
    set_query(initial_query);
    if (initial_query.trim().length >= 2) void run_search(initial_query, 0, false);
  }, [initial_query, run_search]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    const timer = window.setTimeout(() => {
      void run_search(trimmed, 0, false);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [query, run_search]);

  async function onSearch(event: FormEvent) {
    event.preventDefault();
    await run_search(query, 0, false);
  }

  async function load_more_collections() {
    if (!collections_can_more || loading_more) return;
    set_loading_more(true);
    try {
      const next = collections_page + 1;
      const json = await apiGet<JsonDict>(`collection/all/${next}`);
      const batch = parseList(json, parseCollection);
      set_collections((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...batch.filter((item) => !seen.has(item.id))];
      });
      set_collections_page(next);
      set_collections_can_more(batch.length >= feed_page_size_hint);
    } finally {
      set_loading_more(false);
    }
  }

  const load_more_results = useCallback(() => {
    if (!results_can_more || loading_more) return;
    void run_search(query, results_page + 1, true);
  }, [loading_more, query, results_can_more, results_page, run_search]);

  const results_sentinel = useInfiniteScrollSentinel(load_more_results, searched && results_can_more);
  const collections_sentinel = useInfiniteScrollSentinel(
    () => void load_more_collections(),
    !searched && collections_can_more,
  );

  return (
    <PageShell>
      <form className={`${ui.search} ${styles.search}`} onSubmit={onSearch}>
        <input
          className={ui.search_input}
          placeholder={t("search_placeholder")}
          value={query}
          autoFocus={search_params.get("focus") === "1"}
          onChange={(event) => {
            set_query(event.target.value);
            if (!event.target.value.trim()) set_searched(false);
          }}
        />
        <button className={ui.search_button} type="submit" disabled={loading}>
          {t("search")}
        </button>
      </form>
      <p className={styles.hint}>{t("search_hint")}</p>
      {searched ? (
        <>
          {loading && results.length === 0 ? (
            <p className={ui.muted}>{t("loading")}</p>
          ) : results.length > 0 ? (
            <div className={ui.grid}>
              {results.map((release) => (
                <ReleaseCard key={release.id} release={release} />
              ))}
            </div>
          ) : (
            <p className={ui.empty}>{t("search_empty")}</p>
          )}
          {loading_more ? <p className={ui.muted}>{t("loading")}</p> : null}
          <div ref={results_sentinel} className={styles.sentinel} />
        </>
      ) : (
        <Section title={t("collections")}>
          {collections.length > 0 ? (
            <div className={ui.collections}>
              {collections.map((item) => (
                <CollectionCard key={item.id} item={item} />
              ))}
            </div>
          ) : (
            <p className={ui.empty}>{t("empty")}</p>
          )}
          <div ref={collections_sentinel} className={styles.sentinel} />
        </Section>
      )}
    </PageShell>
  );
}