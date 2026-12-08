import "server-only";
import { kv } from "./store";
import { getConfig, getLiveWeek } from "./league";
import { members, sleeper, type Member } from "./sleeper";
import { simulate, type MatchupRow, type TeamOdds } from "./playoffs";

export interface PlayoffTeam extends TeamOdds {
  member: Member;
  /** playoff % after each completed week, oldest first. */
  history: { week: number; playoff: number }[];
}

export interface PlayoffData {
  throughWeek: number;
  lastRegularWeek: number;
  playoffTeams: number;
  teams: PlayoffTeam[];
  regularSeasonOver: boolean;
  sims: number;
}

const SIMS = 10000;

export async function playoffData(): Promise<PlayoffData> {
  const cfg = await getConfig();
  const liveWeek = await getLiveWeek();
  const lg = await sleeper.league(cfg.leagueId);
  const lastRegularWeek = (lg.settings.playoff_week_start || 15) - 1;
  const playoffTeams = lg.settings.playoff_teams || 6;
  // Weeks before Sleeper's current week are scored.
  const throughWeek = Math.min(lastRegularWeek, Math.max(0, liveWeek - 1));

  const cacheKey = `playoffs:${cfg.season}:${throughWeek}:v1`;
  const cached = await kv.get<PlayoffData>(cacheKey);
  if (cached) return cached;

  const mems = await members(cfg.leagueId);
  const weeks = Array.from({ length: lastRegularWeek }, (_, i) => i + 1);
  const rows = await Promise.all(weeks.map((w) => sleeper.matchups(cfg.leagueId, w).catch(() => [] as MatchupRow[])));
  const matchups: Record<number, MatchupRow[]> = Object.fromEntries(weeks.map((w, i) => [w, rows[i]]));
  const rosterIds = mems.map((m) => m.rosterId);

  const history = new Map<number, { week: number; playoff: number }[]>(rosterIds.map((r) => [r, []]));
  for (let k = 1; k <= throughWeek; k++) {
    const snap = simulate({ rosterIds, matchups, throughWeek: k, lastRegularWeek, playoffTeams, sims: 3000, seed: k });
    for (const t of snap) history.get(t.rosterId)!.push({ week: k, playoff: t.playoff });
  }

  const now = simulate({ rosterIds, matchups, throughWeek, lastRegularWeek, playoffTeams, sims: SIMS, seed: 99 });
  const byRoster = new Map(mems.map((m) => [m.rosterId, m]));
  const teams: PlayoffTeam[] = now
    .map((t) => ({ ...t, member: byRoster.get(t.rosterId)!, history: history.get(t.rosterId) ?? [] }))
    .sort((a, b) => b.playoff - a.playoff || b.wins - a.wins || b.pf - a.pf);

  const data: PlayoffData = { throughWeek, lastRegularWeek, playoffTeams, teams, regularSeasonOver: throughWeek >= lastRegularWeek, sims: SIMS };
  // Only cache once a week is truly in the books.
  if (throughWeek > 0) await kv.set(cacheKey, data);
  return data;
}
