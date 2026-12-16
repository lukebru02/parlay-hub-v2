import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { Game } from "./espn-parse";
import type { Interpretation } from "./resolve";

/**
 * Reads typed-in parlay legs ("ARSB TD", "Mason Rudolph 175+", "Pollard")
 * and says what bet each one is. It never decides who won: lib/resolve.ts
 * grades from the real scores and box scores.
 */

const LegSchema = z.object({
  id: z.string(),
  kind: z.enum(["player_td", "player_stat", "spread", "moneyline", "game_total", "team_total", "unknown"]),
  player: z.string().nullable(),
  team: z.string().nullable(),
  stat: z.enum(["pass_yds", "pass_td", "rush_yds", "rec_yds", "rush_rec_yds", "receptions", "rush_td", "rec_td"]).nullable(),
  min_tds: z.number().nullable(),
  direction: z.enum(["over", "under"]).nullable(),
  line: z.number().nullable(),
  game_id: z.string().nullable(),
  confidence: z.enum(["high", "medium", "low"]),
  reading: z.string(),
});
const ResultSchema = z.object({ legs: z.array(LegSchema) });

export interface LegToRead {
  id: string;
  text: string;
  odds: number;
  /** The game the person attached it to, if any. People sometimes pick the wrong one. */
  attachedGameId?: string;
}

const SYSTEM = `You read short, informal NFL bet descriptions that friends typed into a weekly parlay tracker, and say exactly which bet each one is. You do not decide whether bets won; that is computed later from official stats.

How people write bets:
- A bare player name ("Pollard", "monangai") almost always means that player to score an anytime touchdown. Use the odds as a sanity check.
- "ATTD", "TD", "anytime" mean an anytime touchdown (min_tds 1). "2+ TDs" means min_tds 2. "rushing td" means stat rush_td.
- "175+", "210+ yds", "45+" mean at least that many: direction over with line = number minus 0.5 (175+ -> over 174.5). Pick the stat from context: a QB's yards are passing yards unless rushing is stated; "rec"/"receiving" yards are receiving.
- "o47.5"/"u21.5" mean over/under. "team total" is team_total. A total with two teams named is game_total.
- "Lions -4.5" is a spread for that team with line -4.5; "+6" is line +6. "ML"/"moneyline" is moneyline.
- Expand nicknames and abbreviations to the player's full name (e.g. "CMC" is Christian McCaffrey, "ARSB" is Amon-Ra St. Brown). Fix misspellings.
- player: the player's full name as it appears in box scores. team: use the team abbreviations from the games list, for team bets and for the player's team when you know it.
- game_id: the id from the games list for the game the bet is actually about. The attached game can be wrong; trust the player's actual team.
- confidence: high when the meaning is clear, medium when it's the most likely reading, low when you are guessing. Use kind "unknown" when you can't tell at all.
- reading: a short plain-English version, e.g. "Tony Pollard anytime TD" or "Mason Rudolph over 174.5 passing yards".`;

function gamesList(games: Game[]): string {
  return games.map((g) => `${g.espnId}: ${g.away.abbr} (${g.away.full}) @ ${g.home.abbr} (${g.home.full})`).join("\n");
}

export function aiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export async function interpretLegs(legs: LegToRead[], games: Game[]): Promise<Map<string, Interpretation>> {
  const client = new Anthropic();
  const byId = new Map(games.map((g) => [g.espnId, g]));
  const lines = legs.map((l) => {
    const g = l.attachedGameId ? byId.get(l.attachedGameId) : undefined;
    return `- id ${l.id}: "${l.text}" at ${l.odds > 0 ? "+" : ""}${l.odds}${g ? ` (attached to ${g.away.abbr} @ ${g.home.abbr})` : ""}`;
  });

  const response = await client.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(ResultSchema) },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: `This week's games:\n${gamesList(games)}\n\nBets to read (one entry per id in your answer):\n${lines.join("\n")}`,
      },
    ],
  });

  if (response.stop_reason === "refusal") throw new Error("The model declined to read these legs.");
  if (response.stop_reason === "max_tokens") throw new Error("The model's answer was cut off.");
  const parsed = response.parsed_output;
  if (!parsed) throw new Error("The model's answer didn't match the expected format.");

  const out = new Map<string, Interpretation>();
  for (const l of parsed.legs) {
    const { id, ...rest } = l;
    if (legs.some((x) => x.id === id)) out.set(id, rest);
  }
  return out;
}
