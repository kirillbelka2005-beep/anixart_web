import { useEffect, useRef } from "react";

export function useInfiniteScrollSentinel(on_visible: () => void, enabled: boolean) {
  const sentinel_ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const node = sentinel_ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) on_visible();
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled, on_visible]);

  return sentinel_ref;
}