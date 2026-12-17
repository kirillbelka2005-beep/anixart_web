import { NextResponse } from "next/server";
import { readSession } from "@/lib/anixart/session";

export async function GET() {
  const session = await readSession();
  if (!session) return NextResponse.json({ authenticated: false });
  return NextResponse.json({
    authenticated: true,
    profile_id: session.profile_id,
    login: session.login,
  });
}
