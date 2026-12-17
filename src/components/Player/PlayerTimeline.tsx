"use client";

import { useCallback, useRef } from "react";
import { skipMarkerRanges } from "@/lib/anixart/skipTimings";
import type { SkipTimings } from "@/lib/anixart/types";
import styles from "./PlayerTimeline.module.scss";

type BufferedRange = { start: number; end: number };

type PlayerTimelineProps = {
  current_time: number;
  duration: number;
  buffered: BufferedRange[];
  skip_timings: SkipTimings;
  on_seek: (time: number) => void;
  on_scrub_start?: () => void;
  on_scrub_end?: () => void;
};

export function PlayerTimeline({
  current_time,
  duration,
  buffered,
  skip_timings,
  on_seek,
  on_scrub_start,
  on_scrub_end,
}: PlayerTimelineProps) {
  const track_ref = useRef<HTMLDivElement>(null);
  const safe_duration = duration > 0 ? duration : 1;
  const progress_ratio = Math.min(Math.max(current_time / safe_duration, 0), 1);
  const markers = skipMarkerRanges(skip_timings, safe_duration);

  const seekFromClientX = useCallback(
    (client_x: number) => {
      const track = track_ref.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      const ratio = Math.min(Math.max((client_x - rect.left) / rect.width, 0), 1);
      on_seek(ratio * safe_duration);
    },
    [on_seek, safe_duration],
  );

  return (
    <div
      className={styles.root}
      onPointerDown={(event) => {
        event.stopPropagation();
        on_scrub_start?.();
        track_ref.current?.setPointerCapture(event.pointerId);
        seekFromClientX(event.clientX);
      }}
      onPointerMove={(event) => {
        if (!track_ref.current?.hasPointerCapture(event.pointerId)) return;
        seekFromClientX(event.clientX);
      }}
      onPointerUp={(event) => {
        if (track_ref.current?.hasPointerCapture(event.pointerId)) {
          track_ref.current.releasePointerCapture(event.pointerId);
        }
        on_scrub_end?.();
      }}
    >
      <div className={styles.track} ref={track_ref}>
        {buffered.map((range, index) => (
          <span
            key={`buf-${index}`}
            className={styles.buffer}
            style={{
              left: `${(range.start / safe_duration) * 100}%`,
              width: `${((range.end - range.start) / safe_duration) * 100}%`,
            }}
          />
        ))}
        {markers.map((range, index) => (
          <span
            key={`skip-${index}`}
            className={styles.marker}
            style={{
              left: `${(range.start / safe_duration) * 100}%`,
              width: `${((range.end - range.start) / safe_duration) * 100}%`,
            }}
          />
        ))}
        <span className={styles.progress} style={{ width: `${progress_ratio * 100}%` }} />
        <span className={styles.thumb} style={{ left: `${progress_ratio * 100}%` }} />
      </div>
    </div>
  );
}