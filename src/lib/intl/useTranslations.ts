"use client";

import ru, { type MessageKey } from "./locales/ru";

export function useTranslations() {
  return (key: MessageKey) => ru[key];
}
