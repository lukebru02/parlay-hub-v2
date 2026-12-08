import { describe, expect, it } from "vitest";
import { byesFor, simulate, type MatchupRow } from "@/lib/playoffs";

/** 4 teams, 3-week season, 2 make playoffs. */
function league(results: [number, number, number, number][], weeks: number) {
  const m: Record<number, MatchupRow[]> = {};
  for (let w = 1; w <= weeks; w++) {
    const s = results[w - 1] ?? [0, 0, 0, 0];
    m[w] = [
      { roster_id: 1, matchup_id: 1, points: s[0] },
      { roster_id: 2, matchup_id: 1, points: s[1] },
      { roster_id: 3, matchup_id: 2, points: s[2] },
      { roster_id: 4, matchup_id: 2, points: s[3] },
    ];
  }
  return m;
}

describe("playoff sim", () => {
  it("counts byes like Sleeper", () => {
    expect(byesFor(6)).toBe(2);
    expect(byesFor(4)).toBe(0);
    expect(byesFor(7)).toBe(1);
  });

  it("a finished season is certain", () => {
    const m = league([[120, 100, 90, 80], [130, 90, 70, 60], [110, 100, 95, 85]], 3);
    const r = simulate({ rosterIds: [1, 2, 3, 4], matchups: m, throughWeek: 3, lastRegularWeek: 3, playoffTeams: 2, sims: 500 });
    const by = Object.fromEntries(r.map((t) => [t.rosterId, t]));
    expect(by[1].wins).toBe(3);
    expect(by[1].playoff).toBe(1);
    expect(by[3].playoff).toBe(1); // 3-0 vs team 4
    expect(by[2].playoff).toBe(0);
    expect(by[4].last).toBe(1);
  });

  it("probabilities are sane mid-season", () => {
    const m = league([[150, 80, 100, 100], [150, 80, 100, 100]], 4);
    const r = simulate({ rosterIds: [1, 2, 3, 4], matchups: m, throughWeek: 2, lastRegularWeek: 4, playoffTeams: 2, sims: 4000 });
    const total = r.reduce((a, t) => a + t.playoff, 0);
    expect(total).toBeCloseTo(2, 5);
    const by = Object.fromEntries(r.map((t) => [t.rosterId, t]));
    expect(by[1].playoff).toBeGreaterThan(0.9);
    expect(by[2].playoff).toBeLessThan(by[1].playoff);
    const low = r.reduce((a, t) => a + (t.nextLowest ?? 0), 0);
    expect(low).toBeCloseTo(1, 5);
  });
});
