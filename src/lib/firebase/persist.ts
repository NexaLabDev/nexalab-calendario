"use client";

import { toast } from "@/components/toast";
import { getFirebaseDb, isFirebaseConfigured } from "@/lib/firebase/client";
import { sanitizeForFirestore } from "@/lib/firebase/sanitize";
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

function reportCloudError(action: string, error: unknown) {
  console.error(`[firestore] falha ao ${action}`, error);
  toast("Não foi possível salvar no servidor. Tente novamente.");
}

/**
 * Merge-write. `undefined` values are dropped; with `clearUndefined` they delete
 * the stored field (explicit patches only). Failures are reported to the user.
 */
export async function cloudUpsert(
  col: string,
  id: string,
  data: object,
  options: { clearUndefined?: boolean } = {},
) {
  const db = getFirebaseDb();
  if (!db) return;
  const { id: _id, ...rest } = data as { id?: string } & Record<string, unknown>;
  try {
    await upsertDoc(db, col, id, sanitizeForFirestore(rest, options));
  } catch (error) {
    reportCloudError(`salvar ${col}/${id}`, error);
  }
}

export async function cloudRemove(col: string, id: string) {
  const db = getFirebaseDb();
  if (!db) return;
  try {
    await removeDoc(db, col, id);
  } catch (error) {
    reportCloudError(`remover ${col}/${id}`, error);
  }
}

export async function cloudSaveSettings(data: {
  allowedEmails?: string[];
  approvedTotal?: number;
}) {
  const db = getFirebaseDb();
  if (!db) return;
  try {
    await saveSettings(db, data);
  } catch (error) {
    reportCloudError("salvar configurações", error);
  }
}

export { COLLECTIONS };
