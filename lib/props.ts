/** Box score parsing for grading player bets. Pure functions. */

export interface PlayerLine {
  name: string;
  team: string; // abbreviation
  rushYds: number;
  rushTd: number;
  recYds: number;
  recTd: number;
  rec: number;
  passYds: number;
  passTd: number;
  /** Touchdowns that count for "anytime TD": rushing, receiving and return TDs (not thrown). */
  anyTd: number;
}

const num = (v: unknown) => {
  const n = Number(String(v ?? "").split("/")[0]);
  return Number.isFinite(n) ? n : 0;
};

/** Box score -> stats by ESPN athlete id. */
export function parseBoxScore(summary: any): Map<string, PlayerLine> {
  const out = new Map<string, PlayerLine>();
  const get = (id: string, name: string, team: string) => {
    let p = out.get(id);
    if (!p) {
      p = { name, team, rushYds: 0, rushTd: 0, recYds: 0, recTd: 0, rec: 0, passYds: 0, passTd: 0, anyTd: 0 };
      out.set(id, p);
    }
    return p;
  };
  for (const team of summary?.boxscore?.players ?? []) {
    const abbr = String(team.team?.abbreviation ?? "");
    for (const cat of team.statistics ?? []) {
      const labels: string[] = cat.labels ?? [];
      const col = (a: any, l: string) => num(a.stats?.[labels.indexOf(l)]);
      for (const a of cat.athletes ?? []) {
        const id = String(a.athlete?.id ?? "");
        if (!id) continue;
        const p = get(id, String(a.athlete?.displayName ?? ""), abbr);
        if (cat.name === "passing") {
          p.passYds += col(a, "YDS");
          p.passTd += col(a, "TD");
        } else if (cat.name === "rushing") {
          p.rushYds += col(a, "YDS");
          p.rushTd += col(a, "TD");
          p.anyTd += col(a, "TD");
        } else if (cat.name === "receiving") {
          p.rec += col(a, "REC");
          p.recYds += col(a, "YDS");
          p.recTd += col(a, "TD");
          p.anyTd += col(a, "TD");
        } else if (cat.name === "kickReturns" || cat.name === "puntReturns") {
          p.anyTd += col(a, "TD");
        }
      }
    }
  }
  return out;
}
