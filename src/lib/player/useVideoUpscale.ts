import { type RefObject, useEffect, useRef } from "react";
import { profileForEnhanceMode } from "./anime4kProfiles";
import { readPlayerEnhanceMode, writePlayerEnhanceMode } from "./playerPrefs";

export type PlayerEnhanceMode = "off" | "lite" | "high" | "ultra";

export function useVideoUpscale(video_ref: RefObject<HTMLVideoElement | null>, mode: PlayerEnhanceMode) {
  const canvas_ref = useRef<HTMLCanvasElement>(null);
  const upscaler_ref = useRef<{ detachVideo: () => void; start: () => void } | null>(null);
  const mode_ref = useRef(mode);

  useEffect(() => {
    mode_ref.current = mode;
    if (mode !== "off") writePlayerEnhanceMode(mode);
  }, [mode]);

  useEffect(() => {
    const video = video_ref.current;
    const canvas = canvas_ref.current;
    if (!video || !canvas) return;

    let disposed = false;

    const reset_video_visibility = () => {
      video.style.opacity = "1";
      video.style.filter = "none";
      canvas.style.visibility = "hidden";
    };

    const teardown = () => {
      upscaler_ref.current?.detachVideo();
      upscaler_ref.current = null;
      reset_video_visibility();
    };

    if (mode === "off") {
      teardown();
      return teardown;
    }

    void (async () => {
      try {
        const lib = await import("anime4k.js");
        if (disposed) return;

        if (!lib.VideoUpscaler.isSupported()) {
          reset_video_visibility();
          return;
        }

        const profile = await profileForEnhanceMode(mode);
        if (disposed) return;

        upscaler_ref.current?.detachVideo();
        const upscaler = new lib.VideoUpscaler(profile, undefined);
        upscaler_ref.current = upscaler;
        video.crossOrigin = video.crossOrigin || "anonymous";
        upscaler.attachVideo(video, canvas);
        video.style.opacity = "0";
        video.style.filter = "none";
        canvas.style.visibility = "visible";
        upscaler.start();
      } catch {
        if (!disposed) reset_video_visibility();
      }
    })();

    return () => {
      disposed = true;
      teardown();
    };
  }, [mode, video_ref]);

  return canvas_ref;
}

export function initialEnhanceMode(): PlayerEnhanceMode {
  const stored = readPlayerEnhanceMode();
  if (stored === "off" || stored === "lite" || stored === "high" || stored === "ultra") return stored;
  return "off";
}