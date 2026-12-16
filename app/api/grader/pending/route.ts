import { NextResponse } from "next/server";
import { graderAuthorized } from "@/lib/grader-auth";
import { getConfig, getLiveWeek } from "@/lib/league";
import { kv } from "@/lib/store";
import { weekKey } from "@/lib/weeks";
import { scoreboard } from "@/lib/espn";
import { pendingTyped, weekFinished } from "@/lib/aigrade";
import type { WeekDoc } from "@/lib/types";

/**
 * For the weekly grader: every typed-in leg that still needs a result, with
 * the week's games and final scores. Read-only. Commish PIN required.
 */
export async function GET(req: Request) {
  if (!graderAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const [cfg, live] = await Promise.all([getConfig(), getLiveWeek()]);
  const weeks = [];
  for (let n = 1; n <= live; n++) {
    const doc = await kv.get<WeekDoc>(weekKey(cfg.season, n));
    if (!doc) continue;
    const pending = pendingTyped(doc);
    if (!pending.length) continue;
    const games = await scoreboard(cfg.season, n, true);
    const names = new Map(doc.standings.map((s) => [s.userId, s.name]));
    weeks.push({
      week: n,
      finished: weekFinished(games),
      games: games.map((g) => ({
        espnId: g.espnId,
        game: `${g.away.abbr} @ ${g.home.abbr}`,
        final: g.completed ? `${g.away.abbr} ${g.away.score}, ${g.home.abbr} ${g.home.score}` : null,
      })),
      legs: pending.map(({ userId, leg }) => ({
        userId,
        username: names.get(userId) ?? userId,
        text: leg.leg,
        odds: leg.odds,
        attachedGame: games.find((g) => g.espnId === leg.espnId)?.short ?? null,
        previousNote: leg.ai?.problem ?? null,
      })),
    });
  }
  return NextResponse.json({ season: cfg.season, liveWeek: live, weeks });
}
