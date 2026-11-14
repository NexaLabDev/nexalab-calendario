import { beforeEach, describe, expect, it, vi } from "vitest";

const saveMetaCredentials = vi.fn();
const exchange = vi.fn();
const resolveAccount = vi.fn();

vi.mock("../src/lib/meta/tokens", () => ({
  saveMetaCredentials: (c: unknown) => saveMetaCredentials(c),
}));
vi.mock("../src/lib/meta/oauth", async () => {
  const actual =
    await vi.importActual<typeof import("../src/lib/meta/oauth")>("../src/lib/meta/oauth");
  return {
    ...actual,
    exchangeCodeForLongLivedToken: (code: string) => exchange(code),
    resolveInstagramAccount: (token: string) => resolveAccount(token),
  };
});

import { GET } from "@/app/api/meta/oauth/callback/route";
import { MetaWrongAccountError } from "@/lib/meta/oauth";

function callback(query: string, cookie?: string) {
  return GET(
    new Request(`http://localhost:3000/api/meta/oauth/callback${query}`, {
      headers: cookie ? { cookie } : {},
    }),
  );
}

function resultOf(res: Response) {
  return new URL(res.headers.get("location")!).searchParams.get("meta");
}

beforeEach(() => {
  saveMetaCredentials.mockReset();
  exchange.mockReset().mockResolvedValue({ accessToken: "long", expiresIn: 100 });
  resolveAccount
    .mockReset()
    .mockResolvedValue({ pageId: "p", igUserId: "ig", username: "nexalab.co" });
});

describe("OAuth callback state validation", () => {
  it("rejects a missing state cookie", async () => {
    const res = await callback("?code=c&state=abc");
    expect(resultOf(res)).toBe("invalid_state");
    expect(exchange).not.toHaveBeenCalled();
    expect(saveMetaCredentials).not.toHaveBeenCalled();
  });

  it("rejects a missing state param", async () => {
    const res = await callback("?code=c", "meta_oauth_state=abc");
    expect(resultOf(res)).toBe("invalid_state");
    expect(exchange).not.toHaveBeenCalled();
  });

  it("rejects a mismatching state (same and different length)", async () => {
    for (const state of ["abd", "abcd"]) {
      const res = await callback(
        `?code=c&state=${state}`,
        "meta_oauth_state=abc",
      );
      expect(resultOf(res)).toBe("invalid_state");
    }
    expect(exchange).not.toHaveBeenCalled();
    expect(saveMetaCredentials).not.toHaveBeenCalled();
  });

  it("clears the state cookie on rejection", async () => {
    const res = await callback("?code=c&state=x", "meta_oauth_state=abc");
    expect(res.headers.get("set-cookie")).toMatch(/meta_oauth_state=;/);
  });
});

describe("OAuth callback happy path and account check", () => {
  const cookie = "meta_oauth_state=abc";

  it("saves credentials (with username) when state matches", async () => {
    const res = await callback("?code=c&state=abc", cookie);
    expect(resultOf(res)).toBe("connected");
    expect(saveMetaCredentials).toHaveBeenCalledWith(
      expect.objectContaining({
        userAccessToken: "long",
        igUserId: "ig",
        igUsername: "nexalab.co",
      }),
    );
  });

  it("does NOT save when the Instagram account is wrong", async () => {
    resolveAccount.mockRejectedValue(new MetaWrongAccountError());
    const res = await callback("?code=c&state=abc", cookie);
    expect(resultOf(res)).toBe("wrong_account");
    expect(saveMetaCredentials).not.toHaveBeenCalled();
  });
});
