import { describe, expect, it } from "vitest";
import { parseAmerican, toDecimal } from "@/lib/odds";

describe("parseAmerican", () => {
  it("reads minus odds however the minus was typed", () => {
    expect(parseAmerican("-115")).toBe(-115);
    expect(parseAmerican("−115")).toBe(-115); // typographic minus, as some sportsbooks show it
    expect(parseAmerican("–110")).toBe(-110); // en dash from autocorrect
    expect(parseAmerican(" - 110 ")).toBe(-110);
  });
  it("reads plus odds with or without the plus", () => {
    expect(parseAmerican("+150")).toBe(150);
    expect(parseAmerican("150")).toBe(150);
    expect(parseAmerican(-200)).toBe(-200);
  });
  it("rejects things that aren't odds", () => {
    for (const bad of ["", "-", "+", "99", "-50", "abc", "1.5x", null, undefined]) expect(parseAmerican(bad as never)).toBeNull();
  });
  it("converts minus odds to decimal", () => {
    expect(toDecimal("-115")).toBeCloseTo(1.8696, 4);
    expect(toDecimal("−200")).toBeCloseTo(1.5, 6);
  });
});
