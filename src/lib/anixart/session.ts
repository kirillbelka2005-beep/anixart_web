import { cookies } from "next/headers";
import { login_cookie, profile_id_cookie, token_cookie } from "./constants";
import type { SessionUser } from "./types";

export async function readSession(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(token_cookie)?.value;
  if (!token) return null;
  const profile_id_raw = store.get(profile_id_cookie)?.value;
  return {
    token,
    profile_id: profile_id_raw ? Number.parseInt(profile_id_raw, 10) || null : null,
    login: store.get(login_cookie)?.value ?? null,
  };
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  };
}
