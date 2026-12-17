"use client";

import type { CollectionSummary } from "@/lib/anixart/types";
import { useTranslations } from "@/lib/intl/useTranslations";
import styles from "./CollectionCard.module.scss";

export function CollectionCard({ item }: { item: CollectionSummary }) {
  const t = useTranslations();
  return (
    <article className={styles.card}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={styles.cover}
        src={item.image || "/icon-192.png"}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={(event) => {
          event.currentTarget.src = "/icon-192.png";
        }}
      />
      <strong className={styles.title}>{item.title}</strong>
      {item.releases_count != null ? (
        <span className={styles.meta}>
          {item.releases_count} {t("releases")}
        </span>
      ) : null}
    </article>
  );
}
