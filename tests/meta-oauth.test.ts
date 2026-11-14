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
};

beforeEach(() => {
  process.env.META_APP_ID = "123";
  process.env.META_APP_SECRET = SECRET;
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

  it("redacts the secret and code if Meta echoes them in its error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          {
            error: {
              message: `Bad client_secret=${SECRET} for code=the-auth-code`,
            },
          },
          { status: 400 },
        ),
      ),
    );
    const error = (await exchangeCodeForLongLivedToken("the-auth-code").catch(
      (e: Error) => e,
    )) as Error;
    expect(error.message).toContain("[redacted]");
    expect(error.message).not.toContain(SECRET);
    expect(error.message).not.toContain("the-auth-code");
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
  it("finds the page with an instagram_business_account", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          data: [
            { id: "p1" },
            {
              id: "p2",
              instagram_business_account: { id: "ig9", username: "nexalab.co" },
            },
          ],
        }),
      ),
    );
    await expect(resolveInstagramAccount("tok")).resolves.toEqual({
      pageId: "p2",
      igUserId: "ig9",
      username: "nexalab.co",
    });
  });

  it("picks the nexalab.co account among several pages (case-insensitive)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          data: [
            {
              id: "p1",
              instagram_business_account: { id: "ig1", username: "other" },
            },
            {
              id: "p2",
              instagram_business_account: { id: "ig2", username: "@NexaLab.co" },
            },
          ],
        }),
      ),
    );
    await expect(resolveInstagramAccount("tok")).resolves.toMatchObject({
      pageId: "p2",
      igUserId: "ig2",
      username: "nexalab.co",
    });
  });

  it("looks the username up when me/accounts omits it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const url = new URL(String(input));
        if (url.pathname.endsWith("/me/accounts")) {
          return Response.json({
            data: [{ id: "p1", instagram_business_account: { id: "ig5" } }],
          });
        }
        return Response.json({ username: "nexalab.co" });
      }),
    );
    await expect(resolveInstagramAccount("tok")).resolves.toMatchObject({
      igUserId: "ig5",
      username: "nexalab.co",
    });
  });

  it("rejects an Instagram account that is not nexalab.co", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          data: [
            {
              id: "p1",
              instagram_business_account: { id: "ig1", username: "someone_else" },
            },
          ],
        }),
      ),
    );
    await expect(resolveInstagramAccount("tok")).rejects.toBeInstanceOf(
      MetaWrongAccountError,
    );
  });

  it("requires igUserId to match META_IG_USER_ID when set", async () => {
    process.env.META_IG_USER_ID = "ig-pinned";
    const respond = (id: string) =>
      vi.stubGlobal(
        "fetch",
        vi.fn(async () =>
          Response.json({
            data: [
              {
                id: "p1",
                // right username, wrong id: must still be rejected
                instagram_business_account: { id, username: "nexalab.co" },
              },
            ],
          }),
        ),
      );
    respond("ig-other");
    await expect(resolveInstagramAccount("tok")).rejects.toBeInstanceOf(
      MetaWrongAccountError,
    );
    respond("ig-pinned");
    await expect(resolveInstagramAccount("tok")).resolves.toMatchObject({
      igUserId: "ig-pinned",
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
