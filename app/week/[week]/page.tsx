import Link from "next/link";
import { after } from "next/server";
import { aiGradeWeek, pendingTyped, weekFinished } from "@/lib/aigrade";
import { aiConfigured } from "@/lib/interpret";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getConfig } from "@/lib/league";
import { ensureBootstrapped } from "@/lib/import";
import { loadWeek } from "@/lib/weeks";
import { members } from "@/lib/sleeper";
import { slipLegs, slipStatus, summarizeSlip } from "@/lib/stats";
import { gameFor, legLocked } from "@/lib/rules";
import { liveStatus } from "@/lib/grade";
import { marketKey, type Game } from "@/lib/espn-parse";
import { fmtMoney, fmtOdds, parlayDecimal, toAmerican } from "@/lib/odds";
import type { Leg } from "@/lib/types";
import LegPicker from "@/components/LegPicker";
import PlacePanel from "@/components/PlacePanel";
import AutoRefresh from "@/components/AutoRefresh";
import Avatar from "@/components/Avatar";
import { IconLeft, IconRight } from "@/components/Icons";
import { GradeButtons, SlipCommishBar } from "@/components/CommishTools";

export const dynamic = "force-dynamic";

function gameLine(g: Game | undefined): string | null {
  if (!g) return null;
  if (g.state === "pre")
    return `${g.away.abbr} @ ${g.home.abbr} · ${new Date(g.kickoff).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET`;
  return `${g.away.abbr} ${g.away.score ?? 0}, ${g.home.abbr} ${g.home.score ?? 0} · ${g.completed ? "Final" : g.detail}`;
}

const STATUS: Record<string, { label: string; cls: string }> = {
  busted: { label: "Busted", cls: "loss" },
  cashed: { label: "Cashed", cls: "win" },
  pending: { label: "In play", cls: "live" },
  open: { label: "Open", cls: "" },
  empty: { label: "Open", cls: "" },
};

export default async function WeekPage({ params }: { params: Promise<{ week: string }> }) {
  const n = Number((await params).week);
  if (!Number.isInteger(n) || n < 1 || n > 18) notFound();
  await ensureBootstrapped();
  const [cfg, session, view] = await Promise.all([getConfig(), getSession(), loadWeek(n)]);
  const { doc, games, liveWeek, note } = view;
  const avatars = new Map<string, string | null>();
  try {
    for (const m of await members(cfg.leagueId)) avatars.set(m.userId, m.avatar);
  } catch {}
  const now = Date.now();

  const header = (
    <div className="ph">
      <div>
        <h1>Week {n}</h1>
        <p>{n === 1 ? "Everyone files · the commish books it" : `Top 8 from week ${n - 1} · last place books it`}</p>
      </div>
      <div className="stepper">
        <Link href={`/week/${n - 1}`} aria-label="Previous week" aria-disabled={n <= 1}><IconLeft /></Link>
        <Link href={`/week/${n + 1}`} aria-label="Next week" aria-disabled={n >= Math.min(18, liveWeek + 1)}><IconRight /></Link>
      </div>
    </div>
  );

  if (!doc || !doc.standings.length) {
    return (
      <>
        {header}
        <div className="banner plain">{note ?? "Nothing here yet."}</div>
        {n !== liveWeek && <Link className="btn secondary" href={`/week/${liveWeek}`}>Go to this week</Link>}
      </>
    );
  }

  // Once the week is over, read and grade typed-in legs in the background (doesn't slow this page).
  if (aiConfigured() && weekFinished(games) && pendingTyped(doc).length) {
    after(() => aiGradeWeek(cfg.season, n).catch(() => {}));
  }

  const rows = slipLegs(doc);
  const filed = rows.filter((r) => r.leg);
  const legs = filed.map((r) => r.leg!) as Leg[];
  const status = slipStatus(doc);
  const summary = summarizeSlip(doc, cfg.unit);
  const dec = parlayDecimal(legs);
  const combined = toAmerican(dec);
  const booker = doc.standings.find((s) => s.userId === doc.bookerId) ?? null;
  const me = session.me;
  const myRow = rows.find((r) => r.member.userId === me);
  const isCurrent = n === liveWeek;
  const open = isCurrent && doc.final && !doc.locked && !doc.placed;
  const anyLive = games.some((g) => g.state === "in") || (open && isCurrent);
  const taken: Record<string, string> = {};
  for (const r of filed) if (r.leg!.market) taken[marketKey(r.leg!.market)] = r.member.name;
  const allFiled = filed.length === rows.length;
  const st = doc.placed && status === "open" ? { label: "Placed", cls: "live" } : STATUS[status];

  return (
    <>
      {anyLive && <AutoRefresh seconds={60} />}
      {header}
      {note && <div className="banner warn">{note}</div>}
      {doc.locked && <div className="banner warn">The commish locked this slip.</div>}

      {myRow && open && (
        <div className="banner">
          <span>{myRow.leg ? <>You&rsquo;re in with <b>{myRow.leg.leg}</b>.</> : <>{myRow.member.name}, you finished #{myRow.member.rank}. Pick your leg.</>}</span>
          {(!myRow.leg || !legLocked(myRow.leg, now)) && (
            <LegPicker week={n} games={games} taken={taken} myKey={myRow.leg?.market ? marketKey(myRow.leg.market) : null} hasLeg={!!myRow.leg} label={myRow.leg ? "Change" : "Pick my leg"} userId={myRow.member.userId} team={myRow.member.name} isMe variant="primary" />
          )}
        </div>
      )}
      {!myRow && me && isCurrent && doc.bookerId === me && (
        <div className="banner warn">You&rsquo;re booking this one. Once every leg is in, one tap loads it into DraftKings.</div>
      )}

      <section className="card">
        <div className="hero">
          <div className="hero-top">
            <div>
              <div className="small muted">Parlay odds</div>
              <div className="hero-odds">{combined ? fmtOdds(combined) : "—"}</div>
              <div className="hero-sub num">{dec ? `$${cfg.unit} pays ${fmtMoney(cfg.unit * dec)}` : "Waiting on legs"}</div>
            </div>
            <span className={`badge ${st.cls}`}>{st.label}</span>
          </div>
          <div className="progress" aria-hidden="true"><i style={{ width: `${(filed.length / rows.length) * 100}%` }} /></div>
          <div className="progress-label"><span>{filed.length} of {rows.length} legs in</span>{summary.net != null && <span className={summary.net >= 0 ? "pos" : "neg"}>Booker {fmtMoney(summary.net, true)}</span>}</div>
        </div>
      </section>

      <section className="card" aria-label="Legs">
        <ol className="list">
          {rows.map(({ member, leg }) => {
            const g = leg ? gameFor(leg, games) : undefined;
            const live = leg?.market && g && !leg.grade ? liveStatus(leg.market, g) : null;
            const locked = leg ? legLocked(leg, now) : false;
            const filedBy = leg?.filedBy && leg.filedBy !== member.userId ? doc.standings.find((s) => s.userId === leg.filedBy)?.name : null;
            const isMe = member.userId === me;
            return (
              <li key={member.userId} className="li">
                <Avatar src={avatars.get(member.userId)} name={member.name} />
                <div className="li-main">
                  <div className="li-title">
                    <span>{member.name}</span>
                    {isMe && <span className="you">You</span>}
                    {doc.mode !== "all" && <span className="faint num">#{member.rank} · {member.points.toFixed(1)}</span>}
                  </div>
                  {leg && open && !locked ? (
                    <div className="li-bet">
                      <LegPicker week={n} games={games} taken={taken} myKey={leg.market ? marketKey(leg.market) : null} hasLeg label={leg.leg} userId={member.userId} team={member.name} isMe={isMe} variant="bet" />
                    </div>
                  ) : (
                    leg && <div className={`li-bet ${leg.grade === "win" ? "win" : leg.grade === "loss" ? "loss" : ""}`}>{leg.leg}</div>
                  )}
                  {!leg && !open && <div className="li-sub">No leg</div>}
                  {!leg && open && <LegPicker week={n} games={games} taken={taken} myKey={null} hasLeg={false} label="Add leg" userId={member.userId} team={member.name} isMe={isMe} />}
                  {leg && (
                    <div className="li-meta">
                      {gameLine(g) && <span>{gameLine(g)}</span>}
                      {live && <span className={`badge ${live === "win" ? "win" : live === "loss" ? "loss" : ""}`}>{live === "win" ? "Covering" : live === "push" ? "On the number" : "Not covering"}</span>}
                      {!leg.grade && !live && locked && <span className="badge plain">{g ? `Locked: ${g.away.abbr} @ ${g.home.abbr} started` : "Locked"}</span>}
                      {(leg.source === "custom" || leg.source === "v1") && !leg.ai && !leg.grade && <span className="badge plain">Typed in</span>}
                      {filedBy && <span>added by {filedBy}</span>}
                      {open && !locked && <LegPicker week={n} games={games} taken={taken} myKey={leg.market ? marketKey(leg.market) : null} hasLeg label="Change" userId={member.userId} team={member.name} isMe={isMe} variant="change" />}
                    </div>
                  )}
                  {leg?.ai && (
                    <div className="readas">
                      <span>Read as <b>{leg.ai.reading}</b>{leg.ai.confidence !== "high" ? ` (${leg.ai.confidence} confidence)` : ""}</span>
                      {leg.ai.evidence && <span>{leg.ai.evidence}</span>}
                      {!leg.grade && <span className="warn-text">Waiting on the commish{leg.ai.problem ? `: ${leg.ai.problem}` : "."}</span>}
                    </div>
                  )}
                  {session.isCommish && leg && (leg.grade || now > new Date(leg.market?.kickoff ?? leg.kickoff ?? 0).getTime()) && (
                    <div className="mt"><GradeButtons week={n} userId={member.userId} grade={leg.grade} /></div>
                  )}
                </div>
                <div className="li-end">
                  <div className={leg?.grade === "win" ? "pos" : leg?.grade === "loss" ? "neg" : ""}>{leg ? fmtOdds(leg.odds) : ""}</div>
                  {leg?.grade && <span className={`badge ${leg.grade === "push" ? "" : leg.grade} mt`} style={{ marginTop: 6 }}>{leg.grade === "win" ? "Won" : leg.grade === "loss" ? "Lost" : "Push"}</span>}
                  {leg?.grade && (leg.gradedBy === "auto" || leg.gradedBy === "ai") && <div className="tiny faint" style={{ marginTop: 4 }}>auto</div>}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {booker && (
        <section className="card card-pad">
          <div className="row">
            <Avatar src={avatars.get(booker.userId)} name={booker.name} />
            <div className="grow">
              <div style={{ fontWeight: 600 }}>{booker.name} books it{booker.userId === me ? " (you)" : ""}</div>
              <div className="small muted">{doc.mode === "all" ? "Commissioner · week 1" : `Lowest score in week ${doc.scoringWeek} · ${booker.points.toFixed(1)}`}</div>
            </div>
          </div>
        </section>
      )}

      {legs.length > 0 && (isCurrent || doc.placed || session.isCommish) && (
        <PlacePanel
          week={n}
          bookerTeam={booker?.name ?? null}
          combinedOdds={combined}
          unit={cfg.unit}
          placed={doc.placed}
          status={status}
          allFiled={allFiled}
          editable={isCurrent || session.isCommish}
        />
      )}

      {(doc.missed?.length || Object.values(doc.legs).some((l) => l.extra)) && (
        <p className="tiny faint">
          {doc.missed?.length ? `${doc.missed.map((id) => doc.standings.find((s) => s.userId === id)?.name).join(", ")} didn't file a leg this week. ` : ""}
          {Object.entries(doc.legs)
            .filter(([, l]) => l.extra)
            .map(([id, l]) => `${doc.standings.find((s) => s.userId === id)?.name} filed "${l.leg}" without making the top 8, so it didn't count.`)
            .join(" ")}
        </p>
      )}
      {session.isCommish && <SlipCommishBar week={n} locked={doc.locked} />}
    </>
  );
}
