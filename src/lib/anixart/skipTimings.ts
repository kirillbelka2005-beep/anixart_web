import { parseDouble, parseIntValue, asDict, asDictArray } from "./json";
import type { SkipTimings } from "./types";

export const emptySkipTimings = (): SkipTimings => ({
  opening_start: null,
  opening_end: null,
  ending_start: null,
  ending_end: null,
});

export function hasOpening(timings: SkipTimings): boolean {
  return timings.opening_end != null || timings.opening_start != null;
}

export function hasEnding(timings: SkipTimings): boolean {
  return timings.ending_start != null || timings.ending_end != null;
}

export function resolvedOpeningStart(timings: SkipTimings): number {
  return timings.opening_start ?? 0;
}

export function resolvedOpeningEnd(timings: SkipTimings): number {
  if (timings.opening_end != null) return timings.opening_end;
  if (timings.opening_start != null) return timings.opening_start + 90;
  return 90;
}

export function showSkipOpeningWindow(timings: SkipTimings, current_time: number): boolean {
  if (hasOpening(timings)) {
    const start = resolvedOpeningStart(timings);
    const end = resolvedOpeningEnd(timings);
    return current_time + 0.2 >= start && current_time + 1 < end;
  }
  return current_time >= 0.4 && current_time < 90;
}

export function skipMarkerRanges(timings: SkipTimings, duration: number): Array<{ start: number; end: number }> {
  if (duration <= 0) return [];
  const ranges: Array<{ start: number; end: number }> = [];
  if (hasOpening(timings)) {
    ranges.push({ start: resolvedOpeningStart(timings), end: resolvedOpeningEnd(timings) });
  }
  if (timings.ending_start != null) {
    const end = timings.ending_end ?? timings.ending_start + 90;
    ranges.push({ start: timings.ending_start, end });
  }
  return ranges;
}

export function mergeSkip(a: SkipTimings, b: SkipTimings): SkipTimings {
  return {
    opening_start: a.opening_start ?? b.opening_start,
    opening_end: a.opening_end ?? b.opening_end,
    ending_start: a.ending_start ?? b.ending_start,
    ending_end: a.ending_end ?? b.ending_end,
  };
}

function parseSeconds(value: unknown): number | null {
  const raw = parseDouble(value) ?? parseIntValue(value);
  if (raw == null || !Number.isFinite(raw) || raw < 0) return null;
  const seconds = raw > 10_000 ? raw / 1000 : raw;
  return Math.round(seconds);
}

function timingsFromIntervals(intervals: Array<[number, number]>): SkipTimings {
  const sorted = intervals.filter(([start, end]) => end > start).sort((a, b) => a[0] - b[0]);
  if (sorted.length === 0) return emptySkipTimings();
  let opening: [number, number] | null = null;
  let ending: [number, number] | null = null;
  for (const range of sorted) {
    if (range[0] < 180) {
      if (!opening) opening = range;
    } else {
      ending = range;
    }
  }
  if (!opening) opening = sorted[0];
  if (!ending && sorted.length > 1) ending = sorted[sorted.length - 1];
  if (opening && ending && opening[0] === ending[0] && opening[1] === ending[1]) {
    ending = null;
  }
  return {
    opening_start: opening?.[0] ?? null,
    opening_end: opening?.[1] ?? null,
    ending_start: ending?.[0] ?? null,
    ending_end: ending?.[1] ?? null,
  };
}

export function parseIntervalList(value: unknown): SkipTimings {
  if (!Array.isArray(value) || value.length === 0) return emptySkipTimings();
  if (
    value.length >= 2 &&
    value.every((item) => parseSeconds(item) != null) &&
    typeof value[0] !== "object"
  ) {
    const start = parseSeconds(value[0]) ?? 0;
    const end = parseSeconds(value[1]) ?? 0;
    if (end > start) return timingsFromIntervals([[start, end]]);
    return emptySkipTimings();
  }
  const intervals: Array<[number, number]> = [];
  for (const item of value) {
    if (Array.isArray(item) && item.length >= 2) {
      const start = parseSeconds(item[0]);
      const end = parseSeconds(item[1]);
      if (start != null && end != null && end > start) intervals.push([start, end]);
    } else {
      const dict = asDict(item);
      if (!dict) continue;
      const start = parseSeconds(dict.start ?? dict.from ?? dict.begin ?? dict.s ?? dict.time);
      const length = parseSeconds(dict.duration ?? dict.length ?? dict.l);
      const end =
        parseSeconds(dict.end ?? dict.to ?? dict.stop ?? dict.e) ??
        (start != null && length != null ? start + length : null);
      if (start != null && end != null && end > start) intervals.push([start, end]);
    }
  }
  return timingsFromIntervals(intervals);
}

export function parseClock(text: string): number | null {
  const parts = text.trim().split(":").map((part) => Number.parseInt(part, 10));
  if (parts.some((part) => !Number.isFinite(part))) return parseSeconds(text);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return null;
}

export function parseSkipButtonPayload(raw: string): SkipTimings {
  const chunks = raw.split(/[,;]/).map((chunk) => chunk.trim()).filter(Boolean);
  const intervals: Array<[number, number]> = [];
  for (const chunk of chunks) {
    const bounds = chunk.split(/[-–—]/).map((part) => part.trim());
    if (bounds.length < 2) continue;
    const start = parseClock(bounds[0]);
    const end = parseClock(bounds[1]);
    if (start != null && end != null && end > start) intervals.push([start, end]);
  }
  return timingsFromIntervals(intervals);
}

export function parseSkipButtonHtml(html: string): SkipTimings {
  const match = html.match(/parseSkipButton\(\s*["']([^"']+)["']/i);
  if (!match) return emptySkipTimings();
  return parseSkipButtonPayload(match[1]);
}

export function parseSkipFromHtml(html: string): SkipTimings {
  return parseSkipButtonHtml(html);
}

export function parseSkipFromDict(dict: Record<string, unknown> | null | undefined): SkipTimings {
  if (!dict) return emptySkipTimings();
  let timings = emptySkipTimings();
  timings = mergeSkip(timings, parseIntervalList(dict.skip));
  timings = mergeSkip(timings, parseIntervalList(dict.skips));
  const segments = asDict(dict.segments);
  if (segments) timings = mergeSkip(timings, parseIntervalList(segments.skip));
  return timings;
}
