"use client";

import { getDownloadURL, ref, uploadBytes, deleteObject } from "firebase/storage";
import { getFirebaseStorage } from "@/lib/firebase/client";
import type { MediaAsset, MediaKind } from "@/lib/types";
import { uid } from "@/lib/utils";

export async function uploadMediaFile(
  file: File,
  kind: MediaKind,
  folder = "media",
): Promise<MediaAsset> {
  const storage = getFirebaseStorage();
  if (!storage) {
    throw new Error("Firebase Storage não configurado");
  }
  const id = uid("media");
  const path = `${folder}/${id}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file, { contentType: file.type });
  const url = await getDownloadURL(storageRef);
  return {
    id,
    name: file.name,
    mime: file.type,
    kind,
    size: file.size,
    createdAt: new Date().toISOString(),
    url,
    storagePath: path,
  };
}

export async function deleteMediaFile(storagePath?: string) {
  if (!storagePath) return;
  const storage = getFirebaseStorage();
  if (!storage) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch {
    /* already gone */
  }
}
