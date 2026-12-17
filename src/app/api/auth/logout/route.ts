import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { login_cookie, profile_id_cookie, token_cookie } from "@/lib/anixart/constants";

export async function POST() {
  const store = await cookies();
  store.delete(token_cookie);
  store.delete(profile_id_cookie);
  store.delete(login_cookie);
  return NextResponse.json({ ok: true });
}
