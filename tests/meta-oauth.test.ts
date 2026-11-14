import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MetaWrongAccountError,
  buildMetaOAuthUrl,
  exchangeCodeForLongLivedToken,
  isAllowedInstagramAccount,
  resolveInstagramAccount,
} from "@/lib/meta/oauth";

const SECRET = "s3cr3t-app-value";

const saved = {
  igUserId: process.env.META_IG_USER_ID,
  id: process.env.META_APP_ID,
  secret: process.env.META_APP_SECRET,
  redirect: process.env.META_REDIRECT_URI,
  version: process.env.META_GRAPH_API_VERSION,
  configId: process.env.META_CONFIG_ID,
};

beforeEach(() => {
  process.env.META_APP_ID = "123";
  process.env.META_APP_SECRET = SECRET;
  process.env.META_CONFIG_ID = "cfg-9";
  delete process.env.META_IG_USER_ID;
  process.env.META_REDIRECT_URI =
    "http://localhost:3000/api/meta/oauth/callback";
  process.env.META_GRAPH_API_VERSION = "v23.0";
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const [key, value] of Object.entries({
    META_APP_ID: saved.id,
    META_APP_SECRET: saved.secret,
    META_REDIRECT_URI: saved.redirect,
    META_GRAPH_API_VERSION: saved.version,
    META_IG_USER_ID: saved.igUserId,
    META_CONFIG_ID: saved.configId,
  })) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("buildMetaOAuthUrl", () => {
  it("uses Facebook dialog with config_id (Unified Login)", () => {
    const url = buildMetaOAuthUrl("abc");
    expect(url).toContain("facebook.com/v23.0/dialog/oauth");
    expect(url).toContain("client_id=123");
    expect(url).toContain("config_id=cfg-9");
    expect(url).toContain("override_default_response_type=true");
    expect(url).toContain("state=abc");
    expect(url).toContain(
      "redirect_uri=" +
        encodeURIComponent("http://localhost:3000/api/meta/oauth/callback"),
    );
    expect(url).not.toContain("scope=");
  });

  it("throws when the config id is missing", () => {
    delete process.env.META_CONFIG_ID;
    expect(() => buildMetaOAuthUrl("abc")).toThrow(/META_CONFIG_ID/);
  });

  it("throws when the app is not configured", () => {
    delete process.env.META_APP_ID;
    expect(() => buildMetaOAuthUrl("abc")).toThrow(/META_APP_ID/);
  });
});

describe("exchangeCodeForLongLivedToken", () => {
  it("exchanges the code; upgrades when Meta returns expires_in", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        calls.push(url);
        if (new URL(url).searchParams.get("grant_type") === "fb_exchange_token") {
          return Response.json({ access_token: "long", expires_in: 5184000 });
        }
        return Response.json({ access_token: "short", expires_in: 3600 });
      }),
    );

    const result = await exchangeCodeForLongLivedToken("the-code");
    expect(result).toEqual({ accessToken: "long", expiresIn: 5184000 });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("graph.facebook.com/v23.0/oauth/access_token");
    expect(new URL(calls[0]!).searchParams.get("code")).toBe("the-code");
    expect(new URL(calls[1]!).searchParams.get("fb_exchange_token")).toBe(
      "short",
    );
  });

  it("keeps a non-expiring system-user token as-is", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ access_token: "suat" })),
    );
    await expect(exchangeCodeForLongLivedToken("c")).resolves.toEqual({
      accessToken: "suat",
    });
  });

  it("keeps Meta's error message but never leaks the secret", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { error: { message: "Invalid code", code: 100 } },
          { status: 400 },
        ),
      ),
    );
    const error = (await exchangeCodeForLongLivedToken("bad").catch(
      (e: Error) => e,
    )) as Error;
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toContain("Invalid code");
    expect(error.message).not.toContain(SECRET);
  });

  it("does not leak the request URL (secret) when fetch itself fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        throw new Error(`connect ECONNREFUSED ${String(input)}`);
      }),
    );
    const error = (await exchangeCodeForLongLivedToken("c").catch(
      (e: Error) => e,
    )) as Error;
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(/falha de rede/);
    expect(error.message).not.toContain(SECRET);
    expect(error.message).not.toContain("client_secret");
  });
});

describe("isAllowedInstagramAccount", () => {
  it("accepts nexalab.co with optional @ and any case", () => {
    expect(isAllowedInstagramAccount({ igUserId: "1", username: "nexalab.co" })).toBe(true);
    expect(isAllowedInstagramAccount({ igUserId: "1", username: "@NEXALAB.co" })).toBe(true);
  });

  it("rejects other or missing usernames", () => {
    expect(isAllowedInstagramAccount({ igUserId: "1", username: "nexalab" })).toBe(false);
    expect(isAllowedInstagramAccount({ igUserId: "1" })).toBe(false);
  });

  it("uses only the id when META_IG_USER_ID is set", () => {
    process.env.META_IG_USER_ID = "42";
    expect(isAllowedInstagramAccount({ igUserId: "42" })).toBe(true);
    expect(isAllowedInstagramAccount({ igUserId: "43", username: "nexalab.co" })).toBe(false);
  });
});

describe("resolveInstagramAccount", () => {
  it("picks nexalab.co from assigned Instagram accounts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          data: [
            { id: "ig1", username: "other" },
            { id: "ig9", username: "nexalab.co" },
          ],
        }),
      ),
    );
    await expect(resolveInstagramAccount("tok")).resolves.toEqual({
      igUserId: "ig9",
      username: "nexalab.co",
    });
  });

  it("rejects when no assigned account is nexalab.co", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ data: [{ id: "ig1", username: "someone_else" }] }),
      ),
    );
    await expect(resolveInstagramAccount("tok")).rejects.toBeInstanceOf(
      MetaWrongAccountError,
    );
  });

  it("falls back to META_IG_USER_ID when the assigned list is empty", async () => {
    process.env.META_IG_USER_ID = "ig-pinned";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url.includes("assigned_instagram_accounts")) {
          return Response.json({ data: [] });
        }
        return Response.json({ id: "ig-pinned", username: "nexalab.co" });
      }),
    );
    await expect(resolveInstagramAccount("tok")).resolves.toEqual({
      igUserId: "ig-pinned",
      username: "nexalab.co",
    });
  });

  it("throws when no accounts and no pinned id", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ data: [] })),
    );
    await expect(resolveInstagramAccount("tok")).rejects.toThrow(/atribuída/);
  });
});
