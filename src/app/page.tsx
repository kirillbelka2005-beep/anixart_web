"use client";

import { useEffect, useState } from "react";
import { apiGet, apiPost } from "@/lib/anixart/client";
import { parseList, parseReleaseSummary, parseWatchHistoryItem } from "@/lib/anixart/parsers";
import type { JsonDict, ReleaseSummary, WatchHistoryItem } from "@/lib/anixart/types";
import { ContinueBanner } from "@/components/ContinueBanner";
import { PageShell } from "@/components/PageShell";
import { ReleaseCard } from "@/components/ReleaseCard";
import { Section } from "@/components/Section";
import { SkeletonRow } from "@/components/SkeletonRow";
import { useTranslations } from "@/lib/intl/useTranslations";
import ui from "@/components/ui.module.scss";

export default function HomePage() {
  const t = useTranslations();
  const [discussing, set_discussing] = useState<ReleaseSummary[]>([]);
  const [watching, set_watching] = useState<ReleaseSummary[]>([]);
  const [history, set_history] = useState<WatchHistoryItem[]>([]);
  const [ready, set_ready] = useState(false);

  useEffect(() => {
    void (async () => {
      const [disc, watch, hist] = await Promise.all([
        apiPost<JsonDict>("discover/discussing", {}),
        apiPost<JsonDict>("discover/watching/0", {}),
        apiGet<JsonDict>("history/0"),
      ]);
      set_discussing(parseList(disc, parseReleaseSummary));
      set_watching(parseList(watch, parseReleaseSummary));
      set_history(parseList(hist, parseWatchHistoryItem));
      set_ready(true);
    })();
  }, []);

  const last = history[0];

  return (
    <PageShell>
      {last ? <ContinueBanner item={last} /> : null}
      <Section title={t("discussing")}>
        {!ready ? (
          <SkeletonRow />
        ) : discussing.length > 0 ? (
          <div className={ui.row}>
            {discussing.map((release) => (
              <ReleaseCard key={release.id} release={release} />
            ))}
          </div>
        ) : (
          <p className={ui.empty}>{t("empty")}</p>
        )}
      </Section>
      <Section title={t("watching_now")}>
        {!ready ? (
          <SkeletonRow />
        ) : watching.length > 0 ? (
          <div className={ui.row}>
            {watching.map((release) => (
              <ReleaseCard key={release.id} release={release} />
            ))}
          </div>
        ) : (
          <p className={ui.empty}>{t("empty")}</p>
        )}
      </Section>
    </PageShell>
  );
}
