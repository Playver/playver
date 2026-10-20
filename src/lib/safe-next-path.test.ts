import { describe, it, expect } from "vitest";
import { safeNextPath } from "./safe-next-path";

describe("safeNextPath", () => {
  it("keeps same-site paths", () => {
    expect(safeNextPath("/events/abc?tab=1")).toBe("/events/abc?tab=1");
    expect(safeNextPath("/")).toBe("/");
  });

  it("falls back for missing values", () => {
    expect(safeNextPath(undefined)).toBe("/dashboard");
    expect(safeNextPath("", "/")).toBe("/");
  });

  it("rejects anything that could leave the site", () => {
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "evil.com", "/\tevil", "/a\\b"]) {
      expect(safeNextPath(bad)).toBe("/dashboard");
    }
  });
});
