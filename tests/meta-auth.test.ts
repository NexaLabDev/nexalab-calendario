import { beforeEach, describe, expect, it, vi } from "vitest";

const adminConfigured = vi.fn();
const requireActiveMember = vi.fn();

vi.mock("../src/lib/firebase/admin", () => ({
  isFirebaseAdminConfigured: () => adminConfigured(),
}));
vi.mock("../src/lib/firebase/require-member", () => ({
  readBearerToken: (req: Request) =>
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "",
  requireActiveMember: (token: string) => requireActiveMember(token),
}));

import { authorizeMetaRequest } from "@/lib/meta/auth";
import { POST as startPost, GET as startGet } from "@/app/api/meta/oauth/start/route";

const savedEnv = { ...process.env };

function request(headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/meta/oauth/start", {
    method: "POST",
    headers,
  });
}

beforeEach(() => {
  adminConfigured.mockReset().mockReturnValue(true);
  requireActiveMember.mockReset();
  process.env = {
    ...savedEnv,
    META_APP_ID: "123",
    META_APP_SECRET: "secret",
    META_CONFIG_ID: "cfg-9",
    META_REDIRECT_URI: "http://localhost:3000/api/meta/oauth/callback",
  };
});

describe("authorizeMetaRequest (Firebase Admin configured)", () => {
  it("rejects a request without a Bearer token (401)", async () => {
    const denied = await authorizeMetaRequest(request());
    expect(denied?.status).toBe(401);
    expect(requireActiveMember).not.toHaveBeenCalled();
  });

  it("rejects an invalid token (401)", async () => {
    requireActiveMember.mockRejectedValue(new Error("bad token"));
    const denied = await authorizeMetaRequest(
      request({ authorization: "Bearer nope" }),
    );
    expect(denied?.status).toBe(401);
  });

  it("rejects a token that is not an active member (403)", async () => {
    requireActiveMember.mockResolvedValue(null);
    const denied = await authorizeMetaRequest(
      request({ authorization: "Bearer t" }),
    );
    expect(denied?.status).toBe(403);
  });

  it("allows an active member, but requireAdmin rejects editors", async () => {
    requireActiveMember.mockResolvedValue({ role: "editor" });
    const headers = { authorization: "Bearer t" };
    expect(await authorizeMetaRequest(request(headers))).toBeNull();
    const denied = await authorizeMetaRequest(request(headers), {
      requireAdmin: true,
    });
    expect(denied?.status).toBe(403);

    requireActiveMember.mockResolvedValue({ role: "admin" });
    expect(
      await authorizeMetaRequest(request(headers), { requireAdmin: true }),
    ).toBeNull();
  });
});

describe("authorizeMetaRequest (Firebase Admin not configured)", () => {
  it("refuses in production (503)", async () => {
    adminConfigured.mockReturnValue(false);
    vi.stubEnv("NODE_ENV", "production");
    try {
      const denied = await authorizeMetaRequest(request());
      expect(denied?.status).toBe(503);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("OAuth start route", () => {
  it("rejects unauthenticated POST and GET without setting a state cookie", async () => {
    for (const call of [startPost, startGet]) {
      const res = await call(request());
      expect(res.status).toBe(401);
      expect(res.headers.get("set-cookie")).toBeNull();
    }
  });

  it("rejects non-admin members", async () => {
    requireActiveMember.mockResolvedValue({ role: "editor" });
    const res = await startPost(request({ authorization: "Bearer t" }));
    expect(res.status).toBe(403);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("returns the dialog URL and a state cookie for an admin", async () => {
    requireActiveMember.mockResolvedValue({ role: "admin" });
    const res = await startPost(request({ authorization: "Bearer t" }));
    expect(res.status).toBe(200);
    const { url } = (await res.json()) as { url: string };
    const state = new URL(url).searchParams.get("state");
    expect(state).toBeTruthy();
    expect(res.headers.get("set-cookie")).toContain(`meta_oauth_state=${state}`);
  });
});
