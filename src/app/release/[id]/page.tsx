"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiGet } from "@/lib/anixart/client";
import { asDict } from "@/lib/anixart/json";
import { list_statuses } from "@/lib/anixart/listStatuses";
import { displayTitle, parseDubber, parseEpisode, parseList, parseReleaseDetail, parseSource } from "@/lib/anixart/parsers";
import type { DubberType, EpisodeItem, EpisodeSource, JsonDict, ReleaseDetail } from "@/lib/anixart/types";
import { PageShell } from "@/components/PageShell";
import { useTranslations } from "@/lib/intl/useTranslations";
import ui from "@/components/ui.module.scss";
import styles from "../release.module.scss";

export default function ReleasePage() {
  const t = useTranslations();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const release_id = Number(params.id);
  const [detail, set_detail] = useState<ReleaseDetail | null>(null);
  const [dubbers, set_dubbers] = useState<DubberType[]>([]);
  const [sources, set_sources] = useState<EpisodeSource[]>([]);
  const [episodes, set_episodes] = useState<EpisodeItem[]>([]);
  const [type_id, set_type_id] = useState<number | null>(null);
  const [source_id, set_source_id] = useState<number | null>(null);

  useEffect(() => {
    void (async () => {
      const json = await apiGet<JsonDict>(`release/${release_id}`, { extended_mode: "true" });
      const release_dict = asDict(json.release) ?? json;
      set_detail(parseReleaseDetail(release_dict));
      const dubber_json = await apiGet<JsonDict>(`episode/${release_id}`);
      const parsed = parseList(dubber_json, parseDubber);
      set_dubbers(parsed);
      if (parsed[0]) set_type_id(parsed[0].id);
    })();
  }, [release_id]);

  useEffect(() => {
    if (type_id == null) return;
    void (async () => {
      const json = await apiGet<JsonDict>(`episode/${release_id}/${type_id}`);
      const parsed = parseList(json, parseSource);
      set_sources(parsed);
      set_source_id(parsed[0]?.id ?? null);
    })();
  }, [release_id, type_id]);

  useEffect(() => {
    if (type_id == null || source_id == null) return;
    void (async () => {
      const json = await apiGet<JsonDict>(`episode/${release_id}/${type_id}/${source_id}`);
      set_episodes(parseList(json, parseEpisode));
    })();
  }, [release_id, type_id, source_id]);

  async function toggleFavorite() {
    if (!detail) return;
    const path = detail.is_favorite ? `favorite/delete/${release_id}` : `favorite/add/${release_id}`;
    await apiGet(path);
    set_detail({ ...detail, is_favorite: !detail.is_favorite });
  }

  async function setList(status: number) {
    await apiGet(`profile/list/add/${status}/${release_id}`);
    if (detail) set_detail({ ...detail, profile_list_status: status });
  }

  function play(episode: EpisodeItem) {
    if (source_id == null) return;
    const query = new URLSearchParams({
      source_id: String(source_id),
      position: String(episode.position),
      type_id: String(type_id ?? ""),
    });
    router.push(`/watch/${release_id}?${query.toString()}`);
  }

  if (!detail) {
    return (
      <PageShell>
        <p className={ui.muted}>{t("loading")}</p>
      </PageShell>
    );
  }

  const meta = [detail.summary.year, detail.summary.genres, detail.summary.studio].filter(Boolean).join(" • ");

  return (
    <PageShell>
      <div className={styles.hero}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className={styles.poster}
          src={detail.summary.image || "/icon-192.png"}
          alt=""
          width={280}
          height={420}
        />
        <div className={styles.body}>
          <h1 className={styles.title}>{displayTitle(detail.summary)}</h1>
          {meta ? <p className={styles.meta}>{meta}</p> : null}
          <div className={styles.actions}>
            <button className={ui.button} type="button" onClick={() => void toggleFavorite()}>
              {detail.is_favorite ? t("remove_favorite") : t("add_favorite")}
            </button>
            {list_statuses.map((item) => (
              <button
                key={item.status}
                type="button"
                className={`${ui.chip} ${detail.profile_list_status === item.status ? ui.chip_active : ""}`}
                onClick={() => void setList(item.status)}
              >
                {t(item.key)}
              </button>
            ))}
          </div>
        </div>
      </div>
      {detail.summary.description ? <p className={styles.description}>{detail.summary.description}</p> : null}
      {detail.screenshots.length > 0 ? (
        <div className={styles.shots} aria-label={t("screenshots")}>
          {detail.screenshots.map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={src}
              className={styles.shot}
              src={src}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={(event) => {
                event.currentTarget.style.display = "none";
              }}
            />
          ))}
        </div>
      ) : null}
      <div className={styles.block}>
        <h3 className={styles.heading}>{t("select_voice")}</h3>
        <div className={ui.chips}>
          {dubbers.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${ui.chip} ${type_id === item.id ? ui.chip_active : ""}`}
              onClick={() => set_type_id(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.block}>
        <h3 className={styles.heading}>{t("select_source")}</h3>
        <div className={ui.chips}>
          {sources.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${ui.chip} ${source_id === item.id ? ui.chip_active : ""}`}
              onClick={() => set_source_id(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.block}>
        <h3 className={styles.heading}>{t("select_episode")}</h3>
        <div className={styles.episodes}>
          {episodes.map((episode) => (
            <button
              key={episode.id}
              type="button"
              className={`${styles.episode} ${episode.is_watched ? styles.episode_watched : ""}`}
              onClick={() => play(episode)}
            >
              {episode.name || episode.position}
            </button>
          ))}
        </div>
      </div>
    </PageShell>
  );
}
