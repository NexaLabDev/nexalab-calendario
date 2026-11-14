import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { META_STATE_COOKIE } from "@/lib/meta/auth";
import {
  MetaWrongAccountError,
  exchangeCodeForLongLivedToken,
  resolveInstagramAccount,
} from "@/lib/meta/oauth";
import { saveMetaCredentials } from "@/lib/meta/tokens";

export const runtime = "nodejs";

function sameState(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function done(req: Request, result: string) {
  // Only a short result code is sent to the browser; never tokens or details.
  const response = NextResponse.redirect(
    new URL(`/calendario?meta=${result}`, req.url),
  );
  response.cookies.set(META_STATE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/meta/oauth",
    maxAge: 0,
  });
  return response;
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const cookieHeader = req.headers.get("cookie") ?? "";
  const expected = cookieHeader
    .split(/;\s*/)
    .find((part) => part.startsWith(`${META_STATE_COOKIE}=`))
    ?.slice(META_STATE_COOKIE.length + 1);
  const state = params.get("state");

  if (!expected || !state || !sameState(expected, state)) {
    return done(req, "invalid_state");
  }
  if (params.get("error")) return done(req, "denied");

  const code = params.get("code");
  if (!code) return done(req, "missing_code");

  try {
    const { accessToken, expiresIn, userId } =
      await exchangeCodeForLongLivedToken(code);
    // Throws MetaWrongAccountError before anything is saved, so a wrong
    // account can never overwrite the stored nexalab.co credentials.
    const { igUserId, pageId, username } = await resolveInstagramAccount(
      accessToken,
      userId,
    );
    await saveMetaCredentials({
      userAccessToken: accessToken,
      igUserId,
      ...(username ? { igUsername: username } : {}),
      ...(pageId ? { pageId } : {}),
      ...(expiresIn
        ? { expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString() }
        : {}),
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    if (error instanceof MetaWrongAccountError) return done(req, "wrong_account");
    console.error(
      "Meta OAuth callback failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return done(req, "failed");
  }
  return done(req, "connected");
}
