import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MetaCredentials } from "@/lib/meta/tokens";
import type { Post } from "@/lib/types";

vi.mock("../src/lib/firebase/admin", () => ({ getAdminDb: () => null }));
const getMetaCredentials = vi.fn();
vi.mock("../src/lib/meta/tokens", () => ({
  getMetaCredentials: () => getMetaCredentials(),
}));

import { publishDuePosts, type PublishDeps } from "@/lib/publish-due-posts";
import {
  createImageContainer,
  createReelsContainer,
  publishContainer,
  waitUntilContainerFinished,
} from "@/lib/meta/graph";

const NOW = new Date("2026-11-13T12:00:00.000Z");
const creds: MetaCredentials = {
  userAccessToken: "TOKEN-SECRET",
  igUserId: "ig-1",
  updatedAt: "2026-11-01T00:00:00.000Z",
};

function makePost(overrides: Partial<Post> = {}): Post {
  return {
    id: "p1",
    account: "nexalab",
    title: "t",
    caption: "legenda",
    format: "reels",
    status: "scheduled",
    scheduledAt: "2026-11-13T11:00:00.000Z",
    checklistDone: false,
    createdAt: "2026-11-01T00:00:00.000Z",
    createdBy: "agency",
    media: [
      {
        id: "m1",
        name: "v.mp4",
        mime: "video/mp4",
        kind: "video",
        size: 1,
        createdAt: "2026-11-01T00:00:00.000Z",
        url: "https://cdn.example.com/v.mp4",
      },
    ],
    publishError: "old",
    ...overrides,
  };
}

function makeDeps(posts: Post[]) {
  const saved: Post[] = [];
  const deps = {
    listDue: vi.fn(async () => posts),
    save: vi.fn(async (p: Post) => {
      saved.push(structuredClone(p));
    }),
    getCreds: vi.fn(async () => creds as MetaCredentials | null),
    graph: {
      createImageContainer: vi.fn(async () => "img-container"),
      createReelsContainer: vi.fn(async () => "reel-container"),
      waitUntilContainerFinished: vi.fn(async () => undefined),
      publishContainer: vi.fn(async () => "published-id"),
    },
  } satisfies PublishDeps;
  return { deps, saved };
}

describe("publishDuePosts", () => {
  it("publishes a due reel and marks published", async () => {
    const { deps, saved } = makeDeps([makePost()]);
    const result = await publishDuePosts(NOW, deps);

    expect(result).toEqual({ attempted: 1, published: ["p1"], errors: [] });
    expect(deps.graph.createReelsContainer).toHaveBeenCalledWith(
      "ig-1",
      "TOKEN-SECRET",
      "https://cdn.example.com/v.mp4",
      "legenda",
    );
    expect(deps.graph.waitUntilContainerFinished).toHaveBeenCalledWith(
      "reel-container",
      "TOKEN-SECRET",
    );
    expect(deps.graph.publishContainer).toHaveBeenCalledWith(
      "ig-1",
      "TOKEN-SECRET",
      "reel-container",
    );
    expect(saved.map((p) => p.status)).toEqual(["publishing", "published"]);
    const final = saved.at(-1)!;
    expect(final.metaMediaId).toBe("reel-container");
    expect(final.metaPublishId).toBe("published-id");
    expect(final.publishError).toBeUndefined();
  });

  it("publishes a feed image without polling", async () => {
    const post = makePost({
      format: "feed",
      media: [
        {
          id: "m",
          name: "i.jpg",
          mime: "image/jpeg",
          kind: "image",
          size: 1,
          createdAt: "x",
          url: "https://cdn.example.com/i.jpg",
        },
      ],
    });
    const { deps, saved } = makeDeps([post]);
    const result = await publishDuePosts(NOW, deps);

    expect(result.published).toEqual(["p1"]);
    expect(deps.graph.createImageContainer).toHaveBeenCalledWith(
      "ig-1",
      "TOKEN-SECRET",
      "https://cdn.example.com/i.jpg",
      "legenda",
    );
    expect(deps.graph.createReelsContainer).not.toHaveBeenCalled();
    expect(deps.graph.waitUntilContainerFinished).not.toHaveBeenCalled();
    expect(saved.at(-1)!.metaPublishId).toBe("published-id");
  });

  it("marks error without retrying when graph throws", async () => {
    const { deps, saved } = makeDeps([makePost()]);
    deps.graph.publishContainer.mockRejectedValue(
      new Error("Meta boom TOKEN-SECRET"),
    );
    const result = await publishDuePosts(NOW, deps);

    expect(result.published).toEqual([]);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].postId).toBe("p1");
    expect(deps.graph.publishContainer).toHaveBeenCalledTimes(1);
    expect(saved.map((p) => p.status)).toEqual(["publishing", "error"]);
    const final = saved.at(-1)!;
    expect(final.publishError).toContain("Meta boom");
    expect(final.publishError).not.toContain("TOKEN-SECRET");
    expect(final.publishError!.length).toBeLessThanOrEqual(300);
  });

  it("truncates long error messages", async () => {
    const { deps, saved } = makeDeps([makePost()]);
    deps.graph.createReelsContainer.mockRejectedValue(new Error("x".repeat(2000)));
    await publishDuePosts(NOW, deps);
    expect(saved.at(-1)!.publishError!.length).toBeLessThanOrEqual(300);
  });

  it("errors a post without a public https media url", async () => {
    const post = makePost({
      media: [
        {
          id: "m",
          name: "v",
          mime: "video/mp4",
          kind: "video",
          size: 1,
          createdAt: "x",
          url: "http://insecure.example.com/v.mp4",
        },
      ],
    });
    const { deps, saved } = makeDeps([post]);
    const result = await publishDuePosts(NOW, deps);
    expect(result.errors).toHaveLength(1);
    expect(deps.graph.createReelsContainer).not.toHaveBeenCalled();
    expect(saved.at(-1)!.status).toBe("error");
  });

  it("ignores posts that are not due or not scheduled", async () => {
    const { deps, saved } = makeDeps([
      makePost({ id: "future", scheduledAt: "2026-11-13T13:00:00.000Z" }),
      makePost({ id: "done", status: "published" }),
      makePost({ id: "busy", status: "publishing" }),
      makePost({ id: "failed", status: "error" }),
    ]);
    const result = await publishDuePosts(NOW, deps);
    expect(result).toEqual({ attempted: 0, published: [], errors: [] });
    expect(saved).toHaveLength(0);
  });

  it("skips a post another worker already claimed", async () => {
    const { deps, saved } = makeDeps([makePost()]);
    const claim = vi.fn(async () => false);
    const result = await publishDuePosts(NOW, { ...deps, claim });
    expect(result.attempted).toBe(0);
    expect(deps.graph.createReelsContainer).not.toHaveBeenCalled();
    expect(saved).toHaveLength(0);
  });

  it("aborts with a clear error when credentials are missing", async () => {
    const { deps } = makeDeps([makePost()]);
    deps.getCreds.mockResolvedValue(null);
    await expect(publishDuePosts(NOW, deps)).rejects.toThrow(/credenciais/i);
    expect(deps.save).not.toHaveBeenCalled();
  });

  it("aborts when the token is expired", async () => {
    const { deps } = makeDeps([makePost()]);
    deps.getCreds.mockResolvedValue({
      ...creds,
      expiresAt: "2026-11-01T00:00:00.000Z",
    });
    await expect(publishDuePosts(NOW, deps)).rejects.toThrow(/expirad/i);
    expect(deps.save).not.toHaveBeenCalled();
  });

  it("continues with other posts after one fails", async () => {
    const { deps } = makeDeps([makePost({ id: "a" }), makePost({ id: "b" })]);
    deps.graph.createReelsContainer
      .mockRejectedValueOnce(new Error("fail a"))
      .mockResolvedValueOnce("c2");
    const result = await publishDuePosts(NOW, deps);
    expect(result.attempted).toBe(2);
    expect(result.published).toEqual(["b"]);
    expect(result.errors.map((e) => e.postId)).toEqual(["a"]);
  });
});

describe("graph client", () => {
  const realFetch = globalThis.fetch;
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    process.env.META_GRAPH_API_VERSION = "v99.0";
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  function ok(body: unknown) {
    return new Response(JSON.stringify(body), { status: 200 });
  }

  it("creates an image container via POST with token in body, not URL", async () => {
    fetchMock.mockResolvedValue(ok({ id: "c1" }));
    const id = await createImageContainer("ig", "tok", "https://x/i.jpg", "cap");
    expect(id).toBe("c1");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v99.0/ig/media");
    expect(init.method).toBe("POST");
    const body = new URLSearchParams(init.body as string);
    expect(body.get("image_url")).toBe("https://x/i.jpg");
    expect(body.get("caption")).toBe("cap");
    expect(body.get("access_token")).toBe("tok");
  });

  it("creates a reels container", async () => {
    fetchMock.mockResolvedValue(ok({ id: "r1" }));
    await createReelsContainer("ig", "tok", "https://x/v.mp4", "cap");
    const body = new URLSearchParams(fetchMock.mock.calls[0][1].body as string);
    expect(body.get("media_type")).toBe("REELS");
    expect(body.get("video_url")).toBe("https://x/v.mp4");
  });

  it("publishes a container via media_publish", async () => {
    fetchMock.mockResolvedValue(ok({ id: "pub" }));
    expect(await publishContainer("ig", "tok", "c1")).toBe("pub");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v99.0/ig/media_publish");
    expect(new URLSearchParams(init.body as string).get("creation_id")).toBe("c1");
  });

  it("throws a short Meta message on Graph error without leaking the token", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ error: { message: "Invalid tok parameter" } }),
        { status: 400 },
      ),
    );
    await expect(publishContainer("ig", "tok", "c1")).rejects.toThrow(
      /Invalid .* parameter/,
    );
  });

  it("polls until FINISHED", async () => {
    fetchMock
      .mockResolvedValueOnce(ok({ status_code: "IN_PROGRESS" }))
      .mockResolvedValueOnce(ok({ status_code: "FINISHED" }));
    await waitUntilContainerFinished("c1", "tok", {
      timeoutMs: 5000,
      intervalMs: 1,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/c1?fields=status_code");
    expect(String(url)).not.toContain("tok");
    expect(init.headers.Authorization).toBe("Bearer tok");
  });

  it("fails when the container reports ERROR", async () => {
    fetchMock.mockResolvedValue(ok({ status_code: "ERROR" }));
    await expect(
      waitUntilContainerFinished("c1", "tok", { intervalMs: 1 }),
    ).rejects.toThrow(/ERROR/);
  });

  it("times out instead of polling forever", async () => {
    fetchMock.mockImplementation(async () => ok({ status_code: "IN_PROGRESS" }));
    await expect(
      waitUntilContainerFinished("c1", "tok", { timeoutMs: 20, intervalMs: 5 }),
    ).rejects.toThrow(/tempo/i);
  });
});
