"use client";

import { useEffect, useState } from "react";
import { apiGet } from "@/lib/anixart/client";
import { parseDubber, parseEpisode, parseList, parseSource } from "@/lib/anixart/parsers";
import type { DubberType, EpisodeItem, EpisodeSource, JsonDict } from "@/lib/anixart/types";
import { useTranslations } from "@/lib/intl/useTranslations";
import { Modal } from "@/components/Modal/Modal";
import ui from "@/components/ui.module.scss";
import modal_styles from "@/components/Modal/Modal.module.scss";

type WatchPickerModalProps = {
  release_id: number;
  open: boolean;
  on_close: () => void;
  on_play: (payload: { episode: EpisodeItem; type_id: number; source_id: number }) => void;
};

type PickerStep = "voice" | "source" | "episode";

export function WatchPickerModal({ release_id, open, on_close, on_play }: WatchPickerModalProps) {
  const t = useTranslations();
  const [step, set_step] = useState<PickerStep>("voice");
  const [dubbers, set_dubbers] = useState<DubberType[]>([]);
  const [sources, set_sources] = useState<EpisodeSource[]>([]);
  const [episodes, set_episodes] = useState<EpisodeItem[]>([]);
  const [type_id, set_type_id] = useState<number | null>(null);
  const [source_id, set_source_id] = useState<number | null>(null);
  const [loading, set_loading] = useState(false);

  useEffect(() => {
    if (!open) return;
    set_step("voice");
    set_loading(true);
    void (async () => {
      try {
        const dubber_json = await apiGet<JsonDict>(`episode/${release_id}`);
        const parsed = parseList(dubber_json, parseDubber);
        set_dubbers(parsed);
        set_type_id(parsed[0]?.id ?? null);
      } finally {
        set_loading(false);
      }
    })();
  }, [open, release_id]);

  useEffect(() => {
    if (!open || type_id == null) return;
    set_loading(true);
    void (async () => {
      try {
        const json = await apiGet<JsonDict>(`episode/${release_id}/${type_id}`);
        const parsed = parseList(json, parseSource);
        set_sources(parsed);
        set_source_id(parsed[0]?.id ?? null);
      } finally {
        set_loading(false);
      }
    })();
  }, [open, release_id, type_id]);

  useEffect(() => {
    if (!open || type_id == null || source_id == null) return;
    set_loading(true);
    void (async () => {
      try {
        const json = await apiGet<JsonDict>(`episode/${release_id}/${type_id}/${source_id}`);
        set_episodes(parseList(json, parseEpisode));
      } finally {
        set_loading(false);
      }
    })();
  }, [open, release_id, type_id, source_id]);

  const step_index = step === "voice" ? 0 : step === "source" ? 1 : 2;
  const steps = [
    { label: "voice", active: step_index >= 0 },
    { label: "source", active: step_index >= 1 },
    { label: "episode", active: step_index >= 2 },
  ];

  const title =
    step === "voice" ? t("select_voice") : step === "source" ? t("select_source") : t("select_episode");

  function pickVoice(id: number) {
    set_type_id(id);
    set_step("source");
  }

  function pickSource(id: number) {
    set_source_id(id);
    set_step("episode");
  }

  function pickEpisode(episode: EpisodeItem) {
    if (type_id == null || source_id == null) return;
    on_play({ episode, type_id, source_id });
    on_close();
  }

  return (
    <Modal
      open={open}
      title={title}
      subtitle={loading ? t("loading") : undefined}
      steps={steps}
      on_close={on_close}
      footer={
        step !== "voice" ? (
          <button
            className={`${ui.button_ghost} ${modal_styles.close_btn}`}
            type="button"
            onClick={() => set_step(step === "episode" ? "source" : "voice")}
          >
            {t("picker_back")}
          </button>
        ) : (
          <button className={`${ui.button_ghost} ${modal_styles.close_btn}`} type="button" onClick={on_close}>
            {t("picker_cancel")}
          </button>
        )
      }
    >
      {step === "voice"
        ? dubbers.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${modal_styles.list_btn} ${type_id === item.id ? modal_styles.list_btn_active : ""}`}
              onClick={() => pickVoice(item.id)}
            >
              <span>{item.name}</span>
              <span aria-hidden="true">›</span>
            </button>
          ))
        : null}
      {step === "source"
        ? sources.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${modal_styles.list_btn} ${source_id === item.id ? modal_styles.list_btn_active : ""}`}
              onClick={() => pickSource(item.id)}
            >
              <span>{item.name}</span>
              <span aria-hidden="true">›</span>
            </button>
          ))
        : null}
      {step === "episode"
        ? episodes.map((episode) => (
            <button
              key={episode.id}
              type="button"
              className={modal_styles.list_btn}
              onClick={() => pickEpisode(episode)}
            >
              <span>
                {episode.name || `${t("episode_label")} ${episode.position}`}
                {episode.is_watched ? ` · ${t("episode_watched")}` : ""}
              </span>
              <span aria-hidden="true">▶</span>
            </button>
          ))
        : null}
    </Modal>
  );
}