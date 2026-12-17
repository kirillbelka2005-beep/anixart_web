"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "@/lib/intl/useTranslations";
import type { QrAuthSession } from "@/lib/anixart/types";
import ui from "@/components/ui.module.scss";
import styles from "./login.module.scss";

export default function LoginPage() {
  const t = useTranslations();
  const router = useRouter();
  const [session, set_session] = useState<QrAuthSession | null>(null);
  const [status, set_status] = useState(t("login_qr_create"));
  const [error, set_error] = useState<string | null>(null);
  const [login, set_login] = useState("");
  const [password, set_password] = useState("");

  async function createQr() {
    set_error(null);
    set_status(t("login_qr_create"));
    const response = await fetch("/api/auth/qr", { method: "POST" });
    const json = await response.json();
    if (!response.ok) {
      set_error(json.error || "QR error");
      return;
    }
    set_session(json);
    set_status(t("login_qr_waiting"));
  }

  useEffect(() => {
    void createQr();
  }, []);

  useEffect(() => {
    if (!session) return;
    const interval = window.setInterval(async () => {
      const response = await fetch("/api/auth/qr/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: session.key, secret: session.secret }),
      });
      const json = await response.json();
      if (!response.ok) {
        set_error(json.error);
        return;
      }
      if (json.status === "scanned") set_status(t("login_qr_scanned"));
      if (json.status === "signed_in") {
        router.replace("/");
        router.refresh();
      }
    }, (session.poll_interval || 3) * 1000);
    return () => window.clearInterval(interval);
  }, [session, router, t]);

  async function onPassword(event: FormEvent) {
    event.preventDefault();
    set_error(null);
    const response = await fetch("/api/auth/sign-in", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login, password }),
    });
    const json = await response.json();
    if (!response.ok) {
      set_error(json.error);
      return;
    }
    router.replace("/");
    router.refresh();
  }

  return (
    <main className={styles.wrap}>
      <section className={styles.card}>
        <div className={styles.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.logo} src="/icon-192.png" alt="" width={56} height={56} />
          <h1 className={styles.title}>{t("login_title")}</h1>
        </div>
        <p className={styles.hint}>{t("login_qr_hint")}</p>
        {session?.qr_data_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={styles.qr} src={session.qr_data_url} alt={t("login_qr_alt")} width={240} height={240} />
        ) : (
          <p className={styles.status}>{t("loading")}</p>
        )}
        {session?.pin ? (
          <p className={styles.pin}>
            {t("login_pin")} {session.pin}
          </p>
        ) : null}
        <p className={styles.status}>{status}</p>
        {error ? <p className={styles.error}>{error}</p> : null}
        <button className={`${ui.button_ghost} ${ui.button_wide}`} type="button" onClick={() => void createQr()}>
          {t("login_qr_refresh")}
        </button>
        <div className={styles.divider}>{t("login_or")}</div>
        <form className={styles.form} onSubmit={onPassword}>
          <input
            className={ui.search_input}
            placeholder={t("login_nickname")}
            value={login}
            autoComplete="username"
            onChange={(event) => set_login(event.target.value)}
          />
          <input
            className={ui.search_input}
            placeholder={t("login_password")}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => set_password(event.target.value)}
          />
          <button className={`${ui.button} ${ui.button_wide}`} type="submit">
            {t("login_submit")}
          </button>
        </form>
      </section>
    </main>
  );
}
