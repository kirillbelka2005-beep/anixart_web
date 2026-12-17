import { NextRequest, NextResponse } from "next/server";
import { anixartFetch } from "@/lib/anixart/upstream";
import { parseIntValue } from "@/lib/anixart/json";
import { parseRegisterSession, signUpAuthMessage } from "@/lib/anixart/parsers";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as { data?: string };
  const data = (body.data ?? "").trim();
  if (!data) {
    return NextResponse.json({ error: "Укажи ник или почту" }, { status: 400 });
  }
  const result = await anixartFetch({
    path: "auth/restore",
    method: "POST",
    form_body: { data },
  });
  const session = parseRegisterSession(result.json);
  if (session) {
    return NextResponse.json({
      ok: true,
      hash: session.hash,
      code_length: session.code_length,
      code_time_left: session.code_time_left,
    });
  }
  const code = parseIntValue(result.json.code) ?? -1;
  if (code === 2) {
    return NextResponse.json(
      {
        error:
          "По этому нику или почте аккаунт не найден. Проверь опечатку или попробуй восстановление в приложении Anixart.",
        code,
      },
      { status: 400 },
    );
  }
  return NextResponse.json({ error: signUpAuthMessage(code), code }, { status: 400 });
}