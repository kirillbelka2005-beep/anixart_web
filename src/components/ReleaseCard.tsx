"use client";

import Link from "next/link";
import { displayTitle } from "@/lib/anixart/parsers";
import type { ReleaseSummary } from "@/lib/anixart/types";
import styles from "./ReleaseCard.module.scss";

export function ReleaseCard({ release, caption }: { release: ReleaseSummary; caption?: string }) {
  const grade = release.grade && release.grade > 0 ? release.grade.toFixed(1) : null;
  const episodes =
    release.episodes_released != null
      ? release.episodes_total
        ? `${release.episodes_released}/${release.episodes_total}`
        : String(release.episodes_released)
      : null;

  return (
    <Link href={`/release/${release.id}`} className={styles.card}>
      <div className={styles.poster_wrap}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className={styles.poster}
          src={release.image || "/icon-192.png"}
          alt=""
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={(event) => {
            event.currentTarget.src = "/icon-192.png";
          }}
        />
        {grade ? <span className={styles.grade}>{grade}</span> : null}
        {episodes ? <span className={styles.eps}>{episodes}</span> : null}
      </div>
      <div className={styles.title}>{displayTitle(release)}</div>
      {caption ? <div className={styles.meta}>{caption}</div> : null}
    </Link>
  );
}
