import type { Market, MarketType } from "./types";

/** Pure parsing of ESPN's NFL scoreboard JSON. No network here so it can be unit-tested. */

export interface Team {
  id: string;
  abbr: string;
  name: string; // "Chiefs"
  full: string; // "Kansas City Chiefs"
  score: number | null;
  logo?: string;
}

export interface BoardMarket extends Market {
  label: string;
  odds: number;
}

export interface Game {
  espnId: string;
  short: string; // "KC @ CIN"
  kickoff: string;
  state: "pre" | "in" | "post";
  completed: boolean;
  detail: string; // "Final", "Q3 4:12", "Sun 1:00 PM"
  home: Team;
  away: Team;
  markets: BoardMarket[];
}

export function parseOdds(s: unknown): number | null {
  if (s == null) return null;
  const t = String(s).trim().toUpperCase();
  if (t === "EVEN" || t === "EV") return 100;
  const n = Number(t.replace("+", ""));
  if (!Number.isFinite(n) || Math.abs(n) < 100) return null;
  return n;
}

/** Pull DraftKings event + outcome ids out of ESPN's gateway link. */
export function parseDkLink(href: string | undefined): { dkEvent?: string; dkOutcome?: string } {
  if (!href) return {};
  try {
    const u = new URL(href);
    const pre = u.searchParams.get("preurl");
    const target = new URL(pre ? decodeURIComponent(pre) : href);
    const ev = target.pathname.match(/\/event\/(\d+)/)?.[1];
    const outcome = target.searchParams.get("outcomes") || undefined;
    return { dkEvent: ev, dkOutcome: outcome };
  } catch {
    return {};
  }
}

function team(c: any): Team {
  return {
    id: String(c.team?.id ?? ""),
    abbr: c.team?.abbreviation ?? "?",
    name: c.team?.shortDisplayName || c.team?.name || c.team?.abbreviation || "?",
    full: c.team?.displayName ?? "",
    score: c.score != null && c.score !== "" ? Number(c.score) : null,
    logo: c.team?.logo,
  };
}

export function parseScoreboard(json: any): Game[] {
  const events: any[] = json?.events ?? [];
  return events.map((e) => {
    const c = e.competitions?.[0] ?? {};
    const comps: any[] = c.competitors ?? [];
    const home = team(comps.find((x) => x.homeAway === "home") ?? {});
    const away = team(comps.find((x) => x.homeAway === "away") ?? {});
    const st = c.status?.type ?? e.status?.type ?? {};
    const game: Game = {
      espnId: String(e.id),
      short: `${away.abbr} @ ${home.abbr}`,
      kickoff: c.date ?? e.date,
      state: st.state === "in" ? "in" : st.state === "post" ? "post" : "pre",
      completed: Boolean(st.completed),
      detail: st.shortDetail || st.detail || "",
      home,
      away,
      markets: [],
    };
    // DraftKings only: if DK has no line for a game, show none rather than another book's price.
    const o = (c.odds ?? []).find((x: any) => /draftkings/i.test(x?.provider?.name ?? ""));
    if (o) game.markets = parseMarkets(o, game);
    return game;
  });
}

function mk(
  game: Game,
  type: MarketType,
  side: string,
  line: number | null,
  oddsRaw: unknown,
  href: string | undefined,
  label: string,
): BoardMarket | null {
  const odds = parseOdds(oddsRaw);
  if (odds == null) return null;
  return {
    espnId: game.espnId,
    game: game.short,
    kickoff: game.kickoff,
    type,
    side,
    line,
    odds,
    label,
    ...parseDkLink(href),
  };
}

function num(s: unknown): number | null {
  if (s == null) return null;
  const n = Number(String(s).replace(/^[ou]/i, ""));
  return Number.isFinite(n) ? n : null;
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : n === 0 ? "PK" : String(n);
}

function parseMarkets(o: any, g: Game): BoardMarket[] {
  const out: (BoardMarket | null)[] = [];
  const ml = o.moneyline;
  if (ml) {
    out.push(mk(g, "ml", g.away.abbr, null, ml.away?.close?.odds, ml.away?.close?.link?.href, `${g.away.name} ML`));
    out.push(mk(g, "ml", g.home.abbr, null, ml.home?.close?.odds, ml.home?.close?.link?.href, `${g.home.name} ML`));
  }
  const ps = o.pointSpread;
  if (ps) {
    const al = num(ps.away?.close?.line);
    const hl = num(ps.home?.close?.line);
    if (al != null) out.push(mk(g, "spread", g.away.abbr, al, ps.away?.close?.odds, ps.away?.close?.link?.href, `${g.away.name} ${signed(al)}`));
    if (hl != null) out.push(mk(g, "spread", g.home.abbr, hl, ps.home?.close?.odds, ps.home?.close?.link?.href, `${g.home.name} ${signed(hl)}`));
  }
  const t = o.total;
  if (t) {
    const ol = num(t.over?.close?.line);
    const ul = num(t.under?.close?.line);
    const pair = `${g.away.name}/${g.home.name}`;
    if (ol != null) out.push(mk(g, "total", "over", ol, t.over?.close?.odds, t.over?.close?.link?.href, `${pair} over ${ol}`));
    if (ul != null) out.push(mk(g, "total", "under", ul, t.under?.close?.odds, t.under?.close?.link?.href, `${pair} under ${ul}`));
  }
  return out.filter((m): m is BoardMarket => m != null);
}

/** Stable key for "the same bet" (used to block duplicates). */
export function marketKey(m: Pick<Market, "espnId" | "type" | "side">): string {
  return `${m.espnId}:${m.type}:${m.side}`;
}
