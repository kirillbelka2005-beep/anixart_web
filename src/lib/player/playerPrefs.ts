const auto_skip_key = "anixart_auto_skip_opening";
const enhance_mode_key = "player.anime4k_mode";

export type StoredEnhanceMode = "off" | "lite" | "high" | "ultra";

export function readPlayerEnhanceMode(): StoredEnhanceMode | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(enhance_mode_key);
  if (raw === "off" || raw === "lite" || raw === "high" || raw === "ultra") return raw;
  return null;
}

export function writePlayerEnhanceMode(mode: StoredEnhanceMode): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(enhance_mode_key, mode);
}

export function readAutoSkipOpening(): boolean {
  if (typeof window === "undefined") return true;
  const raw = window.localStorage.getItem(auto_skip_key);
  if (raw === null) return true;
  return raw === "1";
}

export function writeAutoSkipOpening(value: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(auto_skip_key, value ? "1" : "0");
}