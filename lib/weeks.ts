import "server-only";
import { kv } from "./store";
import { getConfig, getLiveWeek } from "./league";
import { members, sleeper } from "./sleeper";
import { scoreboard, weekIsFinal } from "./espn";
import type { Game } from "./espn-parse";
import { gradeMarket } from "./grade";
import { bookerFor, buildStandings } from "./rules";
import type { WeekDoc } from "./types";

export const weekKey = (season: string, n: number) => `week:${season}:${n}`;

export async function saveWeek(doc: WeekDoc): Promise<void> {
  await kv.set(weekKey(doc.season, doc.pickWeek), doc);
}

export async function allWeeks(season: string): Promise<WeekDoc[]> {
  const keys = await kv.keys(`week:${season}:`);
  const docs = await Promise.all(keys.map((k) => kv.get<WeekDoc>(k)));
  return docs.filter((d): d is WeekDoc => !!d).sort((a, b) => a.pickWeek - b.pickWeek);
}

/** Pull standings for a pick week from Sleeper (pick week N is scored on week N-1). */
async function syncStandings(doc: WeekDoc | null, season: string, n: number): Promise<WeekDoc> {
  const cfg = await getConfig();
  const mode: WeekDoc["mode"] = n === 1 ? "all" : "top8";
  const scoringWeek = n - 1;
  const mems = await members(cfg.leagueId);
  let standings = doc?.standings ?? [];
  let final = doc?.final ?? false;

  if (mode === "all") {
    standings = buildStandings(mems, new Map()).map((s) => ({ ...s, points: 0 }));
    final = true;
  } else {
    const [matchups, rosters] = await Promise.all([sleeper.matchups(cfg.leagueId, scoringWeek), sleeper.rosters(cfg.leagueId)]);
    const pts = new Map(matchups.map((m) => [m.roster_id, m.points ?? 0]));
    const pf = new Map(rosters.map((r) => [r.roster_id, r.settings.fpts + (r.settings.fpts_decimal ?? 0) / 100]));
    const anyScores = matchups.some((m) => (m.points ?? 0) > 0);
    standings = anyScores ? buildStandings(mems, pts, pf) : [];
    final = anyScores && (await weekIsFinal(season, scoringWeek));
  }

  return {
    season,
    pickWeek: n,
    scoringWeek,
    mode,
    legs: {},
    locked: false,
    placed: null,
    ...doc,
    standings,
    final,
    bookerId: bookerFor(mode, standings, cfg.commishId),
    syncedAt: Date.now(),
  };
}

/** Fill in grades for board legs whose games are final. Returns true if anything changed. */
export function autoGrade(doc: WeekDoc, games: Game[]): boolean {
  let changed = false;
  for (const leg of Object.values(doc.legs)) {
    if (leg.grade || !leg.market) continue;
    const g = games.find((x) => x.espnId === leg.market!.espnId);
    if (!g) continue;
    const grade = gradeMarket(leg.market, g);
    if (grade) {
      leg.grade = grade;
      leg.gradedBy = "auto";
      changed = true;
    }
  }
  return changed;
}

export interface WeekView {
  doc: WeekDoc | null;
  games: Game[];
  liveWeek: number;
  /** Why the slip isn't open, if it isn't. */
  note: string | null;
}

export async function loadWeek(n: number, opts: { force?: boolean } = {}): Promise<WeekView> {
  const cfg = await getConfig();
  const liveWeek = await getLiveWeek();
  const key = weekKey(cfg.season, n);
  let doc = await kv.get<WeekDoc>(key);
  let note: string | null = null;

  const needsSync = !doc || (!doc.final && !doc.importedFromV1) || (opts.force && !doc.importedFromV1);
  if (needsSync && n <= liveWeek) {
    try {
      doc = await syncStandings(doc, cfg.season, n);
      await kv.set(key, doc);
    } catch (e) {
      note = `Couldn't reach Sleeper: ${(e as Error).message}`;
    }
  } else if (!doc && n > liveWeek) {
    note = `Week ${n} opens after week ${n - 1} is scored.`;
  }

  let games: Game[] = [];
  try {
    games = await scoreboard(cfg.season, n, opts.force);
  } catch (e) {
    note ??= `Couldn't reach ESPN: ${(e as Error).message}`;
  }

  if (doc && autoGrade(doc, games)) await kv.set(key, doc);
  if (doc && !note) {
    if (!doc.standings.length) note = `Week ${doc.scoringWeek} scores haven't posted yet.`;
    else if (!doc.final) note = `Week ${doc.scoringWeek} isn't final yet, so the top 8 could still change. Legs open once Monday night wraps.`;
  }
  return { doc, games, liveWeek, note };
}
