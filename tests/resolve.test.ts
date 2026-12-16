import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseScoreboard } from "@/lib/espn-parse";
import { parseBoxScore } from "@/lib/props";
import { resolveLeg, type Boxes, type Interpretation } from "@/lib/resolve";

const fx = (f: string) => JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", f), "utf8"));
const games = parseScoreboard(fx("espn14-final.json")); // NFL week 14, all final
const id = (short: string) => games.find((g) => g.short === short)!.espnId;
const boxes: Boxes = new Map([
  [id("TEN @ DET"), parseBoxScore(fx("summary-ten-det.json"))],
  [id("PIT @ JAX"), parseBoxScore(fx("summary-pit-jax.json"))],
]);
const L = (o: Partial<Interpretation>): Interpretation => ({
  kind: "unknown", player: null, team: null, stat: null, min_tds: null, direction: null, line: null, game_id: null, confidence: "high", reading: "", ...o,
});

describe("grading typed-in legs from real week 14 results", () => {
  it('"Pollard" filed under the wrong game still finds Tony Pollard (2 TDs)', () => {
    const r = resolveLeg(L({ kind: "player_td", player: "Tony Pollard", game_id: id("NO @ CAR") }), games, boxes);
    expect(r.grade).toBe("win");
    expect(r.evidence).toMatch(/Tony Pollard \(TEN\).*1 rush TD.*1 rec TD/);
  });

  it('"ARSB TD" -> Amon-Ra St. Brown anytime TD', () => {
    expect(resolveLeg(L({ kind: "player_td", player: "Amon-Ra St. Brown" }), games, boxes).grade).toBe("win");
    expect(resolveLeg(L({ kind: "player_td", player: "Amon-Ra St. Brown", min_tds: 2 }), games, boxes).grade).toBe("loss");
  });

  it('"Mason Rudolph 175+" -> over 174.5 passing yards (he threw 231)', () => {
    const r = resolveLeg(L({ kind: "player_stat", player: "Mason Rudolph", stat: "pass_yds", direction: "over", line: 174.5 }), games, boxes);
    expect(r.grade).toBe("win");
    expect(r.evidence).toMatch(/231 pass yds/);
  });

  it("spreads, moneylines, totals and team totals from the final score (DET 31, TEN 24)", () => {
    expect(resolveLeg(L({ kind: "spread", team: "DET", line: -4.5 }), games, boxes).grade).toBe("win");
    expect(resolveLeg(L({ kind: "spread", team: "DET", line: -7 }), games, boxes).grade).toBe("push");
    expect(resolveLeg(L({ kind: "spread", team: "TEN", line: 6.5 }), games, boxes).grade).toBe("loss");
    expect(resolveLeg(L({ kind: "moneyline", team: "TEN" }), games, boxes).grade).toBe("loss");
    expect(resolveLeg(L({ kind: "game_total", game_id: id("TEN @ DET"), direction: "over", line: 54.5 }), games, boxes).grade).toBe("win");
    expect(resolveLeg(L({ kind: "team_total", team: "TEN", direction: "under", line: 21.5 }), games, boxes).grade).toBe("loss");
  });

  it("leaves it for the commish when it can't be sure", () => {
    expect(resolveLeg(L({ kind: "unknown" }), games, boxes).grade).toBeNull();
    const missing = resolveLeg(L({ kind: "player_td", player: "Nobody McNotreal" }), games, boxes);
    expect(missing.grade).toBeNull();
    expect(missing.problem).toMatch(/Couldn't find/);
  });

  it("matches names loosely (accents, suffixes, punctuation)", () => {
    expect(resolveLeg(L({ kind: "player_td", player: "amon ra st brown" }), games, boxes).grade).toBe("win");
  });
});
