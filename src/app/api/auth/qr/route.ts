import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { anixartFetch } from "@/lib/anixart/upstream";
import { parseQrSession, qrSignInUrl } from "@/lib/anixart/parsers";

export async function POST() {
  const result = await anixartFetch({
    path: "auth/qr/create",
    method: "POST",
    form_body: { device: "Anixart Web" },
  });
  try {
    const session = parseQrSession(result.json);
    const sign_in_url = qrSignInUrl(session.key);
    const qr_data_url = await QRCode.toDataURL(sign_in_url, { margin: 1, width: 280 });
    return NextResponse.json({ ...session, sign_in_url, qr_data_url });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "QR error", code: result.json.code },
      { status: 400 },
    );
  }
}
