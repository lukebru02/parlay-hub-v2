import "server-only";
import { kv } from "./store";
import { boxScore, scoreboard } from "./espn";
import { parseBoxScore } from "./props";
import { resolveLeg, type Boxes } from "./resolve";
import { aiConfigured, interpretLegs } from "./interpret";
import { slipLegs } from "./stats";
import { weekKey } from "./weeks";
import type { Game } from "./espn-parse";
import type { Leg, WeekDoc } from "./types";

export interface AiGradeResult {
  week: number;
  graded: number;
  needsCommish: number;
  skipped?: string;
}

/** Typed-in legs (not picked from the preset lines) that still need a result. */
export function pendingTyped(doc: WeekDoc): { userId: string; leg: Leg }[] {
  return slipLegs(doc)
    .filter((x) => x.leg && !x.leg.grade && !x.leg.market)
    .map((x) => ({ userId: x.member.userId, leg: x.leg! }));
}

export function weekFinished(games: Game[]): boolean {
  return games.length > 0 && games.every((g) => g.completed);
}

/**
 * Once every game of the NFL week is final: have Claude read each ungraded
 * typed-in leg (once), then grade it from the final scores and box scores.
 * Confident readings with a clear result are graded; the rest wait for the commish.
 */
export async function aiGradeWeek(season: string, n: number, opts: { reread?: boolean } = {}): Promise<AiGradeResult> {
  const res: AiGradeResult = { week: n, graded: 0, needsCommish: 0 };
  if (!aiConfigured()) return { ...res, skipped: "ANTHROPIC_API_KEY isn't set" };
  const key = weekKey(season, n);
  const doc = await kv.get<WeekDoc>(key);
  if (!doc) return { ...res, skipped: "no slip" };
  const pending = pendingTyped(doc);
  if (!pending.length) return { ...res, skipped: "nothing to grade" };
  const games = await scoreboard(season, n, true);
  if (!weekFinished(games)) return { ...res, skipped: "week isn't over yet" };

  const lockKey = `aigrade-lock:${season}:${n}`;
  const lock = await kv.get<number>(lockKey);
  if (lock && Date.now() - lock < 3 * 60_000) return { ...res, skipped: "already running" };
  await kv.set(lockKey, Date.now());

  try {
    const toRead = pending.filter((p) => opts.reread || !p.leg.ai);
    if (toRead.length) {
      const readings = await interpretLegs(
        toRead.map((p) => ({ id: p.userId, text: p.leg.leg, odds: p.leg.odds, attachedGameId: p.leg.espnId })),
        games,
      );
      for (const p of toRead) {
        const interp = readings.get(p.userId);
        if (interp) p.leg.ai = { reading: interp.reading, confidence: interp.confidence, interp, at: Date.now() };
      }
    }

    const needBoxes = pending.some((p) => p.leg.ai?.interp && (p.leg.ai.interp.kind === "player_td" || p.leg.ai.interp.kind === "player_stat"));
    const boxes: Boxes = new Map();
    if (needBoxes) {
      await Promise.all(
        games.map(async (g) => {
          try {
            boxes.set(g.espnId, parseBoxScore(await boxScore(g.espnId)));
          } catch {
            /* a missing box score just means players in that game can't be found this run */
          }
        }),
      );
    }

    for (const p of pending) {
      const ai = p.leg.ai;
      if (!ai?.interp) {
        res.needsCommish++;
        continue;
      }
      const r = resolveLeg(ai.interp, games, boxes);
      ai.evidence = r.evidence || undefined;
      if (r.grade && ai.interp.confidence !== "low") {
        p.leg.grade = r.grade;
        p.leg.gradedBy = "ai";
        ai.problem = undefined;
        res.graded++;
      } else {
        ai.problem = r.problem ?? (ai.interp.confidence === "low" ? "Not sure what this bet means." : undefined);
        res.needsCommish++;
      }
    }

    // Save onto the latest copy so a grade the commish entered meanwhile isn't lost.
    const latest = (await kv.get<WeekDoc>(key)) ?? doc;
    for (const p of pending) {
      const cur = latest.legs[p.userId];
      if (!cur || cur.grade || cur.leg !== p.leg.leg) continue;
      latest.legs[p.userId] = { ...cur, ai: p.leg.ai, grade: p.leg.grade ?? null, ...(p.leg.gradedBy ? { gradedBy: p.leg.gradedBy } : {}) };
    }
    await kv.set(key, latest);
    return res;
  } finally {
    await kv.del(lockKey);
  }
}

/** Every week that has ungraded typed-in legs. */
export async function aiGradeAll(season: string, throughWeek: number, opts: { reread?: boolean } = {}): Promise<AiGradeResult[]> {
  const out: AiGradeResult[] = [];
  for (let n = 1; n <= throughWeek; n++) {
    const doc = await kv.get<WeekDoc>(weekKey(season, n));
    if (!doc || !pendingTyped(doc).length) continue;
    try {
      out.push(await aiGradeWeek(season, n, opts));
    } catch (e) {
      out.push({ week: n, graded: 0, needsCommish: pendingTyped(doc).length, skipped: (e as Error).message });
    }
  }
  return out;
}
