import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { authorizeMetaRequest, META_STATE_COOKIE } from "@/lib/meta/auth";
import { buildMetaOAuthUrl } from "@/lib/meta/oauth";

export const runtime = "nodejs";

function begin(req: Request, asJson: boolean) {
  return authorizeMetaRequest(req, { requireAdmin: true }).then((denied) => {
    if (denied) return denied;

    let url: string;
    const state = randomBytes(24).toString("hex");
    try {
      url = buildMetaOAuthUrl(state);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Meta não configurado" },
        { status: 503 },
      );
    }

    const response = asJson
      ? NextResponse.json({ url })
      : NextResponse.redirect(url);
    response.cookies.set(META_STATE_COOKIE, state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax", // must survive the top-level redirect back from Facebook
      path: "/api/meta/oauth",
      maxAge: 600,
    });
    return response;
  });
}

/** Panel button (needs Authorization: Bearer <Firebase ID token>): returns the dialog URL. */
export function POST(req: Request) {
  return begin(req, true);
}

/** Direct navigation; only usable without Firebase Admin (local dev). */
export function GET(req: Request) {
  return begin(req, false);
}
