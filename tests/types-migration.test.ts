import { describe, it, expect } from "vitest";
import { normalizePostStatus, normalizeAccountKey } from "@/lib/types";

describe("normalizePostStatus", () => {
  it("maps legacy approved/draft to scheduled", () => {
    expect(normalizePostStatus("approved")).toBe("scheduled");
    expect(normalizePostStatus("draft")).toBe("scheduled");
    expect(normalizePostStatus("rejected")).toBe("error");
  });
  it("keeps publish states", () => {
    expect(normalizePostStatus("scheduled")).toBe("scheduled");
    expect(normalizePostStatus("publishing")).toBe("publishing");
    expect(normalizePostStatus("published")).toBe("published");
    expect(normalizePostStatus("error")).toBe("error");
  });
});

describe("normalizeAccountKey", () => {
  it("collapses franquias/mg_cnh to nexalab", () => {
    expect(normalizeAccountKey("franquias")).toBe("nexalab");
    expect(normalizeAccountKey("mg_cnh")).toBe("nexalab");
    expect(normalizeAccountKey("nexalab")).toBe("nexalab");
  });
});
