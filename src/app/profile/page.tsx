"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiGet } from "@/lib/anixart/client";
import { list_statuses } from "@/lib/anixart/listStatuses";
import { parseList, parseProfile, parseReleaseSummary } from "@/lib/anixart/parsers";
import { asDict } from "@/lib/anixart/json";
import type { JsonDict, ProfileSummary, ReleaseSummary } from "@/lib/anixart/types";
import { PageShell } from "@/components/PageShell";
import { ReleaseCard } from "@/components/ReleaseCard";
import { useTranslations } from "@/lib/intl/useTranslations";
import ui from "@/components/ui.module.scss";
import styles from "./profile.module.scss";

export default function ProfilePage() {
  const t = useTranslations();
  const router = useRouter();
  const [profile, set_profile] = useState<ProfileSummary | null>(null);
  const [status, set_status] = useState(1);
  const [items, set_items] = useState<ReleaseSummary[]>([]);
  const [ready, set_ready] = useState(false);

  useEffect(() => {
    void (async () => {
      const me = await fetch("/api/auth/me").then((response) => response.json());
      if (!me.profile_id) return;
      const json = await apiGet<JsonDict>(`profile/${me.profile_id}`);
      set_profile(parseProfile(asDict(json.profile) ?? json));
    })();
  }, []);

  useEffect(() => {
    void (async () => {
      set_ready(false);
      const json = await apiGet<JsonDict>(`profile/list/all/${status}/0`);
      set_items(parseList(json, parseReleaseSummary));
      set_ready(true);
    })();
  }, [status]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  return (
    <PageShell>
      <div className={styles.hero}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className={styles.avatar}
          src={profile?.avatar || "/icon-192.png"}
          alt=""
          width={80}
          height={80}
        />
        <div className={styles.body}>
          <h1 className={styles.name}>{profile?.login || t("tab_profile")}</h1>
          <p className={styles.status}>{profile?.status || t("no_status")}</p>
        </div>
        <button className={`${ui.button_ghost} ${styles.logout}`} type="button" onClick={() => void logout()}>
          {t("logout")}
        </button>
      </div>
      <div className={`${ui.chips} ${styles.tabs}`}>
        {list_statuses.map((item) => (
          <button
            key={item.status}
            type="button"
            className={`${ui.chip} ${status === item.status ? ui.chip_active : ""}`}
            onClick={() => set_status(item.status)}
          >
            {t(item.key)}
          </button>
        ))}
      </div>
      {!ready ? (
        <p className={ui.muted}>{t("loading")}</p>
      ) : items.length === 0 ? (
        <p className={ui.empty}>{t("empty")}</p>
      ) : (
        <div className={ui.grid}>
          {items.map((release) => (
            <ReleaseCard key={release.id} release={release} />
          ))}
        </div>
      )}
    </PageShell>
  );
}
