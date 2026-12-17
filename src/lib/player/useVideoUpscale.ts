import { type RefObject, useEffect, useRef } from "react";

export type PlayerEnhanceMode = "off" | "lite" | "high" | "ultra";

function scaleForMode(mode: PlayerEnhanceMode): number {
  switch (mode) {
    case "lite":
      return 1.25;
    case "high":
      return 1.5;
    case "ultra":
      return 2;
    default:
      return 1;
  }
}

function filterForMode(mode: PlayerEnhanceMode): string {
  switch (mode) {
    case "lite":
      return "contrast(1.06) saturate(1.08) brightness(1.02)";
    case "high":
      return "contrast(1.1) saturate(1.12) brightness(1.03)";
    case "ultra":
      return "contrast(1.12) saturate(1.15) brightness(1.04)";
    default:
      return "none";
  }
}

export function useVideoUpscale(video_ref: RefObject<HTMLVideoElement | null>, mode: PlayerEnhanceMode) {
  const canvas_ref = useRef<HTMLCanvasElement>(null);
  const cancel_ref = useRef(false);

  useEffect(() => {
    const video = video_ref.current;
    const canvas = canvas_ref.current;
    if (!video || !canvas) return;

    cancel_ref.current = false;

    if (mode === "off") {
      canvas.style.display = "none";
      video.style.opacity = "1";
      video.style.filter = "none";
      return;
    }

    if (mode === "lite" || mode === "high") {
      canvas.style.display = "none";
      video.style.opacity = "1";
      video.style.filter = filterForMode(mode);
      return () => {
        video.style.filter = "none";
      };
    }

    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const scale = scaleForMode(mode);
    canvas.style.display = "block";
    canvas.style.filter = filterForMode(mode);
    video.style.opacity = "0";

    const paint = () => {
      if (cancel_ref.current) return;
      if (document.hidden || video.paused || video.readyState < 2) {
        return;
      }
      const width = video.videoWidth;
      const height = video.videoHeight;
      if (width > 0 && height > 0) {
        const target_w = Math.min(Math.round(width * scale), 1920);
        const target_h = Math.round((height / width) * target_w);
        if (canvas.width !== target_w || canvas.height !== target_h) {
          canvas.width = target_w;
          canvas.height = target_h;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(video, 0, 0, target_w, target_h);
      }
      const rvfc = (video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number })
        .requestVideoFrameCallback;
      if (typeof rvfc === "function") {
        rvfc.call(video, paint);
      } else {
        window.requestAnimationFrame(paint);
      }
    };

    const on_play = () => paint();
    video.addEventListener("play", on_play);
    if (!video.paused) paint();

    return () => {
      cancel_ref.current = true;
      video.removeEventListener("play", on_play);
      video.style.opacity = "1";
      video.style.filter = "none";
      canvas.style.display = "none";
    };
  }, [mode, video_ref]);

  return canvas_ref;
}