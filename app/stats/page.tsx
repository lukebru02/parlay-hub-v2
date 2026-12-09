import Link from "next/link";
import { getConfig, getLiveWeek } from "@/lib/league";
import { ensureBootstrapped } from "@/lib/import";
import { allWeeks } from "@/lib/weeks";
import { members } from "@/lib/sleeper";
import { ledger, STRAIGHT, teamStats, type TeamRow } from "@/lib/stats";
import { fmtMoney, fmtOdds, toAmerican } from "@/lib/odds";
import Avatar from "@/components/Avatar";

export const dynamic = "force-dynamic";

function Award({ icon, title, who, sub }: { icon: string; title: string; who: string; sub: string }) {
  return (
    <div className="award">
      <span className="ic" aria-hidden="true">{icon}</span>
      <div style={{ minWidth: 0 }}>
        <div className="t">{title}</div>
        <div className="w">{who}</div>
        <div className="s">{sub}</div>
      </div>
    </div>
  );
}

export default async function StatsPage() {
  await ensureBootstrapped();
  const [cfg, liveWeek] = await Promise.all([getConfig(), getLiveWeek()]);
  const weeks = await allWeeks(cfg.season);
  const rows = teamStats(weeks, cfg.unit);
  const L = ledger(weeks, cfg.unit);
  const avatars = new Map<string, string | null>();
  try {
    for (const m of await members(cfg.leagueId)) avatars.set(m.userId, m.avatar);
  } catch {}
  if (!rows.some((r) => r.w + r.l + r.p > 0)) return <div className="banner plain">Nothing graded yet. Records show up once legs are graded.</div>;

  const graded = rows.filter((r) => r.w + r.l > 0);
  const top = (f: (r: TeamRow) => number, list = graded) => [...list].sort((a, b) => f(b) - f(a))[0];
  const sharpest = top((r) => r.ret);
  const degen = top((r) => r.avgDec ?? 0);
  const chalk = top((r) => -(r.avgDec ?? 99));
  const killer = top((r) => r.solo, rows);
  const hot = top((r) => r.streak);
  const longest = top((r) => r.longestStreak);
  const taxed = top((r) => r.bookedSpent, rows);
  const allW = rows.reduce((a, r) => a + r.w, 0);
  const allL = rows.reduce((a, r) => a + r.l, 0);
  const valueRows = rows.filter((r) => r.staked > 0).sort((a, b) => b.ret - a.ret);
  const maxAbs = Math.max(...valueRows.map((r) => Math.abs(r.ret)), 1);
  const board = [...rows].filter((r) => r.booked > 0).sort((a, b) => b.booked - a.booked || b.bookedSpent - a.bookedSpent || b.bookStreak - a.bookStreak);
  const never = rows.filter((r) => r.booked === 0).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  const maxBooked = Math.max(1, ...board.map((r) => r.booked));

  return (
    <>
      <div className="ph"><div><h1>Stats</h1><p>{cfg.season} season</p></div></div>

      <section className="card">
        <div className="kpis">
          <div className="kpi"><div className="l">Slips cashed</div><div className="v">{L.cashed} of {L.settled}</div></div>
          <div className="kpi"><div className="l">League P&amp;L</div><div className={`v ${L.pnl >= 0 ? "pos" : "neg"}`}>{fmtMoney(L.pnl, true).replace(".00", "")}</div></div>
          <div className="kpi"><div className="l">Legs hit</div><div className="v">{allW + allL ? Math.round((100 * allW) / (allW + allL)) : 0}%</div></div>
          <div className="kpi"><div className="l">Near misses</div><div className="v">{L.nearMisses.length}</div></div>
        </div>
      </section>

      <section className="card">
        <div className="card-h"><h2>Who&rsquo;s had to place it</h2><span>lowest score books it</span></div>
        <ol className="list">
          {board.map((r) => {
            const rank = board.findIndex((x) => x.booked === r.booked) + 1;
            return (
              <li className="li" key={r.id} style={{ alignItems: "center" }}>
                <span className="faint num small" style={{ width: 16, textAlign: "right" }}>{rank}</span>
                <Avatar src={avatars.get(r.id)} name={r.name} size="sm" />
                <div className="li-main">
                  <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
                    <span style={{ fontWeight: 600 }}>{r.name}{rank === 1 ? " 🤡" : ""}</span>
                    <span className="num" style={{ fontWeight: 700 }}>{r.booked}×</span>
                  </div>
                  <div className="bar" style={{ marginTop: 6 }} aria-hidden="true">
                    <i style={{ left: 0, width: `${(r.booked / maxBooked) * 100}%`, background: "var(--accent)" }} />
                  </div>
                  <div className="li-meta" style={{ marginTop: 6 }}>
                    <span className="chips" style={{ gap: 4 }}>
                      {r.bookedWeeks.map((wk) => (
                        <Link key={wk} href={`/week/${wk}`} className={`chip${wk === liveWeek ? " live-chip" : ""}`} style={{ padding: "2px 7px", fontSize: 12 }} title={wk === liveWeek ? "Booking this week" : r.placedWeeks.includes(wk) ? "Placed" : undefined}>
                          W{wk}{wk === liveWeek ? " · now" : ""}
                        </Link>
                      ))}
                    </span>
                    <span className="num">{fmtMoney(r.bookedSpent)} in</span>
                    {r.bookedWon > 0 && <span className="pos num">{fmtMoney(r.bookedWon)} won</span>}
                    {r.bookStreak > 1 && <span>{r.bookStreak} weeks in a row</span>}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        {never.length > 0 && (
          <p className="small muted" style={{ margin: 0, padding: "12px 16px 14px", borderTop: "1px solid var(--border)" }}>
            <b style={{ color: "var(--text)" }}>Never placed it:</b> {never.map((r) => r.name).join(", ")}
          </p>
        )}
      </section>

      <div className="awards">
        {sharpest && sharpest.ret > 0 && <Award icon="🎯" title="Sharpest" who={sharpest.name} sub={`${fmtMoney(sharpest.ret, true)} on $${STRAIGHT} singles`} />}
        {hot && hot.streak > 1 && <Award icon="🔥" title="Hot hand" who={hot.name} sub={`${hot.streak} straight hits`} />}
        {longest && longest.longestStreak > 2 && <Award icon="📈" title="Longest heater" who={longest.name} sub={`${longest.longestStreak} in a row`} />}
        {degen && <Award icon="🎰" title="Biggest degenerate" who={degen.name} sub={`avg odds ${fmtOdds(toAmerican(degen.avgDec))}`} />}
        {chalk && <Award icon="🧱" title="Chalk merchant" who={chalk.name} sub={`avg odds ${fmtOdds(toAmerican(chalk.avgDec))}`} />}
        {killer && killer.solo > 0 && <Award icon="💀" title="Slip killer" who={killer.name} sub={`only loss on the slip ${killer.solo}×`} />}
        {taxed && taxed.bookedSpent > 0 && <Award icon="💸" title="Booker tax" who={taxed.name} sub={`booked ${taxed.booked}× · ${fmtMoney(taxed.bookedSpent)}`} />}
        {L.nearMisses.length > 0 && <Award icon="😩" title="So close" who={`Week${L.nearMisses.length > 1 ? "s" : ""} ${L.nearMisses.map((s) => s.week).join(", ")}`} sub="died on a single leg" />}
      </div>

      <section className="card">
        <div className="card-h"><h2>Records</h2><span>every leg, graded</span></div>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Team</th><th>W-L</th><th>Hit</th><th>Avg odds</th><th className="hide-sm" title="Weeks in the top 8">Legs</th><th className="hide-sm" title="Weeks booking the bet">Booked</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="name"><div className="row" style={{ gap: 10 }}><Avatar src={avatars.get(r.id)} name={r.name} size="sm" />{r.name}</div></td>
                  <td>{r.w}-{r.l}{r.p ? `-${r.p}` : ""}</td>
                  <td>{r.pct == null ? "—" : `${Math.round(r.pct * 100)}%`}</td>
                  <td>{r.avgDec ? fmtOdds(toAmerican(r.avgDec)) : "—"}</td>
                  <td className="hide-sm">{r.qual}</td>
                  <td className="hide-sm">{r.booked}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="card-h"><h2>Profit as singles</h2><span>${STRAIGHT} per leg</span></div>
        <p className="small muted" style={{ margin: "0 16px 6px" }}>If every leg had been its own ${STRAIGHT} bet. Hitting underdogs pays; heavy favorites don&rsquo;t.</p>
        <ul className="list">
          {valueRows.map((r) => {
            const w = Math.max(1.5, (Math.abs(r.ret) / maxAbs) * 50);
            const pos = r.ret >= 0;
            return (
              <li className="li" key={r.id} style={{ alignItems: "center" }}>
                <div className="li-main">
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <span className="small" style={{ fontWeight: 600 }}>{r.name}</span>
                    <span className={`small num ${pos ? "pos" : "neg"}`} style={{ fontWeight: 600 }}>{fmtMoney(r.ret, true)}</span>
                  </div>
                  <div className="bar mt" style={{ marginTop: 8 }} title={`${r.name}: ${fmtMoney(r.ret, true)} on $${r.staked} risked`}>
                    <i style={{ left: "50%", width: 1, background: "var(--border)" }} />
                    <i style={{ background: pos ? "var(--accent)" : "var(--loss)", left: pos ? "50%" : `${50 - w}%`, width: `${w}%` }} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card card-pad">
        <div style={{ fontWeight: 600, marginBottom: 10 }}>Every slip</div>
        <div className="chips">
          {L.slips.map((s) => (
            <Link key={s.week} href={`/week/${s.week}`} className={`chip ${s.status === "cashed" ? "win" : s.status === "busted" ? "loss" : ""}`} title={s.dec ? `Week ${s.week} · ${fmtOdds(toAmerican(s.dec))}` : `Week ${s.week}`}>
              W{s.week} {s.status === "cashed" ? "✓" : s.status === "busted" ? "✕" : "…"}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
