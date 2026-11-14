import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { publishDuePosts } from "@/lib/publish-due-posts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function digest(value: string) {
  return createHash("sha256").update(value, "utf8").digest();
}

function secretMatches(supplied: string, expected: string) {
  return Boolean(supplied) && timingSafeEqual(digest(supplied), digest(expected));
}

/** Vercel Cron sends `Authorization: Bearer ${CRON_SECRET}`; `?secret=` for manual runs. */
export async function GET(req: Request) {
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return NextResponse.json(
      { error: "CRON_SECRET não configurado" },
      { status: 503 },
    );
  }

  const authorization = req.headers.get("authorization") ?? "";
  const bearer = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";
  const querySecret = new URL(req.url).searchParams.get("secret") ?? "";
  if (!secretMatches(bearer, expected) && !secretMatches(querySecret, expected)) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  try {
    return NextResponse.json(await publishDuePosts(new Date()));
  } catch (error) {
    const message =
      error instanceof Error ? error.message.slice(0, 300) : "Falha ao publicar";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
