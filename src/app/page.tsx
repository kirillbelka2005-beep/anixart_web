"use client";

import { useCallback, useEffect, useState } from "react";
import { apiGet, apiPost } from "@/lib/anixart/client";
import { appendUnique, feed_page_size_hint, mergeUniqueReleases, ongoingFilterBody } from "@/lib/anixart/feed";
import { parseList, parseReleaseSummary, parseWatchHistoryItem } from "@/lib/anixart/parsers";
import type { JsonDict, ReleaseSummary, WatchHistoryItem } from "@/lib/anixart/types";
import { ContinueBanner } from "@/components/ContinueBanner";
import { PageShell } from "@/components/PageShell";
import { ReleaseCard } from "@/components/ReleaseCard";
import { SkeletonRow } from "@/components/SkeletonRow";
import { useInfiniteScrollSentinel } from "@/hooks/useInfiniteScrollSentinel";
import { useTranslations } from "@/lib/intl/useTranslations";
import ui from "@/components/ui.module.scss";
import styles from "./home.module.scss";

type FeedTab = "latest" | "ongoing" | "recommendations";

export default function HomePage() {
  const t = useTranslations();
  const [tab, set_tab] = useState<FeedTab>("latest");
  const [items, set_items] = useState<ReleaseSummary[]>([]);
  const [page, set_page] = useState(0);
  const [can_load_more, set_can_load_more] = useState(true);
  const [loading, set_loading] = useState(true);
  const [loading_more, set_loading_more] = useState(false);
  const [history, set_history] = useState<WatchHistoryItem[]>([]);
  const [ready_history, set_ready_history] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const hist = await apiGet<JsonDict>("history/0");
        set_history(parseList(hist, parseWatchHistoryItem));
      } catch {
        set_history([]);
      } finally {
        set_ready_history(true);
      }
    })();
  }, []);

  const load_batch = useCallback(
    async (feed_tab: FeedTab, feed_page: number, append: boolean) => {
      if (append) set_loading_more(true);
      else set_loading(true);
      try {
        let batch: ReleaseSummary[] = [];
        if (feed_tab === "latest") {
          if (feed_page === 0) {
            const [disc, watch] = await Promise.all([
              apiPost<JsonDict>("discover/discussing", {}).catch(() => ({} as JsonDict)),
              apiPost<JsonDict>("discover/watching/0", {}).catch(() => ({} as JsonDict)),
            ]);
            batch = mergeUniqueReleases(
              parseList(disc, parseReleaseSummary),
              parseList(watch, parseReleaseSummary),
            );
          } else {
            const watch = await apiPost<JsonDict>(`discover/watching/${feed_page}`, {});
            batch = parseList(watch, parseReleaseSummary);
          }
        } else if (feed_tab === "ongoing") {
          const json = await apiPost<JsonDict>(`filter/${feed_page}`, ongoingFilterBody(), "json", {
            extended_mode: "false",
          });
          batch = parseList(json, parseReleaseSummary);
        } else {
          const json = await apiPost<JsonDict>(
            `discover/recommendations/${feed_page}`,
            {},
            "json",
            { previous_page: String(feed_page === 0 ? 0 : feed_page - 1) },
          );
          batch = parseList(json, parseReleaseSummary);
        }

        set_items((prev) => {
          const next = append ? appendUnique(prev, batch) : batch;
          return next;
        });
        set_page(feed_page);
        if (feed_tab === "ongoing") {
          set_can_load_more(batch.length >= 8);
        } else if (feed_tab === "recommendations") {
          set_can_load_more(batch.length >= 8);
        } else {
          set_can_load_more(feed_page === 0 ? batch.length > 0 : batch.length >= feed_page_size_hint);
        }
      } catch {
        if (!append) set_items([]);
        set_can_load_more(false);
      } finally {
        set_loading(false);
        set_loading_more(false);
      }
    },
    [],
  );

  useEffect(() => {
    set_items([]);
    set_page(0);
    set_can_load_more(true);
    void load_batch(tab, 0, false);
  }, [tab, load_batch]);

  const load_more = useCallback(() => {
    if (loading || loading_more || !can_load_more) return;
    void load_batch(tab, page + 1, true);
  }, [can_load_more, load_batch, loading, loading_more, page, tab]);

  const sentinel_ref = useInfiniteScrollSentinel(load_more, can_load_more && !loading);

  const last = history[0];
  const tabs: { id: FeedTab; label: string }[] = [
    { id: "latest", label: t("feed_latest") },
    { id: "ongoing", label: t("feed_ongoing") },
    { id: "recommendations", label: t("feed_recommendations") },
  ];

  return (
    <PageShell>
      {ready_history && last ? <ContinueBanner item={last} /> : null}
      <div className={`${ui.chips} ${styles.tabs}`}>
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`${ui.chip} ${tab === item.id ? ui.chip_active : ""}`}
            onClick={() => set_tab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {loading && items.length === 0 ? (
        <SkeletonRow />
      ) : items.length > 0 ? (
        <div className={ui.grid}>
          {items.map((release) => (
            <ReleaseCard key={release.id} release={release} />
          ))}
        </div>
      ) : (
        <p className={ui.empty}>{t("feed_empty")}</p>
      )}
      {loading_more ? <p className={ui.muted}>{t("loading")}</p> : null}
      <div ref={sentinel_ref} className={styles.sentinel} aria-hidden="true" />
    </PageShell>
  );
}