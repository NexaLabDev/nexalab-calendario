import {
  claimFallbackPost,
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
  save: (post: Post) => Promise<void>;
  graph: {
    createImageContainer: typeof graphClient.createImageContainer;
    createReelsContainer: typeof graphClient.createReelsContainer;
    waitUntilContainerFinished: typeof graphClient.waitUntilContainerFinished;
    publishContainer: typeof graphClient.publishContainer;
  };
  getCreds: () => Promise<MetaCredentials | null>;
  /**
   * Atomically moves scheduled → publishing. Returns false when another worker
   * already took the post. When omitted, `save` persists the publishing state.
   */
  claim?: (post: Post) => Promise<boolean>;
};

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

function isDue(post: Post, now: Date) {
  const at = Date.parse(post.scheduledAt);
  return post.status === "scheduled" && !Number.isNaN(at) && at <= now.getTime();
}

function stripUndefined<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined),
  ) as T;
}

function defaultDeps(): PublishDeps {
  const db = getAdminDb();
  if (!db) {
    return {
      listDue: listFallbackAgencyPosts,
      save: saveFallbackPost,
      claim: (post) => claimFallbackPost(post.id),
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
      const { id, ...data } = post;
      await db.collection("posts").doc(id).set(stripUndefined(data));
    },
    claim: (post) =>
      db.runTransaction(async (transaction) => {
        const reference = db.collection("posts").doc(post.id);
        const current = await transaction.get(reference);
        if (!current.exists || current.data()?.status !== "scheduled") {
          return false;
        }
        transaction.update(reference, { status: "publishing" });
        return true;
      }),
    graph: graphClient,
    getCreds: getMetaCredentials,
  };
}

export async function publishDuePosts(
  now: Date = new Date(),
  deps: PublishDeps = defaultDeps(),
): Promise<PublishDueResult> {
  const creds = await deps.getCreds();
  if (!creds?.userAccessToken || !creds.igUserId) {
    throw new Error("Credenciais Meta ausentes: conecte o Instagram.");
  }
  if (creds.expiresAt && Date.parse(creds.expiresAt) <= now.getTime()) {
    throw new Error("Token Meta expirado: reconecte o Instagram.");
  }
  const { userAccessToken: token, igUserId } = creds;

  const result: PublishDueResult = { attempted: 0, published: [], errors: [] };
  const due = (await deps.listDue()).filter((post) => isDue(post, now));

  for (const listed of due) {
    if (deps.claim && !(await deps.claim(listed))) continue;

    const post: Post = { ...listed, status: "publishing" };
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
        await deps.graph.waitUntilContainerFinished(creationId, token);
      }
      publishId = await deps.graph.publishContainer(
        igUserId,
        token,
        creationId,
      );

      const done: Post = {
        ...post,
        status: "published",
        metaMediaId: creationId,
        metaPublishId: publishId,
      };
      delete done.publishError;
      await deps.save(done);
      result.published.push(post.id);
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
    }
  }

  return result;
}
