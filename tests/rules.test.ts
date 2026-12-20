import { describe, expect, it } from "vitest";
import { checkFile, buildStandings, bookerFor } from "@/lib/rules";
import type { WeekDoc } from "@/lib/types";
import type { BoardMarket } from "@/lib/espn-parse";

const now = Date.parse("2026-12-10T12:00:00Z");
const mkt = (over: Partial<BoardMarket> = {}): BoardMarket => ({
  espnId: "1", game: "KC @ CIN", kickoff: "2026-12-13T18:00Z", type: "spread", side: "KC", line: -2.5,
  odds: -119, label: "Chiefs -2.5", ...over,
});
const members = Array.from({ length: 10 }, (_, i) => ({ userId: `u${i}`, rosterId: i, name: `n${i}`, team: `Team ${i}` }));
const standings = buildStandings(members, new Map(members.map((m) => [m.rosterId, 200 - m.rosterId * 10])));
const doc = (over: Partial<WeekDoc> = {}): WeekDoc => ({
  season: "2026", pickWeek: 14, scoringWeek: 13, mode: "top8", standings, final: true, legs: {},
  bookerId: bookerFor("top8", standings, "c"), locked: false, placed: null, syncedAt: 0, ...over,
});

describe("filing rules", () => {
  it("ranks and picks the booker", () => {
    expect(standings[0].userId).toBe("u0");
    expect(doc().bookerId).toBe("u9");
  });
  it("lets a top-8 team file a board leg", () => {
    expect(checkFile(doc(), "u0", { kind: "board", market: mkt() }, now)).toBeNull();
  });
  it("blocks teams outside the top 8", () => {
    expect(checkFile(doc(), "u8", { kind: "board", market: mkt() }, now)).toMatch(/top 8/);
  });
  it("blocks before scores are final", () => {
    expect(checkFile(doc({ final: false }), "u0", { kind: "board", market: mkt() }, now)).toMatch(/final/);
  });
  it("no locking: a pick on a game that already started is allowed", () => {
    expect(checkFile(doc(), "u0", { kind: "board", market: mkt({ kickoff: "2026-12-10T01:00Z" }) }, now)).toBeNull();
  });
  it("blocks duplicates and opposite sides", () => {
    const taken = doc({ legs: { u1: { leg: "Chiefs -2.5", odds: -119, book: "DK", at: 0, source: "dk", market: mkt() } } });
    expect(checkFile(taken, "u0", { kind: "board", market: mkt() }, now)).toMatch(/already took/);
    expect(checkFile(taken, "u0", { kind: "board", market: mkt({ side: "CIN", line: 2.5 }) }, now)).toMatch(/other side/);
    expect(checkFile(taken, "u0", { kind: "board", market: mkt({ type: "ml" }) }, now)).toBeNull();
  });
  it("no locking: you can change your pick after its game starts", () => {
    const started = doc({ legs: { u0: { leg: "x", odds: -110, book: "DK", at: 0, source: "dk", market: mkt({ kickoff: "2026-12-10T01:00Z" }) } } });
    expect(checkFile(started, "u0", { kind: "board", market: mkt() }, now)).toBeNull();
  });
  it("no locking: placed or locked slips can still be edited", () => {
    expect(checkFile(doc({ locked: true }), "u0", { kind: "board", market: mkt() }, now)).toBeNull();
    expect(checkFile(doc({ placed: { at: 0, by: "u9", odds: 20000, stake: 10 } }), "u0", { kind: "board", market: mkt() }, now)).toBeNull();
  });
});
