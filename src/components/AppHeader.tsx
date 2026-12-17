"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "@/lib/intl/useTranslations";
import styles from "./AppHeader.module.scss";

export function AppHeader() {
  const t = useTranslations();
  const pathname = usePathname();
  if (pathname.startsWith("/login") || pathname.startsWith("/watch")) return null;

  const items = [
    { href: "/", label: t("tab_home") },
    { href: "/catalog", label: t("tab_catalog") },
    { href: "/bookmarks", label: t("tab_bookmarks") },
    { href: "/profile", label: t("tab_profile") },
  ];

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.logo} src="/icon-192.png" alt="" width={28} height={28} />
          {t("app_name")}
        </Link>
        <nav className={styles.nav} aria-label={t("app_name")}>
          {items.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`${styles.link} ${active ? styles.link_active : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className={styles.tools}>
          <Link href="/catalog?focus=1" className={styles.icon_btn} aria-label={t("header_search")}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20L16.5 16.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </Link>
        </div>
      </div>
    </header>
  );
}
