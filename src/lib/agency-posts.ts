import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { getAdminDb } from "@/lib/firebase/admin";
import type { MediaAsset, Post, PostFormat } from "@/lib/types";

export class AgencyApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(`${status} ${message}`);
    this.name = "AgencyApiError";
  }
}

export type AgencyPostFields = {
  caption: string;
  format: PostFormat;
  scheduledAt: string;
  title?: string;
  sourcePath?: string;
  mediaUrl?: string;
};

export type AgencyPostInput = AgencyPostFields & {
  idempotencyKey?: string;
  payloadHash?: string;
  media?: MediaAsset[];
};

function digest(value: string) {
  return createHash("sha256").update(value, "utf8").digest();
}

export function assertAgencyAuth(req: Request): void {
  const configuredToken = process.env.AGENCY_API_TOKEN;
  if (!configuredToken) {
    throw new AgencyApiError(503, "AGENCY_API_TOKEN não configurado");
  }

  const authorization = req.headers.get("authorization") ?? "";
  const suppliedToken = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (
    !suppliedToken ||
    !timingSafeEqual(digest(suppliedToken), digest(configuredToken))
  ) {
    throw new AgencyApiError(401, "Não autorizado");
  }
}

function optionalText(value: unknown) {
  if (typeof value !== "string") return undefined;
  return value.trim() || undefined;
}

/** ISO 8601 date-time that carries an explicit offset (`Z` or `±hh:mm`). */
const ISO_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/i;

export function parseAgencyPostFields(
  input: Record<string, unknown>,
): AgencyPostFields {
  const caption = typeof input.caption === "string" ? input.caption.trim() : "";
  if (!caption || caption.length > 2200) {
    throw new AgencyApiError(400, "caption deve ter entre 1 e 2200 caracteres");
  }

  if (input.format !== "feed" && input.format !== "reels") {
    throw new AgencyApiError(400, "format deve ser feed ou reels");
  }

  if (
    typeof input.scheduledAt !== "string" ||
    !input.scheduledAt.trim() ||
    Number.isNaN(Date.parse(input.scheduledAt))
  ) {
    throw new AgencyApiError(400, "scheduledAt deve ser uma data ISO válida");
  }
  const scheduledAt = input.scheduledAt.trim();
  if (!ISO_WITH_OFFSET.test(scheduledAt)) {
    throw new AgencyApiError(
      400,
      "scheduledAt deve incluir o fuso horário (Z ou ±hh:mm), ex.: 2026-12-01T18:00:00-03:00",
    );
  }

  return {
    caption,
    format: input.format,
    scheduledAt: new Date(scheduledAt).toISOString(),
    title: optionalText(input.title),
    sourcePath: optionalText(input.sourcePath),
    mediaUrl: optionalText(input.mediaUrl),
  };
}

function payloadHash(input: AgencyPostInput) {
  if (input.payloadHash) return input.payloadHash;
  return createHash("sha256")
    .update(
      JSON.stringify({
        caption: input.caption,
        format: input.format,
        scheduledAt: input.scheduledAt,
        title: input.title ?? null,
        sourcePath: input.sourcePath ?? null,
        mediaUrl: input.mediaUrl ?? null,
        media: (input.media ?? []).map(({ name, mime, size, url }) => ({
          name,
          mime,
          size,
          url: url ?? null,
        })),
      }),
    )
    .digest("hex");
}

function postIdForKey(key: string) {
  return `agency-${createHash("sha256").update(key).digest("hex").slice(0, 32)}`;
}

function buildPost(input: AgencyPostInput, id: string, hash: string): Post {
  const now = new Date().toISOString();
  const post: Post = {
    id,
    account: "nexalab",
    title: input.title ?? "Post da agência",
    caption: input.caption,
    format: input.format,
    status: "scheduled",
    scheduledAt: input.scheduledAt,
    checklistDone: false,
    createdAt: now,
    createdBy: "agency",
    media: input.media ?? [],
    agencyPayloadHash: hash,
  };
  if (input.idempotencyKey) post.idempotencyKey = input.idempotencyKey;
  if (input.sourcePath) post.sourcePath = input.sourcePath;
  return post;
}

const fallbackDirectory = path.join(process.cwd(), ".data");
const fallbackFile = path.join(fallbackDirectory, "agency-posts.json");
let fallbackQueue: Promise<unknown> = Promise.resolve();

async function readFallbackPosts(): Promise<Post[]> {
  try {
    return JSON.parse(await readFile(fallbackFile, "utf8")) as Post[];
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return [];
    throw error;
  }
}

async function writeFallbackPosts(posts: Post[]) {
  await mkdir(fallbackDirectory, { recursive: true });
  const temporary = `${fallbackFile}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(posts, null, 2), "utf8");
  await rename(temporary, fallbackFile);
}

function serializeFallback<T>(operation: () => Promise<T>): Promise<T> {
  const result = fallbackQueue.then(operation, operation);
  fallbackQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

function assertMatchingPayload(post: Post, hash: string) {
  if (post.agencyPayloadHash !== hash) {
    throw new AgencyApiError(409, "Idempotency-Key já usado com outro payload");
  }
}

export async function findAgencyPostByIdempotency(
  idempotencyKey: string,
  hash: string,
): Promise<{ postId: string } | null> {
  const id = postIdForKey(idempotencyKey);
  const db = getAdminDb();
  if (db) {
    const snapshot = await db.collection("posts").doc(id).get();
    if (!snapshot.exists) return null;
    const post = { id: snapshot.id, ...snapshot.data() } as Post;
    assertMatchingPayload(post, hash);
    return { postId: id };
  }

  return serializeFallback(async () => {
    const post = (await readFallbackPosts()).find((item) => item.id === id);
    if (!post) return null;
    assertMatchingPayload(post, hash);
    return { postId: id };
  });
}

export async function createAgencyPost(
  input: AgencyPostInput,
): Promise<{ postId: string }> {
  const hash = payloadHash(input);
  const id = input.idempotencyKey
    ? postIdForKey(input.idempotencyKey)
    : `post-${randomUUID()}`;
  const db = getAdminDb();

  if (db) {
    const reference = db.collection("posts").doc(id);
    await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(reference);
      if (existing.exists) {
        assertMatchingPayload(
          { id: existing.id, ...existing.data() } as Post,
          hash,
        );
        return;
      }
      const post = buildPost(input, id, hash);
      const data: Partial<Post> = { ...post };
      delete data.id;
      transaction.create(reference, data);
    });
    return { postId: id };
  }

  return serializeFallback(async () => {
    const posts = await readFallbackPosts();
    const existing = posts.find((post) => post.id === id);
    if (existing) {
      assertMatchingPayload(existing, hash);
      return { postId: id };
    }
    await writeFallbackPosts([buildPost(input, id, hash), ...posts]);
    return { postId: id };
  });
}

export async function listFallbackAgencyPosts(): Promise<Post[]> {
  if (getAdminDb()) return [];
  return serializeFallback(readFallbackPosts);
}

/** Server-side post store for the publisher (local fallback only). */
export function isPostDue(
  post: Pick<Post, "status" | "scheduledAt" | "metaPublishId">,
  now: Date,
): boolean {
  // A post Meta already accepted (metaPublishId) must never be published again,
  // even if its status was reverted to `scheduled`.
  if (post.metaPublishId) return false;
  const at = Date.parse(post.scheduledAt);
  return post.status === "scheduled" && !Number.isNaN(at) && at <= now.getTime();
}

/**
 * Atomically moves scheduled → publishing, re-checking the fresh stored post
 * (still scheduled and due at `now`). Returns the fresh claimed post, or null.
 */
export async function claimFallbackPost(
  id: string,
  now: Date = new Date(),
): Promise<Post | null> {
  return serializeFallback(async () => {
    const posts = await readFallbackPosts();
    const post = posts.find((item) => item.id === id);
    if (!post || !isPostDue(post, now)) return null;
    post.status = "publishing";
    await writeFallbackPosts(posts);
    return { ...post };
  });
}

/**
 * Persists the publish outcome. Only the publish-result fields are merged into
 * the stored post, so concurrent edits (caption, schedule...) are not lost.
 */
export async function saveFallbackPost(post: Post): Promise<void> {
  return serializeFallback(async () => {
    const posts = await readFallbackPosts();
    const index = posts.findIndex((item) => item.id === post.id);
    if (index < 0) {
      posts.unshift(post);
    } else {
      const stored: Post = { ...posts[index], status: post.status };
      for (const key of ["publishError", "metaMediaId", "metaPublishId"] as const) {
        if (post[key] === undefined) delete stored[key];
        else stored[key] = post[key];
      }
      posts[index] = stored;
    }
    await writeFallbackPosts(posts);
  });
}
