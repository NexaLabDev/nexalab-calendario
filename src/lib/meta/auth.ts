import { NextResponse } from "next/server";
import {
  isFirebaseAdminConfigured,
} from "@/lib/firebase/admin";
import { readBearerToken, requireActiveMember } from "@/lib/firebase/require-member";

export const META_STATE_COOKIE = "meta_oauth_state";

/**
 * Only an authenticated panel member may start the OAuth flow or read status.
 * Without this, anyone could connect their own Instagram and overwrite ours.
 * Returns a NextResponse to send on failure, or null when authorized.
 *
 * Local dev without Firebase Admin: allowed (no accounts to check against).
 * Production without Firebase Admin: refused.
 */
export async function authorizeMetaRequest(
  req: Request,
  options: { requireAdmin?: boolean } = {},
): Promise<NextResponse | null> {
  if (!isFirebaseAdminConfigured()) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Firebase Admin não configurado no servidor." },
        { status: 503 },
      );
    }
    return null;
  }

  const idToken = readBearerToken(req);
  if (!idToken) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }
  try {
    const member = await requireActiveMember(idToken);
    if (!member || (options.requireAdmin && member.role !== "admin")) {
      return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "Token inválido" }, { status: 401 });
  }
  return null;
}
