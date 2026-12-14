import { describe, expect, it } from "vitest";
import { canonicalSide } from "@/lib/p2p-store";

describe("canonicalSide", () => {
  it("treats case and surrounding or repeated spaces as the same side", () => {
    expect(canonicalSide("yes")).toBe("YES");
    expect(canonicalSide("  Yes ")).toBe("YES");
    expect(canonicalSide("Over  2.5")).toBe(canonicalSide("over 2.5"));
  });

  it("keeps different sides different", () => {
    expect(canonicalSide("YES")).not.toBe(canonicalSide("NO"));
  });

  it("returns an empty string for a blank side, which settlement refuses", () => {
    expect(canonicalSide("   ")).toBe("");
  });
});
