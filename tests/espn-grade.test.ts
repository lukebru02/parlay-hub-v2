import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseScoreboard, parseDkLink } from "@/lib/espn-parse";
import { gradeMarket } from "@/lib/grade";
import type { Market } from "@/lib/types";

const load = (f: string) => parseScoreboard(JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", f), "utf8")));

describe("ESPN board", () => {
  const games = load("espn14.json");
  it("parses every game with DraftKings lines", () => {
    expect(games).toHaveLength(15);
    const kc = games.find((g) => g.short === "KC @ CIN")!;
    expect(kc.state).toBe("pre");
    const labels = kc.markets.map((m) => `${m.label} ${m.odds}`);
    expect(labels).toContain("Chiefs -2.5 -119");
    expect(labels).toContain("Bengals ML 121");
    expect(labels).toContain("Chiefs/Bengals over 47.5 -112");
    expect(kc.markets.every((m) => m.dkEvent === "34118149" && m.dkOutcome)).toBe(true);
  });
  it("only ever uses DraftKings prices", () => {
    const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "espn14.json"), "utf8"));
    for (const e of raw.events) for (const o of e.competitions[0].odds ?? []) o.provider.name = "Some Other Book";
    expect(parseScoreboard(raw).every((g) => g.markets.length === 0)).toBe(true);
  });

  it("pulls DK ids out of ESPN's gateway link", () => {
    const href = "https://sportsbook.draftkings.com/gateway?s=__s__&preurl=https%3A%2F%2Fsportsbook.draftkings.com%2Fevent%2F34118149%3Foutcomes%3D0ML84695582_1";
    expect(parseDkLink(href)).toEqual({ dkEvent: "34118149", dkOutcome: "0ML84695582_1" });
  });
});

describe("auto-grading", () => {
  const games = load("espn13.json");
  const kcLar = games.find((g) => g.short === "KC @ LAR")!; // KC 17, LAR 10 final
  const m = (type: Market["type"], side: string, line: number | null): Market => ({
    espnId: kcLar.espnId, game: kcLar.short, kickoff: kcLar.kickoff, type, side, line,
  });
  it("grades moneylines, spreads and totals from the final", () => {
    expect(kcLar.completed).toBe(true);
    expect(gradeMarket(m("ml", "KC", null), kcLar)).toBe("win");
    expect(gradeMarket(m("ml", "LAR", null), kcLar)).toBe("loss");
    expect(gradeMarket(m("spread", "KC", -1.5), kcLar)).toBe("win"); // V1 week 13: "Chiefs -1.5" graded win
    expect(gradeMarket(m("spread", "KC", -7), kcLar)).toBe("push");
    expect(gradeMarket(m("spread", "LAR", 6.5), kcLar)).toBe("loss");
    expect(gradeMarket(m("total", "under", 40.5), kcLar)).toBe("win");
    expect(gradeMarket(m("total", "over", 27), kcLar)).toBe("push");
  });
  it("won't grade a game that hasn't finished", () => {
    const pre = load("espn14.json")[0];
    expect(gradeMarket({ ...m("ml", pre.home.abbr, null), espnId: pre.espnId }, pre)).toBeNull();
  });
});
