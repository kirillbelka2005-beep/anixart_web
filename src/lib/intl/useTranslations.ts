"use client";

import { useCallback } from "react";
import ru, { type MessageKey } from "./locales/ru";

export function useTranslations() {
  return useCallback((key: MessageKey) => ru[key], []);
}