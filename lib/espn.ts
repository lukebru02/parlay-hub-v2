import "server-only";
import { parseScoreboard, type Game } from "./espn-parse";

/** NFL regular-season scoreboard for a week, with DraftKings lines on upcoming games. */
export async function scoreboard(season: string, week: number, fresh = false): Promise<Game[]> {
  const url = `https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?seasontype=2&week=${week}&dates=${season}`;
  const r = await fetch(url, fresh ? { cache: "no-store" } : { next: { revalidate: 60 } });
  if (!r.ok) throw new Error(`ESPN scoreboard: HTTP ${r.status}`);
  return parseScoreboard(await r.json());
}

export async function weekIsFinal(season: string, week: number): Promise<boolean> {
  if (week < 1) return true;
  const games = await scoreboard(season, week);
  return games.length > 0 && games.every((g) => g.completed);
}

/** A game's box score. Final games don't change, so a few minutes of caching is plenty. */
export async function boxScore(eventId: string): Promise<unknown> {
  const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=${eventId}`, { next: { revalidate: 300 } });
  if (!r.ok) throw new Error(`ESPN box score ${eventId}: HTTP ${r.status}`);
  return r.json();
}
