import type { Grade, Market } from "./types";
import type { Game } from "./espn-parse";

/**
 * Grade a board leg from a final score. Returns null if the game is not
 * final or the leg can't be graded automatically.
 */
export function gradeMarket(m: Market, g: Game): Grade | null {
  if (!g.completed || g.state !== "post") return null;
  const hs = g.home.score;
  const as = g.away.score;
  if (hs == null || as == null) return null;

  if (m.type === "total") {
    if (m.line == null) return null;
    const total = hs + as;
    if (total === m.line) return "push";
    const over = total > m.line;
    return (m.side === "over") === over ? "win" : "loss";
  }

  const isHome = m.side === g.home.abbr;
  const isAway = m.side === g.away.abbr;
  if (!isHome && !isAway) return null;
  const margin = isHome ? hs - as : as - hs; // picked team's margin

  if (m.type === "ml") {
    if (margin === 0) return "push";
    return margin > 0 ? "win" : "loss";
  }
  if (m.type === "spread") {
    if (m.line == null) return null;
    const adj = margin + m.line;
    if (adj === 0) return "push";
    return adj > 0 ? "win" : "loss";
  }
  return null;
}

/** Live "is it covering right now" for in-progress games. */
export function liveStatus(m: Market, g: Game): Grade | null {
  if (g.state === "pre") return null;
  const fake: Game = { ...g, completed: true, state: "post" };
  return gradeMarket(m, fake);
}
