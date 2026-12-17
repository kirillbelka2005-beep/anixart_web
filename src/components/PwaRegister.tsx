"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "@/lib/intl/useTranslations";
import styles from "./PwaRegister.module.scss";

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void> };

export function PwaRegister() {
  const t = useTranslations();
  const [install_event, set_install_event] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    const on_prompt = (event: Event) => {
      event.preventDefault();
      set_install_event(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", on_prompt);
    return () => window.removeEventListener("beforeinstallprompt", on_prompt);
  }, []);

  if (!install_event) return null;
  return (
    <div className={styles.banner}>
      <span className={styles.text}>{t("install_pwa")}</span>
      <button
        className={styles.button}
        type="button"
        onClick={async () => {
          await install_event.prompt();
          set_install_event(null);
        }}
      >
        {t("install_action")}
      </button>
    </div>
  );
}
