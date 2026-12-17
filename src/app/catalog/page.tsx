"use client";

import { FormEvent, useEffect, useState } from "react";
import { apiGet, apiPost } from "@/lib/anixart/client";
import { parseCollection, parseList, parseReleaseSummary } from "@/lib/anixart/parsers";
import type { CollectionSummary, JsonDict, ReleaseSummary } from "@/lib/anixart/types";
import { CollectionCard } from "@/components/CollectionCard";
import { PageShell } from "@/components/PageShell";
import { ReleaseCard } from "@/components/ReleaseCard";
import { Section } from "@/components/Section";
import { useTranslations } from "@/lib/intl/useTranslations";
import ui from "@/components/ui.module.scss";
import styles from "./catalog.module.scss";

export default function CatalogPage() {
  const t = useTranslations();
  const [query, set_query] = useState("");
  const [results, set_results] = useState<ReleaseSummary[]>([]);
  const [searched, set_searched] = useState(false);
  const [collections, set_collections] = useState<CollectionSummary[]>([]);
  const [ready, set_ready] = useState(false);

  useEffect(() => {
    void (async () => {
      const json = await apiGet<JsonDict>("collection/all/0");
      set_collections(parseList(json, parseCollection));
      set_ready(true);
    })();
  }, []);

  async function onSearch(event: FormEvent) {
    event.preventDefault();
    const json = await apiPost<JsonDict>("search/releases/0", { query });
    set_results(parseList(json, parseReleaseSummary));
    set_searched(true);
  }

  return (
    <PageShell>
      <form className={`${ui.search} ${styles.search}`} onSubmit={onSearch}>
        <input
          className={ui.search_input}
          placeholder={t("search_placeholder")}
          value={query}
          onChange={(event) => set_query(event.target.value)}
        />
        <button className={ui.search_button} type="submit">
          {t("search")}
        </button>
      </form>
      {searched ? (
        results.length > 0 ? (
          <div className={ui.grid}>
            {results.map((release) => (
              <ReleaseCard key={release.id} release={release} />
            ))}
          </div>
        ) : (
          <p className={ui.empty}>{t("search_empty")}</p>
        )
      ) : (
        <Section title={t("collections")}>
          {!ready ? (
            <p className={ui.muted}>{t("loading")}</p>
          ) : collections.length > 0 ? (
            <div className={ui.collections}>
              {collections.map((item) => (
                <CollectionCard key={item.id} item={item} />
              ))}
            </div>
          ) : (
            <p className={ui.empty}>{t("empty")}</p>
          )}
        </Section>
      )}
    </PageShell>
  );
}
