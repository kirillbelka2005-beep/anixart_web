"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Hls from "hls.js";
import { apiGet } from "@/lib/anixart/client";
import { leftover_threshold_seconds } from "@/lib/anixart/constants";
import { formatTime, parseEpisode, parseList } from "@/lib/anixart/parsers";
import { hasEnding, hasOpening } from "@/lib/anixart/skipTimings";
import type { EpisodeItem, JsonDict, SkipTimings, StreamOption } from "@/lib/anixart/types";
import { useTranslations } from "@/lib/intl/useTranslations";
import { type PlayerEnhanceMode, useVideoUpscale } from "@/lib/player/useVideoUpscale";
import styles from "@/components/Player.module.scss";

export default function WatchPage() {
  const t = useTranslations();
  const router = useRouter();
  const params = useParams<{ releaseId: string }>();
  const search = useSearchParams();
  const release_id = Number(params.releaseId);
  const source_id = Number(search.get("source_id"));
  const type_id = Number(search.get("type_id"));
  const position = Number(search.get("position") || "1");
  const video_ref = useRef<HTMLVideoElement>(null);
  const [options, set_options] = useState<StreamOption[]>([]);
  const [quality_id, set_quality_id] = useState<string>("");
  const [skip, set_skip] = useState<SkipTimings>({
    opening_start: null,
    opening_end: null,
    ending_start: null,
    ending_end: null,
  });
  const [episodes, set_episodes] = useState<EpisodeItem[]>([]);
  const [current_time, set_current_time] = useState(0);
  const [duration, set_duration] = useState(0);
  const [error, set_error] = useState<string | null>(null);
  const [loading, set_loading] = useState(true);
  const [buffering, set_buffering] = useState(false);
  const [playing, set_playing] = useState(false);
  const [controls, set_controls] = useState(true);
  const [episode_sheet, set_episode_sheet] = useState(false);
  const [enhance_mode, set_enhance_mode] = useState<PlayerEnhanceMode>("off");
  const last_progress = useRef(0);
  const controls_timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const upscale_canvas_ref = useVideoUpscale(video_ref, enhance_mode);

  const stream_url = useMemo(
    () => options.find((item) => item.id === quality_id)?.stream_url || options[0]?.stream_url,
    [options, quality_id],
  );

  function bumpControls() {
    set_controls(true);
    if (controls_timer.current) clearTimeout(controls_timer.current);
    controls_timer.current = setTimeout(() => set_controls(false), 4500);
  }

  useEffect(() => {
    bumpControls();
    return () => {
      if (controls_timer.current) clearTimeout(controls_timer.current);
    };
  }, []);

  useEffect(() => {
    set_loading(true);
    set_error(null);
    set_options([]);
    void (async () => {
      try {
        const response = await fetch("/api/kodik/resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ release_id, source_id, position }),
        });
        const json = (await response.json()) as { options?: StreamOption[]; skip_timings?: SkipTimings; error?: string };
        if (!response.ok) {
          set_error(json.error || t("player_error"));
          return;
        }
        set_options(json.options || []);
        set_quality_id(json.options?.[0]?.id || "");
        if (json.skip_timings) set_skip(json.skip_timings);
        if (type_id) {
          const episode_json = await apiGet<JsonDict>(`episode/${release_id}/${type_id}/${source_id}`);
          set_episodes(parseList(episode_json, parseEpisode));
        }
      } catch {
        set_error(t("player_error"));
      } finally {
        set_loading(false);
      }
    })();
  }, [release_id, source_id, position, type_id, t]);

  useEffect(() => {
    const video = video_ref.current;
    if (!video || !stream_url) return;
    set_buffering(true);
    let hls: Hls | null = null;
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = stream_url;
    } else if (Hls.isSupported()) {
      hls = new Hls({ enableWorker: true });
      hls.loadSource(stream_url);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) set_error(t("player_error"));
      });
    } else {
      set_error(t("player_error"));
    }
    void video.play().catch(() => undefined);
    return () => {
      hls?.destroy();
    };
  }, [stream_url, t]);

  async function persistProgress(time: number) {
    if (time < 2) return;
    const now = Date.now();
    if (now - last_progress.current < 5000) return;
    last_progress.current = now;
    await fetch(
      `/api/anixart/episode/watch/${release_id}/${source_id}/${position}?time=${Math.floor(time)}`,
      { method: "POST", credentials: "include" },
    );
    await apiGet(`history/add/${release_id}/${source_id}/${position}`);
  }

  function togglePlay(event?: React.MouseEvent) {
    event?.stopPropagation();
    const video = video_ref.current;
    if (!video) return;
    bumpControls();
    if (video.paused) void video.play();
    else video.pause();
  }

  function skipOpening(event: React.MouseEvent) {
    event.stopPropagation();
    const video = video_ref.current;
    if (!video) return;
    if (hasOpening(skip) && skip.opening_end != null) video.currentTime = skip.opening_end;
    else video.currentTime += 90;
  }

  function skipEnding(event: React.MouseEvent) {
    event.stopPropagation();
    const video = video_ref.current;
    if (!video) return;
    const skip_to = skip.ending_end ?? (skip.ending_start != null ? skip.ending_start + 90 : null);
    const leftover = skip_to != null ? Math.max(0, (duration || video.duration) - skip_to) : 0;
    const next = episodes.find((item) => item.position > position);
    if (leftover <= leftover_threshold_seconds && next) {
      router.replace(`/watch/${release_id}?source_id=${source_id}&type_id=${type_id}&position=${next.position}`);
      return;
    }
    if (skip_to != null) video.currentTime = Math.min(skip_to, Math.max(0, video.duration - 1));
  }

  function seekRatio(ratio: number) {
    const video = video_ref.current;
    if (!video || !video.duration) return;
    video.currentTime = ratio * video.duration;
    bumpControls();
  }

  const show_op = hasOpening(skip)
    ? current_time + 0.2 >= (skip.opening_start ?? 0) && current_time + 1 < (skip.opening_end ?? 90)
    : false;
  const show_ed =
    hasEnding(skip) && skip.ending_start != null
      ? current_time >= skip.ending_start - 8 && current_time < skip.ending_start + 90
      : false;

  return (
    <div
      className={styles.wrap}
      onClick={() => {
        set_controls((value) => !value);
        if (!controls) bumpControls();
      }}
      onMouseMove={bumpControls}
    >
      <div className={styles.stage}>
        <video
          ref={video_ref}
          className={styles.video}
          playsInline
          onWaiting={() => set_buffering(true)}
          onPlaying={() => {
            set_buffering(false);
            set_playing(true);
          }}
          onPause={() => set_playing(false)}
          onTimeUpdate={(event) => {
            const video = event.currentTarget;
            set_current_time(video.currentTime);
            set_duration(video.duration || 0);
            void persistProgress(video.currentTime);
          }}
        />
        <canvas ref={upscale_canvas_ref} className={styles.upscale_canvas} aria-hidden="true" />
        {loading || buffering ? (
          <div className={styles.spinner} aria-live="polite">
            {loading ? t("player_loading") : "…"}
          </div>
        ) : null}
        {controls && !loading && !playing ? (
          <button
            className={styles.center_play}
            type="button"
            onClick={togglePlay}
            aria-label={t("player_play")}
          >
            ▶
          </button>
        ) : null}
      </div>

      {controls ? (
        <div className={styles.top} onClick={(event) => event.stopPropagation()}>
          <button className={styles.chip} type="button" onClick={() => router.back()} aria-label={t("player_back")}>
            ←
          </button>
          <span className={styles.ep_title}>
            {t("episode_label")} {position}
          </span>
          <div className={styles.tools}>
            <select
              className={styles.chip}
              value={quality_id}
              onChange={(event) => set_quality_id(event.target.value)}
              aria-label={t("quality")}
            >
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              className={styles.chip}
              value={enhance_mode}
              onChange={(event) => set_enhance_mode(event.target.value as PlayerEnhanceMode)}
            >
              <option value="off">{t("player_enhance_off")}</option>
              <option value="lite">{t("player_enhance_lite")}</option>
              <option value="high">{t("player_enhance_high")}</option>
              <option value="ultra">{t("player_enhance_ultra")}</option>
            </select>
            {episodes.length > 0 ? (
              <button className={styles.chip} type="button" onClick={() => set_episode_sheet(true)}>
                ☰
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {(show_op || show_ed) && (
        <div className={styles.skip} onClick={(event) => event.stopPropagation()}>
          {show_op ? (
            <button className={styles.chip} type="button" onClick={skipOpening}>
              {t("skip_opening")}
            </button>
          ) : null}
          {show_ed ? (
            <button className={styles.chip} type="button" onClick={skipEnding}>
              {t("skip_ending")}
            </button>
          ) : null}
        </div>
      )}

      {controls ? (
        <div className={styles.dock} onClick={(event) => event.stopPropagation()}>
          <div
            className={styles.bar}
            role="slider"
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={current_time}
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              seekRatio((event.clientX - rect.left) / rect.width);
            }}
          >
            <div className={styles.track}>
              {hasOpening(skip) && duration > 0 ? (
                <div
                  className={styles.marker}
                  style={{
                    left: `${((skip.opening_start ?? 0) / duration) * 100}%`,
                    width: `${(((skip.opening_end ?? 90) - (skip.opening_start ?? 0)) / duration) * 100}%`,
                  }}
                />
              ) : null}
              {skip.ending_start != null && duration > 0 ? (
                <div
                  className={styles.marker}
                  style={{
                    left: `${(skip.ending_start / duration) * 100}%`,
                    width: `${(((skip.ending_end ?? skip.ending_start + 90) - skip.ending_start) / duration) * 100}%`,
                  }}
                />
              ) : null}
              <div
                className={styles.progress}
                style={{ width: `${duration ? (current_time / duration) * 100 : 0}%` }}
              />
            </div>
          </div>
          <div className={styles.row}>
            <button className={styles.inline_btn} type="button" onClick={togglePlay}>
              {playing ? "❚❚" : "▶"}
            </button>
            <span>
              {formatTime(current_time)} / {formatTime(duration)}
            </span>
            {error ? <span className={styles.error}>{error}</span> : null}
          </div>
        </div>
      ) : null}

      {episode_sheet ? (
        <div className={styles.sheet_backdrop} onClick={() => set_episode_sheet(false)}>
          <div className={styles.sheet} onClick={(event) => event.stopPropagation()} role="dialog">
            <h3 className={styles.sheet_title}>{t("select_episode")}</h3>
            <div className={styles.sheet_list}>
              {episodes.map((episode) => (
                <button
                  key={episode.id}
                  type="button"
                  className={`${styles.sheet_item} ${episode.position === position ? styles.sheet_item_active : ""}`}
                  onClick={() => {
                    set_episode_sheet(false);
                    router.replace(
                      `/watch/${release_id}?source_id=${source_id}&type_id=${type_id}&position=${episode.position}`,
                    );
                  }}
                >
                  {episode.name || episode.position}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}