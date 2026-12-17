"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiGet } from "@/lib/anixart/client";
import { asDict } from "@/lib/anixart/json";
import { list_statuses } from "@/lib/anixart/listStatuses";
import {
  displayTitle,
  gradeLabel,
  historyCaption,
  parseList,
  parseReleaseDetail,
  parseWatchHistoryItem,
} from "@/lib/anixart/parsers";
import {
  fetchDiscoverRecommendations,
  fetchRelatedReleases,
  fetchSimilarReleases,
} from "@/lib/anixart/releaseRails";
import type { EpisodeItem, JsonDict, ReleaseDetail, ReleaseSummary, WatchHistoryItem } from "@/lib/anixart/types";
import { PageShell } from "@/components/PageShell";
import { ReleaseSection } from "@/components/ReleaseSection";
import { WatchPickerModal } from "@/components/WatchPickerModal";
import { Modal } from "@/components/Modal/Modal";
import { useTranslations } from "@/lib/intl/useTranslations";
import type { MessageKey } from "@/lib/intl/locales/ru";
import ui from "@/components/ui.module.scss";
import modal_styles from "@/components/Modal/Modal.module.scss";
import styles from "../release.module.scss";

function relatedTitle(detail: ReleaseDetail, t: (key: MessageKey) => string): string {
  const name = detail.related?.name?.trim();
  if (name) return `${t("related")} • ${name}`;
  return t("related");
}

export default function ReleasePage() {
  const t = useTranslations();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const release_id = Number(params.id);
  const [detail, set_detail] = useState<ReleaseDetail | null>(null);
  const [related, set_related] = useState<ReleaseSummary[]>([]);
  const [similar, set_similar] = useState<ReleaseSummary[]>([]);
  const [recommendations, set_recommendations] = useState<ReleaseSummary[]>([]);
  const [history_item, set_history_item] = useState<WatchHistoryItem | null>(null);
  const [picker_open, set_picker_open] = useState(false);
  const [list_open, set_list_open] = useState(false);

  useEffect(() => {
    void (async () => {
      const json = await apiGet<JsonDict>(`release/${release_id}`, { extended_mode: "true" });
      const release_dict = asDict(json.release) ?? json;
      const loaded = parseReleaseDetail(release_dict, json);
      if (!loaded) return;
      set_detail(loaded);

      const [related_list, similar_list, rec_list, hist] = await Promise.all([
        fetchRelatedReleases(release_id, loaded.related?.id ?? null, loaded.related?.releases ?? []),
        fetchSimilarReleases(loaded.summary),
        fetchDiscoverRecommendations(release_id),
        apiGet<JsonDict>("history/0")
          .then((data) => {
            const items = parseList(data, parseWatchHistoryItem);
            return items.find((item) => item.release.id === release_id) ?? null;
          })
          .catch(() => null),
      ]);
      set_related(related_list);
      set_similar(similar_list);
      set_recommendations(rec_list);
      set_history_item(hist);
    })();
  }, [release_id]);

  async function toggleFavorite() {
    if (!detail) return;
    const path = detail.is_favorite ? `favorite/delete/${release_id}` : `favorite/add/${release_id}`;
    await apiGet(path);
    set_detail({ ...detail, is_favorite: !detail.is_favorite });
  }

  async function setList(status: number) {
    await apiGet(`profile/list/add/${status}/${release_id}`);
    if (detail) set_detail({ ...detail, profile_list_status: status });
    set_list_open(false);
  }

  function play(payload: { episode: EpisodeItem; type_id: number; source_id: number }) {
    const query = new URLSearchParams({
      source_id: String(payload.source_id),
      position: String(payload.episode.position),
      type_id: String(payload.type_id),
    });
    router.push(`/watch/${release_id}?${query.toString()}`);
  }

  function continueWatching() {
    if (
      history_item?.type_id != null &&
      history_item.source_id != null &&
      history_item.episode_position != null
    ) {
      const query = new URLSearchParams({
        source_id: String(history_item.source_id),
        position: String(history_item.episode_position),
        type_id: String(history_item.type_id),
      });
      router.push(`/watch/${release_id}?${query.toString()}`);
      return;
    }
    set_picker_open(true);
  }

  if (!detail) {
    return (
      <PageShell>
        <p className={ui.muted}>{t("loading")}</p>
      </PageShell>
    );
  }

  const poster = detail.summary.image || "/icon-192.png";
  const grade = gradeLabel(detail.summary.grade);
  const list_label =
    list_statuses.find((item) => item.status === detail.profile_list_status)?.key ?? null;
  const episodes_line =
    detail.summary.episodes_released != null && detail.summary.episodes_total != null
      ? `${detail.summary.episodes_released} ${t("meta_episodes_of")} ${detail.summary.episodes_total}`
      : detail.summary.episodes_released != null
        ? String(detail.summary.episodes_released)
        : null;
  const country_year = [detail.summary.country, detail.summary.year].filter(Boolean).join(", ");
  const can_continue = history_item != null;

  return (
    <PageShell className={styles.shell}>
      <section className={styles.hero}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.hero_bg} src={poster} alt="" aria-hidden="true" />
        <div className={styles.hero_shade} />
        <div className={styles.hero_chrome}>
          <button
            className={`${styles.chrome_btn} ${detail.is_favorite ? styles.chrome_btn_active : ""}`}
            type="button"
            onClick={() => void toggleFavorite()}
            aria-label={detail.is_favorite ? t("remove_favorite") : t("add_favorite")}
          >
            {detail.is_favorite ? "♥" : "♡"}
          </button>
          <button
            className={`${styles.chrome_btn} ${detail.profile_list_status != null ? styles.chrome_btn_active : ""}`}
            type="button"
            onClick={() => set_list_open(true)}
            aria-label={t("add_to_list")}
          >
            ☰
          </button>
        </div>
        <div className={styles.hero_center}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.hero_poster} src={poster} alt="" width={120} height={172} />
          <div className={styles.hero_actions}>
            <button className={styles.btn_secondary} type="button" onClick={() => set_picker_open(true)}>
              {t("watch_now")}
            </button>
            {can_continue ? (
              <button className={styles.btn_primary} type="button" onClick={continueWatching}>
                {t("continue_short")}
              </button>
            ) : null}
          </div>
          {can_continue && history_item ? (
            <p className={styles.continue_hint}>{historyCaption(history_item)}</p>
          ) : null}
        </div>
      </section>

      <div className={styles.content}>
        <header className={styles.head}>
          <h1 className={styles.title}>{displayTitle(detail.summary)}</h1>
          {detail.summary.title_original ? (
            <p className={styles.subtitle}>{detail.summary.title_original}</p>
          ) : null}
          <div className={styles.badges}>
            {grade ? (
              <span className={styles.grade}>
                ★ {grade}
              </span>
            ) : null}
            {detail.summary.status_name ? (
              <span className={styles.status}>{detail.summary.status_name}</span>
            ) : null}
          </div>
        </header>

        <dl className={styles.facts}>
          {country_year ? (
            <div className={styles.fact}>
              <dt>{t("meta_country")}</dt>
              <dd>{country_year}</dd>
            </div>
          ) : null}
          {episodes_line ? (
            <div className={styles.fact}>
              <dt>{t("meta_episodes")}</dt>
              <dd>{episodes_line}</dd>
            </div>
          ) : null}
          {detail.season != null ? (
            <div className={styles.fact}>
              <dt>{t("meta_season")}</dt>
              <dd>{detail.season}</dd>
            </div>
          ) : null}
          {detail.summary.studio ? (
            <div className={styles.fact}>
              <dt>{t("meta_studio")}</dt>
              <dd>{detail.summary.studio}</dd>
            </div>
          ) : null}
          {detail.director ? (
            <div className={styles.fact}>
              <dt>{t("meta_director")}</dt>
              <dd>{detail.director}</dd>
            </div>
          ) : null}
          {detail.author ? (
            <div className={styles.fact}>
              <dt>{t("meta_author")}</dt>
              <dd>{detail.author}</dd>
            </div>
          ) : null}
          {detail.translators ? (
            <div className={styles.fact}>
              <dt>{t("meta_voice_team")}</dt>
              <dd>{detail.translators}</dd>
            </div>
          ) : null}
        </dl>

        {detail.summary.genres ? <p className={styles.genres}>{detail.summary.genres}</p> : null}

        {detail.summary.description ? (
          <section className={styles.block}>
            <h2 className={styles.block_title}>{t("description_heading")}</h2>
            <p className={styles.description}>{detail.summary.description}</p>
          </section>
        ) : null}

        {detail.screenshots.length > 0 ? (
          <section className={styles.block}>
            <h2 className={styles.block_title}>{t("screenshots")}</h2>
            <div className={styles.shots}>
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
          </section>
        ) : null}

        <ReleaseSection title={relatedTitle(detail, t)} items={related} />
        <ReleaseSection title={t("similar")} items={similar} />
        <ReleaseSection title={t("feed_recommendations")} items={recommendations} />

        {list_label ? <p className={styles.list_hint}>{t(list_label)}</p> : null}
      </div>

      <WatchPickerModal
        release_id={release_id}
        open={picker_open}
        on_close={() => set_picker_open(false)}
        on_play={play}
      />

      <Modal open={list_open} title={t("add_to_list")} on_close={() => set_list_open(false)}>
        {list_statuses.map((item) => (
          <button
            key={item.status}
            type="button"
            className={`${modal_styles.list_btn} ${
              detail.profile_list_status === item.status ? modal_styles.list_btn_active : ""
            }`}
            onClick={() => void setList(item.status)}
          >
            <span>{t(item.key)}</span>
          </button>
        ))}
      </Modal>
    </PageShell>
  );
}