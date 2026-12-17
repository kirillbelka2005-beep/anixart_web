"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiGet } from "@/lib/anixart/client";
import { asDict } from "@/lib/anixart/json";
import { list_statuses } from "@/lib/anixart/listStatuses";
import { displayTitle, parseReleaseDetail } from "@/lib/anixart/parsers";
import type { EpisodeItem, JsonDict, ReleaseDetail } from "@/lib/anixart/types";
import { PageShell } from "@/components/PageShell";
import { WatchPickerModal } from "@/components/WatchPickerModal";
import { Modal } from "@/components/Modal/Modal";
import { useTranslations } from "@/lib/intl/useTranslations";
import ui from "@/components/ui.module.scss";
import modal_styles from "@/components/Modal/Modal.module.scss";
import styles from "../release.module.scss";

export default function ReleasePage() {
  const t = useTranslations();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const release_id = Number(params.id);
  const [detail, set_detail] = useState<ReleaseDetail | null>(null);
  const [picker_open, set_picker_open] = useState(false);
  const [list_open, set_list_open] = useState(false);

  useEffect(() => {
    void (async () => {
      const json = await apiGet<JsonDict>(`release/${release_id}`, { extended_mode: "true" });
      const release_dict = asDict(json.release) ?? json;
      set_detail(parseReleaseDetail(release_dict));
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

  if (!detail) {
    return (
      <PageShell>
        <p className={ui.muted}>{t("loading")}</p>
      </PageShell>
    );
  }

  const meta = [detail.summary.year, detail.summary.genres, detail.summary.studio].filter(Boolean).join(" • ");
  const poster = detail.summary.image || "/icon-192.png";
  const list_label =
    list_statuses.find((item) => item.status === detail.profile_list_status)?.key ?? null;

  return (
    <PageShell>
      <section className={styles.banner}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.banner_bg} src={poster} alt="" aria-hidden="true" />
        <div className={styles.banner_shade} />
        <div className={styles.banner_inner}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.poster} src={poster} alt="" width={280} height={420} />
          <div className={styles.body}>
            <h1 className={styles.title}>{displayTitle(detail.summary)}</h1>
            {meta ? <p className={styles.meta}>{meta}</p> : null}
            <div className={styles.toolbar}>
              <button className={styles.watch_btn} type="button" onClick={() => set_picker_open(true)}>
                ▶ {t("watch_now")}
              </button>
              <button
                className={`${styles.icon_btn} ${detail.is_favorite ? styles.icon_btn_active : ""}`}
                type="button"
                onClick={() => void toggleFavorite()}
                aria-label={detail.is_favorite ? t("remove_favorite") : t("add_favorite")}
                title={detail.is_favorite ? t("remove_favorite") : t("add_favorite")}
              >
                {detail.is_favorite ? "♥" : "♡"}
              </button>
              <button
                className={`${styles.icon_btn} ${detail.profile_list_status != null ? styles.icon_btn_active : ""}`}
                type="button"
                onClick={() => set_list_open(true)}
                aria-label={t("add_to_list")}
                title={list_label ? t(list_label) : t("add_to_list")}
              >
                ☰
              </button>
            </div>
            {list_label ? <p className={styles.list_hint}>{t(list_label)}</p> : null}
          </div>
        </div>
      </section>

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