import { deleteField } from "firebase/firestore";

/**
 * Firestore rejects `undefined` field values. By default they are dropped; with
 * `clearUndefined` they become `deleteField()` so a merge-write clears the
 * stored value (use only for explicit patches, never for full-object upserts).
 */
export function sanitizeForFirestore(
  data: Record<string, unknown>,
  options: { clearUndefined?: boolean } = {},
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) {
      if (options.clearUndefined) out[key] = deleteField();
      continue;
    }
    out[key] = value;
  }
  return out;
}
