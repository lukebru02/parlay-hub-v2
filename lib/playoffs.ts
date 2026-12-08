/**
 * Monte Carlo playoff odds. Pure: give it weekly matchups and it does the rest.
 *
 * Model: each team's weekly score ~ Normal(mu, sigma). mu is the team's
 * average so far, pulled toward the league average (a few weeks of data is
 * noisy); sigma is the league-wide spread of scores around team averages.
 * Seeding is by wins (ties = half), then season points-for, like Sleeper.
 */

export interface MatchupRow {
  roster_id: number;
  matchup_id: number | null;
  points: number;
}

export interface PlayoffInput {
  rosterIds: number[];
  /** matchups[week] for regular-season weeks 1..lastRegular. */
  matchups: Record<number, MatchupRow[]>;
  /** Last week whose scores are final. */
  throughWeek: number;
  lastRegularWeek: number;
  playoffTeams: number;
  sims?: number;
  seed?: number;
}

export interface TeamOdds {
  rosterId: number;
  wins: number;
  losses: number;
  ties: number;
  pf: number;
  mu: number;
  playoff: number;
  bye: number;
  last: number;
  projWins: number;
  /** seedDist[i] = chance of finishing seed i+1. */
  seedDist: number[];
  /** Upcoming week: chance of a top-8 score (earns a leg) / the lowest score (books the parlay). */
  nextTop8: number | null;
  nextLowest: number | null;
}

export function byesFor(playoffTeams: number): number {
  let p = 1;
  while (p < playoffTeams) p *= 2;
  return p - playoffTeams;
}

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pairs(rows: MatchupRow[]): [MatchupRow, MatchupRow][] {
  const by = new Map<number, MatchupRow[]>();
  for (const r of rows) {
    if (r.matchup_id == null) continue;
    const list = by.get(r.matchup_id) ?? [];
    list.push(r);
    by.set(r.matchup_id, list);
  }
  return [...by.values()].filter((p) => p.length === 2).map((p) => [p[0], p[1]]);
}

export function simulate(input: PlayoffInput): TeamOdds[] {
  const { rosterIds, matchups, throughWeek, lastRegularWeek, playoffTeams } = input;
  const sims = input.sims ?? 10000;
  const rand = mulberry32(input.seed ?? 7);
  const N = rosterIds.length;
  const idx = new Map(rosterIds.map((r, i) => [r, i]));

  const wins = new Float64Array(N);
  const losses = new Float64Array(N);
  const ties = new Float64Array(N);
  const pf = new Float64Array(N);
  const scores: number[][] = rosterIds.map(() => []);

  for (let w = 1; w <= Math.min(throughWeek, lastRegularWeek); w++) {
    for (const [a, b] of pairs(matchups[w] ?? [])) {
      const ia = idx.get(a.roster_id);
      const ib = idx.get(b.roster_id);
      if (ia == null || ib == null) continue;
      pf[ia] += a.points;
      pf[ib] += b.points;
      scores[ia].push(a.points);
      scores[ib].push(b.points);
      if (a.points > b.points) (wins[ia]++, losses[ib]++);
      else if (b.points > a.points) (wins[ib]++, losses[ia]++);
      else (ties[ia]++, ties[ib]++);
    }
  }

  const all = scores.flat();
  const leagueMean = all.length ? all.reduce((a, b) => a + b, 0) / all.length : 110;
  const K = 3; // weeks of "league average" mixed into each team's mean
  const mu = scores.map((s) => (s.reduce((a, b) => a + b, 0) + K * leagueMean) / (s.length + K));
  let ss = 0;
  let n = 0;
  scores.forEach((s, i) => {
    const m = s.length ? s.reduce((a, b) => a + b, 0) / s.length : leagueMean;
    for (const x of s) {
      ss += (x - m) ** 2;
      n++;
    }
  });
  const sigma = n > N ? Math.sqrt(ss / (n - N)) : 25;

  const remaining: [number, number][][] = [];
  for (let w = throughWeek + 1; w <= lastRegularWeek; w++) {
    remaining.push(
      pairs(matchups[w] ?? [])
        .map(([a, b]) => [idx.get(a.roster_id), idx.get(b.roster_id)] as [number | undefined, number | undefined])
        .filter((p): p is [number, number] => p[0] != null && p[1] != null),
    );
  }

  const byes = byesFor(playoffTeams);
  const cPlay = new Float64Array(N);
  const cBye = new Float64Array(N);
  const cLast = new Float64Array(N);
  const cWins = new Float64Array(N);
  const cSeed = rosterIds.map(() => new Float64Array(N));
  const cTop8 = new Float64Array(N);
  const cLow = new Float64Array(N);
  const hasNext = throughWeek + 1 <= 18; // the parlay runs every week, playoffs included

  const gauss = () => {
    let u = 0;
    while (u === 0) u = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  };

  const W = new Float64Array(N);
  const P = new Float64Array(N);
  const order = rosterIds.map((_, i) => i);
  const next = new Float64Array(N);

  for (let s = 0; s < sims; s++) {
    for (let i = 0; i < N; i++) {
      W[i] = wins[i] + ties[i] * 0.5;
      P[i] = pf[i];
    }
    if (hasNext) {
      for (let i = 0; i < N; i++) next[i] = mu[i] + sigma * gauss();
      const ranked = [...order].sort((a, b) => next[b] - next[a]);
      for (let r = 0; r < Math.min(8, N); r++) cTop8[ranked[r]]++;
      cLow[ranked[N - 1]]++;
    }
    remaining.forEach((week, wi) => {
      for (const [a, b] of week) {
        const sa = wi === 0 && hasNext ? next[a] : mu[a] + sigma * gauss();
        const sb = wi === 0 && hasNext ? next[b] : mu[b] + sigma * gauss();
        P[a] += sa;
        P[b] += sb;
        if (sa > sb) W[a]++;
        else W[b]++;
      }
    });
    order.sort((a, b) => W[b] - W[a] || P[b] - P[a]);
    order.forEach((t, rank) => {
      cSeed[t][rank]++;
      cWins[t] += W[t];
      if (rank < playoffTeams) cPlay[t]++;
      if (rank < byes) cBye[t]++;
    });
    cLast[order[N - 1]]++;
  }

  return rosterIds.map((rosterId, i) => ({
    rosterId,
    wins: wins[i],
    losses: losses[i],
    ties: ties[i],
    pf: Math.round(pf[i] * 100) / 100,
    mu: Math.round(mu[i] * 10) / 10,
    playoff: cPlay[i] / sims,
    bye: cBye[i] / sims,
    last: cLast[i] / sims,
    projWins: cWins[i] / sims,
    seedDist: Array.from(cSeed[i], (c) => c / sims),
    nextTop8: hasNext ? cTop8[i] / sims : null,
    nextLowest: hasNext ? cLow[i] / sims : null,
  }));
}
