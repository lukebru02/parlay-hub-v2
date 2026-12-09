import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { convertV1Week, shouldImportV1Week, type V1WeekResponse } from "@/lib/v1";
import { ledger, teamStats } from "@/lib/stats";

const dir = path.join(__dirname, "..", "data", "v1");
const commish = "976686645556633600";
const weeks = fs
  .readdirSync(dir)
  .filter((f) => /^week-\d+\.json$/.test(f))
  .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as V1WeekResponse)
  .filter((r) => shouldImportV1Week(r, 13))
  .map((r) => convertV1Week(r, commish));
const v1 = JSON.parse(fs.readFileSync(path.join(dir, "stats.json"), "utf8"));

describe("V1 import keeps every stat", () => {
  it("imports weeks 1-13 with every pick", () => {
    expect(weeks.map((w) => w.pickWeek)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    const picks = weeks.reduce((n, w) => n + Object.keys(w.legs).length, 0);
    expect(picks).toBe(14 + 8 + 9 + 8 * 8 + 7 + 8);
  });

  it("flags the V1 quirks instead of dropping them", () => {
    const w3 = weeks.find((w) => w.pickWeek === 3)!;
    expect(Object.values(w3.legs).filter((l) => l.extra)).toHaveLength(1);
    const w12 = weeks.find((w) => w.pickWeek === 12)!;
    expect(w12.missed).toEqual(["1003819007599792128"]);
  });

  const rows = teamStats(weeks, 10);
  for (const r of v1.rows) {
    it(`matches V1 numbers for ${r.name.trim()}`, () => {
      const mine = rows.find((x) => x.id === r.id)!;
      expect(mine, r.name).toBeTruthy();
      expect([mine.w, mine.l, mine.p]).toEqual([r.w, r.l, r.p]);
      // V1 also counted unplayed weeks 14-18 (all-zero standings) toward "qualified";
      // V2 counts only real weeks, so qual is checked separately below.
      expect(mine.solo).toBe(r.solo);
      expect(mine.streak).toBe(r.streak);
      expect(mine.ret).toBeCloseTo(r.ret, 6);
      expect(mine.staked).toBe(r.staked);
      expect(mine.avgDec).toBeCloseTo(r.avgDec, 6);
      expect(mine.best?.leg).toBe(r.best?.leg);
      expect(mine.avgVal).toBeCloseTo(r.avgVal, 6);
      expect(mine.roi).toBeCloseTo(r.roi, 6);
    });
  }

  it("counts qualified weeks only from weeks that happened", () => {
    const gibbs = rows.find((x) => x.name === "lukebru")!;
    expect(gibbs.qual).toBe(11); // V1 showed 15 (4 phantom future weeks)
    const booked = rows.reduce((n, r) => n + r.booked, 0);
    expect(booked).toBe(13); // one booker per week, weeks 1-13
  });

  it("tracks who had to place it, which weeks, and streaks", () => {
    const stiffy = rows.find((x) => x.name === "stiffy69420")!;
    expect(stiffy.booked).toBe(4);
    expect(stiffy.bookedWeeks).toEqual([3, 8, 9, 10]);
    expect(stiffy.bookStreak).toBe(3);
    expect(stiffy.bookedSpent).toBe(40); // 4 busted slips at the $10 used in this test
    const commish = rows.find((x) => x.name === "JFro1")!;
    expect(commish.bookedWeeks).toEqual([1]); // week 1: the commish books it
  });

  it("ledger: no slip has cashed, and week 6 now counts as busted", () => {
    const L = ledger(weeks, 10);
    expect(L.cashed).toBe(0);
    const w6 = L.slips.find((s) => s.week === 6)!;
    expect(w6.status).toBe("busted");
    expect(L.nearMisses.map((s) => s.week)).toContain(7);
  });
});
