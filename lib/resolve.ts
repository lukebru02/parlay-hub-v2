import type { Grade } from "./types";
import type { Game } from "./espn-parse";
import type { PlayerLine } from "./props";

/**
 * Grade a typed-in leg once we know what it means. Pure: no network, no model.
 * The interpretation (from Claude) only says WHAT the bet is; the result always
 * comes from the real final score or box score here.
 */

export type LegKind = "player_td" | "player_stat" | "spread" | "moneyline" | "game_total" | "team_total" | "unknown";
export type LegStat = "pass_yds" | "pass_td" | "rush_yds" | "rec_yds" | "rush_rec_yds" | "receptions" | "rush_td" | "rec_td";

export interface Interpretation {
  kind: LegKind;
  player: string | null;
  team: string | null; // NFL abbreviation, as in the games list
  stat: LegStat | null;
  min_tds: number | null;
  direction: "over" | "under" | null;
  line: number | null;
  game_id: string | null;
  confidence: "high" | "medium" | "low";
  reading: string;
}

export interface Resolution {
  grade: Grade | null;
  /** The fact that decided it, e.g. "Tony Pollard: 1 rush TD, 1 rec TD". */
  evidence: string;
  /** Why it couldn't be graded, when grade is null. */
  problem?: string;
}

/** Box scores by ESPN game id. */
export type Boxes = Map<string, Map<string, PlayerLine>>;

const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, "").replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim();

/** Find a player by name, preferring the game the bet was tied to, then anywhere that week. */
export function findPlayer(name: string, boxes: Boxes, preferGame?: string | null): { gameId: string; p: PlayerLine } | null {
  const want = norm(name);
  if (!want) return null;
  const parts = want.split(" ");
  const last = parts[parts.length - 1];
  const first = parts.length > 1 ? parts[0] : null;
  const order = [...boxes.keys()].sort((a, b) => (a === preferGame ? -1 : b === preferGame ? 1 : 0));
  const tiers: ((n: string) => boolean)[] = [
    (n) => n === want,
    (n) => first != null && n.split(" ").slice(-1)[0] === last && n.startsWith(first[0]),
    (n) => n.split(" ").slice(-1)[0] === last,
  ];
  for (const test of tiers) {
    const hits: { gameId: string; p: PlayerLine }[] = [];
    for (const gid of order) for (const p of boxes.get(gid)!.values()) if (test(norm(p.name))) hits.push({ gameId: gid, p });
    const unique = new Map(hits.map((h) => [`${h.gameId}:${h.p.name}`, h]));
    if (unique.size === 1) return [...unique.values()][0];
    if (unique.size > 1) {
      const inPreferred = [...unique.values()].filter((h) => h.gameId === preferGame);
      if (inPreferred.length === 1) return inPreferred[0];
      return null; // ambiguous (two players share the name)
    }
  }
  return null;
}

function statLine(p: PlayerLine): string {
  const bits: string[] = [];
  if (p.passYds || p.passTd) bits.push(`${p.passYds} pass yds, ${p.passTd} pass TD`);
  if (p.rushYds || p.rushTd) bits.push(`${p.rushYds} rush yds${p.rushTd ? `, ${p.rushTd} rush TD` : ""}`);
  if (p.rec || p.recYds || p.recTd) bits.push(`${p.rec} catch${p.rec === 1 ? "" : "es"}, ${p.recYds} rec yds${p.recTd ? `, ${p.recTd} rec TD` : ""}`);
  const returnTd = p.anyTd - p.rushTd - p.recTd;
  if (returnTd > 0) bits.push(`${returnTd} return TD`);
  return bits.join(" · ") || "no stats";
}

function overUnder(value: number, dir: "over" | "under", line: number): Grade {
  if (value === line) return "push";
  return (value > line) === (dir === "over") ? "win" : "loss";
}

function gameForTeam(team: string, games: Game[], preferGame?: string | null): Game | undefined {
  const t = team.toUpperCase();
  const pref = games.find((g) => g.espnId === preferGame && (g.home.abbr === t || g.away.abbr === t));
  return pref ?? games.find((g) => g.home.abbr === t || g.away.abbr === t);
}

export function resolveLeg(it: Interpretation, games: Game[], boxes: Boxes): Resolution {
  const fail = (problem: string): Resolution => ({ grade: null, evidence: "", problem });
  if (it.kind === "unknown") return fail("Couldn't tell what this bet is.");

  if (it.kind === "player_td" || it.kind === "player_stat") {
    if (!it.player) return fail("No player named.");
    const hit = findPlayer(it.player, boxes, it.game_id);
    if (!hit) return fail(`Couldn't find ${it.player} in any box score this week (didn't play, or the name is ambiguous).`);
    const p = hit.p;
    const evidence = `${p.name} (${p.team}): ${statLine(p)}`;
    if (it.kind === "player_td") {
      const need = Math.max(1, Math.round(it.min_tds ?? 1));
      const tds = it.stat === "rush_td" ? p.rushTd : it.stat === "rec_td" ? p.recTd : p.anyTd;
      return { grade: tds >= need ? "win" : "loss", evidence };
    }
    if (!it.stat || it.line == null || !it.direction) return fail("Missing the stat, line or over/under.");
    const value: Record<LegStat, number> = {
      pass_yds: p.passYds,
      pass_td: p.passTd,
      rush_yds: p.rushYds,
      rec_yds: p.recYds,
      rush_rec_yds: p.rushYds + p.recYds,
      receptions: p.rec,
      rush_td: p.rushTd,
      rec_td: p.recTd,
    };
    return { grade: overUnder(value[it.stat], it.direction, it.line), evidence };
  }

  const g = it.team ? gameForTeam(it.team, games, it.game_id) : games.find((x) => x.espnId === it.game_id);
  if (!g) return fail(`Couldn't find the ${it.team ?? ""} game this week.`.replace("  ", " "));
  if (!g.completed || g.home.score == null || g.away.score == null) return fail("That game isn't final.");
  const final = `${g.away.abbr} ${g.away.score}, ${g.home.abbr} ${g.home.score} (final)`;
  const hs = g.home.score;
  const as = g.away.score;

  if (it.kind === "game_total") {
    if (it.line == null || !it.direction) return fail("Missing the total or over/under.");
    return { grade: overUnder(hs + as, it.direction, it.line), evidence: `${final}: ${hs + as} total points` };
  }
  if (!it.team) return fail("No team named.");
  const isHome = g.home.abbr === it.team.toUpperCase();
  const mine = isHome ? hs : as;
  const theirs = isHome ? as : hs;
  if (it.kind === "team_total") {
    if (it.line == null || !it.direction) return fail("Missing the team total or over/under.");
    return { grade: overUnder(mine, it.direction, it.line), evidence: `${final}: ${it.team.toUpperCase()} scored ${mine}` };
  }
  if (it.kind === "moneyline") {
    return { grade: mine === theirs ? "push" : mine > theirs ? "win" : "loss", evidence: final };
  }
  // spread
  if (it.line == null) return fail("Missing the spread.");
  const adj = mine - theirs + it.line;
  return { grade: adj === 0 ? "push" : adj > 0 ? "win" : "loss", evidence: `${final}: ${it.team.toUpperCase()} ${mine - theirs > 0 ? "won" : mine === theirs ? "tied" : "lost"} by ${Math.abs(mine - theirs)}` };
}
