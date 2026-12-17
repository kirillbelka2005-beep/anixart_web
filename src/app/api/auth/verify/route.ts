import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { login_cookie, profile_id_cookie, token_cookie } from "@/lib/anixart/constants";
import { sessionCookieOptions } from "@/lib/anixart/session";
import { anixartFetch } from "@/lib/anixart/upstream";
import { parseIntValue } from "@/lib/anixart/json";
import { normalizeVerifyCode, parseSignInToken, verifyRegisterMessage } from "@/lib/anixart/parsers";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    login?: string;
    email?: string;
    password?: string;
    hash?: string;
    code?: string;
  };
  const login = (body.login ?? "").trim();
  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  const hash = (body.hash ?? "").trim();
  const code = normalizeVerifyCode(body.code ?? "");
  if (!login || !email || !password || !hash || code.length < 4) {
    return NextResponse.json({ error: "Введи 4 цифры из письма" }, { status: 400 });
  }
  const result = await anixartFetch({
    path: "auth/verify",
    method: "POST",
    form_body: { login, email, password, hash, code },
  });
  const signed = parseSignInToken(result.json);
  if (signed) {
    const store = await cookies();
    const options = sessionCookieOptions();
    store.set(token_cookie, signed.token, options);
    if (signed.profile?.id) store.set(profile_id_cookie, String(signed.profile.id), options);
    if (signed.profile?.login) store.set(login_cookie, signed.profile.login, options);
    return NextResponse.json({ ok: true, profile: signed.profile });
  }
  const api_code = parseIntValue(result.json.code) ?? -1;
  return NextResponse.json({ error: verifyRegisterMessage(api_code), code: api_code }, { status: 400 });
}