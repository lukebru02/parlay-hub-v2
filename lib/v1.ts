import type { Grade, Leg, WeekDoc } from "./types";

/** Shape returned by V1's GET /api/week. */
export interface V1WeekResponse {
  config?: { unit?: number; leagueId?: string; commishId?: string; leagueName?: string };
  liveWeek?: number;
  season?: string;
  week: {
    season: string;
    pickWeek: number;
    scoringWeek: number;
    mode: "top8" | "all";
    standings: { userId: string; name: string; team: string; points: number; rank: number }[];
    picks?: Record<string, { leg: string; odds: number; book?: string; at: number }> | null;
    grades?: Record<string, Grade> | null;
    locked?: boolean;
    syncedAt?: number;
  };
}

/**
 * Convert one V1 week into a V2 WeekDoc, keeping every pick and grade.
 * V1 quirks are preserved but labelled:
 *  - a leg from someone outside the slip is kept with `extra: true`
 *  - a slip member with a grade but no leg is listed in `missed`
 */
export function convertV1Week(r: V1WeekResponse, commishId: string | null): WeekDoc {
  const w = r.week;
  const standings = (w.standings || []).map((s) => ({ ...s, team: s.team.trim() }));
  const slipIds = new Set((w.mode === "all" ? standings : standings.slice(0, 8)).map((s) => s.userId));
  const picks = w.picks || {};
  const grades = w.grades || {};

  const legs: Record<string, Leg> = {};
  for (const [uid, p] of Object.entries(picks)) {
    const g = grades[uid] ?? null;
    legs[uid] = {
      leg: p.leg.trim(),
      odds: Number(p.odds),
      book: (p.book || "").trim(),
      at: p.at,
      source: "v1",
      grade: g,
      ...(g ? { gradedBy: "v1" as const } : {}),
      ...(slipIds.has(uid) ? {} : { extra: true }),
    };
  }
  const missed = [...slipIds].filter((uid) => !picks[uid] && grades[uid]);

  let bookerId: string | null = null;
  if (w.mode === "all") bookerId = commishId;
  else if (standings.length) bookerId = standings[standings.length - 1].userId;

  return {
    season: String(w.season),
    pickWeek: w.pickWeek,
    scoringWeek: w.scoringWeek,
    mode: w.mode,
    standings,
    final: true,
    legs,
    ...(missed.length ? { missed } : {}),
    bookerId,
    locked: Boolean(w.locked),
    placed: null,
    syncedAt: w.syncedAt || Date.now(),
    importedFromV1: true,
  };
}

/** Which V1 weeks are worth importing: anything with picks, or already scored. */
export function shouldImportV1Week(r: V1WeekResponse, liveWeek: number): boolean {
  const w = r.week;
  if (!w || !w.standings?.length) return false;
  if (w.picks && Object.keys(w.picks).length) return true;
  return w.pickWeek <= liveWeek;
}
