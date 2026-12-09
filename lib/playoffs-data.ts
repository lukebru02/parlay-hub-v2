import "server-only";
import { getConfig, getLiveWeek } from "./league";
import { members, sleeper, type Member } from "./sleeper";
import { scenarios, type ScenarioResult, type TeamScenario } from "./scenarios";
import { buildTable, seed, winPts, type MatchupRow } from "./standings";

export interface PlayoffView extends Omit<ScenarioResult, "teams"> {
  teams: (TeamScenario & { member: Member })[];
  throughWeek: number;
  lastRegularWeek: number;
  regularSeasonOver: boolean;
  /** The week being played right now, if it has live scores. */
  live: { week: number; points: Record<number, number>; seedsIfHold: number[] } | null;
  /** Teams whose seed would differ if ties were broken by points for (Sleeper's default). */
  sleeperDiffers: number[];
}

export async function playoffView(): Promise<PlayoffView> {
  const cfg = await getConfig();
  const liveWeek = await getLiveWeek();
  const [lg, mems] = await Promise.all([sleeper.league(cfg.leagueId), members(cfg.leagueId)]);
  const lastRegularWeek = (lg.settings.playoff_week_start || 15) - 1;
  const playoffTeams = lg.settings.playoff_teams || 6;
  const throughWeek = Math.min(lastRegularWeek, Math.max(0, liveWeek - 1));

  const weeks = Array.from({ length: lastRegularWeek }, (_, i) => i + 1);
  const rows = await Promise.all(weeks.map((w) => sleeper.matchups(cfg.leagueId, w).catch(() => [] as MatchupRow[])));
  const matchups: Record<number, MatchupRow[]> = Object.fromEntries(weeks.map((w, i) => [w, rows[i]]));
  const rosterIds = mems.map((m) => m.rosterId);

  const r = scenarios({ rosterIds, matchups, throughWeek, lastRegularWeek, playoffTeams, names: mems.map((m) => m.name) });

  // Live: if the current regular-season week has scores, who's in if they hold?
  let live: PlayoffView["live"] = null;
  const lw = throughWeek + 1;
  if (lw <= lastRegularWeek && (matchups[lw] ?? []).some((m) => (m.points ?? 0) > 0)) {
    const t = buildTable(rosterIds, matchups, lw);
    const s = seed(winPts(t), t.pf, t.hw, t.hg);
    const idx = new Map(rosterIds.map((id, i) => [id, i]));
    const points: Record<number, number> = {};
    for (const m of matchups[lw]) {
      const i = idx.get(m.roster_id);
      if (i != null) points[i] = m.points ?? 0;
    }
    live = { week: lw, points, seedsIfHold: s.order };
  }

  // Would Sleeper's points-for tiebreak seed anyone differently right now?
  const base = buildTable(rosterIds, matchups, throughWeek);
  const w = winPts(base);
  const pfOrder = rosterIds.map((_, i) => i).sort((a, b) => w[b] - w[a] || base.pf[b] - base.pf[a]);
  const ours = [...r.teams].sort((a, b) => a.seedNow - b.seedNow).map((t) => t.team);
  const sleeperDiffers = ours.filter((t, i) => i < playoffTeams + 1 && pfOrder[i] !== t);

  return {
    ...r,
    teams: r.teams.map((t) => ({ ...t, member: mems[t.team] })),
    throughWeek,
    lastRegularWeek,
    regularSeasonOver: throughWeek >= lastRegularWeek,
    live,
    sleeperDiffers,
  };
}
