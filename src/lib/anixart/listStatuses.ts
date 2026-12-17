import type { MessageKey } from "@/lib/intl/locales/ru";

export const list_statuses: { status: number; key: MessageKey }[] = [
  { status: 1, key: "list_watching" },
  { status: 2, key: "list_plan" },
  { status: 3, key: "list_completed" },
  { status: 4, key: "list_hold" },
  { status: 5, key: "list_dropped" },
];
