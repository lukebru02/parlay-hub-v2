import "server-only";
import fs from "node:fs";
import path from "node:path";
import { kv } from "./store";
import { getConfig } from "./league";
import { convertV1Week, shouldImportV1Week, type V1WeekResponse } from "./v1";
import { weekKey } from "./weeks";
import type { WeekDoc } from "./types";

export interface ImportResult {
  imported: number[];
  skipped: number[];
  source: string;
}

async function readV1Week(source: "bundle" | "live", season: string, n: number): Promise<V1WeekResponse | null> {
  if (source === "live") {
    const base = process.env.V1_URL;
    if (!base) throw new Error("V1_URL isn't set");
    const r = await fetch(`${base.replace(/\/$/, "")}/api/week?season=${season}&week=${n}`, { cache: "no-store" });
    if (!r.ok) return null;
    return r.json();
  }
  const f = path.join(process.cwd(), "data", "v1", `week-${String(n).padStart(2, "0")}.json`);
  if (!fs.existsSync(f)) return null;
  return JSON.parse(fs.readFileSync(f, "utf8"));
}

/**
 * Copy V1 weeks into V2. Never overwrites a week that has legs filed in V2;
 * re-importing refreshes weeks that came from V1, and fills V2 weeks that
 * are still empty (so legs filed in V1 during the switch-over carry over).
 */
export async function importV1(source: "bundle" | "live" = "bundle"): Promise<ImportResult> {
  const cfg = await getConfig();
  const first = await readV1Week(source, cfg.season, 1);
  const liveWeek = first?.liveWeek ?? 18;
  const res: ImportResult = { imported: [], skipped: [], source };
  for (let n = 1; n <= 18; n++) {
    const r = n === 1 ? first : await readV1Week(source, cfg.season, n);
    if (!r?.week || String(r.week.season) !== cfg.season || !shouldImportV1Week(r, liveWeek)) continue;
    const key = weekKey(cfg.season, n);
    const existing = await kv.get<WeekDoc>(key);
    // Never touch a week that already has legs filed in V2.
    if (existing && !existing.importedFromV1 && Object.keys(existing.legs).length > 0) {
      res.skipped.push(n);
      continue;
    }
    const doc = convertV1Week(r, cfg.commishId);
    // Keep anything V2 added on top of an imported week (grades, placement).
    if (existing) {
      for (const [uid, leg] of Object.entries(existing.legs)) {
        if (!doc.legs[uid]) doc.legs[uid] = leg;
        else if (!doc.legs[uid].grade && leg.grade) {
          doc.legs[uid].grade = leg.grade;
          doc.legs[uid].gradedBy = leg.gradedBy;
        }
      }
      doc.placed = existing.placed;
      doc.locked = existing.locked || doc.locked;
    }
    await kv.set(key, doc);
    res.imported.push(n);
  }
  await kv.set("meta:v1import", { at: Date.now(), ...res });
  return res;
}

/** First run: load the bundled V1 history so nothing is lost. */
export async function ensureBootstrapped(): Promise<void> {
  if (await kv.get("meta:v1import")) return;
  await importV1("bundle");
}
