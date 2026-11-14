import { beforeEach, describe, expect, it, vi } from "vitest";

const publishDuePosts = vi.fn();
vi.mock("../src/lib/publish-due-posts", () => ({
  publishDuePosts: (...args: unknown[]) => publishDuePosts(...args),
}));

import { GET } from "@/app/api/cron/publish/route";

const savedEnv = { ...process.env };

function req(url = "http://localhost/api/cron/publish", headers = {}) {
  return new Request(url, { headers });
}

beforeEach(() => {
  publishDuePosts.mockReset().mockResolvedValue({
    attempted: 0,
    published: [],
    errors: [],
  });
  process.env = { ...savedEnv, CRON_SECRET: "s3cret" };
});

describe("cron publish route", () => {
  it("returns 503 when CRON_SECRET is not configured", async () => {
    delete process.env.CRON_SECRET;
    const res = await GET(req());
    expect(res.status).toBe(503);
    expect(publishDuePosts).not.toHaveBeenCalled();
  });

  it("rejects missing or wrong credentials", async () => {
    expect((await GET(req())).status).toBe(401);
    expect(
      (await GET(req(undefined, { authorization: "Bearer nope" }))).status,
    ).toBe(401);
    expect(
      (await GET(req("http://localhost/api/cron/publish?secret=nope"))).status,
    ).toBe(401);
    expect(publishDuePosts).not.toHaveBeenCalled();
  });

  it("accepts the Bearer header", async () => {
    const res = await GET(req(undefined, { authorization: "Bearer s3cret" }));
    expect(res.status).toBe(200);
    expect(publishDuePosts).toHaveBeenCalledTimes(1);
  });

  it("accepts ?secret=", async () => {
    const res = await GET(req("http://localhost/api/cron/publish?secret=s3cret"));
    expect(res.status).toBe(200);
  });

  it("returns 500 with a short message when publishing aborts", async () => {
    publishDuePosts.mockRejectedValue(new Error("Credenciais Meta ausentes"));
    const res = await GET(req(undefined, { authorization: "Bearer s3cret" }));
    expect(res.status).toBe(500);
    expect(((await res.json()) as { error: string }).error).toContain("Credenciais");
  });
});
