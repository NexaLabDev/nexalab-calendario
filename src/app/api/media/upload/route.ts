import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import {
  isBlobConfigured,
  requireActiveMember,
} from "@/lib/firebase/require-member";
import { isFirebaseAdminConfigured } from "@/lib/firebase/admin";

const MAX_BYTES = 80 * 1024 * 1024;

const ALLOWED = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "application/zip",
];

export async function POST(req: Request) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Firebase Admin não configurado" }, { status: 503 });
  }
  if (!isBlobConfigured()) {
    return NextResponse.json(
      { error: "Vercel Blob não configurado (BLOB_READ_WRITE_TOKEN)" },
      { status: 503 },
    );
  }

  let body: HandleUploadBody;
  try {
    body = (await req.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  try {
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (_pathname, clientPayload) => {
        let idToken = "";
        try {
          const payload = clientPayload ? JSON.parse(clientPayload) : {};
          idToken = String(payload.idToken || "");
        } catch {
          idToken = "";
        }
        if (!idToken) throw new Error("Não autenticado");

        const member = await requireActiveMember(idToken);
        if (!member) throw new Error("Sem permissão");

        return {
          allowedContentTypes: ALLOWED,
          maximumSizeInBytes: MAX_BYTES,
          tokenPayload: JSON.stringify({ uid: member.uid }),
        };
      },
      onUploadCompleted: async () => {
        /* metadados ficam no cliente / Firestore via store */
      },
    });

    return NextResponse.json(json);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha no upload";
    const status =
      message.includes("Não autenticado") || message.includes("Token")
        ? 401
        : message.includes("permissão")
          ? 403
          : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
