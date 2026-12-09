import { describe, expect, it } from "vitest";
import { byesFor, seed, type MatchupRow } from "@/lib/standings";
import { scenarios } from "@/lib/scenarios";

/** results = [winner, loser] pairs */
function h2h(n: number, results: [number, number][]) {
  const hw = Array.from({ length: n }, () => new Float64Array(n));
  const hg = Array.from({ length: n }, () => new Float64Array(n));
  for (const [w, l] of results) {
    hw[w][l]++;
    hg[w][l]++;
    hg[l][w]++;
  }
  return { hw, hg };
}

describe("league tiebreakers", () => {
  it("two-way tie: head-to-head beats points for", () => {
    const { hw, hg } = h2h(2, [[0, 1]]);
    const s = seed([8, 8], [1200, 1400], hw, hg);
    expect(s.order).toEqual([0, 1]);
    expect(s.notes.get(0)).toMatchObject({ by: "h2h", h2h: [1, 0, 0] });
  });

  it("two-way tie with a split series goes to points for", () => {
    const { hw, hg } = h2h(2, [[0, 1], [1, 0]]);
    expect(seed([8, 8], [1200, 1400], hw, hg).order).toEqual([1, 0]);
  });

  it("three-way loop goes to points for", () => {
    const { hw, hg } = h2h(3, [[0, 1], [1, 2], [2, 0]]);
    const s = seed([7, 7, 7], [1300, 1100, 1500], hw, hg);
    expect(s.order).toEqual([2, 0, 1]);
    expect(s.notes.get(0)?.by).toBe("pf");
    expect(s.blocks).toEqual([[2, 0, 1]]);
  });

  it("three-way: a sweep wins it, then the other two go head-to-head", () => {
    // 0 beat 1 and 2; 2 beat 1. Points for says the opposite order.
    const { hw, hg } = h2h(3, [[0, 1], [0, 2], [2, 1]]);
    const s = seed([7, 7, 7], [1000, 1500, 1200], hw, hg);
    expect(s.order).toEqual([0, 2, 1]);
    expect(s.notes.get(2)).toMatchObject({ by: "h2h", h2h: [1, 1, 0] });
  });

  it("three-way where two never met: sweep first, then points for", () => {
    const { hw, hg } = h2h(3, [[0, 1], [0, 2]]);
    expect(seed([7, 7, 7], [1000, 1100, 1300], hw, hg).order).toEqual([0, 2, 1]);
  });

  it("record always comes first", () => {
    const { hw, hg } = h2h(3, [[1, 0]]);
    expect(seed([9, 8, 10], [900, 1500, 1000], hw, hg).order).toEqual([2, 0, 1]);
  });

  it("counts byes like Sleeper", () => {
    expect(byesFor(6)).toBe(2);
    expect(byesFor(4)).toBe(0);
  });
});

/** 4 teams (rosters 1-4), 2 make it. */
function week(pairs: [[number, number], [number, number]], pts: Record<number, number>): MatchupRow[] {
  return [
    { roster_id: pairs[0][0], matchup_id: 1, points: pts[pairs[0][0]] ?? 0 },
    { roster_id: pairs[0][1], matchup_id: 1, points: pts[pairs[0][1]] ?? 0 },
    { roster_id: pairs[1][0], matchup_id: 2, points: pts[pairs[1][0]] ?? 0 },
    { roster_id: pairs[1][1], matchup_id: 2, points: pts[pairs[1][1]] ?? 0 },
  ];
}

describe("scenarios", () => {
  // wk1: 1 beats 2, 3 beats 4. wk2: 1 beats 4, 2 beats 3. wk3 (left): 1v3, 2v4.
  // After wk2: team1 2-0, team2 1-1, team3 1-1, team4 0-2.
  const matchups = {
    1: week([[1, 2], [3, 4]], { 1: 120, 2: 100, 3: 110, 4: 90 }),
    2: week([[1, 4], [2, 3]], { 1: 130, 4: 100, 2: 80, 3: 70 }),
    3: week([[1, 3], [2, 4]], {}),
  };
  const r = scenarios({ rosterIds: [1, 2, 3, 4], matchups, throughWeek: 2, lastRegularWeek: 3, playoffTeams: 2 });
  const T = (rid: number) => r.teams[rid - 1];

  it("lists the remaining games", () => {
    expect(r.exact).toBe(true);
    expect(r.games).toHaveLength(2);
  });

  it("team 1 is win-and-in; a loss can create a 3-way loop that goes to points for", () => {
    expect(T(1).record).toEqual([2, 0, 0]);
    expect(T(1).playoff).toBe("alive");
    expect(T(1).ifWin?.playoff.status).toBe("in");
    // Lose to 3 and 2 beats 4: 1, 2, 3 all 2-1; 1 beat 2, 2 beat 3, 3 beat 1 -> points for.
    const loss = T(1).ifLoss!.playoff;
    expect(loss.status).toBe("mixed");
    expect(loss.pfTerms).toEqual([[{ game: 1, winner: 1 }]]);
    expect(loss.inTerms).toEqual([[{ game: 1, winner: 3 }]]);
    expect(T(1).headline).toBe("Win and in");
  });

  it("team 2 needs team 1 to win, or it comes down to points", () => {
    const win = T(2).ifWin!.playoff;
    expect(win.inTerms).toEqual([[{ game: 0, winner: 0 }]]);
    expect(win.pfTerms).toEqual([[{ game: 0, winner: 2 }]]);
  });

  it("team 3 needs a win AND team 2 to lose", () => {
    expect(T(3).ifWin?.playoff.status).toBe("mixed");
    const terms = T(3).ifWin?.playoff.inTerms ?? [];
    expect(terms).toHaveLength(1);
    expect(terms[0]).toHaveLength(1);
    const g = r.games[terms[0][0].game];
    expect([g.a, g.b].sort()).toEqual([1, 3]); // the 2v4 game (indexes 1 and 3)
    expect(terms[0][0].winner).toBe(3); // team 4 must beat team 2
    expect(T(3).rootFor.map((l) => l.winner)).toContain(3);
  });

  it("team 4 is out with a loss, and can only sneak in on points with a win", () => {
    expect(T(4).ifLoss?.playoff.status).toBe("out");
    expect(T(4).ifWin?.playoff.inTerms).toEqual([]);
    expect(T(4).ifWin?.playoff.pfTerms).toEqual([[{ game: 0, winner: 0 }]]);
  });

  it("tags what's on the line", () => {
    const g = r.games.findIndex((x) => [x.a, x.b].includes(0) && [x.a, x.b].includes(2));
    expect(r.stakes[1 - g].tags).toContain("must-win:3");
    expect(r.stakes[g].tags).toContain("win-and-in:0");
  });
});

describe("plain-English reasons", () => {
  const matchups = {
    1: week([[1, 2], [3, 4]], { 1: 120, 2: 100, 3: 110, 4: 90 }),
    2: week([[1, 4], [2, 3]], { 1: 130, 4: 100, 2: 80, 3: 70 }),
    3: week([[1, 3], [2, 4]], {}),
  };
  const r = scenarios({ rosterIds: [1, 2, 3, 4], matchups, throughWeek: 2, lastRegularWeek: 3, playoffTeams: 2, names: ["amy", "ben", "cal", "dee"] });

  it("explains a win-and-in by its worst case", () => {
    expect(r.teams[0].why[0]).toMatch(/^With a win, amy finishes no worse than 1st at 3-0/);
  });

  it("explains the tiebreak trouble in a team's own words", () => {
    // cal: a win gets to 2-1, but ben/amy ties can go either way
    const cal = r.teams[2].why.join(" ");
    expect(cal).toMatch(/cal/);
    expect(cal).toMatch(/2-1/);
    expect(cal).toMatch(/record against each other/);
  });

  it("explains why a loss ends it", () => {
    expect(r.teams[3].why.join(" ")).toMatch(/A loss leaves dee at 0-3/);
  });
});
