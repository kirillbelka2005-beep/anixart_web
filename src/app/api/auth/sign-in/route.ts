import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { login_cookie, profile_id_cookie, token_cookie } from "@/lib/anixart/constants";
import { sessionCookieOptions } from "@/lib/anixart/session";
import { anixartFetch } from "@/lib/anixart/upstream";
import { parseIntValue } from "@/lib/anixart/json";
import { parseSignInToken } from "@/lib/anixart/parsers";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as { login?: string; password?: string };
  const login = (body.login ?? "").trim();
  const password = body.password ?? "";
  if (!login || !password) {
    return NextResponse.json({ error: "Нужны ник и пароль" }, { status: 400 });
  }
  const result = await anixartFetch({
    path: "auth/signIn",
    method: "POST",
    form_body: { login, password },
  });
  const code = parseIntValue(result.json.code) ?? -1;
  const signed = parseSignInToken(result.json);
  if (signed) {
    const store = await cookies();
    const options = sessionCookieOptions();
    store.set(token_cookie, signed.token, options);
    if (signed.profile?.id) store.set(profile_id_cookie, String(signed.profile.id), options);
    if (signed.profile?.login) store.set(login_cookie, signed.profile.login, options);
    return NextResponse.json({ ok: true, profile: signed.profile });
  }
  const message =
    code === 1
      ? "Сервер вернул code 1 (часто на неофициальном клиенте). Войди по QR."
      : code === 2
        ? "Неверный логин"
        : code === 3
          ? "Неверный пароль"
          : `Ошибка входа (${code})`;
  return NextResponse.json({ error: message, code }, { status: 400 });
}
