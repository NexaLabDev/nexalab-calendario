import { describe, expect, it } from "vitest";
import { sanitizeForFirestore } from "@/lib/firebase/sanitize";

describe("sanitizeForFirestore", () => {
  it("drops undefined values and keeps everything else", () => {
    expect(
      sanitizeForFirestore({
        title: "t",
        publishError: undefined,
        approvedAt: undefined,
        empty: "",
        zero: 0,
        no: false,
        nothing: null,
      }),
    ).toEqual({ title: "t", empty: "", zero: 0, no: false, nothing: null });
  });

  it("turns undefined into deleteField() when clearing is requested", () => {
    const out = sanitizeForFirestore(
      { assigneeId: undefined, title: "t" },
      { clearUndefined: true },
    );
    expect(out.title).toBe("t");
    expect(out.assigneeId).toBeDefined();
    expect(out.assigneeId).not.toBe(undefined);
    expect(Object.keys(out)).toEqual(["assigneeId", "title"]);
  });
});
