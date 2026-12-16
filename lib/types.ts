export type Grade = "win" | "loss" | "push";

/** A bettable line pulled from ESPN's DraftKings feed. */
export type MarketType = "ml" | "spread" | "total";

export interface Market {
  /** ESPN event id, used for grading against final scores. */
  espnId: string;
  /** "KC @ CIN" */
  game: string;
  kickoff: string; // ISO time
  type: MarketType;
  /** Team abbreviation for ml/spread, "over"/"under" for totals. */
  side: string;
  /** Spread or total number (null for moneyline). */
  line: number | null;
  /** DraftKings event id and outcome id, for bet slip links. */
  dkEvent?: string;
  dkOutcome?: string;
}

export interface Leg {
  /** Display text, e.g. "Chiefs -2.5". */
  leg: string;
  /** American odds when filed. */
  odds: number;
  book: string;
  /** Filed at (ms). */
  at: number;
  /** "dk" = a preset game line, "custom" = typed in, "v1" = imported from V1. */
  source: "dk" | "custom" | "v1";
  market?: Market;
  /** For custom legs: which game it rides on (locks at kickoff, helps grading). */
  espnId?: string;
  kickoff?: string;
  grade?: Grade | null;
  gradedBy?: "auto" | "ai" | "commish" | "v1";
  /** For typed-in legs: how the leg was read, and what the box score said. */
  ai?: {
    reading: string;
    confidence: "high" | "medium" | "low";
    interp?: import("./resolve").Interpretation;
    at: number;
    evidence?: string;
    /** Why it wasn't graded automatically (left for the commish). */
    problem?: string;
  };
  /** The team this device said it was when the leg was filed (no logins, so just a hint). */
  filedBy?: string | null;
  /** V1 quirk: a leg filed by someone outside the slip (week 3). Kept, not counted. */
  extra?: boolean;
}

export interface Standing {
  userId: string;
  name: string; // Sleeper username
  team: string; // fantasy team name
  points: number;
  rank: number;
}

export interface Placement {
  at: number;
  by: string; // userId
  odds: number | null; // actual American odds on the ticket
  stake: number;
  /** What the ticket actually paid out, logged after it cashes. */
  payout?: number | null;
  note?: string;
}

export interface WeekDoc {
  season: string;
  pickWeek: number;
  scoringWeek: number;
  mode: "top8" | "all";
  standings: Standing[];
  /** Whether the scoring week was final when standings were stored. */
  final: boolean;
  legs: Record<string, Leg>;
  /** userIds who were owed a leg but never filed (V1 week 12). */
  missed?: string[];
  bookerId: string | null;
  locked: boolean;
  placed: Placement | null;
  syncedAt: number;
  importedFromV1?: boolean;
}

export interface Config {
  leagueId: string;
  season: string;
  unit: number;
  commishId: string;
  leagueName: string;
}

export interface Session {
  /** The team this device said it is (no login, just a remembered choice). */
  me: string | null;
  isCommish: boolean;
}
