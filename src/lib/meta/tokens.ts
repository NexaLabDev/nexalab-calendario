/**
 * Server-only storage for Meta credentials. Tokens must never reach the client:
 * nothing here is exported to components and no route returns `userAccessToken`.
 *
 * Primary store: Firestore doc `meta/credentials` via the Admin SDK (the Admin
 * SDK bypasses security rules; make sure rules deny client access to `meta/*`).
 * Local fallback (only when Firebase Admin is NOT configured): `.data/meta-credentials.json`,
 * which is gitignored. Do not use the fallback in production.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { getAdminDb } from "@/lib/firebase/admin";

export type MetaCredentials = {
  userAccessToken: string; // long-lived, server-only
  igUserId: string;
  igUsername?: string;
  pageId?: string;
  expiresAt?: string;
  updatedAt: string;
};

const fallbackDirectory = path.join(process.cwd(), ".data");
const fallbackFile = path.join(fallbackDirectory, "meta-credentials.json");

export async function saveMetaCredentials(
  creds: MetaCredentials,
): Promise<void> {
  const data: MetaCredentials = {
    userAccessToken: creds.userAccessToken,
    igUserId: creds.igUserId,
    updatedAt: creds.updatedAt,
    ...(creds.igUsername ? { igUsername: creds.igUsername } : {}),
    ...(creds.pageId ? { pageId: creds.pageId } : {}),
    ...(creds.expiresAt ? { expiresAt: creds.expiresAt } : {}),
  };

  const db = getAdminDb();
  if (db) {
    await db.collection("meta").doc("credentials").set(data);
    return;
  }

  await mkdir(fallbackDirectory, { recursive: true });
  const temporary = `${fallbackFile}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(data, null, 2), "utf8");
  await rename(temporary, fallbackFile);
}

export async function getMetaCredentials(): Promise<MetaCredentials | null> {
  const db = getAdminDb();
  if (db) {
    const snapshot = await db.collection("meta").doc("credentials").get();
    return snapshot.exists ? (snapshot.data() as MetaCredentials) : null;
  }

  try {
    return JSON.parse(await readFile(fallbackFile, "utf8")) as MetaCredentials;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

/** Safe for the client: never includes the token. */
export async function getMetaConnectionStatus(): Promise<{
  connected: boolean;
  igUserId?: string;
  expiresAt?: string;
}> {
  const creds = await getMetaCredentials();
  if (!creds?.userAccessToken || !creds.igUserId) return { connected: false };
  if (creds.expiresAt && Date.parse(creds.expiresAt) <= Date.now()) {
    return { connected: false, igUserId: creds.igUserId, expiresAt: creds.expiresAt };
  }
  return {
    connected: true,
    igUserId: creds.igUserId,
    ...(creds.expiresAt ? { expiresAt: creds.expiresAt } : {}),
  };
}
