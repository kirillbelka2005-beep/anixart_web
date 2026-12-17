import { NextRequest, NextResponse } from "next/server";
import { anixartFetch } from "@/lib/anixart/upstream";
import { parseIntValue } from "@/lib/anixart/json";
import { parseRegisterSession, signUpAuthMessage } from "@/lib/anixart/parsers";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as { login?: string; email?: string; password?: string };
  const login = (body.login ?? "").trim();
  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  if (!login || !email || !password) {
    return NextResponse.json({ error: "Нужны ник, почта и пароль" }, { status: 400 });
  }
  const result = await anixartFetch({
    path: "auth/signUp",
    method: "POST",
    form_body: { login, email, password },
  });
  const session = parseRegisterSession(result.json);
  if (session) {
    return NextResponse.json({
      ok: true,
      hash: session.hash,
      code_length: session.code_length,
      code_time_left: session.code_time_left,
      resent: session.resent,
    });
  }
  const code = parseIntValue(result.json.code) ?? -1;
  if (code === 8 || code === 10) {
    const retry_after = parseIntValue(result.json.code_time_left) ?? 120;
    return NextResponse.json(
      { error: signUpAuthMessage(code), code, throttled: true, retry_after },
      { status: 429 },
    );
  }
  return NextResponse.json({ error: signUpAuthMessage(code), code }, { status: 400 });
}