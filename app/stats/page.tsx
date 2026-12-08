import Link from "next/link";
import { getConfig } from "@/lib/league";
import { ensureBootstrapped } from "@/lib/import";
import { allWeeks } from "@/lib/weeks";
import { ledger, STRAIGHT, teamStats, type TeamRow } from "@/lib/stats";
import { fmtMoney, fmtOdds, toAmerican } from "@/lib/odds";

export const dynamic = "force-dynamic";

function Award({ title, who, sub, tone }: { title: string; who: string; sub: string; tone?: "pos" | "neg" }) {
  return (
    <div className="card">
      <div className="t-label">{title}</div>
      <div className={`who2 ${tone ?? ""}`}>{who}</div>
      <div className="t-note">{sub}</div>
    </div>
  );
}

export default async function StatsPage() {
  await ensureBootstrapped();
  const cfg = await getConfig();
  const weeks = await allWeeks(cfg.season);
  const rows = teamStats(weeks, cfg.unit);
  const L = ledger(weeks, cfg.unit);
  if (!rows.some((r) => r.w + r.l + r.p > 0)) {
    return <div className="notice">Nothing graded yet. File some legs and the records show up here.</div>;
  }

  const graded = rows.filter((r) => r.w + r.l > 0);
  const by = (f: (r: TeamRow) => number, list = graded) => [...list].sort((a, b) => f(b) - f(a));
  const sharpest = by((r) => r.ret)[0];
  const degen = by((r) => r.avgDec ?? 0)[0];
  const chalk = by((r) => -(r.avgDec ?? 99))[0];
  const killer = by((r) => r.solo, rows)[0];
  const hot = by((r) => r.streak)[0];
  const longest = by((r) => r.longestStreak)[0];
  const taxed = by((r) => r.bookedSpent, rows)[0];
  const allW = rows.reduce((a, r) => a + r.w, 0);
  const allL = rows.reduce((a, r) => a + r.l, 0);
  const valueRows = rows.filter((r) => r.staked > 0).sort((a, b) => b.ret - a.ret);
  const maxAbs = Math.max(...valueRows.map((r) => Math.abs(r.ret)), 1);
  const booked = rows.filter((r) => r.booked > 0).sort((a, b) => b.bookedSpent - a.bookedSpent || b.booked - a.booked);

  return (
    <>
      <div className="eyebrow">Season {cfg.season}</div>
      <h1 className="h1">STATS</h1>

      <section className="ticket mt">
        <div className="kpis">
          <div className="kpi">
            <div className="t-label">Slips cashed</div>
            <div className="v">
              {L.cashed}/{L.settled}
            </div>
          </div>
          <div className="kpi">
            <div className="t-label">League P&amp;L</div>
            <div className={`v ${L.pnl >= 0 ? "pos" : "neg"}`}>{fmtMoney(L.pnl, true)}</div>
          </div>
          <div className="kpi">
            <div className="t-label">Leg hit rate</div>
            <div className="v">{allW + allL ? Math.round((100 * allW) / (allW + allL)) : 0}%</div>
          </div>
          <div className="kpi">
            <div className="t-label">Legs graded</div>
            <div className="v">{L.legsGraded}</div>
          </div>
        </div>
      </section>

      <div className="cards">
        {sharpest && sharpest.ret > 0 && <Award title="Sharpest" who={sharpest.name} sub={`${fmtMoney(sharpest.ret, true)} on $${STRAIGHT} straights`} tone="pos" />}
        {degen && <Award title="Biggest degenerate" who={degen.name} sub={`avg ${fmtOdds(toAmerican(degen.avgDec))}`} />}
        {chalk && <Award title="Chalk merchant" who={chalk.name} sub={`avg ${fmtOdds(toAmerican(chalk.avgDec))}`} />}
        {killer && killer.solo > 0 && <Award title="Slip killer" who={killer.name} sub={`only loss on the slip ${killer.solo}×`} tone="neg" />}
        {hot && hot.streak > 1 && <Award title="Hot hand" who={hot.name} sub={`${hot.streak} straight wins`} tone="pos" />}
        {longest && longest.longestStreak > 2 && <Award title="Longest heater" who={longest.name} sub={`${longest.longestStreak} in a row`} />}
        {taxed && taxed.bookedSpent > 0 && <Award title="Booker tax" who={taxed.name} sub={`booked ${taxed.booked}× · ${fmtMoney(taxed.bookedSpent)} in`} tone="neg" />}
        {L.nearMisses.length > 0 && <Award title="Near misses" who={`${L.nearMisses.length} slip${L.nearMisses.length > 1 ? "s" : ""}`} sub={`died on one leg: wk ${L.nearMisses.map((s) => s.week).join(", ")}`} />}
      </div>

      <section className="ticket">
        <div className="t-head">
          <div className="t-label">Pick record by team</div>
        </div>
        <div className="scroll-x">
          <table className="tbl">
            <thead>
              <tr>
                <th>Team</th>
                <th>W-L-P</th>
                <th>Hit</th>
                <th>Avg odds</th>
                <th>Best hit</th>
                <th title="Weeks in the top 8">In</th>
                <th title="Weeks booking the bet">Booked</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="name">{r.name}</td>
                  <td>
                    {r.w}-{r.l}
                    {r.p ? `-${r.p}` : ""}
                  </td>
                  <td>{r.pct == null ? "—" : `${Math.round(r.pct * 100)}%`}</td>
                  <td>{r.avgDec ? fmtOdds(toAmerican(r.avgDec)) : "—"}</td>
                  <td title={r.best?.leg}>{r.best ? fmtOdds(r.best.odds) : "—"}</td>
                  <td>{r.qual}</td>
                  <td>{r.booked}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="ticket">
        <div className="t-head">
          <div>
            <div className="t-label">Value added · ${STRAIGHT} straight bets</div>
            <p className="t-note" style={{ margin: "6px 0 0" }}>
              What each team&rsquo;s legs would have made as ${STRAIGHT} single bets. Rewards live underdogs, punishes heavy favorites.
            </p>
          </div>
        </div>
        {valueRows.map((r) => {
          const w = Math.max(2, (Math.abs(r.ret) / maxAbs) * 50);
          const pos = r.ret >= 0;
          return (
            <div key={r.id} className="meter-row" title={`${r.name}: ${fmtMoney(r.ret, true)} on $${r.staked} risked`}>
              <div>
                <div style={{ fontWeight: 600 }}>{r.name}</div>
                <div className="t-note">
                  ${r.staked} risked · {r.roi == null ? "—" : `${r.roi >= 0 ? "+" : "−"}${Math.abs(r.roi * 100).toFixed(0)}% ROI`}
                </div>
              </div>
              <div className="meter-wrap">
                <div style={{ position: "relative", height: 10, background: "var(--paper-2)", borderRadius: 999 }}>
                  <i style={{ position: "absolute", top: 0, bottom: 0, left: "50%", width: 2, marginLeft: -1, background: "var(--paper-edge)" }} />
                  <i
                    style={{
                      position: "absolute",
                      top: 0,
                      bottom: 0,
                      borderRadius: 999,
                      background: pos ? "var(--blue)" : "var(--loss)",
                      left: pos ? "50%" : `${50 - w}%`,
                      width: `${w}%`,
                    }}
                  />
                </div>
              </div>
              <div className="meter-val">{fmtMoney(r.ret, true)}</div>
            </div>
          );
        })}
      </section>

      {booked.length > 0 && (
        <section className="ticket">
          <div className="t-head">
            <div className="t-label">Booker ledger</div>
          </div>
          <table className="tbl">
            <thead>
              <tr>
                <th>Team</th>
                <th>Times booked</th>
                <th>Paid in</th>
                <th>Paid out</th>
              </tr>
            </thead>
            <tbody>
              {booked.map((r) => (
                <tr key={r.id}>
                  <td className="name">{r.name}</td>
                  <td>{r.booked}</td>
                  <td>{fmtMoney(r.bookedSpent)}</td>
                  <td className={r.bookedWon > 0 ? "pos" : ""}>{fmtMoney(r.bookedWon)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="t-note" style={{ padding: "0 18px 14px" }}>
            Paid in assumes ${cfg.unit} a slip unless the booker logged a different stake.
          </p>
        </section>
      )}

      <section className="ticket">
        <div className="t-sec">
          <div className="t-label">Slip history</div>
          <div className="chips mt">
            {L.slips.map((s) => (
              <Link key={s.week} href={`/week/${s.week}`} className={`chip ${s.status}`} title={s.dec ? `Week ${s.week} · ${fmtOdds(toAmerican(s.dec))}` : `Week ${s.week}`}>
                W{s.week} {s.status === "cashed" ? "✓" : s.status === "busted" ? "✕" : "…"}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
