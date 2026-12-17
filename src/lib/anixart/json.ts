import type { JsonDict } from "./types";

export function parseIntValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string") {
    const parsed = Number.parseInt(value.trim(), 10);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function parseBoolValue(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const lower = value.trim().toLowerCase();
    if (["1", "true", "yes"].includes(lower)) return true;
    if (["0", "false", "no"].includes(lower)) return false;
  }
  return null;
}

export function parseDouble(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value.replace(",", "."));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function asDict(value: unknown): JsonDict | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as JsonDict;
  }
  return null;
}

export function asDictArray(value: unknown): JsonDict[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is JsonDict => Boolean(asDict(item)));
}

export function pageRows(root: JsonDict): JsonDict[] {
  for (const key of ["content", "history", "favorites", "releases", "data", "types", "sources", "episodes"]) {
    const rows = asDictArray(root[key]);
    if (rows.length > 0) return rows;
  }
  return [];
}

export function releaseDictionary(item: JsonDict): JsonDict {
  return asDict(item.release) ?? item;
}

export function screenshotUrl(value: string): string {
  if (value.startsWith("http")) return value;
  return `https://s.anixmirai.com/screenshots/${value}.jpg`;
}

export function parsePlaybackSeconds(value: unknown): number | null {
  const raw = parseIntValue(value);
  if (raw == null || raw <= 0 || raw >= 12 * 3600) return null;
  return raw;
}

export function apiCode(root: JsonDict): number {
  return parseIntValue(root.code) ?? -1;
}
