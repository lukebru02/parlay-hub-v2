import "server-only";
import { cache } from "react";
import { sleeper } from "./sleeper";
import type { Config } from "./types";

/** League config comes from env vars so nobody can repoint the hub by accident. */
export const getConfig = cache(async (): Promise<Config> => {
  const leagueId = process.env.SLEEPER_LEAGUE_ID || "1375691402993729536";
  let leagueName = process.env.LEAGUE_NAME || "";
  let season = process.env.SEASON || "";
  try {
    const lg = await sleeper.league(leagueId);
    leagueName ||= lg.name;
    season ||= lg.season;
  } catch {
    season ||= String(new Date().getFullYear());
  }
  return {
    leagueId,
    season,
    unit: Number(process.env.STAKE || 5), // dollars the booker puts on each parlay
    commishId: process.env.COMMISH_USER_ID || "976686645556633600",
    leagueName: leagueName || "League",
  };
});

/** The NFL week we're currently picking legs for. */
export const getLiveWeek = cache(async (): Promise<number> => {
  // Testing only (never set on Vercel): pretend a different week is current.
  if (process.env.FORCE_LIVE_WEEK) return Number(process.env.FORCE_LIVE_WEEK);
  try {
    const s = await sleeper.state();
    if (s.season_type === "post") return 18;
    if (s.season_type === "pre") return 1;
    return Math.min(18, Math.max(1, s.week));
  } catch {
    return 1;
  }
});
