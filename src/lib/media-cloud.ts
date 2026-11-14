"use client";

import { upload } from "@vercel/blob/client";
import type { MediaAsset, MediaKind } from "@/lib/types";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { uid } from "@/lib/utils";

async function idToken() {
  const auth = getFirebaseAuth();
  const token = await auth?.currentUser?.getIdToken();
  if (!token) throw new Error("Faça login para enviar arquivos");
  return token;
}

function kindFromMime(mime: string): MediaKind | null {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (
    mime === "application/pdf" ||
    mime.startsWith("application/") ||
    mime === "text/plain"
  ) {
    return "document";
  }
  return null;
}

export async function uploadMediaToCloud(file: File): Promise<MediaAsset> {
  const token = await idToken();
  const kind = kindFromMime(file.type);
  if (!kind) throw new Error(`Tipo não suportado: ${file.type}`);

  const id = uid("media");
  const safeName = file.name.replace(/[^\w.\-]+/g, "_") || "arquivo";
  const pathname = `media/${id}-${safeName}`;

  const blob = await upload(pathname, file, {
    access: "public",
    handleUploadUrl: "/api/media/upload",
    clientPayload: JSON.stringify({ idToken: token }),
  });

  return {
    id,
    name: file.name,
    mime: file.type,
    kind,
    size: file.size,
    createdAt: new Date().toISOString(),
    url: blob.url,
    storagePath: blob.url,
  };
}

/** Foto de perfil (só imagens). */
export async function uploadAvatarToCloud(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Envie uma imagem (JPG, PNG ou WEBP)");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Foto máx. 5 MB");
  }
  const token = await idToken();
  const id = uid("avatar");
  const safeName = file.name.replace(/[^\w.\-]+/g, "_") || "foto.jpg";
  const pathname = `avatars/${id}-${safeName}`;
  const blob = await upload(pathname, file, {
    access: "public",
    handleUploadUrl: "/api/media/upload",
    clientPayload: JSON.stringify({ idToken: token }),
  });
  return blob.url;
}

export async function deleteMediaFromCloud(url?: string) {
  if (!url || !url.includes("blob.vercel-storage.com")) return;
  try {
    const token = await idToken();
    await fetch("/api/media", {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url }),
    });
  } catch {
    /* ignore */
  }
}
