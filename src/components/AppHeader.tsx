"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { useTranslations } from "@/lib/intl/useTranslations";
import styles from "./AppHeader.module.scss";

function HeaderSearch() {
  const t = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const search_params = useSearchParams();
  const url_query = pathname.startsWith("/catalog") ? (search_params.get("q") ?? "") : "";
  const [query, set_query] = useState(url_query);

  useEffect(() => {
    set_query(url_query);
  }, [url_query]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length >= 2) {
      router.push(`/catalog?q=${encodeURIComponent(trimmed)}`);
      return;
    }
    router.push("/catalog?focus=1");
  }

  return (
    <form className={styles.search} onSubmit={onSubmit} role="search">
      <span className={styles.search_icon} aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
          <path d="M20 20L16.5 16.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
      <input
        className={styles.search_input}
        type="search"
        name="q"
        value={query}
        placeholder={t("header_search_placeholder")}
        aria-label={t("header_search")}
        enterKeyHint="search"
        autoComplete="off"
        onChange={(event) => set_query(event.target.value)}
      />
    </form>
  );
}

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
          <span className={styles.brand_text}>{t("app_name")}</span>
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
        <Suspense fallback={<div className={styles.search_fallback} />}>
          <HeaderSearch />
        </Suspense>
      </div>
    </header>
  );
}