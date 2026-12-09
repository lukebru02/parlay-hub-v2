/**
 * League standings and seeding, using the Arch White tiebreakers:
 *  1. Record (wins; ties count half).
 *  2. Teams tied on record (2 or more): record in games among just those teams.
 *     If that splits the group, re-apply to each smaller group that's still tied.
 *  3. If head-to-head can't separate them (a loop, a split, or they never met):
 *     total points for.
 * Pure functions, no network.
 */

export interface MatchupRow {
  roster_id: number;
  matchup_id: number | null;
  points: number;
}

export interface SeedNote {
  /** Teams (indexes) this team was tied with on record. */
  tiedWith: number[];
  /** What separated them. */
  by: "h2h" | "pf";
  /** This team's record against the rest of its tie group: [wins, losses, ties]. */
  h2h: [number, number, number];
}

export interface Seeding {
  /** Team indexes, best seed first. */
  order: number[];
  /**
   * The same order in blocks. A block of more than one team means only points
   * for separates them (used to tell when a future result depends on points).
   */
  blocks: number[][];
  notes: Map<number, SeedNote>;
}

/** w[i] = wins + 0.5*ties; pf[i] = points for; hw[i][j] = i's wins over j (ties 0.5); hg[i][j] = games i vs j. */
export function seed(w: ArrayLike<number>, pf: ArrayLike<number>, hw: ArrayLike<number>[], hg: ArrayLike<number>[]): Seeding {
  const n = w.length;
  const all = Array.from({ length: n }, (_, i) => i).sort((a, b) => w[b] - w[a] || a - b);
  const notes = new Map<number, SeedNote>();
  const blocks: number[][] = [];
  for (let i = 0; i < n; ) {
    let j = i + 1;
    while (j < n && w[all[j]] === w[all[i]]) j++;
    const group = all.slice(i, j);
    if (group.length === 1) blocks.push(group);
    else blocks.push(...breakTie(group, group, hw, hg, notes));
    i = j;
  }
  for (const b of blocks) if (b.length > 1) b.sort((a, c) => pf[c] - pf[a] || a - c);
  return { order: blocks.flat(), blocks, notes };
}

function h2hPct(t: number, group: number[], hw: ArrayLike<number>[], hg: ArrayLike<number>[]): number {
  let won = 0;
  let games = 0;
  for (const o of group) {
    if (o === t) continue;
    won += hw[t][o];
    games += hg[t][o];
  }
  return games ? won / games : 0.5;
}

function breakTie(group: number[], original: number[], hw: ArrayLike<number>[], hg: ArrayLike<number>[], notes: Map<number, SeedNote>): number[][] {
  if (group.length === 1) return [group];
  const pct = new Map(group.map((t) => [t, h2hPct(t, group, hw, hg)]));
  const levels = [...new Set(pct.values())].sort((a, b) => b - a);
  const note = (t: number, by: SeedNote["by"]) => {
    if (notes.has(t)) return;
    let W = 0, L = 0, T = 0;
    for (const o of original) {
      if (o === t) continue;
      const x = hw[t][o];
      const ties = Math.round((x % 1) * 2);
      W += Math.floor(x);
      T += ties;
      L += hg[t][o] - Math.floor(x) - ties;
    }
    notes.set(t, { tiedWith: original.filter((o) => o !== t), by, h2h: [W, L, T] });
  };
  if (levels.length === 1) {
    group.forEach((t) => note(t, "pf"));
    return [group]; // sorted by points for later
  }
  const out: number[][] = [];
  for (const lv of levels) {
    const sub = group.filter((t) => pct.get(t) === lv);
    if (sub.length === 1) note(sub[0], "h2h");
    out.push(...breakTie(sub, original, hw, hg, notes));
  }
  return out;
}

export function byesFor(playoffTeams: number): number {
  let p = 1;
  while (p < playoffTeams) p *= 2;
  return p - playoffTeams;
}

export function pairs(rows: MatchupRow[]): [MatchupRow, MatchupRow][] {
  const by = new Map<number, MatchupRow[]>();
  for (const r of rows) {
    if (r.matchup_id == null) continue;
    const list = by.get(r.matchup_id) ?? [];
    list.push(r);
    by.set(r.matchup_id, list);
  }
  return [...by.values()].filter((p) => p.length === 2).map((p) => [p[0], p[1]]);
}

export interface Table {
  n: number;
  wins: Float64Array;
  losses: Float64Array;
  ties: Float64Array;
  pf: Float64Array;
  hw: Float64Array[];
  hg: Float64Array[];
}

/** Build records, points for and head-to-head from completed weeks. */
export function buildTable(rosterIds: number[], matchups: Record<number, MatchupRow[]>, throughWeek: number): Table {
  const n = rosterIds.length;
  const idx = new Map(rosterIds.map((r, i) => [r, i]));
  const t: Table = {
    n,
    wins: new Float64Array(n),
    losses: new Float64Array(n),
    ties: new Float64Array(n),
    pf: new Float64Array(n),
    hw: rosterIds.map(() => new Float64Array(n)),
    hg: rosterIds.map(() => new Float64Array(n)),
  };
  for (let w = 1; w <= throughWeek; w++) {
    for (const [a, b] of pairs(matchups[w] ?? [])) {
      const ia = idx.get(a.roster_id);
      const ib = idx.get(b.roster_id);
      if (ia == null || ib == null) continue;
      t.pf[ia] += a.points;
      t.pf[ib] += b.points;
      t.hg[ia][ib]++;
      t.hg[ib][ia]++;
      if (a.points > b.points) (t.wins[ia]++, t.losses[ib]++, t.hw[ia][ib]++);
      else if (b.points > a.points) (t.wins[ib]++, t.losses[ia]++, t.hw[ib][ia]++);
      else (t.ties[ia]++, t.ties[ib]++, (t.hw[ia][ib] += 0.5), (t.hw[ib][ia] += 0.5));
    }
  }
  return t;
}

export function winPts(t: Table): Float64Array {
  return t.wins.map((x, i) => x + t.ties[i] * 0.5);
}
