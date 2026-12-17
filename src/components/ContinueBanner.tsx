"use client";

import Link from "next/link";
import { displayTitle, historyCaption } from "@/lib/anixart/parsers";
import type { WatchHistoryItem } from "@/lib/anixart/types";
import { useTranslations } from "@/lib/intl/useTranslations";
import styles from "./ContinueBanner.module.scss";

export function ContinueBanner({ item }: { item: WatchHistoryItem }) {
  const t = useTranslations();
  return (
    <Link href={`/release/${item.release.id}`} className={styles.banner}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={styles.poster}
        src={item.release.image || "/icon-192.png"}
        alt=""
        width={88}
        height={132}
      />
      <div className={styles.body}>
        <span className={styles.kicker}>{t("continue_watch")}</span>
        <strong className={styles.title}>{displayTitle(item.release)}</strong>
        <span className={styles.meta}>{historyCaption(item)}</span>
      </div>
      <span className={styles.cta}>{t("watch")}</span>
    </Link>
  );
}
