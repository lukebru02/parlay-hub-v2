import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { parseBoxScore } from "@/lib/props";

const box = parseBoxScore(JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "summary-ten-det.json"), "utf8")));
const byName = (n: string) => [...box.values()].find((p) => p.name === n)!;

describe("box score parsing (NFL week 14, TEN @ DET)", () => {
  it("adds up rushing, receiving and touchdowns per player", () => {
    const p = byName("Tony Pollard");
    expect(p).toMatchObject({ team: "TEN", rushYds: 62, rushTd: 1, rec: 5, recYds: 16, recTd: 1, anyTd: 2 });
  });
  it("counts receptions and yards", () => {
    expect(byName("Amon-Ra St. Brown")).toMatchObject({ team: "DET", rec: 10, recYds: 92, recTd: 1, anyTd: 1 });
  });
});
