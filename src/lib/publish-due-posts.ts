import { FieldValue } from "firebase-admin/firestore";
import {
  claimFallbackPost,
  isPostDue,
  listFallbackAgencyPosts,
  saveFallbackPost,
} from "@/lib/agency-posts";
import { getAdminDb } from "@/lib/firebase/admin";
import * as graphClient from "@/lib/meta/graph";
import { getMetaCredentials, type MetaCredentials } from "@/lib/meta/tokens";
import type { Post } from "@/lib/types";

export type PublishDueResult = {
  attempted: number;
  published: string[];
  errors: { postId: string; message: string }[];
};

export type PublishDeps = {
  listDue: () => Promise<Post[]>;
  /** Persists the publish outcome (status + publish-result fields only). */
  save: (post: Post) => Promise<void>;
  graph: {
    createImageContainer: typeof graphClient.createImageContainer;
    createReelsContainer: typeof graphClient.createReelsContainer;
    waitUntilContainerFinished: typeof graphClient.waitUntilContainerFinished;
    publishContainer: typeof graphClient.publishContainer;
  };
  getCreds: () => Promise<MetaCredentials | null>;
  /**
   * Atomically moves scheduled → publishing after re-reading the fresh post and
   * re-checking it is still scheduled and due at `now`. Returns the fresh claimed
   * post (publish from this, not the listDue snapshot), or null when another
   * worker took it or it was edited/rescheduled. When omitted, `save` persists
   * the publishing state.
   */
  claim?: (post: Post, now: Date) => Promise<Post | null>;
  /** Monotonic-ish clock in ms (injectable for tests). Defaults to Date.now. */
  clock?: () => number;
};

export type PublishOptions = {
  /** Total time budget for the run (default 240s for a 300s maxDuration). */
  budgetMs?: number;
};

export const DEFAULT_BUDGET_MS = 240_000;
/** Matches waitUntilContainerFinished's default poll timeout. */
export const REEL_POLL_TIMEOUT_MS = 120_000;
/** Time reserved for media_publish + persisting the final status. */
export const PUBLISH_MARGIN_MS = 15_000;

const MAX_ERROR_LENGTH = 300;

function shortError(error: unknown, token: string) {
  let message = error instanceof Error ? error.message : String(error);
  if (token) message = message.split(token).join("[token]");
  message = message.replace(/\s+/g, " ").trim() || "Falha ao publicar";
  return message.length > MAX_ERROR_LENGTH
    ? `${message.slice(0, MAX_ERROR_LENGTH - 1)}…`
    : message;
}

function pickMediaUrl(post: Post): string {
  const wanted = post.format === "reels" ? "video" : "image";
  const asset =
    post.media.find((item) => item.url && item.kind === wanted) ??
    post.media.find((item) => item.url && item.kind === "document");
  if (!asset?.url) {
    throw new Error(
      post.format === "reels"
        ? "Reels exige um vídeo com URL pública"
        : "Feed exige uma imagem com URL pública",
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(asset.url);
  } catch {
    throw new Error("URL da mídia inválida");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("URL da mídia deve ser HTTPS pública");
  }
  return asset.url;
}

function defaultDeps(): PublishDeps {
  const db = getAdminDb();
  if (!db) {
    return {
      listDue: listFallbackAgencyPosts,
      save: saveFallbackPost,
      claim: (post, now) => claimFallbackPost(post.id, now),
      graph: graphClient,
      getCreds: getMetaCredentials,
    };
  }

  return {
    listDue: async () => {
      // Single equality filter: no composite index needed. Due-ness is
      // re-checked in memory by publishDuePosts.
      const snapshot = await db
        .collection("posts")
        .where("status", "==", "scheduled")
        .get();
      return snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as Post);
    },
    save: async (post) => {
      // Partial update: never overwrite concurrent edits to caption/media/etc.
      await db
        .collection("posts")
        .doc(post.id)
        .update({
          status: post.status,
          publishError: post.publishError ?? FieldValue.delete(),
          metaMediaId: post.metaMediaId ?? FieldValue.delete(),
          metaPublishId: post.metaPublishId ?? FieldValue.delete(),
        });
    },
    claim: (post, now) =>
      db.runTransaction(async (transaction) => {
        const reference = db.collection("posts").doc(post.id);
        const current = await transaction.get(reference);
        if (!current.exists) return null;
        const fresh = { ...current.data(), id: current.id } as Post;
        if (!isPostDue(fresh, now)) return null;
        transaction.update(reference, { status: "publishing" });
        return { ...fresh, status: "publishing" } as Post;
      }),
    graph: graphClient,
    getCreds: getMetaCredentials,
  };
}

export async function publishDuePosts(
  now: Date = new Date(),
  deps: PublishDeps = defaultDeps(),
  options: PublishOptions = {},
): Promise<PublishDueResult> {
  const creds = await deps.getCreds();
  if (!creds?.userAccessToken || !creds.igUserId) {
    throw new Error("Credenciais Meta ausentes: conecte o Instagram.");
  }
  if (creds.expiresAt && Date.parse(creds.expiresAt) <= now.getTime()) {
    throw new Error("Token Meta expirado: reconecte o Instagram.");
  }
  const { userAccessToken: token, igUserId } = creds;

  const clock = deps.clock ?? Date.now;
  const deadline = clock() + (options.budgetMs ?? DEFAULT_BUDGET_MS);

  const result: PublishDueResult = { attempted: 0, published: [], errors: [] };
  const due = (await deps.listDue()).filter((post) => isPostDue(post, now));

  for (const listed of due) {
    // Time budget: stop claiming once a worst-case publish no longer fits.
    // Unclaimed posts stay `scheduled` for the next cron run.
    const needed =
      listed.format === "reels"
        ? REEL_POLL_TIMEOUT_MS + PUBLISH_MARGIN_MS
        : PUBLISH_MARGIN_MS;
    if (deadline - clock() < needed) break;

    let post: Post;
    if (deps.claim) {
      try {
        const claimed = await deps.claim(listed, now);
        if (!claimed) continue;
        post = claimed;
      } catch (error) {
        // A claim failure on one post must not abort the whole run.
        result.errors.push({ postId: listed.id, message: shortError(error, token) });
        continue;
      }
    } else {
      post = { ...listed, status: "publishing" };
    }
    result.attempted += 1;
    let creationId: string | undefined;
    let publishId: string | undefined;

    try {
      if (!deps.claim) await deps.save(post);

      const mediaUrl = pickMediaUrl(post);
      creationId =
        post.format === "reels"
          ? await deps.graph.createReelsContainer(
              igUserId,
              token,
              mediaUrl,
              post.caption,
            )
          : await deps.graph.createImageContainer(
              igUserId,
              token,
              mediaUrl,
              post.caption,
            );
      if (post.format === "reels") {
        const remaining = deadline - clock() - PUBLISH_MARGIN_MS;
        await deps.graph.waitUntilContainerFinished(creationId, token, {
          timeoutMs: Math.max(0, Math.min(REEL_POLL_TIMEOUT_MS, remaining)),
        });
      }
      publishId = await deps.graph.publishContainer(
        igUserId,
        token,
        creationId,
      );
    } catch (error) {
      const message = shortError(error, token);
      result.errors.push({ postId: post.id, message });
      // No automatic retry: the post stays in `error` until someone re-queues it.
      try {
        await deps.save({
          ...post,
          status: "error",
          publishError: message,
          // Keep Meta ids if the post already went live, to avoid blind re-publish.
          ...(creationId ? { metaMediaId: creationId } : {}),
          ...(publishId ? { metaPublishId: publishId } : {}),
        });
      } catch {
        // Persisting the failure also failed; surfaced via result.errors.
      }
      continue;
    }

    // Meta already published. Never mark `error` here (the retry button could
    // duplicate the post): retry the `published` save once, and if it still
    // fails leave the post in `publishing` (not retried automatically) and report it.
    const done: Post = {
      ...post,
      status: "published",
      metaMediaId: creationId,
      metaPublishId: publishId,
    };
    delete done.publishError;
    result.published.push(post.id);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await deps.save(done);
        break;
      } catch (error) {
        if (attempt === 1) {
          result.errors.push({
            postId: post.id,
            message: `Publicado no Instagram, mas falhou ao salvar o status: ${shortError(error, token)}`,
          });
        }
      }
    }
  }

  return result;
}
