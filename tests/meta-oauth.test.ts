import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildMetaOAuthUrl,
  exchangeCodeForLongLivedToken,
  resolveInstagramAccount,
} from "@/lib/meta/oauth";

const saved = {
  id: process.env.META_APP_ID,
  secret: process.env.META_APP_SECRET,
  redirect: process.env.META_REDIRECT_URI,
  version: process.env.META_GRAPH_API_VERSION,
};

beforeEach(() => {
  process.env.META_APP_ID = "123";
  process.env.META_APP_SECRET = "shh";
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
  })) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("buildMetaOAuthUrl", () => {
  it("includes app id, redirect, and scopes", () => {
    const url = buildMetaOAuthUrl("abc");
    expect(url).toContain("client_id=123");
    expect(url).toContain("instagram_content_publish");
    expect(url).toContain("state=abc");
    expect(url).toContain(
      "redirect_uri=" +
        encodeURIComponent("http://localhost:3000/api/meta/oauth/callback"),
    );
    expect(url).toContain("facebook.com/v23.0/dialog/oauth");
  });

  it("requests the minimum v1 scopes", () => {
    const parsed = new URL(buildMetaOAuthUrl("s"));
    expect(parsed.searchParams.get("scope")?.split(",")).toEqual([
      "instagram_basic",
      "instagram_content_publish",
      "pages_show_list",
      "pages_read_engagement",
    ]);
    expect(parsed.searchParams.get("response_type")).toBe("code");
  });

  it("throws when the app is not configured", () => {
    delete process.env.META_APP_ID;
    expect(() => buildMetaOAuthUrl("abc")).toThrow(/META_APP_ID/);
  });
});

describe("exchangeCodeForLongLivedToken", () => {
  it("exchanges the code, then upgrades to a long-lived token", async () => {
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
    expect(new URL(calls[0]!).searchParams.get("code")).toBe("the-code");
    expect(new URL(calls[1]!).searchParams.get("fb_exchange_token")).toBe(
      "short",
    );
  });

  it("does not leak the token or secret in the thrown error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { error: { message: "Invalid code", code: 100 } },
          { status: 400 },
        ),
      ),
    );
    const error = await exchangeCodeForLongLivedToken("bad").catch(
      (e: Error) => e,
    );
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("Invalid code");
    expect((error as Error).message).not.toContain("shh");
  });
});

describe("resolveInstagramAccount", () => {
  it("finds the page with an instagram_business_account", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          data: [
            { id: "p1" },
            { id: "p2", instagram_business_account: { id: "ig9" } },
          ],
        }),
      ),
    );
    await expect(resolveInstagramAccount("tok")).resolves.toEqual({
      pageId: "p2",
      igUserId: "ig9",
    });
  });

  it("throws when no page has an Instagram business account", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ data: [{ id: "p1" }] })),
    );
    await expect(resolveInstagramAccount("tok")).rejects.toThrow(/Instagram/);
  });
});
