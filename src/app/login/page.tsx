"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "@/lib/intl/useTranslations";
import type { QrAuthSession } from "@/lib/anixart/types";
import ui from "@/components/ui.module.scss";
import styles from "./login.module.scss";

type AuthMode = "login" | "register";

export default function LoginPage() {
  const t = useTranslations();
  const router = useRouter();
  const [mode, set_mode] = useState<AuthMode>("login");
  const [session, set_session] = useState<QrAuthSession | null>(null);
  const [status, set_status] = useState<string>(t("login_qr_create"));
  const [error, set_error] = useState<string | null>(null);
  const [login, set_login] = useState("");
  const [email, set_email] = useState("");
  const [password, set_password] = useState("");
  const [verify_hash, set_verify_hash] = useState("");
  const [verify_code, set_verify_code] = useState("");
  const [register_step, set_register_step] = useState<"form" | "code">("form");
  const [register_busy, set_register_busy] = useState(false);
  const [resend_after, set_resend_after] = useState(0);
  const [resend_tick, set_resend_tick] = useState(0);
  const [register_email_blocked, set_register_email_blocked] = useState(false);
  const [restore_data, set_restore_data] = useState("");
  const [restore_sent, set_restore_sent] = useState(false);

  void resend_tick;
  const resend_wait_sec = Math.max(0, Math.ceil((resend_after - Date.now()) / 1000));

  useEffect(() => {
    if (resend_wait_sec <= 0) return;
    const timer = window.setInterval(() => set_resend_tick((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [resend_wait_sec, resend_after]);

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
    if (!session || mode !== "login") return;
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
  }, [session, router, t, mode]);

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

  function applyResendCooldown(code_time_left: number | null | undefined, resent: boolean) {
    const base_sec = typeof code_time_left === "number" && code_time_left > 0 ? code_time_left : 120;
    const wait_sec = resent ? Math.min(90, base_sec) : Math.min(115, Math.max(90, base_sec - 5));
    set_resend_after(Date.now() + wait_sec * 1000);
  }

  async function sendSignUpCode(options?: { ignore_cooldown?: boolean }) {
    if (!login.trim() || !email.trim() || !password) {
      return { ok: false as const, error: "Нужны ник, почта и пароль" };
    }
    if (!options?.ignore_cooldown && Date.now() < resend_after) {
      return {
        ok: false as const,
        error: t("register_resend_wait").replace("{sec}", String(resend_wait_sec)),
      };
    }
    const response = await fetch("/api/auth/sign-up", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login: login.trim(), email: email.trim(), password }),
    });
    const json = await response.json();
    if (response.status === 429 && json.throttled) {
      const retry_after = typeof json.retry_after === "number" ? json.retry_after : 120;
      set_resend_after(Date.now() + retry_after * 1000);
      return {
        ok: false as const,
        error: `${json.error} (${retry_after} с)`,
        code: json.code as number | undefined,
      };
    }
    if (!response.ok) {
      if (json.code === 6) {
        set_register_step("form");
        set_register_email_blocked(true);
        set_restore_data(login.trim() || email.trim());
        set_restore_sent(false);
      }
      return { ok: false as const, error: String(json.error || "Ошибка отправки кода"), code: json.code as number | undefined };
    }
    const resent = Boolean(json.resent);
    set_verify_hash(json.hash || "");
    set_verify_code("");
    set_register_step("code");
    applyResendCooldown(json.code_time_left, resent);
    set_status(resent ? t("register_resent_same") : t("register_sent"));
    return { ok: true as const, resent };
  }

  async function requestRegisterCode() {
    if (register_busy) return false;
    set_register_busy(true);
    set_error(null);
    try {
      const result = await sendSignUpCode({ ignore_cooldown: register_step === "form" });
      if (!result.ok) {
        set_error(result.code === 6 ? t("register_email_taken") : result.error);
        return false;
      }
      return true;
    } finally {
      set_register_busy(false);
    }
  }

  async function onRegister(event: FormEvent) {
    event.preventDefault();
    await requestRegisterCode();
  }

  async function onResendCode() {
    await requestRegisterCode();
  }

  async function onVerify(event: FormEvent) {
    event.preventDefault();
    if (register_busy) return;
    if (!verify_hash) {
      set_error("Сначала получи код — «Отправить код снова».");
      return;
    }
    set_register_busy(true);
    set_error(null);
    try {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          login: login.trim(),
          email: email.trim(),
          password,
          hash: verify_hash,
          code: verify_code.replace(/\D/g, ""),
        }),
      });
      const json = await response.json();
      if (!response.ok) {
        if (json.code === 7) {
          set_error(json.error);
          return;
        }
        if (json.code === 8 || json.code === 9 || json.code === 10) {
          set_error(`${json.error} ${t("register_resend_wait").replace("{sec}", String(resend_wait_sec || 90))}`);
          return;
        }
        set_error(json.error);
        return;
      }
      router.replace("/");
      router.refresh();
    } finally {
      set_register_busy(false);
    }
  }

  function switchMode(next: AuthMode) {
    set_mode(next);
    set_error(null);
    set_register_step("form");
    set_verify_code("");
    set_verify_hash("");
    set_resend_after(0);
    set_register_email_blocked(false);
    set_status(next === "login" ? t("login_qr_waiting") : "");
  }

  function goToLogin() {
    set_register_email_blocked(false);
    set_restore_sent(false);
    set_error(null);
    set_mode("login");
    set_register_step("form");
    set_status(t("login_qr_waiting"));
  }

  async function onRestoreAccess() {
    const data = (restore_data || login || email).trim();
    if (!data) {
      set_error("Укажи ник с регистрации или почту");
      return;
    }
    set_register_busy(true);
    set_error(null);
    try {
      const response = await fetch("/api/auth/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data }),
      });
      const json = await response.json();
      if (!response.ok) {
        set_error(json.error);
        set_restore_sent(false);
        return;
      }
      set_restore_sent(true);
      set_status(t("restore_sent"));
    } finally {
      set_register_busy(false);
    }
  }

  return (
    <main className={styles.wrap}>
      <section className={styles.card}>
        <div className={styles.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.logo} src="/icon-192.png" alt="" width={56} height={56} />
          <h1 className={styles.title}>{mode === "login" ? t("login_title") : t("register_title")}</h1>
        </div>
        <div className={styles.tabs}>
          <button
            type="button"
            className={`${styles.tab} ${mode === "login" ? styles.tab_active : ""}`}
            onClick={() => switchMode("login")}
          >
            {t("login_mode")}
          </button>
          <button
            type="button"
            className={`${styles.tab} ${mode === "register" ? styles.tab_active : ""}`}
            onClick={() => switchMode("register")}
          >
            {t("register_mode")}
          </button>
        </div>
        {mode === "login" ? (
          <>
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
          </>
        ) : register_step === "form" ? (
          <>
            <p className={styles.hint}>{t("register_hint")}</p>
            <p className={styles.hint}>{t("register_nick_hint")}</p>
            <form className={styles.form} onSubmit={onRegister}>
              <input
                className={ui.search_input}
                placeholder={t("login_nickname")}
                value={login}
                autoComplete="username"
                onChange={(event) => set_login(event.target.value)}
              />
              <input
                className={ui.search_input}
                placeholder={t("register_email")}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => {
                  set_email(event.target.value);
                  set_register_email_blocked(false);
                }}
              />
              <input
                className={ui.search_input}
                placeholder={t("login_password")}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => set_password(event.target.value)}
              />
              <button className={`${ui.button} ${ui.button_wide}`} type="submit" disabled={register_busy}>
                {register_busy ? t("loading") : t("register_submit")}
              </button>
            </form>
          </>
        ) : (
          <>
            <p className={styles.status}>{status || t("register_sent")}</p>
            <p className={styles.hint}>{email}</p>
            <form className={styles.form} onSubmit={onVerify}>
              <input
                className={ui.search_input}
                placeholder={t("register_code")}
                inputMode="numeric"
                autoComplete="one-time-code"
                value={verify_code}
                onChange={(event) => set_verify_code(event.target.value)}
              />
              <button className={`${ui.button} ${ui.button_wide}`} type="submit" disabled={register_busy}>
                {register_busy ? t("loading") : t("register_verify")}
              </button>
              <button
                className={`${ui.button_ghost} ${ui.button_wide}`}
                type="button"
                disabled={register_busy || resend_wait_sec > 0}
                onClick={() => void onResendCode()}
              >
                {register_busy
                  ? t("loading")
                  : resend_wait_sec > 0
                    ? t("register_resend_wait").replace("{sec}", String(resend_wait_sec))
                    : t("register_resend")}
              </button>
              <button
                className={`${ui.button_ghost} ${ui.button_wide}`}
                type="button"
                onClick={() => {
                  set_register_step("form");
                  set_verify_code("");
                  set_verify_hash("");
                  set_error(null);
                }}
              >
                {t("register_back")}
              </button>
            </form>
          </>
        )}
        {error ? <p className={styles.error}>{error}</p> : null}
        {register_email_blocked ? (
          <div className={styles.form}>
            <p className={styles.hint}>{t("register_email_taken_hint")}</p>
            <input
              className={ui.search_input}
              placeholder={t("restore_data")}
              value={restore_data}
              onChange={(event) => set_restore_data(event.target.value)}
            />
            <button
              className={`${ui.button_ghost} ${ui.button_wide}`}
              type="button"
              disabled={register_busy}
              onClick={() => void onRestoreAccess()}
            >
              {register_busy ? t("loading") : t("restore_submit")}
            </button>
            {restore_sent ? <p className={styles.status}>{t("restore_sent")}</p> : null}
            <button className={`${ui.button_ghost} ${ui.button_wide}`} type="button" onClick={goToLogin}>
              {t("register_go_login")}
            </button>
          </div>
        ) : null}
      </section>
    </main>
  );
}