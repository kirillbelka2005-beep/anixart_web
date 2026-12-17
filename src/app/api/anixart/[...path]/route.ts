import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { token_cookie } from "@/lib/anixart/constants";
import { anixartFetch } from "@/lib/anixart/upstream";
import { apiCode } from "@/lib/anixart/json";

async function handle(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const joined = path.join("/");
  const store = await cookies();
  const token = store.get(token_cookie)?.value;
  const query: Record<string, string> = {};
  request.nextUrl.searchParams.forEach((value, key) => {
    if (key !== "token") query[key] = value;
  });
  let json_body: unknown;
  let form_body: Record<string, string> | undefined;
  const content_type = request.headers.get("content-type") || "";
  if (request.method !== "GET" && request.method !== "HEAD") {
    if (content_type.includes("application/json")) {
      json_body = await request.json().catch(() => undefined);
    } else if (content_type.includes("application/x-www-form-urlencoded")) {
      const text = await request.text();
      form_body = Object.fromEntries(new URLSearchParams(text));
    }
  }
  let result;
  try {
    result = await anixartFetch({
      path: joined,
      method: request.method,
      token,
      query,
      json_body,
      form_body,
    });
  } catch {
    return NextResponse.json({ error: "Некорректный путь" }, { status: 400 });
  }
  const code = apiCode(result.json);
  if (code === 401) {
    return NextResponse.json({ code: 401, error: "Сессия истекла" }, { status: 401 });
  }
  return NextResponse.json(result.json, { status: result.status });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
