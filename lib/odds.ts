/**
 * Read American odds typed or pasted by a person: "-115", "−115" (typographic
 * minus, as some sportsbooks show it), "+150", "150", " - 110 ". Null if invalid.
 */
export function parseAmerican(input: number | string | null | undefined): number | null {
  if (input == null) return null;
  if (typeof input === "number") return Number.isFinite(input) && Math.abs(input) >= 100 ? input : null;
  const t = input.trim().replace(/[\u2212\u2012\u2013\u2014\uFE63\uFF0D]/g, "-").replace(/\s+/g, "");
  if (!/^[+-]?\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && Math.abs(n) >= 100 ? n : null;
}

/** American odds -> decimal odds. Returns null for 0/invalid. */
export function toDecimal(american: number | string | null | undefined): number | null {
  const n = parseAmerican(american);
  if (n == null) return null;
  return n > 0 ? 1 + n / 100 : 1 + 100 / Math.abs(n);
}

/** Decimal odds -> American odds (rounded). */
export function toAmerican(dec: number | null | undefined): number | null {
  if (!dec || dec <= 1) return null;
  return dec >= 2 ? Math.round((dec - 1) * 100) : Math.round(-100 / (dec - 1));
}

export function fmtOdds(american: number | null | undefined): string {
  if (american == null || Number.isNaN(american)) return "—";
  const r = Math.round(american);
  return (r > 0 ? "+" : "") + r.toLocaleString("en-US");
}

export function fmtMoney(n: number, signed = false): string {
  const s = "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (!signed) return (n < 0 ? "−" : "") + s;
  return (n >= 0 ? "+" : "−") + s;
}

/** Combined decimal odds for a parlay. Pushes drop out (decimal 1). */
export function parlayDecimal(legs: { odds: number; grade?: string | null }[]): number | null {
  const decs = legs.filter((l) => l.grade !== "push").map((l) => toDecimal(l.odds)).filter((d): d is number => d != null);
  if (!decs.length) return null;
  return decs.reduce((a, b) => a * b, 1);
}

/** Implied probability (no-vig not removed) from American odds. */
export function impliedProb(american: number): number {
  const d = toDecimal(american);
  return d ? 1 / d : 0;
}
