import { createHash, randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import { NextResponse } from "next/server";
import {
  AgencyApiError,
  assertAgencyAuth,
  createAgencyPost,
  findAgencyPostByIdempotency,
  listFallbackAgencyPosts,
  parseAgencyPostFields,
  type AgencyPostFields,
} from "@/lib/agency-posts";
import type { MediaAsset, MediaKind } from "@/lib/types";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 80 * 1024 * 1024;

function mediaKind(mime: string): MediaKind {
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("image/")) return "image";
  return "document";
}

function safeFilename(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") ||
    "media";
}

function requestPayloadHash(
  fields: AgencyPostFields,
  mediaIdentity: Record<string, unknown> | null,
) {
  return createHash("sha256")
    .update(
      JSON.stringify({
        caption: fields.caption,
        format: fields.format,
        scheduledAt: fields.scheduledAt,
        title: fields.title ?? null,
        sourcePath: fields.sourcePath ?? null,
        mediaUrl: fields.mediaUrl ?? null,
        media: mediaIdentity,
      }),
    )
    .digest("hex");
}

async function parseRequest(req: Request) {
  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const fileEntry = form.get("file");
    const file =
      fileEntry instanceof File && fileEntry.size > 0 ? fileEntry : undefined;
    const fields = parseAgencyPostFields({
      caption: form.get("caption"),
      format: form.get("format"),
      scheduledAt: form.get("scheduledAt"),
      title: form.get("title"),
      sourcePath: form.get("sourcePath"),
    });
    return { fields, file };
  }

  if (!contentType.includes("application/json")) {
    throw new AgencyApiError(
      400,
      "Content-Type deve ser application/json ou multipart/form-data",
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new AgencyApiError(400, "JSON inválido");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AgencyApiError(400, "Corpo JSON inválido");
  }
  return {
    fields: parseAgencyPostFields(body as Record<string, unknown>),
    file: undefined,
  };
}

async function uploadFile(
  file: File,
  bytes: Buffer,
): Promise<MediaAsset> {
  if (file.size > MAX_FILE_BYTES) {
    throw new AgencyApiError(400, "Arquivo excede o limite de 80 MB");
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new AgencyApiError(503, "BLOB_READ_WRITE_TOKEN não configurado");
  }

  const blob = await put(
    `agency/${Date.now()}-${safeFilename(file.name)}`,
    bytes,
    {
      access: "public",
      addRandomSuffix: true,
      contentType: file.type || "application/octet-stream",
      token: process.env.BLOB_READ_WRITE_TOKEN,
    },
  );
  const mime = file.type || "application/octet-stream";
  return {
    id: `media-${randomUUID()}`,
    name: file.name,
    mime,
    kind: mediaKind(mime),
    size: file.size,
    createdAt: new Date().toISOString(),
    url: blob.url,
    storagePath: blob.pathname,
  };
}

const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  mov: "video/quicktime",
  m4v: "video/x-m4v",
  webm: "video/webm",
};

function remoteMedia(url: string): MediaAsset {
  const name = url.split("/").pop()?.split(/[?#]/)[0] || "media";
  const extension = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
  const mime = MIME_BY_EXTENSION[extension] ?? "application/octet-stream";
  return {
    id: `media-${randomUUID()}`,
    name,
    mime,
    kind: mediaKind(mime),
    size: 0,
    createdAt: new Date().toISOString(),
    url,
    storagePath: url,
  };
}

export async function GET() {
  const posts = await listFallbackAgencyPosts();
  return NextResponse.json({ posts });
}

export async function POST(req: Request) {
  try {
    assertAgencyAuth(req);
    const { fields, file } = await parseRequest(req);
    const idempotencyKey =
      req.headers.get("idempotency-key")?.trim() || undefined;
    if (idempotencyKey && idempotencyKey.length > 200) {
      throw new AgencyApiError(400, "Idempotency-Key excede 200 caracteres");
    }

    let bytes: Buffer | undefined;
    let identity: Record<string, unknown> | null = null;
    if (file) {
      if (file.size > MAX_FILE_BYTES) {
        throw new AgencyApiError(400, "Arquivo excede o limite de 80 MB");
      }
      bytes = Buffer.from(await file.arrayBuffer());
      identity = {
        name: file.name,
        type: file.type,
        size: file.size,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      };
    } else if (fields.mediaUrl) {
      identity = { url: fields.mediaUrl };
    }

    const payloadHash = requestPayloadHash(fields, identity);
    if (idempotencyKey) {
      const existing = await findAgencyPostByIdempotency(
        idempotencyKey,
        payloadHash,
      );
      if (existing) {
        return NextResponse.json({
          postId: existing.postId,
          status: "scheduled",
        });
      }
    }

    const media = file
      ? [await uploadFile(file, bytes!)]
      : fields.mediaUrl
        ? [remoteMedia(fields.mediaUrl)]
        : [];
    const result = await createAgencyPost({
      ...fields,
      idempotencyKey,
      payloadHash,
      media,
    });
    return NextResponse.json({ postId: result.postId, status: "scheduled" });
  } catch (error) {
    if (error instanceof AgencyApiError) {
      return NextResponse.json(
        { error: error.message.replace(/^\d+\s+/, "") },
        { status: error.status },
      );
    }
    const message =
      error instanceof Error ? error.message : "Falha ao criar post";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
