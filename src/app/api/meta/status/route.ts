import { NextResponse } from "next/server";
import { authorizeMetaRequest } from "@/lib/meta/auth";
import { getMetaConnectionStatus } from "@/lib/meta/tokens";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const denied = await authorizeMetaRequest(req);
  if (denied) return denied;
  try {
    // Status only: the token is never part of this payload.
    return NextResponse.json(await getMetaConnectionStatus(), {
      headers: { "cache-control": "no-store" },
    });
  } catch {
    return NextResponse.json({ connected: false }, { status: 200 });
  }
}
