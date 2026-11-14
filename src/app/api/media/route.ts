import { del } from "@vercel/blob";
import { NextResponse } from "next/server";
import {
  isBlobConfigured,
  readBearerToken,
  requireActiveMember,
} from "@/lib/firebase/require-member";
import { isFirebaseAdminConfigured } from "@/lib/firebase/admin";

export async function DELETE(req: Request) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Firebase Admin não configurado" }, { status: 503 });
  }
  if (!isBlobConfigured()) {
    return NextResponse.json({ error: "Vercel Blob não configurado" }, { status: 503 });
  }

  const token = readBearerToken(req);
  if (!token) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  let member;
  try {
    member = await requireActiveMember(token);
  } catch {
    return NextResponse.json({ error: "Token inválido" }, { status: 401 });
  }
  if (!member) {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }

  let body: { url?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const url = body.url?.trim();
  if (!url || !url.includes("blob.vercel-storage.com")) {
    return NextResponse.json({ error: "URL inválida" }, { status: 400 });
  }

  try {
    await del(url, { token: process.env.BLOB_READ_WRITE_TOKEN });
  } catch {
    /* already gone */
  }

  return NextResponse.json({ ok: true });
}
