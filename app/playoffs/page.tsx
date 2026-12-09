import { Fragment } from "react";
import { playoffView, type PlayoffView } from "@/lib/playoffs-data";
import type { Branch, Literal } from "@/lib/scenarios";
import Avatar from "@/components/Avatar";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";

type V = PlayoffView;

const TONE: Record<string, string> = { good: "win", bad: "", hot: "live", neutral: "warn" };

function lit(v: V, l: Literal): string {
  const g = v.games[l.game];
  const loser = g.a === l.winner ? g.b : g.a;
  return `${v.teams[l.winner].member.name} beats ${v.teams[loser].member.name}`;
}

function BranchText({ v, b, what }: { v: V; b: Branch; what: "playoff" | "bye" }) {
  const yes = what === "bye" ? "Gets the bye" : "In";
  const no = what === "bye" ? "No bye" : "Out";
  if (b.status === "in") return <span className="st-in" style={{ fontWeight: 600 }}>{yes}</span>;
  if (b.status === "out") return <span className="st-out">{no}</span>;
  if (b.status === "pf") return <span>Comes down to points for</span>;
  if (b.complex) return <span>Depends on several other games</span>;
  const ins = b.inTerms ?? [];
  const pfs = b.pfTerms ?? [];
  const term = (t: Literal[]) => t.map((x) => lit(v, x)).join(" and ");
  const fewest = pfs.length ? Math.min(...pfs.map((t) => t.length)) : 0;
  return (
    <div>
      {ins.length === 0 ? (
        pfs.length ? (
          <span>Only through a points-for tiebreak, after {fewest} other result{fewest === 1 ? "" : "s"} go their way</span>
        ) : (
          <span className="st-out">{no}</span>
        )
      ) : ins.length === 1 ? (
        <span>{yes} if {term(ins[0])}</span>
      ) : (
        <>
          <span>{yes} if any of these happen:</span>
          <ul>
            {ins.slice(0, 3).map((t, i) => <li key={i}>{term(t)}</li>)}
            {ins.length > 3 && <li className="faint">or {ins.length - 3} other combinations</li>}
          </ul>
        </>
      )}
      {ins.length > 0 && pfs.length > 0 && <div className="tiny faint" style={{ marginTop: 2 }}>A few other outcomes come down to points for.</div>}
    </div>
  );
}

function statusBadge(t: V["teams"][number], short = false) {
  if (!short) return <span className={`badge ${TONE[t.tone]}`}>{t.headline}</span>;
  const label =
    t.bye === "in" ? "Bye" : t.playoff === "in" ? "In" : t.playoff === "out" ? "Out" : t.tone === "hot" ? "Win & in" : t.headline === "Out even with a win" || t.headline === "Long shot" ? "Long shot" : "Needs help";
  return <span className={`badge ${TONE[t.tone]}`}>{label}</span>;
}

export default async function PlayoffsPage() {
  let v: V;
  try {
    v = await playoffView();
  } catch (e) {
    return <div className="banner loss">Couldn&rsquo;t load Sleeper: {(e as Error).message}</div>;
  }
  const bySeed = [...v.teams].sort((a, b) => a.seedNow - b.seedNow);
  const name = (i: number) => v.teams[i].member.name;
  const left = v.lastRegularWeek - v.throughWeek;
  const clinched = v.teams.filter((t) => t.playoff === "in").length;
  const alive = v.teams.filter((t) => t.playoff === "alive").length;
  const chasing = bySeed.filter((t) => t.playoff === "alive" || (t.playoff === "in" && t.bye === "alive"));
  const decided = bySeed.filter((t) => !chasing.includes(t));

  // Live: who's in if current scores hold, and who that changes.
  const holdIn = v.live ? new Set(v.live.seedsIfHold.slice(0, v.playoffTeams)) : null;
  const nowIn = new Set(bySeed.slice(0, v.playoffTeams).map((t) => t.team));

  // Bracket if the season ended today.
  const seeds = bySeed.map((t) => t.team);
  const firstRound: [number, number][] = [];
  for (let a = v.byes, b = v.playoffTeams - 1; a < b; a++, b--) firstRound.push([a, b]);

  const gamesSorted = v.games
    .map((g, i) => ({ g, i, tags: v.stakes[i]?.tags ?? [] }))
    .sort((x, y) => y.tags.length - x.tags.length);

  return (
    <>
      {v.live && <AutoRefresh seconds={60} />}
      <div className="ph">
        <div>
          <h1>Playoffs</h1>
          <p>
            {v.regularSeasonOver
              ? "Regular season's over. Here's the field."
              : left === 1
                ? `Week ${v.lastRegularWeek} is the last week of the regular season.`
                : `${left} weeks left in the regular season.`}{" "}
            {v.playoffTeams} make it{v.byes ? `, top ${v.byes} get a bye` : ""}.
          </p>
        </div>
      </div>

      {!v.regularSeasonOver && (
        <section className="card">
          <div className="kpis">
            <div className="kpi"><div className="l">Clinched</div><div className="v">{clinched}</div></div>
            <div className="kpi"><div className="l">Spots left</div><div className="v">{v.playoffTeams - clinched}</div></div>
            <div className="kpi"><div className="l">Still alive</div><div className="v">{alive}</div></div>
            <div className="kpi"><div className="l">Eliminated</div><div className="v">{v.teams.length - clinched - alive}</div></div>
          </div>
        </section>
      )}

      {v.live && holdIn && (
        <div className="banner">
          <div>
            <div style={{ fontWeight: 600 }}>Live: if scores hold</div>
            <div className="small" style={{ marginTop: 2 }}>
              {[...holdIn].filter((t) => !nowIn.has(t)).length === 0
                ? "No changes to the playoff field."
                : `${[...holdIn].filter((t) => !nowIn.has(t)).map(name).join(", ")} in · ${[...nowIn].filter((t) => !holdIn.has(t)).map(name).join(", ")} out`}
            </div>
          </div>
        </div>
      )}

      <section className="card">
        <div className="card-h"><h2>Standings</h2><span>through week {v.throughWeek}</span></div>
        <div className="list" role="list">
          {bySeed.map((t, i) => (
            <Fragment key={t.team}>
              <div className="li" role="listitem" style={{ alignItems: "center" }}>
                <span className="faint num small" style={{ width: 18, textAlign: "right" }}>{t.seedNow}</span>
                <Avatar src={t.member.avatar} name={t.member.name} size="sm" />
                <div className="li-main">
                  <div style={{ fontWeight: 600 }}>{t.member.name}</div>
                  <div className="tiny faint num">
                    {t.record[0]}-{t.record[1]}{t.record[2] ? `-${t.record[2]}` : ""} · {t.pf.toFixed(1)} PF
                    {t.note && <> · {t.note.by === "h2h" ? `${t.note.h2h[0]}-${t.note.h2h[1]} vs tied teams` : "tie on head-to-head, PF decides"}</>}
                  </div>
                </div>
                {statusBadge(t, true)}
              </div>
              {(i === v.byes - 1 || i === v.playoffTeams - 1) && (
                <div className="cutline">{i === v.byes - 1 ? "Bye line" : "Playoff line"}</div>
              )}
            </Fragment>
          ))}
        </div>
        <p className="tiny faint" style={{ padding: "0 16px 14px", margin: 0 }}>
          Ties go to record against the other tied teams, then points for if it&rsquo;s a loop.
        </p>
      </section>

      {v.exact && chasing.length > 0 && (
        <>
          <div className="sec">What needs to happen</div>
          <section className="card">
            {chasing.map((t) => {
              const what = t.playoff === "alive" ? "playoff" : "bye";
              const win = t.ifWin?.[what];
              const loss = t.ifLoss?.[what];
              return (
                <div className="scn" key={t.team}>
                  <div className="row">
                    <Avatar src={t.member.avatar} name={t.member.name} size="sm" />
                    <div className="grow" style={{ fontWeight: 600 }}>{t.member.name}</div>
                    {what === "bye" ? <span className="badge win">In · playing for a bye</span> : statusBadge(t)}
                  </div>
                  {win && loss ? (
                    <>
                      <div className="scn-line"><b>Win</b><BranchText v={v} b={win} what={what} /></div>
                      <div className="scn-line"><b>Lose</b><BranchText v={v} b={loss} what={what} /></div>
                    </>
                  ) : (
                    <div className="scn-line"><b>Status</b><span>{t.controlsDestiny ? "Wins out and they're in." : "Needs help along the way."}</span></div>
                  )}
                  {t.rootFor.length > 0 && (
                    <div className="scn-line"><b>Root for</b><span className="muted">{t.rootFor.map((l) => name(l.winner)).join(", ")}</span></div>
                  )}
                  {t.why.length > 0 && (
                    <div className="why">
                      {t.why.map((w, k) => <p key={k}>{w}</p>)}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </>
      )}

      {decided.length > 0 && (
        <>
          <div className="sec">Already decided</div>
          <section className="card">
            {decided.map((t) => (
              <div className="scn" key={t.team}>
                <div className="row">
                  <Avatar src={t.member.avatar} name={t.member.name} size="sm" />
                  <div className="grow" style={{ fontWeight: 600 }}>{t.member.name}</div>
                  {statusBadge(t, true)}
                </div>
                {t.why.length > 0 && (
                  <div className="why">
                    {t.why.map((w, k) => <p key={k}>{w}</p>)}
                  </div>
                )}
              </div>
            ))}
          </section>
        </>
      )}

      {gamesSorted.length > 0 && (
        <>
          <div className="sec">{v.live ? `Week ${v.live.week}, live` : `Week ${v.throughWeek + 1} games`}</div>
          <section className="card">
            {gamesSorted.map(({ g, i, tags }) => {
              const lbl = (tag: string) => {
                const [kind, who] = tag.split(":");
                const t = name(Number(who));
                return kind === "win-and-in" ? { cls: "live", text: `Win and in: ${t}` } : kind === "must-win" ? { cls: "loss", text: `Must win: ${t}` } : kind === "bye" ? { cls: "win", text: `Bye on the line: ${t}` } : { cls: "warn", text: `Big for ${t}` };
              };
              const side = (x: number, alignRight?: boolean) => (
                <div className={`row ${alignRight ? "r" : ""}`} style={{ gap: 8, justifyContent: alignRight ? "flex-end" : undefined }}>
                  {!alignRight && <Avatar src={v.teams[x].member.avatar} name={name(x)} size="sm" />}
                  <div className="grow" style={{ minWidth: 0, textAlign: alignRight ? "right" : undefined }}>
                    <div className="small" style={{ fontWeight: 600 }}>{name(x)}</div>
                    <div className="tiny faint num">{v.teams[x].record.slice(0, 2).join("-")}{v.live ? ` · ${(v.live.points[x] ?? 0).toFixed(1)}` : ""}</div>
                  </div>
                  {alignRight && <Avatar src={v.teams[x].member.avatar} name={name(x)} size="sm" />}
                </div>
              );
              return (
                <div className="mu" key={i}>
                  <div className="mu-teams">{side(g.a)}<span className="tiny faint">vs</span>{side(g.b, true)}</div>
                  {tags.length > 0 && (
                    <div className="chips mt">
                      {tags.map((tg) => {
                        const x = lbl(tg);
                        return <span key={tg} className={`badge ${x.cls}`}>{x.text}</span>;
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </>
      )}

      <div className="sec">{v.regularSeasonOver ? "Bracket" : "If the season ended today"}</div>
      <section className="card">
        <div className="bracket" style={{ paddingTop: 16 }}>
          {seeds.slice(0, v.byes).map((t, i) => (
            <div className="bk" key={t}><div className="s">Bye · seed {i + 1}</div><div>{name(t)}</div></div>
          ))}
          {firstRound.map(([a, b]) => (
            <div className="bk" key={a}>
              <div className="s">Round 1</div>
              <div><span className="faint num">{a + 1}</span> {name(seeds[a])}</div>
              <div><span className="faint num">{b + 1}</span> {name(seeds[b])}</div>
            </div>
          ))}
        </div>
      </section>

      {v.sleeperDiffers.length > 0 && (
        <p className="tiny faint">
          Heads up: Sleeper breaks ties by points for, so its own bracket may order {v.sleeperDiffers.map(name).join(", ")} differently. This page uses the league&rsquo;s head-to-head rule.
        </p>
      )}
    </>
  );
}
