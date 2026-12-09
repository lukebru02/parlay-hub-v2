/**
 * "What needs to happen": exact playoff scenarios by enumerating every
 * win/loss combination of the remaining regular-season games.
 *
 * A finish that only points for can settle (a tie that head-to-head can't
 * break) is reported as "pf" rather than guessed.
 */
import { buildTable, byesFor, pairs, seed, winPts, type MatchupRow, type SeedNote, type Table } from "./standings";

export type Status = "in" | "out" | "pf";

export interface Game {
  week: number;
  a: number; // team index
  b: number;
}

/** "games[game] won by winner" */
export interface Literal {
  game: number;
  winner: number;
}

export interface Branch {
  /** Uniform outcome, or "mixed" when it depends on other games. */
  status: Status | "mixed";
  /** Ways to get in (OR of ANDs). */
  inTerms?: Literal[][];
  /** Ways it comes down to points for (OR of ANDs). */
  pfTerms?: Literal[][];
  /** Too many games matter to list neatly. */
  complex?: boolean;
}

export interface TeamScenario {
  team: number;
  seedNow: number;
  note: SeedNote | null;
  record: [number, number, number];
  pf: number;
  playoff: Status | "alive";
  bye: Status | "alive";
  /** Only when the team has exactly one game left. */
  ownGame: number | null;
  ifWin: { playoff: Branch; bye: Branch } | null;
  ifLoss: { playoff: Branch; bye: Branch } | null;
  /** With more than one game left: does winning out guarantee a spot? */
  controlsDestiny: boolean | null;
  /** Other games whose result only ever helps this team. */
  rootFor: Literal[];
  headline: string;
  tone: "good" | "bad" | "neutral" | "hot";
}

export interface GameStakes {
  game: number;
  tags: string[];
}

export interface ScenarioResult {
  games: Game[];
  exact: boolean;
  playoffTeams: number;
  byes: number;
  teams: TeamScenario[];
  stakes: GameStakes[];
}

const MAX_EXACT_GAMES = 14; // 2^14 = 16,384 combinations

interface Statuses {
  playoff: Uint8Array[]; // [team][mask] 0 out, 1 in, 2 pf
  bye: Uint8Array[];
}

const S_OUT = 0;
const S_IN = 1;
const S_PF = 2;
const toStatus = (x: number): Status => (x === S_IN ? "in" : x === S_OUT ? "out" : "pf");

function enumerate(base: Table, games: Game[], playoffTeams: number, byes: number): Statuses {
  const n = base.n;
  const G = games.length;
  const M = 1 << G;
  const playoff = Array.from({ length: n }, () => new Uint8Array(M));
  const bye = Array.from({ length: n }, () => new Uint8Array(M));
  const w0 = winPts(base);
  const W = new Float64Array(n);
  const hw = Array.from({ length: n }, () => new Float64Array(n));
  const hg = Array.from({ length: n }, () => new Float64Array(n));

  for (let mask = 0; mask < M; mask++) {
    W.set(w0);
    for (let i = 0; i < n; i++) {
      hw[i].set(base.hw[i]);
      hg[i].set(base.hg[i]);
    }
    for (let g = 0; g < G; g++) {
      const { a, b } = games[g];
      const win = mask & (1 << g) ? a : b;
      const lose = win === a ? b : a;
      W[win]++;
      hw[win][lose]++;
      hg[a][b]++;
      hg[b][a]++;
    }
    const { blocks } = seed(W, base.pf, hw, hg);
    let pos = 0;
    for (const blk of blocks) {
      const lo = pos;
      const hi = pos + blk.length - 1;
      for (const t of blk) {
        playoff[t][mask] = hi < playoffTeams ? S_IN : lo >= playoffTeams ? S_OUT : S_PF;
        bye[t][mask] = byes === 0 ? S_OUT : hi < byes ? S_IN : lo >= byes ? S_OUT : S_PF;
      }
      pos += blk.length;
    }
  }
  return { playoff, bye };
}

/** Quine–McCluskey on a few variables: minimal-ish OR of ANDs covering `ones`. */
function minimize(k: number, ones: number[]): { value: number; care: number }[] {
  if (!ones.length) return [];
  const full = (1 << k) - 1;
  if (ones.length === 1 << k) return [{ value: 0, care: 0 }];
  let cur = new Map<string, { value: number; care: number }>(ones.map((m) => [`${m}:${full}`, { value: m, care: full }]));
  const primes: { value: number; care: number }[] = [];
  while (cur.size) {
    const next = new Map<string, { value: number; care: number }>();
    const used = new Set<string>();
    const list = [...cur.entries()];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const [ki, a] = list[i];
        const [kj, b] = list[j];
        if (a.care !== b.care) continue;
        const diff = (a.value ^ b.value) & a.care;
        if (diff && !(diff & (diff - 1))) {
          const care = a.care & ~diff;
          const value = a.value & care;
          next.set(`${value}:${care}`, { value, care });
          used.add(ki);
          used.add(kj);
        }
      }
    }
    for (const [key, imp] of list) if (!used.has(key)) primes.push(imp);
    cur = next;
  }
  // Greedy cover.
  const left = new Set(ones);
  const chosen: { value: number; care: number }[] = [];
  const covers = (p: { value: number; care: number }, m: number) => (m & p.care) === p.value;
  while (left.size) {
    let best = primes[0];
    let bestN = -1;
    for (const p of primes) {
      let c = 0;
      for (const m of left) if (covers(p, m)) c++;
      if (c > bestN || (c === bestN && popcount(p.care) < popcount(best.care))) {
        best = p;
        bestN = c;
      }
    }
    chosen.push(best);
    for (const m of [...left]) if (covers(best, m)) left.delete(m);
  }
  return chosen;
}

function popcount(x: number): number {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
}

/** Describe one team's outcome when its own game result is fixed. */
function branch(st: Uint8Array, games: Game[], fixedGame: number, fixedBit: number): Branch {
  const G = games.length;
  const others = [...Array(G).keys()].filter((g) => g !== fixedGame);
  const masks: number[] = [];
  for (let m = 0; m < 1 << G; m++) if (((m >> fixedGame) & 1) === fixedBit) masks.push(m);
  const vals = new Set(masks.map((m) => st[m]));
  if (vals.size === 1) return { status: toStatus([...vals][0]) };

  const relevant = others.filter((g) => masks.some((m) => st[m] !== st[m ^ (1 << g)]));
  if (relevant.length > 6) return { status: "mixed", complex: true };
  const k = relevant.length;
  const inOnes: number[] = [];
  const pfOnes: number[] = [];
  for (let r = 0; r < 1 << k; r++) {
    let m = fixedBit << fixedGame;
    relevant.forEach((g, i) => {
      if (r & (1 << i)) m |= 1 << g;
    });
    if (st[m] === S_IN) inOnes.push(r);
    else if (st[m] === S_PF) pfOnes.push(r);
  }
  const toTerms = (imps: { value: number; care: number }[]): Literal[][] =>
    imps.map((p) =>
      relevant
        .map((g, i) => (p.care & (1 << i) ? { game: g, winner: p.value & (1 << i) ? games[g].a : games[g].b } : null))
        .filter((x): x is Literal => x != null),
    );
  return { status: "mixed", inTerms: toTerms(minimize(k, inOnes)), pfTerms: toTerms(minimize(k, pfOnes)) };
}

function overall(st: Uint8Array): Status | "alive" {
  const set = new Set(st);
  return set.size === 1 ? toStatus([...set][0]) : "alive";
}

export function scenarios(opts: {
  rosterIds: number[];
  matchups: Record<number, MatchupRow[]>;
  throughWeek: number;
  lastRegularWeek: number;
  playoffTeams: number;
}): ScenarioResult {
  const { rosterIds, matchups, throughWeek, lastRegularWeek, playoffTeams } = opts;
  const n = rosterIds.length;
  const idx = new Map(rosterIds.map((r, i) => [r, i]));
  const base = buildTable(rosterIds, matchups, throughWeek);
  const byes = byesFor(playoffTeams);
  const now = seed(winPts(base), base.pf, base.hw, base.hg);
  const seedNow = new Array<number>(n);
  now.order.forEach((t, r) => (seedNow[t] = r + 1));

  const games: Game[] = [];
  for (let w = throughWeek + 1; w <= lastRegularWeek; w++) {
    for (const [a, b] of pairs(matchups[w] ?? [])) {
      const ia = idx.get(a.roster_id);
      const ib = idx.get(b.roster_id);
      if (ia != null && ib != null) games.push({ week: w, a: ia, b: ib });
    }
  }

  const exact = games.length <= MAX_EXACT_GAMES;
  const record = (i: number): [number, number, number] => [base.wins[i], base.losses[i], base.ties[i]];

  if (!exact) {
    // Too many games left to list scenarios: clinch/elimination by bounds.
    const w = winPts(base);
    const left = new Array(n).fill(0);
    for (const g of games) (left[g.a]++, left[g.b]++);
    const teams: TeamScenario[] = rosterIds.map((_, i) => {
      const max = w[i] + left[i];
      const rivalsAbove = rosterIds.filter((_, o) => o !== i && w[o] > max).length;
      const canCatch = rosterIds.filter((_, o) => o !== i && w[o] + left[o] >= w[i]).length;
      const playoff: TeamScenario["playoff"] = rivalsAbove >= playoffTeams ? "out" : canCatch < playoffTeams ? "in" : "alive";
      return {
        team: i, seedNow: seedNow[i], note: now.notes.get(i) ?? null, record: record(i), pf: base.pf[i],
        playoff, bye: "alive", ownGame: null, ifWin: null, ifLoss: null, controlsDestiny: null, rootFor: [],
        headline: playoff === "in" ? "Clinched a playoff spot" : playoff === "out" ? "Eliminated" : `${left[i]} games left`,
        tone: playoff === "in" ? "good" : playoff === "out" ? "bad" : "neutral",
      };
    });
    return { games, exact, playoffTeams, byes, teams, stakes: [] };
  }

  const st = enumerate(base, games, playoffTeams, byes);
  const G = games.length;
  const rank = (x: number) => (x === S_IN ? 2 : x === S_PF ? 1 : 0);

  const teams: TeamScenario[] = rosterIds.map((_, i) => {
    const playoff = overall(st.playoff[i]);
    const bye = overall(st.bye[i]);
    const own = games.map((g, gi) => (g.a === i || g.b === i ? gi : -1)).filter((g) => g >= 0);
    let ifWin: TeamScenario["ifWin"] = null;
    let ifLoss: TeamScenario["ifLoss"] = null;
    let controlsDestiny: boolean | null = null;
    if (own.length === 1) {
      const g = own[0];
      const winBit = games[g].a === i ? 1 : 0;
      ifWin = { playoff: branch(st.playoff[i], games, g, winBit), bye: branch(st.bye[i], games, g, winBit) };
      ifLoss = { playoff: branch(st.playoff[i], games, g, 1 - winBit), bye: branch(st.bye[i], games, g, 1 - winBit) };
    } else if (own.length > 1) {
      let wonOut = 0;
      for (const g of own) if (games[g].a === i) wonOut |= 1 << g;
      const ownMask = own.reduce((m, g) => m | (1 << g), 0);
      let all = true;
      for (let m = 0; m < 1 << G; m++) if ((m & ownMask) === wonOut && st.playoff[i][m] !== S_IN) all = false;
      controlsDestiny = all;
    }

    // Root for: other games where one side never hurts and sometimes helps.
    const rootFor: Literal[] = [];
    const chasing = playoff === "alive" ? st.playoff[i] : bye === "alive" ? st.bye[i] : null;
    if (chasing) {
      for (let g = 0; g < G; g++) {
        if (own.includes(g)) continue;
        let aBetter = false, bBetter = false;
        for (let m = 0; m < 1 << G; m++) {
          if (m & (1 << g)) continue;
          const ra = rank(chasing[m | (1 << g)]);
          const rb = rank(chasing[m]);
          if (ra > rb) aBetter = true;
          if (rb > ra) bBetter = true;
        }
        if (aBetter && !bBetter) rootFor.push({ game: g, winner: games[g].a });
        if (bBetter && !aBetter) rootFor.push({ game: g, winner: games[g].b });
      }
    }

    let headline = "";
    let tone: TeamScenario["tone"] = "neutral";
    if (bye === "in") (headline = "Clinched a bye"), (tone = "good");
    else if (playoff === "in") (headline = bye === "out" || byes === 0 ? "Clinched a playoff spot" : "Clinched, playing for a bye"), (tone = "good");
    else if (playoff === "out") (headline = "Eliminated"), (tone = "bad");
    else if (ifWin?.playoff.status === "in") (headline = ifLoss?.playoff.status === "out" ? "Win and in, lose and out" : "Win and in"), (tone = "hot");
    else if (ifWin?.playoff.status === "out") (headline = "Out even with a win"), (tone = "bad");
    else if (controlsDestiny) (headline = "Controls its own destiny"), (tone = "hot");
    else (headline = "Needs help"), (tone = "neutral");

    return { team: i, seedNow: seedNow[i], note: now.notes.get(i) ?? null, record: record(i), pf: base.pf[i], playoff, bye, ownGame: own.length === 1 ? own[0] : null, ifWin, ifLoss, controlsDestiny, rootFor, headline, tone };
  });

  // What's on the line in each game.
  const stakes: GameStakes[] = games.map((g, gi) => {
    const tags: string[] = [];
    for (const t of [g.a, g.b]) {
      const ts = teams[t];
      if (!ts.ifWin || !ts.ifLoss) continue;
      const w = ts.ifWin.playoff.status;
      const l = ts.ifLoss.playoff.status;
      if (w === "in" && l !== "in") tags.push(`win-and-in:${t}`);
      else if (l === "out" && w !== "out") tags.push(`must-win:${t}`);
      else if (w !== l) tags.push(`matters:${t}`);
      const bw = ts.ifWin.bye.status;
      const bl = ts.ifLoss.bye.status;
      if (bw !== bl) tags.push(`bye:${t}`);
    }
    return { game: gi, tags };
  });

  return { games, exact, playoffTeams, byes, teams, stakes };
}
