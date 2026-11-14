"use client";

import { getFirebaseDb, isFirebaseConfigured } from "@/lib/firebase/client";
import {
  COLLECTIONS,
  removeDoc,
  saveSettings,
  upsertDoc,
} from "@/lib/firebase/sync";

/** Persistência opcional no Firestore (no-op se Firebase não estiver configurado). */
export function cloudEnabled() {
  return isFirebaseConfigured() && Boolean(getFirebaseDb());
}

export async function cloudUpsert(col: string, id: string, data: object) {
  const db = getFirebaseDb();
  if (!db) return;
  const { id: _id, ...rest } = data as { id?: string } & Record<string, unknown>;
  await upsertDoc(db, col, id, rest);
}

export async function cloudRemove(col: string, id: string) {
  const db = getFirebaseDb();
  if (!db) return;
  await removeDoc(db, col, id);
}

export async function cloudSaveSettings(data: {
  allowedEmails?: string[];
  approvedTotal?: number;
}) {
  const db = getFirebaseDb();
  if (!db) return;
  await saveSettings(db, data);
}

export { COLLECTIONS };
