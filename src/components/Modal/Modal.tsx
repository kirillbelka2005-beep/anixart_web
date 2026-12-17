"use client";

import { useEffect } from "react";
import ui from "@/components/ui.module.scss";
import styles from "./Modal.module.scss";

type ModalProps = {
  open: boolean;
  title: string;
  subtitle?: string;
  steps?: { label: string; active: boolean }[];
  on_close: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
};

export function Modal({ open, title, subtitle, steps, on_close, children, footer }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className={styles.backdrop}
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) on_close();
      }}
    >
      <div className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header className={styles.head}>
          <div>
            <h2 id="modal-title" className={styles.title}>
              {title}
            </h2>
            {subtitle ? <p className={styles.sub}>{subtitle}</p> : null}
          </div>
          <button className={ui.button_ghost} type="button" onClick={on_close} aria-label="Закрыть">
            ✕
          </button>
        </header>
        {steps && steps.length > 0 ? (
          <div className={styles.steps} aria-hidden="true">
            {steps.map((step) => (
              <span key={step.label} className={`${styles.step} ${step.active ? styles.step_active : ""}`} />
            ))}
          </div>
        ) : null}
        <div className={styles.body}>{children}</div>
        {footer ? <footer className={styles.foot}>{footer}</footer> : null}
      </div>
    </div>
  );
}