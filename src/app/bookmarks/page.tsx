"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/anixart/client";
import { historyCaption, parseList, parseReleaseSummary, parseWatchHistoryItem } from "@/lib/anixart/parsers";
import type { JsonDict, ReleaseSummary, WatchHistoryItem } from "@/lib/anixart/types";
import { PageShell } from "@/components/PageShell";
import { ReleaseCard } from "@/components/ReleaseCard";
import { useTranslations } from "@/lib/intl/useTranslations";
import ui from "@/components/ui.module.scss";
import styles from "./bookmarks.module.scss";

export default function BookmarksPage() {
  const t = useTranslations();
  const [tab, set_tab] = useState<"history" | "favorites">("history");
  const [history, set_history] = useState<WatchHistoryItem[]>([]);
  const [favorites, set_favorites] = useState<ReleaseSummary[]>([]);
  const [ready, set_ready] = useState(false);

  useEffect(() => {
    void (async () => {
      const [hist, fav] = await Promise.all([
        apiGet<JsonDict>("history/0"),
        apiGet<JsonDict>("favorite/all/0"),
      ]);
      set_history(parseList(hist, parseWatchHistoryItem));
      set_favorites(parseList(fav, parseReleaseSummary));
      set_ready(true);
    })();
  }, []);

  const items = tab === "history" ? history : favorites;

  return (
    <PageShell>
      <div className={`${ui.chips} ${styles.tabs}`}>
        <button
          type="button"
          className={`${ui.chip} ${tab === "history" ? ui.chip_active : ""}`}
          onClick={() => set_tab("history")}
        >
          {t("history")}
        </button>
        <button
          type="button"
          className={`${ui.chip} ${tab === "favorites" ? ui.chip_active : ""}`}
          onClick={() => set_tab("favorites")}
        >
          {t("favorites")}
        </button>
      </div>
      {!ready ? (
        <p className={ui.muted}>{t("loading")}</p>
      ) : items.length === 0 ? (
        <p className={ui.empty}>{t("empty")}</p>
      ) : tab === "history" ? (
        <div className={ui.grid}>
          {history.map((item) => (
            <ReleaseCard
              key={`${item.release.id}-${item.episode_position}`}
              release={item.release}
              caption={historyCaption(item)}
            />
          ))}
        </div>
      ) : (
        <div className={ui.grid}>
          {favorites.map((release) => (
            <ReleaseCard key={release.id} release={release} />
          ))}
        </div>
      )}
    </PageShell>
  );
}
