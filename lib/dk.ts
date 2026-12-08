import type { Leg } from "./types";

const BASE = "https://sportsbook.draftkings.com";

export function dkLegLink(leg: Leg): string | null {
  const m = leg.market;
  if (!m?.dkEvent || !m.dkOutcome) return null;
  return `${BASE}/event/${m.dkEvent}?outcomes=${m.dkOutcome}`;
}

/**
 * One link that loads every board leg into the DraftKings bet slip.
 * DraftKings reads a "+"-separated list of outcome ids.
 */
export function dkSlipLink(legs: Leg[]): string | null {
  const ms = legs.map((l) => l.market).filter((m): m is NonNullable<Leg["market"]> => !!m?.dkEvent && !!m.dkOutcome);
  if (!ms.length) return null;
  return `${BASE}/event/${ms[0].dkEvent}?outcomes=${ms.map((m) => m.dkOutcome).join("+")}`;
}
