import { afterEach, describe, expect, it } from "vitest";
import {
  assertAgencyAuth,
  parseAgencyPostFields,
} from "@/lib/agency-posts";

const originalToken = process.env.AGENCY_API_TOKEN;

afterEach(() => {
  if (originalToken === undefined) {
    delete process.env.AGENCY_API_TOKEN;
  } else {
    process.env.AGENCY_API_TOKEN = originalToken;
  }
});

describe("assertAgencyAuth", () => {
  it("throws 401 without bearer", () => {
    process.env.AGENCY_API_TOKEN = "secret";
    const req = new Request("http://x", { headers: {} });

    expect(() => assertAgencyAuth(req)).toThrow(/401/);
  });

  it("accepts matching bearer", () => {
    process.env.AGENCY_API_TOKEN = "secret";
    const req = new Request("http://x", {
      headers: { authorization: "Bearer secret" },
    });

    expect(() => assertAgencyAuth(req)).not.toThrow();
  });

  it("rejects a wrong bearer and a missing server token", () => {
    process.env.AGENCY_API_TOKEN = "secret";
    const wrong = new Request("http://x", {
      headers: { authorization: "Bearer other" },
    });
    expect(() => assertAgencyAuth(wrong)).toThrow(/401/);

    delete process.env.AGENCY_API_TOKEN;
    const unconfigured = new Request("http://x", {
      headers: { authorization: "Bearer secret" },
    });
    expect(() => assertAgencyAuth(unconfigured)).toThrow(/503/);
  });
});

describe("parseAgencyPostFields", () => {
  it("requires feed|reels, caption, scheduledAt", () => {
    expect(() =>
      parseAgencyPostFields({
        caption: "",
        format: "stories",
        scheduledAt: "",
      }),
    ).toThrow();

    const ok = parseAgencyPostFields({
      caption: "Oi",
      format: "reels",
      scheduledAt: "2026-12-01T15:00:00.000Z",
    });
    expect(ok.format).toBe("reels");
  });

  it("normalizes optional text and rejects invalid dates", () => {
    const parsed = parseAgencyPostFields({
      caption: "  Nova legenda  ",
      format: "feed",
      scheduledAt: "2026-12-01T15:00:00-03:00",
      title: "  Campanha  ",
      sourcePath: "  drive/campanha  ",
      mediaUrl: "  https://example.com/media.jpg  ",
    });

    expect(parsed).toMatchObject({
      caption: "Nova legenda",
      format: "feed",
      scheduledAt: "2026-12-01T18:00:00.000Z",
      title: "Campanha",
      sourcePath: "drive/campanha",
      mediaUrl: "https://example.com/media.jpg",
    });

    expect(() =>
      parseAgencyPostFields({
        caption: "Oi",
        format: "feed",
        scheduledAt: "amanhã",
      }),
    ).toThrow(/scheduledAt/);
  });

  it("rejects scheduledAt without a timezone offset", () => {
    for (const scheduledAt of [
      "2026-12-01T18:00:00",
      "2026-12-01T18:00",
      "2026-12-01",
      "2026-12-01T18:00:00-0300",
    ]) {
      expect(() =>
        parseAgencyPostFields({ caption: "Oi", format: "feed", scheduledAt }),
      ).toThrow(/fuso/);
    }
    expect(
      parseAgencyPostFields({
        caption: "Oi",
        format: "feed",
        scheduledAt: "2026-12-01T18:00:00.000+00:00",
      }).scheduledAt,
    ).toBe("2026-12-01T18:00:00.000Z");
    expect(
      parseAgencyPostFields({
        caption: "Oi",
        format: "feed",
        scheduledAt: "2026-12-01T18:00Z",
      }).scheduledAt,
    ).toBe("2026-12-01T18:00:00.000Z");
  });

  it("enforces the Instagram caption limit", () => {
    expect(() =>
      parseAgencyPostFields({
        caption: "x".repeat(2201),
        format: "feed",
        scheduledAt: "2026-12-01T15:00:00.000Z",
      }),
    ).toThrow(/2200/);
  });
});
