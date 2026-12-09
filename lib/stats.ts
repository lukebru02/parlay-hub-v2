import type { Grade, Leg, Standing, WeekDoc } from "./types";
import { parlayDecimal, toDecimal } from "./odds";

/** The people who owe a leg on this slip. */
export function slipMembers(w: WeekDoc): Standing[] {
  return w.mode === "all" ? w.standings : w.standings.slice(0, 8);
}

/** Legs that count toward the slip (excludes V1's stray extra legs), in slip order. */
export function slipLegs(w: WeekDoc): { member: Standing; leg: Leg | null }[] {
  return slipMembers(w).map((m) => ({ member: m, leg: w.legs[m.userId] && !w.legs[m.userId].extra ? w.legs[m.userId] : null }));
}

export type SlipStatus = "open" | "pending" | "busted" | "cashed" | "empty";

export function slipStatus(w: WeekDoc): SlipStatus {
  const legs = slipLegs(w).map((x) => x.leg).filter((l): l is Leg => !!l);
  if (!legs.length) return "empty";
  if (legs.some((l) => l.grade === "loss")) return "busted";
  if (legs.every((l) => l.grade)) return legs.every((l) => l.grade === "push") ? "pending" : "cashed";
  return legs.some((l) => l.grade) ? "pending" : "open";
}

export interface SlipSummary {
  week: number;
  status: SlipStatus;
  legs: number;
  losses: number;
  dec: number | null;
  /** Actual ticket odds if the booker logged them. */
  placedDec: number | null;
  bookerId: string | null;
  stake: number;
  /** Net for the booker: positive if it cashed. */
  net: number | null;
}

export function summarizeSlip(w: WeekDoc, unit: number): SlipSummary {
  const legs = slipLegs(w).map((x) => x.leg).filter((l): l is Leg => !!l);
  const status = slipStatus(w);
  const dec = parlayDecimal(legs);
  const placedDec = w.placed?.odds != null ? toDecimal(w.placed.odds) : null;
  const stake = w.placed?.stake ?? unit;
  const useDec = placedDec ?? dec;
  let net: number | null = null;
  if (status === "busted") net = -stake;
  else if (status === "cashed") {
    const pushed = legs.some((l) => l.grade === "push");
    if (w.placed?.payout != null) net = w.placed.payout - stake;
    else if (placedDec && !pushed) net = stake * placedDec - stake;
    else if (dec) net = stake * dec - stake;
  }
  return {
    week: w.pickWeek,
    status,
    legs: legs.length,
    losses: legs.filter((l) => l.grade === "loss").length,
    dec,
    placedDec,
    bookerId: w.bookerId,
    stake,
    net,
  };
}

export interface TeamRow {
  id: string;
  name: string;
  w: number;
  l: number;
  p: number;
  pct: number | null;
  avgDec: number | null;
  qual: number;
  booked: number;
  solo: number;
  best: (Leg & { week: number }) | null;
  worst: (Leg & { week: number }) | null;
  streak: number;
  longestStreak: number;
  ret: number;
  staked: number;
  avgVal: number | null;
  roi: number | null;
  missed: number;
  bookedSpent: number;
  bookedWon: number;
  /** Weeks this person had to place the parlay, oldest first. */
  bookedWeeks: number[];
  /** Weeks they logged as actually placed in V2. */
  placedWeeks: number[];
  /** Most weeks in a row booking it. */
  bookStreak: number;
  favorites: number; // legs at minus odds
  dogs: number; // legs at plus odds
}

/** Straight-bet stake used by the "value added" view (matches V1). */
export const STRAIGHT = 5;

/**
 * Season stats per team. Reproduces V1's numbers (records, hit %, $5
 * straight value, qualified/booked counts, solo busts, streaks) and adds a few.
 */
export function teamStats(weeks: WeekDoc[], unit: number): TeamRow[] {
  const sorted = [...weeks].sort((a, b) => a.pickWeek - b.pickWeek);
  const rows = new Map<string, TeamRow>();
  const names = new Map<string, string>();
  for (const w of sorted) for (const s of w.standings) names.set(s.userId, s.name);

  const row = (id: string): TeamRow => {
    let r = rows.get(id);
    if (!r) {
      r = {
        id, name: names.get(id) ?? id, w: 0, l: 0, p: 0, pct: null, avgDec: null, qual: 0, booked: 0, solo: 0,
        best: null, worst: null, streak: 0, longestStreak: 0, ret: 0, staked: 0, avgVal: null, roi: null,
        missed: 0, bookedSpent: 0, bookedWon: 0, bookedWeeks: [], placedWeeks: [], bookStreak: 0, favorites: 0, dogs: 0,
      };
      rows.set(id, r);
    }
    return r;
  };
  const decSums = new Map<string, { sum: number; n: number }>();
  const run = new Map<string, number>();

  for (const w of sorted) {
    const members = slipLegs(w);
    if (!w.standings.length) continue;
    for (const { member } of members) row(member.userId).qual++;
    if (w.bookerId) {
      const b = row(w.bookerId);
      b.booked++;
      b.bookedWeeks.push(w.pickWeek);
      if (w.placed) b.placedWeeks.push(w.pickWeek);
      const s = summarizeSlip(w, unit);
      if (s.status === "busted" || s.status === "cashed") {
        b.bookedSpent += s.stake;
        if (s.net != null && s.net > 0) b.bookedWon += s.net + s.stake;
      }
    }
    for (const uid of w.missed ?? []) row(uid).missed++;

    const losers = members.filter((x) => x.leg?.grade === "loss");
    if (losers.length === 1) row(losers[0].member.userId).solo++;

    for (const { member, leg } of members) {
      if (!leg) continue;
      const r = row(member.userId);
      if (leg.odds > 0) r.dogs++;
      else r.favorites++;
      const dec = toDecimal(leg.odds) ?? 1;
      const ds = decSums.get(r.id) ?? { sum: 0, n: 0 };
      ds.sum += dec;
      ds.n++;
      decSums.set(r.id, ds);
      const g: Grade | null | undefined = leg.grade;
      if (!g) continue;
      // A push returns the stake, so it isn't money risked (matches V1).
      if (g !== "push") r.staked += STRAIGHT;
      if (g === "win") {
        r.w++;
        r.ret += STRAIGHT * (dec - 1);
        if (!r.best || dec > (toDecimal(r.best.odds) ?? 0)) r.best = { ...leg, week: w.pickWeek };
        const cur = (run.get(r.id) ?? 0) + 1;
        run.set(r.id, cur);
        r.longestStreak = Math.max(r.longestStreak, cur);
      } else if (g === "loss") {
        r.l++;
        r.ret -= STRAIGHT;
        if (!r.worst || dec < (toDecimal(r.worst.odds) ?? 99)) r.worst = { ...leg, week: w.pickWeek };
        run.set(r.id, 0);
      } else {
        r.p++;
      }
    }
  }

  for (const r of rows.values()) {
    let cur = 0;
    r.bookedWeeks.forEach((wk, i) => {
      cur = i > 0 && wk === r.bookedWeeks[i - 1] + 1 ? cur + 1 : 1;
      r.bookStreak = Math.max(r.bookStreak, cur);
    });
    r.streak = run.get(r.id) ?? 0;
    const ds = decSums.get(r.id);
    r.avgDec = ds && ds.n ? ds.sum / ds.n : null;
    r.pct = r.w + r.l ? r.w / (r.w + r.l) : null;
    const n = r.w + r.l;
    r.avgVal = n ? r.ret / n : null;
    r.roi = r.staked ? r.ret / r.staked : null;
  }
  return [...rows.values()].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || b.w - a.w || b.ret - a.ret);
}

export interface Ledger {
  slips: SlipSummary[];
  cashed: number;
  settled: number;
  pnl: number;
  nearMisses: SlipSummary[];
  biggestTicket: SlipSummary | null;
  legsGraded: number;
}

export function ledger(weeks: WeekDoc[], unit: number): Ledger {
  const slips = [...weeks]
    .sort((a, b) => a.pickWeek - b.pickWeek)
    .map((w) => summarizeSlip(w, unit))
    .filter((s) => s.status !== "empty");
  const settled = slips.filter((s) => s.status === "busted" || s.status === "cashed");
  const legsGraded = weeks.reduce((n, w) => n + slipLegs(w).filter((x) => x.leg?.grade).length, 0);
  return {
    slips,
    cashed: settled.filter((s) => s.status === "cashed").length,
    settled: settled.length,
    pnl: settled.reduce((a, s) => a + (s.net ?? 0), 0),
    nearMisses: slips.filter((s) => s.status === "busted" && s.losses === 1),
    biggestTicket: slips.reduce<SlipSummary | null>((best, s) => (!best || (s.dec ?? 0) > (best.dec ?? 0) ? s : best), null),
    legsGraded,
  };
}
