"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Hls from "hls.js";
import { apiGet } from "@/lib/anixart/client";
import { leftover_threshold_seconds } from "@/lib/anixart/constants";
import { formatTime, parseEpisode, parseList } from "@/lib/anixart/parsers";
import {
  hasEnding,
  hasOpening,
  resolvedOpeningEnd,
  showSkipOpeningWindow,
} from "@/lib/anixart/skipTimings";
import type { EpisodeItem, JsonDict, SkipTimings, StreamOption } from "@/lib/anixart/types";
import ru from "@/lib/intl/locales/ru";
import { useTranslations } from "@/lib/intl/useTranslations";
import { readAutoSkipOpening } from "@/lib/player/playerPrefs";
import {
  type PlayerEnhanceMode,
  initialEnhanceMode,
  useVideoUpscale,
} from "@/lib/player/useVideoUpscale";
import { PlayerGestureLayer } from "@/components/Player/PlayerGestureLayer";
import { PlayerTimeline } from "@/components/Player/PlayerTimeline";
import styles from "@/components/Player.module.scss";

const hold_playback_rate = 2.5;
const default_playback_rate = 1;

function safePlay(video: HTMLVideoElement) {
  const result = video.play();
  if (result && typeof result.catch === "function") {
    void result.catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
    });
  }
}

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
  const [display_time, set_display_time] = useState(0);
  const [duration, set_duration] = useState(0);
  const [buffered, set_buffered] = useState<Array<{ start: number; end: number }>>([]);
  const [error, set_error] = useState<string | null>(null);
  const [loading, set_loading] = useState(true);
  const [buffering, set_buffering] = useState(false);
  const [playing, set_playing] = useState(false);
  const [controls, set_controls] = useState(true);
  const [episode_sheet, set_episode_sheet] = useState(false);
  const [enhance_mode, set_enhance_mode] = useState<PlayerEnhanceMode>(() => initialEnhanceMode());
  const [playback_rate, set_playback_rate] = useState(default_playback_rate);
  const [hold_rate_active, set_hold_rate_active] = useState(false);
  const [scrub_flash, set_scrub_flash] = useState<string | null>(null);
  const [scrub_label, set_scrub_label] = useState<string | null>(null);
  const [auto_skip_remaining, set_auto_skip_remaining] = useState<number | null>(null);
  const [is_scrubbing, set_is_scrubbing] = useState(false);
  const scrub_anchor = useRef(0);
  const auto_skip_started_at = useRef<number | null>(null);
  const last_progress = useRef(0);
  const controls_timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resolve_controller = useRef<AbortController | null>(null);
  const stage_width_ref = useRef(1);
  const upscale_canvas_ref = useVideoUpscale(video_ref, enhance_mode);

  const params_ok = Number.isFinite(release_id) && Number.isFinite(source_id) && source_id > 0;
  const [auto_skip_opening] = useState(() => readAutoSkipOpening());

  const stream_url = useMemo(
    () => options.find((item) => item.id === quality_id)?.stream_url || options[0]?.stream_url,
    [options, quality_id],
  );

  const scheduleHideControls = useCallback(() => {
    if (controls_timer.current) clearTimeout(controls_timer.current);
    controls_timer.current = setTimeout(() => {
      if (!is_scrubbing && !hold_rate_active) set_controls(false);
    }, 4500);
  }, [hold_rate_active, is_scrubbing]);

  const showControls = useCallback(() => {
    set_controls(true);
    scheduleHideControls();
  }, [scheduleHideControls]);

  useEffect(() => {
    showControls();
    return () => {
      if (controls_timer.current) clearTimeout(controls_timer.current);
    };
  }, [showControls]);

  const seekTo = useCallback(
    (time: number, resume = false) => {
      const video = video_ref.current;
      if (!video) return;
      const target = Math.max(0, duration > 1 ? Math.min(time, duration) : time);
      video.currentTime = target;
      set_display_time(target);
      if (resume) {
        video.playbackRate = playback_rate;
        safePlay(video);
        set_playing(true);
      }
    },
    [duration, playback_rate],
  );

  const skipOpening = useCallback(() => {
    auto_skip_started_at.current = null;
    set_auto_skip_remaining(null);
    if (hasOpening(skip)) seekTo(resolvedOpeningEnd(skip), true);
    else seekTo(display_time + 90, true);
    showControls();
  }, [display_time, seekTo, showControls, skip]);

  useEffect(() => {
    resolve_controller.current?.abort();
    if (!params_ok) {
      set_loading(false);
      set_error(ru.player_error);
      return;
    }
    const controller = new AbortController();
    resolve_controller.current = controller;
    set_loading(true);
    set_error(null);
    void (async () => {
      try {
        const response = await fetch("/api/kodik/resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          signal: controller.signal,
          body: JSON.stringify({
            release_id,
            source_id,
            position,
            type_id: type_id > 0 ? type_id : undefined,
          }),
        });
        const text = await response.text();
        if (controller.signal.aborted) return;
        let json: { options?: StreamOption[]; skip_timings?: SkipTimings; error?: string };
        try {
          json = JSON.parse(text) as typeof json;
        } catch {
          set_error(ru.player_error);
          return;
        }
        if (!response.ok) {
          set_error(json.error || ru.player_error);
          return;
        }
        set_options(json.options || []);
        set_quality_id(json.options?.[0]?.id || "");
        if (json.skip_timings) set_skip(json.skip_timings);
        if (type_id > 0) {
          const episode_json = await apiGet<JsonDict>(`episode/${release_id}/${type_id}/${source_id}`);
          if (!controller.signal.aborted) set_episodes(parseList(episode_json, parseEpisode));
        }
      } catch {
        if (!controller.signal.aborted) set_error(ru.player_error);
      } finally {
        if (!controller.signal.aborted) set_loading(false);
      }
    })();
    return () => controller.abort();
  }, [release_id, source_id, position, type_id, params_ok]);

  useEffect(() => {
    const video = video_ref.current;
    if (!video || !stream_url) return;
    set_buffering(true);
    let hls: Hls | null = null;
    const absolute_stream =
      stream_url.startsWith("/") ? `${window.location.origin}${stream_url}` : stream_url;
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = absolute_stream;
    } else if (Hls.isSupported()) {
      hls = new Hls({ enableWorker: true, xhrSetup: (xhr) => { xhr.withCredentials = true; } });
      hls.loadSource(absolute_stream);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) set_error(ru.player_error);
      });
    } else {
      set_error(ru.player_error);
    }
    video.playbackRate = playback_rate;
    safePlay(video);
    return () => {
      hls?.destroy();
    };
  }, [stream_url]);

  useEffect(() => {
    const video = video_ref.current;
    if (!video || hold_rate_active) return;
    video.playbackRate = playback_rate;
  }, [playback_rate, hold_rate_active]);

  useEffect(() => {
    const video = video_ref.current;
    if (!video) return;
    const tick = () => {
      if (is_scrubbing) return;
      set_display_time(video.currentTime);
      set_duration(video.duration || 0);
      const ranges: Array<{ start: number; end: number }> = [];
      const buf = video.buffered;
      for (let i = 0; i < buf.length; i += 1) {
        ranges.push({ start: buf.start(i), end: buf.end(i) });
      }
      set_buffered(ranges);

      const in_opening = showSkipOpeningWindow(skip, video.currentTime);
      if (
        auto_skip_opening &&
        hasOpening(skip) &&
        playing &&
        (video.duration || 0) > 20 &&
        in_opening &&
        video.currentTime > 0.4
      ) {
        if (auto_skip_started_at.current == null) auto_skip_started_at.current = Date.now();
        const elapsed = (Date.now() - auto_skip_started_at.current) / 1000;
        set_auto_skip_remaining(Math.max(0, 5 - Math.floor(elapsed)));
        if (elapsed >= 5) skipOpening();
      } else {
        auto_skip_started_at.current = null;
        set_auto_skip_remaining(null);
      }
    };
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [auto_skip_opening, is_scrubbing, playing, skip, skipOpening]);

  async function persistProgress(time: number) {
    if (time < 2 || !params_ok || is_scrubbing) return;
    const now = Date.now();
    if (now - last_progress.current < 5000) return;
    last_progress.current = now;
    await fetch(
      `/api/anixart/episode/watch/${release_id}/${source_id}/${position}?time=${Math.floor(time)}`,
      { method: "POST", credentials: "include" },
    );
    await apiGet(`history/add/${release_id}/${source_id}/${position}`);
  }

  function togglePlay() {
    const video = video_ref.current;
    if (!video) return;
    showControls();
    if (video.paused) {
      video.playbackRate = playback_rate;
      safePlay(video);
    } else video.pause();
  }

  function skipEnding() {
    const video = video_ref.current;
    if (!video) return;
    const skip_to =
      skip.ending_end ??
      (skip.ending_start != null ? skip.ending_start + 90 : null);
    const leftover = skip_to != null ? Math.max(0, (duration || video.duration) - skip_to) : 0;
    const next = episodes.find((item) => item.position > position);
    if (leftover <= leftover_threshold_seconds && next) {
      router.replace(`/watch/${release_id}?source_id=${source_id}&type_id=${type_id}&position=${next.position}`);
      return;
    }
    if (skip_to != null) seekTo(Math.min(skip_to, Math.max(0, video.duration - 1)), true);
  }

  const show_op = showSkipOpeningWindow(skip, display_time);
  const show_ed =
    hasEnding(skip) && skip.ending_start != null
      ? display_time >= skip.ending_start - 8 && display_time < skip.ending_start + 90
      : false;

  const opening_button_label =
    auto_skip_remaining != null && auto_skip_opening
      ? `${t("skip_opening")} · ${auto_skip_remaining}`
      : t("skip_opening");

  return (
    <div className={styles.wrap}>
      <div className={styles.stage} ref={(node) => { if (node) stage_width_ref.current = node.clientWidth; }}>
        <video
          ref={video_ref}
          className={styles.video}
          crossOrigin="anonymous"
          playsInline
          onWaiting={() => set_buffering(true)}
          onPlaying={() => { set_buffering(false); set_playing(true); }}
          onPause={() => set_playing(false)}
          onTimeUpdate={(event) => {
            if (is_scrubbing) return;
            const video = event.currentTarget;
            set_display_time(video.currentTime);
            void persistProgress(video.currentTime);
          }}
        />
        <canvas ref={upscale_canvas_ref} className={styles.upscale_canvas} aria-hidden="true" />
        <PlayerGestureLayer
          on_tap={() => {
            if (hold_rate_active) return;
            set_controls((value) => !value);
            if (!controls) showControls();
          }}
          on_scrub_start={() => {
            set_is_scrubbing(true);
            scrub_anchor.current = video_ref.current?.currentTime ?? display_time;
            if (controls_timer.current) clearTimeout(controls_timer.current);
          }}
          on_scrub_move={(delta_x) => {
            const width = Math.max(stage_width_ref.current, 1);
            const ratio = delta_x / width;
            const delta = Math.max(-30, Math.min(30, ratio * 30));
            const upper = duration > 1 ? duration : Math.max(scrub_anchor.current + delta, 0);
            const preview = Math.max(0, Math.min(scrub_anchor.current + delta, upper));
            set_display_time(preview);
            const seconds = Math.max(1, Math.min(30, Math.round(Math.abs(delta))));
            set_scrub_label(`${delta >= 0 ? "+" : "−"}${seconds} с`);
          }}
          on_scrub_end={() => {
            const video = video_ref.current;
            if (video) {
              video.currentTime = display_time;
              safePlay(video);
              video.playbackRate = playback_rate;
            }
            const moved = Math.round(display_time - scrub_anchor.current);
            if (moved !== 0) {
              set_scrub_flash(moved >= 0 ? `+${moved} с` : `−${Math.abs(moved)} с`);
              window.setTimeout(() => set_scrub_flash(null), 700);
            }
            set_scrub_label(null);
            set_is_scrubbing(false);
            showControls();
          }}
          on_hold_start={() => {
            const video = video_ref.current;
            if (!video) return;
            set_hold_rate_active(true);
            set_controls(false);
            video.playbackRate = hold_playback_rate;
            safePlay(video);
          }}
          on_hold_end={() => {
            const video = video_ref.current;
            set_hold_rate_active(false);
            if (video && playing) video.playbackRate = playback_rate;
            showControls();
          }}
        />
        {hold_rate_active ? (
          <div className={styles.flash}>{hold_playback_rate}×</div>
        ) : scrub_flash || scrub_label ? (
          <div className={styles.flash}>{scrub_label ?? scrub_flash}</div>
        ) : null}
        {loading || buffering ? (
          <div className={styles.spinner}>{loading ? t("player_loading") : "…"}</div>
        ) : null}
      </div>

      {controls && !hold_rate_active ? (
        <>
          <div className={styles.top}>
            <button className={styles.chip} type="button" onClick={() => router.back()}>
              ↓
            </button>
            <span className={styles.ep_title}>
              {t("episode_label")} {position}
            </span>
            <div className={styles.tools}>
              <select
                className={styles.chip}
                value={quality_id}
                onChange={(e) => set_quality_id(e.target.value)}
              >
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              <select
                className={styles.chip}
                value={String(playback_rate)}
                onChange={(e) => {
                  const rate = Number(e.target.value);
                  set_playback_rate(rate);
                  const video = video_ref.current;
                  if (video && playing) video.playbackRate = rate;
                }}
              >
                <option value="0.75">0.75×</option>
                <option value="1">1×</option>
                <option value="1.25">1.25×</option>
                <option value="1.5">1.5×</option>
                <option value="2">2×</option>
              </select>
              <select
                className={styles.chip}
                value={enhance_mode}
                onChange={(e) => set_enhance_mode(e.target.value as PlayerEnhanceMode)}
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

          <div className={styles.center_transport}>
            <button className={styles.transport_btn} type="button" onClick={togglePlay}>
              {playing ? "❚❚" : "▶"}
            </button>
          </div>

          {(show_op || show_ed) && (
            <div className={styles.skip}>
              {show_op ? (
                <button className={styles.chip} type="button" onClick={skipOpening}>
                  {opening_button_label}
                </button>
              ) : null}
              {show_ed ? (
                <button className={styles.chip} type="button" onClick={skipEnding}>
                  {t("skip_ending")}
                </button>
              ) : null}
            </div>
          )}

          <div className={styles.dock}>
            <PlayerTimeline
              current_time={display_time}
              duration={duration}
              buffered={buffered}
              skip_timings={skip}
              on_seek={(time) => seekTo(time)}
              on_scrub_start={() => {
                set_is_scrubbing(true);
                if (controls_timer.current) clearTimeout(controls_timer.current);
              }}
              on_scrub_end={() => {
                set_is_scrubbing(false);
                showControls();
              }}
            />
            <div className={styles.row}>
              <span>{formatTime(display_time)}</span>
              <span className={styles.time_muted}>/ {formatTime(duration)}</span>
              {error ? <span className={styles.error}>{error}</span> : null}
            </div>
          </div>
        </>
      ) : null}

      {episode_sheet ? (
        <div className={styles.sheet_backdrop} onClick={() => set_episode_sheet(false)}>
          <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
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