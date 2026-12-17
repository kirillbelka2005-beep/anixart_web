"use client";

export async function apiGet<T = unknown>(path: string, query?: Record<string, string>): Promise<T> {
  const url = new URL(`/api/anixart/${path.replace(/^\//, "")}`, window.location.origin);
  for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value);
  const response = await fetch(url.toString(), { credentials: "include" });
  const json = await response.json();
  if (!response.ok) throw new Error(json.error || "Ошибка API");
  if (json.code === 401) {
    window.location.href = "/login";
    throw new Error("Сессия истекла");
  }
  return json as T;
}

export async function apiPost<T = unknown>(
  path: string,
  body: unknown,
  kind: "json" | "form" = "json",
): Promise<T> {
  const response = await fetch(`/api/anixart/${path.replace(/^\//, "")}`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": kind === "form" ? "application/x-www-form-urlencoded" : "application/json",
    },
    body: kind === "form" && body && typeof body === "object"
      ? new URLSearchParams(body as Record<string, string>).toString()
      : JSON.stringify(body),
  });
  const json = await response.json();
  if (!response.ok) throw new Error(json.error || "Ошибка API");
  if (json.code === 401) {
    window.location.href = "/login";
    throw new Error("Сессия истекла");
  }
  return json as T;
}
