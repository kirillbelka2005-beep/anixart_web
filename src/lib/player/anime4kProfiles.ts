import type { Anime4KShaderConstructor } from "anime4k.js";

/** Режимы как в iOS / anixart.one Mode A (CNN Restore M + Upscale M). */
export async function loadAnime4kModule() {
  return import("anime4k.js");
}

export async function profileForEnhanceMode(
  mode: "lite" | "high" | "ultra",
): Promise<Anime4KShaderConstructor[]> {
  const lib = await loadAnime4kModule();
  switch (mode) {
    case "lite":
      return [lib.Anime4K_Clamp_Highlights, lib.Anime4K_Restore_CNN_M];
    case "high":
      return lib.ANIME4KJS_SIMPLE_M_2X;
    case "ultra":
      return lib.ANIME4K_LOWEREND_MODE_A;
    default:
      return lib.ANIME4KJS_EMPTY;
  }
}