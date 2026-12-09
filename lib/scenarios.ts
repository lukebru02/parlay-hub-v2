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
  /** Plain-English reasons for the status, using the names passed in. */
  why: string[];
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
  lo: Uint8Array[]; // best rank (0-based) the team can have in that outcome
  hi: Uint8Array[]; // worst rank (only differs from lo in a points-for tie)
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
  const loR = Array.from({ length: n }, () => new Uint8Array(M));
  const hiR = Array.from({ length: n }, () => new Uint8Array(M));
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
        loR[t][mask] = lo;
        hiR[t][mask] = hi;
        playoff[t][mask] = hi < playoffTeams ? S_IN : lo >= playoffTeams ? S_OUT : S_PF;
        bye[t][mask] = byes === 0 ? S_OUT : hi < byes ? S_IN : lo >= byes ? S_OUT : S_PF;
      }
      pos += blk.length;
    }
  }
  return { playoff, bye, lo: loR, hi: hiR };
}

/** Records, head-to-head and seeding for one specific set of results. */
function outcome(base: Table, games: Game[], mask: number) {
  const n = base.n;
  const W = new Float64Array(winPts(base));
  const hw = base.hw.map((r) => new Float64Array(r));
  const hg = base.hg.map((r) => new Float64Array(r));
  games.forEach((g, i) => {
    const win = mask & (1 << i) ? g.a : g.b;
    const lose = win === g.a ? g.b : g.a;
    W[win]++;
    hw[win][lose]++;
    hg[g.a][g.b]++;
    hg[g.b][g.a]++;
  });
  const s = seed(W, base.pf, hw, hg);
  const rank = new Array<number>(n);
  s.order.forEach((t, r) => (rank[t] = r));
  return { W, hw, hg, rank, s };
}

const ORD = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th", "11th", "12th", "13th", "14th", "15th", "16th"];
const ordinal = (k: number) => ORD[k - 1] ?? `${k}th`;

function listNames(names: string[], ids: number[]): string {
  const xs = ids.map((i) => names[i]);
  if (xs.length <= 1) return xs.join("");
  if (xs.length === 2) return `${xs[0]} and ${xs[1]}`;
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

/** Plain-English reasons for one team's status. */
function explain(
  t: number,
  base: Table,
  games: Game[],
  st: Statuses,
  names: string[],
  playoffTeams: number,
  byes: number,
  info: { playoff: Status | "alive"; bye: Status | "alive"; own: number[]; winBit: number[] },
): string[] {
  const N = names[t];
  const n = base.n;
  const M = 1 << games.length;
  const w0 = winPts(base);
  const left = (x: number) => games.filter((g) => g.a === x || g.b === x).length;
  const total = (x: number) => base.wins[x] + base.losses[x] + base.ties[x] + left(x);
  const rec = (w: number) => `${w}-${total(t) - w}`;
  const ownMask = info.own.reduce((m, g) => m | (1 << g), 0);
  const winAll = info.own.reduce((m, g, k) => m | (info.winBit[k] << g), 0);
  const loseAll = ownMask & ~winAll;
  const masksWhere = (pattern: number) => [...Array(M).keys()].filter((m) => (m & ownMask) === pattern);
  const others = [...Array(n).keys()].filter((x) => x !== t);
  const wins = (k: number) => (k === 1 ? "1 win" : `${k} wins`);

  /**
   * Why `t` can't reach the cut (or isn't guaranteed to) at record w:
   * who's already ahead outright, and how `t` did against everyone who could tie it.
   */
  const shortOf = (w: number, cut: number, prize: string, lead: string, guaranteedOut: boolean): string => {
    const ahead = others.filter((x) => w0[x] > w); // more wins than w, whatever happens
    if (ahead.length >= cut) {
      return `${lead}${N} tops out at ${rec(w)}, and ${ahead.length} teams already have more than ${wins(w)}.`;
    }
    const spots = cut - ahead.length;
    const rivals = others.filter((x) => !ahead.includes(x) && w0[x] <= w && w <= w0[x] + left(x));
    const won = rivals.reduce((a, x) => a + base.hw[t][x], 0);
    const played = rivals.reduce((a, x) => a + base.hg[t][x], 0);
    const lostTo = rivals.filter((x) => base.hw[x][t] > base.hw[t][x]);
    let s = `${lead}${N} ${guaranteedOut ? "tops out" : "would be"} at ${rec(w)}. `;
    s += ahead.length
      ? `${listNames(names, ahead)} already ${ahead.length === 1 ? "has" : "have"} more than ${wins(w)}, so that leaves ${spots === 1 ? "1 spot" : `at most ${spots} spots`} `
      : `There ${spots === 1 ? "is 1 spot" : `are ${spots} spots`} `;
    s += `for ${prize === "a bye" ? "byes" : "teams"} at ${rec(w)}, and ties go to record against each other. `;
    if (played) {
      s += `${N} is ${won}-${played - won} against the teams that could finish ${rec(w)} with them`;
      s += lostTo.length ? ` (lost to ${listNames(names, lostTo)})` : "";
      s += guaranteedOut ? ", so they can't win that tiebreak." : ", so the wrong mix of results could leave them out.";
    } else {
      s += guaranteedOut ? `${N} can't win that tiebreak.` : `The wrong mix of results could leave them out.`;
    }
    return s;
  };

  /** Why `t` is safe even in its worst outcome among `masks`. */
  const safeWorst = (masks: number[], lead: string, prize: string): string => {
    const m = masks.reduce((worst, x) => (st.hi[t][x] > st.hi[t][worst] ? x : worst), masks[0]);
    const o = outcome(base, games, m);
    let s = `${lead}${N} finishes no worse than ${ordinal(st.hi[t][m] + 1)} at ${rec(o.W[t])}, which is enough for ${prize}.`;
    const below = others.filter((x) => o.W[x] === o.W[t] && o.rank[x] > o.rank[t]);
    if (below.length && o.s.notes.get(t)?.by === "h2h") {
      const won = below.reduce((a, x) => a + o.hw[t][x], 0);
      const played = below.reduce((a, x) => a + o.hg[t][x], 0);
      if (played) s += ` They could be tied with ${listNames(names, below)}, but they'd win that tiebreak (${won}-${played - won} against them).`;
    }
    return s;
  };

  const out: string[] = [];
  const all = [...Array(M).keys()];
  const k = info.own.length;
  const maxW = w0[t] + k;
  const winLead = k === 0 ? "" : k === 1 ? "Even with a win, " : "Even winning out, ";
  const loseLead = k === 0 ? "" : k === 1 ? "Even with a loss, " : "Even losing out, ";

  if (info.bye === "in") out.push(safeWorst(all, loseLead, `a top-${byes} seed and a bye`));
  else if (info.playoff === "in") {
    out.push(safeWorst(all, loseLead, "a playoff spot"));
    if (info.bye === "out" && byes) out.push(shortOf(maxW, byes, "a bye", `For a bye: ${winLead.toLowerCase()}`, true));
  } else if (info.playoff === "out") {
    out.push(shortOf(maxW, playoffTeams, "a playoff spot", winLead, true));
  } else if (k === 1) {
    const winMasks = masksWhere(winAll);
    const loseMasks = masksWhere(loseAll);
    if (winMasks.every((m) => st.playoff[t][m] === S_IN)) out.push(safeWorst(winMasks, "With a win, ", "a playoff spot"));
    else if (winMasks.some((m) => st.playoff[t][m] === S_IN)) {
      const s = shortOf(maxW, playoffTeams, "a playoff spot", "With a win, ", false);
      out.push(s.replace(`With a win, ${N} would be at ${rec(maxW)}. `, `A win gets ${N} to ${rec(maxW)}, but that isn't a lock. `));
    } else {
      const s = shortOf(maxW, playoffTeams, "a playoff spot", "With a win, ", true);
      out.push(
        s.replace(`With a win, ${N} tops out at ${rec(maxW)}. `, `A win gets ${N} to ${rec(maxW)}, which is only enough in one narrow case. `)
          .replace(", so they can't win that tiebreak.", ", so head-to-head never goes their way.")
          + ` The only path is a tie that head-to-head can't break (a loop), which goes to points for. ${N} has ${base.pf[t].toFixed(1)}.`,
      );
    }
    if (loseMasks.every((m) => st.playoff[t][m] === S_OUT)) {
      const s = shortOf(w0[t], playoffTeams, "a playoff spot", "With a loss, ", true);
      out.push(s.replace(`With a loss, ${N} tops out at ${rec(w0[t])}`, `A loss leaves ${N} at ${rec(w0[t])}`));
    }
  }
  return out;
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
  /** Display names by team index, for the plain-English reasons. */
  names?: string[];
}): ScenarioResult {
  const { rosterIds, matchups, throughWeek, lastRegularWeek, playoffTeams } = opts;
  const names = opts.names ?? rosterIds.map((r) => `Team ${r}`);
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
        playoff, bye: "alive", ownGame: null, ifWin: null, ifLoss: null, controlsDestiny: null, rootFor: [], why: [],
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
    else if (ifWin && !(ifWin.playoff.inTerms ?? []).length) (headline = "Long shot"), (tone = "neutral");
    else if (controlsDestiny) (headline = "Controls its own destiny"), (tone = "hot");
    else (headline = "Needs help"), (tone = "neutral");

    const winBit = own.map((g) => (games[g].a === i ? 1 : 0));
    const why = explain(i, base, games, st, names, playoffTeams, byes, { playoff, bye, own, winBit });
    return { team: i, seedNow: seedNow[i], note: now.notes.get(i) ?? null, record: record(i), pf: base.pf[i], playoff, bye, ownGame: own.length === 1 ? own[0] : null, ifWin, ifLoss, controlsDestiny, rootFor, headline, tone, why };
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
