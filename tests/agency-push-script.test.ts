import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const BASE_ARGS = [
  "scripts/agency-push-post.mjs",
  "--base",
  "http://localhost:3000",
  "--token",
  "t",
  "--caption-file",
  "README.md",
  "--format",
  "feed",
];

function run(extra: string[]) {
  return spawnSync(process.execPath, [...BASE_ARGS, ...extra], {
    encoding: "utf8",
  });
}

describe("agency-push-post script validation", () => {
  it("rejects --at without a timezone offset", () => {
    const result = run(["--file", "x.png", "--at", "2026-12-01T18:00:00"]);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/fuso/);
  });

  it("requires --file or --media-url, but not both", () => {
    const at = ["--at", "2026-12-01T18:00:00-03:00"];
    expect(run(at).stderr).toMatch(/--file ou --media-url/);
    const both = run([
      ...at,
      "--file",
      "x.png",
      "--media-url",
      "https://cdn.example.com/x.png",
    ]);
    expect(both.stderr).toMatch(/não ambos/);
  });

  it("requires an https --media-url", () => {
    const result = run([
      "--media-url",
      "http://cdn.example.com/x.mp4",
      "--at",
      "2026-12-01T18:00:00Z",
    ]);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/https/);
  });
});
