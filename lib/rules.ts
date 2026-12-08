import type { Leg, Standing, WeekDoc } from "./types";
import type { BoardMarket, Game } from "./espn-parse";
import { marketKey } from "./espn-parse";
import { slipMembers } from "./stats";

export interface MemberLite {
  userId: string;
  rosterId: number;
  name: string;
  team: string;
}

/**
 * Rank a scoring week. Ties on points break toward the higher season
 * points-for, then alphabetically, so the order is stable.
 */
export function buildStandings(
  members: MemberLite[],
  points: Map<number, number>,
  seasonPf: Map<number, number> = new Map(),
): Standing[] {
  return members
    .map((m) => ({ m, pts: Math.round((points.get(m.rosterId) ?? 0) * 100) / 100 }))
    .sort((a, b) => b.pts - a.pts || (seasonPf.get(b.m.rosterId) ?? 0) - (seasonPf.get(a.m.rosterId) ?? 0) || a.m.team.localeCompare(b.m.team))
    .map(({ m, pts }, i) => ({ userId: m.userId, name: m.name, team: m.team, points: pts, rank: i + 1 }));
}

export function bookerFor(mode: WeekDoc["mode"], standings: Standing[], commishId: string): string | null {
  if (mode === "all") return commishId;
  return standings.length ? standings[standings.length - 1].userId : null;
}

export function gameFor(leg: Pick<Leg, "market" | "espnId">, games: Game[]): Game | undefined {
  const id = leg.market?.espnId ?? leg.espnId;
  return id ? games.find((g) => g.espnId === id) : undefined;
}

/** A leg is locked once its game kicks off. */
export function legLocked(leg: Pick<Leg, "market" | "kickoff">, now: number): boolean {
  const k = leg.market?.kickoff ?? leg.kickoff;
  return k ? new Date(k).getTime() <= now : false;
}

export type FileRequest =
  | { kind: "board"; market: BoardMarket }
  | { kind: "custom"; text: string; odds: number; game: Game };

/** Returns an error message, or null if this person may file this leg now. */
export function checkFile(doc: WeekDoc, userId: string, req: FileRequest, now: number, asCommish = false): string | null {
  if (!doc.standings.length) return "Standings for this week aren't in yet.";
  if (!doc.final) return "Last week's scores aren't final yet. Legs open once Monday night wraps.";
  if (doc.locked) return "The commish locked this slip.";
  if (doc.placed) return "This slip has already been placed.";
  if (!slipMembers(doc).some((s) => s.userId === userId)) return "That team didn't finish top 8 this week, so it doesn't get a leg.";

  const existing = doc.legs[userId];
  if (existing && legLocked(existing, now) && !asCommish) return "Your current leg's game already kicked off, so it's locked in.";

  const kickoff = req.kind === "board" ? req.market.kickoff : req.game.kickoff;
  if (new Date(kickoff).getTime() <= now) return "That game already kicked off.";

  if (req.kind === "board") {
    const key = marketKey(req.market);
    const dupe = Object.entries(doc.legs).find(([uid, l]) => uid !== userId && l.market && marketKey(l.market) === key && !l.extra);
    if (dupe) return "Someone already took that exact bet. Pick something else.";
    // Same game, opposite sides would guarantee a loss.
    const conflict = Object.entries(doc.legs).find(
      ([uid, l]) => uid !== userId && l.market && l.market.espnId === req.market.espnId && l.market.type === req.market.type && l.market.side !== req.market.side,
    );
    if (conflict && req.market.type !== "spread") return "That's the other side of a leg already on the slip.";
    if (conflict && req.market.type === "spread") return "That's the other side of a spread already on the slip.";
  } else {
    if (req.text.trim().length < 3) return "Describe the bet.";
    if (!Number.isFinite(req.odds) || Math.abs(req.odds) < 100) return "Odds go in as +250 or -115.";
  }
  return null;
}
