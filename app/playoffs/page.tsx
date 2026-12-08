import { playoffData } from "@/lib/playoffs-data";
import Spark from "@/components/Spark";

export const dynamic = "force-dynamic";

const pct = (p: number) => (p >= 0.9995 ? "100%" : p <= 0.0005 ? "0%" : p < 0.01 ? "<1%" : p > 0.99 ? ">99%" : `${Math.round(p * 100)}%`);

// Sequential blue ramp (light -> dark) for the seed heatmap.
const RAMP = ["#f4eedd", "#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"];
const heat = (p: number) => RAMP[Math.min(RAMP.length - 1, Math.ceil(p * (RAMP.length - 1) * 1.6))];

export default async function PlayoffsPage() {
  let data;
  try {
    data = await playoffData();
  } catch (e) {
    return <div className="notice bad">Couldn&rsquo;t load Sleeper: {(e as Error).message}</div>;
  }
  const { teams, throughWeek, lastRegularWeek, playoffTeams } = data;
  const left = lastRegularWeek - throughWeek;
  const byes = teams.length ? Math.round(teams.reduce((a, t) => a + t.bye, 0)) : 0;
  const next = teams.filter((t) => t.nextLowest != null).sort((a, b) => (b.nextLowest ?? 0) - (a.nextLowest ?? 0));
  const seeds = Array.from({ length: teams.length }, (_, i) => i + 1);

  return (
    <>
      <div className="eyebrow">{data.regularSeasonOver ? "Regular season is over" : `${left} week${left === 1 ? "" : "s"} left`}</div>
      <h1 className="h1">PLAYOFF ODDS</h1>
      <p className="sub" style={{ marginBottom: 14 }}>
        {playoffTeams} make it{byes ? `, top ${byes} get a bye` : ""}. Based on {data.sims.toLocaleString()} simulated finishes using each team&rsquo;s scoring through week {throughWeek}.
      </p>

      <section className="ticket">
        <div className="t-head">
          <div className="t-label">Chance to make the playoffs</div>
          <div className="t-label">Bye · Last</div>
        </div>
        {teams.map((t, i) => {
          const sure = t.playoff >= 0.9995;
          const out = t.playoff <= 0.0005;
          return (
            <div key={t.rosterId} className="meter-row" style={{ gridTemplateColumns: "minmax(130px,1.4fr) 2fr 86px" }}>
              <div>
                <div style={{ fontWeight: 700 }}>
                  <span className="muted" style={{ fontFamily: "var(--mono)", marginRight: 6 }}>
                    {i + 1}
                  </span>
                  {t.member.team}
                </div>
                <div className="t-note" style={{ fontFamily: "var(--mono)" }}>
                  {t.wins}-{t.losses}
                  {t.ties ? `-${t.ties}` : ""} · {t.pf.toFixed(1)} pf
                  {sure && <span className="pill win" style={{ marginLeft: 6 }}>✓ In</span>}
                  {out && <span className="pill loss" style={{ marginLeft: 6 }}>✕ Out</span>}
                </div>
              </div>
              <div className="meter-wrap">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div className="meter" style={{ flex: 1 }} aria-hidden="true">
                    <i style={{ width: `${t.playoff * 100}%` }} />
                  </div>
                  <span className="meter-val" style={{ minWidth: 44 }}>{pct(t.playoff)}</span>
                </div>
                <div style={{ marginTop: 6 }}>
                  <Spark points={t.history} label={t.member.team} />
                </div>
              </div>
              <div style={{ textAlign: "right", fontFamily: "var(--mono)", fontSize: 13 }}>
                <div title="Chance of a first-round bye">{byes ? pct(t.bye) : "—"}</div>
                <div className="muted" title="Chance of finishing last">{pct(t.last)}</div>
              </div>
            </div>
          );
        })}
        <p className="t-note" style={{ padding: "4px 18px 14px" }}>
          ✓ In / ✕ Out means every simulation agreed, so it&rsquo;s a near-lock rather than a mathematical clinch. The line under each bar is that team&rsquo;s odds after each week; hover it for the number.
        </p>
      </section>

      {next.length > 0 && (
        <section className="ticket">
          <div className="t-head">
            <div>
              <div className="t-label">Booking watch · week {throughWeek + 1}</div>
              <p className="t-note" style={{ margin: "6px 0 0" }}>
                Chance each team posts the lowest score (and books next week&rsquo;s parlay), and its chance of a top-8 score (and a leg).
              </p>
            </div>
          </div>
          <div className="scroll-x">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Team</th>
                  <th>Books it</th>
                  <th>Gets a leg</th>
                  <th>Avg score</th>
                </tr>
              </thead>
              <tbody>
                {next.map((t) => (
                  <tr key={t.rosterId}>
                    <td className="name">{t.member.team}</td>
                    <td>{pct(t.nextLowest ?? 0)}</td>
                    <td>{pct(t.nextTop8 ?? 0)}</td>
                    <td>{t.mu.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="ticket">
        <div className="t-head">
          <div>
            <div className="t-label">Where each team finishes</div>
            <p className="t-note" style={{ margin: "6px 0 0" }}>Chance of each final seed. Darker is likelier.</p>
          </div>
        </div>
        <div className="scroll-x" style={{ padding: "12px 18px 16px" }}>
          <div className="heat" style={{ gridTemplateColumns: `minmax(120px, 1fr) repeat(${seeds.length}, minmax(30px, 1fr))`, minWidth: 560 }}>
            <div />
            {seeds.map((s) => (
              <div key={s} className="t-label" style={{ textAlign: "center", padding: "4px 0", color: s <= playoffTeams ? "var(--ink)" : undefined }}>
                {s}
              </div>
            ))}
            {teams.map((t) => (
              <div key={t.rosterId} style={{ display: "contents" }}>
                <div style={{ fontFamily: "var(--sans)", fontWeight: 600, fontSize: 13, alignSelf: "center", paddingRight: 6, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {t.member.team}
                </div>
                {t.seedDist.map((p, si) => (
                  <div
                    key={si}
                    className="heat-cell"
                    title={`${t.member.team}: ${pct(p)} to finish #${si + 1}`}
                    style={{ background: heat(p), color: p > 0.3 ? "#fff" : "var(--ink)", outline: si === playoffTeams - 1 ? undefined : undefined }}
                  >
                    {p >= 0.1 ? Math.round(p * 100) : ""}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <p className="t-note mt">Seeds 1–{playoffTeams} make the playoffs. Numbers shown at 10% and up; hover any cell for the rest.</p>
        </div>
      </section>
    </>
  );
}
