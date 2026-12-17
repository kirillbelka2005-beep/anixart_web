import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { login_cookie, profile_id_cookie, token_cookie } from "@/lib/anixart/constants";
import { sessionCookieOptions } from "@/lib/anixart/session";
import { anixartFetch } from "@/lib/anixart/upstream";
import { parseIntValue } from "@/lib/anixart/json";
import { parseSignInToken, qrAuthMessage } from "@/lib/anixart/parsers";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as { key?: string; secret?: string };
  if (!body.key || !body.secret) {
    return NextResponse.json({ error: "Нет key/secret" }, { status: 400 });
  }
  const result = await anixartFetch({
    path: "auth/qr/status",
    method: "POST",
    form_body: { key: body.key, secret: body.secret },
  });
  const code = parseIntValue(result.json.code) ?? -1;
  if (code !== 0) {
    return NextResponse.json({ error: qrAuthMessage(code), code }, { status: 400 });
  }
  const signed = parseSignInToken(result.json);
  if (signed) {
    const store = await cookies();
    const options = sessionCookieOptions();
    store.set(token_cookie, signed.token, options);
    if (signed.profile?.id) store.set(profile_id_cookie, String(signed.profile.id), options);
    if (signed.profile?.login) store.set(login_cookie, signed.profile.login, options);
    return NextResponse.json({ status: "signed_in", profile: signed.profile });
  }
  const status = parseIntValue(result.json.status) ?? 0;
  if (status === 1) {
    return NextResponse.json({ status: "scanned", device: result.json.device ?? null });
  }
  return NextResponse.json({ status: "waiting" });
}
