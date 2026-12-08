import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getConfig } from "@/lib/league";
import { ensureBootstrapped } from "@/lib/import";
import { loadWeek } from "@/lib/weeks";
import { slipLegs, slipStatus, summarizeSlip } from "@/lib/stats";
import { gameFor, legLocked } from "@/lib/rules";
import { liveStatus } from "@/lib/grade";
import { marketKey, type Game } from "@/lib/espn-parse";
import { fmtMoney, fmtOdds, parlayDecimal, toAmerican } from "@/lib/odds";
import { dkLegLink, dkSlipLink } from "@/lib/dk";
import type { Leg } from "@/lib/types";
import LegPicker from "@/components/LegPicker";
import PlacePanel from "@/components/PlacePanel";
import AutoRefresh from "@/components/AutoRefresh";
import { GradeButtons, SlipCommishBar } from "@/components/CommishTools";

export const dynamic = "force-dynamic";

function gameLine(g: Game | undefined): string | null {
  if (!g) return null;
  if (g.state === "pre") return `${g.short} · ${new Date(g.kickoff).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET`;
  return `${g.away.abbr} ${g.away.score ?? 0} – ${g.home.abbr} ${g.home.score ?? 0} · ${g.completed ? "Final" : g.detail}`;
}

export default async function WeekPage({ params }: { params: Promise<{ week: string }> }) {
  const n = Number((await params).week);
  if (!Number.isInteger(n) || n < 1 || n > 18) notFound();
  await ensureBootstrapped();
  const [cfg, session, view] = await Promise.all([getConfig(), getSession(), loadWeek(n)]);
  const { doc, games, liveWeek, note } = view;
  const now = Date.now();

  const header = (
    <div className="weekbar">
      <div>
        <div className="eyebrow">{n === liveWeek ? "This week" : n < liveWeek ? "Past week" : "Coming up"}</div>
        <h1 className="h1">WEEK {String(n).padStart(2, "0")} SLIP</h1>
        <p className="sub">
          {n === 1 ? "Week 1 · everyone files · the commish books it" : `Legs earned in week ${n - 1} · top 8 file · last place books it`}
        </p>
      </div>
      <div className="arrows">
        <Link className="arrow" href={`/week/${n - 1}`} aria-label="Previous week" aria-disabled={n <= 1}>
          ←
        </Link>
        <Link className="arrow" href={`/week/${n + 1}`} aria-label="Next week" aria-disabled={n >= Math.min(18, liveWeek + 1)}>
          →
        </Link>
      </div>
    </div>
  );

  if (!doc || !doc.standings.length) {
    return (
      <>
        {header}
        <div className="notice">{note ?? "Nothing here yet."}</div>
        {n !== liveWeek && (
          <Link className="btn felt" href={`/week/${liveWeek}`}>
            Go to this week
          </Link>
        )}
      </>
    );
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
  // Only the current week's slip takes legs; past weeks are history.
  const isCurrent = n === liveWeek;
  const open = isCurrent && doc.final && !doc.locked && !doc.placed;
  const anyLive = games.some((g) => g.state === "in") || (open && n === liveWeek);
  const taken: Record<string, string> = {};
  for (const r of filed) if (r.leg!.market) taken[marketKey(r.leg!.market)] = r.member.team;
  const isBooker = me != null && me === doc.bookerId;
  const allFiled = filed.length === rows.length;

  const slipText = [
    `WEEK ${n} PARLAY — ${legs.length} legs${combined ? ` @ ${fmtOdds(combined)}` : ""}`,
    "",
    ...filed.map((r, i) => `${i + 1}. ${r.leg!.leg} (${fmtOdds(r.leg!.odds)}) — ${r.member.team}`),
    dec ? `\n$${cfg.unit} returns ${fmtMoney(cfg.unit * dec)}` : "",
  ].join("\n");

  const stamp =
    status === "busted" ? <span className="stamp busted">BUSTED</span> : status === "cashed" ? <span className="stamp cashed">CASHED</span> : doc.placed ? <span className="stamp placed">PLACED</span> : null;

  return (
    <>
      {anyLive && <AutoRefresh seconds={60} />}
      {header}
      {note && <div className="notice">{note}</div>}
      {doc.locked && <div className="notice">The commish locked this slip.</div>}

      {myRow && open && (
        <div className="notice good" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <span>{myRow.leg ? <>You&rsquo;re in with <b>{myRow.leg.leg}</b>.</> : <>{myRow.member.team}, you finished #{myRow.member.rank}. Pick your leg.</>}</span>
          {(!myRow.leg || !legLocked(myRow.leg, now)) && (
            <LegPicker week={n} games={games} taken={taken} myKey={myRow.leg?.market ? marketKey(myRow.leg.market) : null} hasLeg={!!myRow.leg} label={myRow.leg ? "Change my leg" : "Pick my leg"} userId={myRow.member.userId} team={myRow.member.team} isMe variant="primary" />
          )}
        </div>
      )}
      {!myRow && me && open && doc.bookerId === me && <div className="notice">You&rsquo;re booking this one. Once the legs are in, the DraftKings button below loads the whole slip.</div>}

      <section className="ticket" aria-label={`Week ${n} slip`}>
        <div className="t-head">
          <div>
            <div className="t-label">{doc.mode === "all" ? `${rows.length} legs` : "Eight legs"} · one bet</div>
            <div className="t-mid" style={{ marginTop: 4 }}>
              {filed.length}/{rows.length} legs filed
            </div>
            {stamp && <div style={{ marginTop: 10 }}>{stamp}</div>}
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="t-label">To win</div>
            <div className="t-big">{combined ? fmtOdds(combined) : "—"}</div>
            {dec && (
              <div className="t-note">
                ${cfg.unit} pays {fmtMoney(cfg.unit * dec)}
              </div>
            )}
          </div>
        </div>

        <ol className="legs">
          {rows.map(({ member, leg }, i) => {
            const g = leg ? gameFor(leg, games) : undefined;
            const live = leg?.market && g && !leg.grade ? liveStatus(leg.market, g) : null;
            const cls = leg?.grade === "win" ? "win" : leg?.grade === "loss" ? "loss" : !leg ? "empty" : "";
            const locked = leg ? legLocked(leg, now) : false;
            const filedBy = leg?.filedBy && leg.filedBy !== member.userId ? doc.standings.find((s) => s.userId === leg.filedBy)?.team : null;
            return (
              <li key={member.userId} className={`leg ${cls}`}>
                <div className="leg-n">{i + 1}</div>
                <div>
                  <div className="leg-team">
                    <b>{member.team}</b>
                    {member.userId === me && <span className="you">YOU</span>}
                    {doc.mode !== "all" && <span className="pts">{member.points.toFixed(2)} pts</span>}
                  </div>
                  {leg ? <div className="leg-bet">{leg.leg}</div> : !open ? <div className="leg-bet">No leg filed</div> : null}
                  {open && !leg && (
                    <LegPicker week={n} games={games} taken={taken} myKey={null} hasLeg={false} label="+ Add leg" userId={member.userId} team={member.team} isMe={member.userId === me} />
                  )}
                  {leg && (
                    <div className="leg-meta">
                      {gameLine(g) && <span>{gameLine(g)}</span>}
                      {leg.grade && (
                        <span className={`pill ${leg.grade}`}>
                          {leg.grade}
                          {leg.gradedBy === "auto" ? " · auto" : ""}
                        </span>
                      )}
                      {!leg.grade && live && <span className="pill live">{live === "win" ? "covering" : live === "push" ? "on the number" : "not covering"}</span>}
                      {!leg.grade && !live && locked && <span className="pill lock">locked</span>}
                      {leg.source === "custom" && <span className="pill lock">custom</span>}
                      {filedBy && <span>filed by {filedBy}</span>}
                      {open && !locked && (
                        <LegPicker week={n} games={games} taken={taken} myKey={leg.market ? marketKey(leg.market) : null} hasLeg label="Change" userId={member.userId} team={member.team} isMe={member.userId === me} />
                      )}
                    </div>
                  )}
                </div>
                <div className="leg-odds">
                  {leg ? fmtOdds(leg.odds) : "—"}
                  {leg?.grade && <div className="sr">{leg.grade}</div>}
                </div>
                {session.isCommish && leg && (now > new Date(leg.market?.kickoff ?? leg.kickoff ?? 0).getTime() || leg.grade) && (
                  <div className="leg-actions">
                    <GradeButtons week={n} userId={member.userId} grade={leg.grade} />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <div className="perf" aria-hidden="true" />
        {booker && (
          <div className="booker">
            <div>
              <div className="t-label">Books the bet this week</div>
              <div className="t-mid" style={{ marginTop: 2 }}>
                {booker.team}
                {isBooker && <span className="you" style={{ marginLeft: 8 }}>YOU</span>}
              </div>
              <div className="t-note">{doc.mode === "all" ? "Commissioner · week 1" : `Last place, week ${doc.scoringWeek} · ${booker.points.toFixed(2)} pts`}</div>
            </div>
            <div className="rank">{doc.mode === "all" ? "COMMISH" : `#${booker.rank}`}</div>
          </div>
        )}
      </section>

      {legs.length > 0 && (isCurrent || doc.placed || session.isCommish) && (
        <PlacePanel
          week={n}
          canPlace
          bookerTeam={booker?.team ?? null}
          slipText={slipText}
          dkLink={dkSlipLink(legs)}
          dkLegs={legs.map((l) => ({ label: l.leg, href: dkLegLink(l) })).filter((x): x is { label: string; href: string } => !!x.href)}
          customCount={legs.filter((l) => !l.market).length}
          combinedOdds={combined}
          unit={cfg.unit}
          placed={doc.placed}
          status={status}
          allFiled={allFiled}
        />
      )}

      {(doc.missed?.length || Object.values(doc.legs).some((l) => l.extra)) && (
        <p className="sub" style={{ fontSize: 12 }}>
          From V1:{" "}
          {doc.missed?.length ? `${doc.missed.map((id) => doc.standings.find((s) => s.userId === id)?.team).join(", ")} never filed a leg. ` : ""}
          {Object.entries(doc.legs)
            .filter(([, l]) => l.extra)
            .map(([id, l]) => `${doc.standings.find((s) => s.userId === id)?.team} filed "${l.leg}" without qualifying (not counted).`)
            .join(" ")}
        </p>
      )}

      {session.isCommish && <SlipCommishBar week={n} locked={doc.locked} />}
      {summary.net != null && (
        <p className="sub mt">
          Booker result: <b className={summary.net >= 0 ? "pos" : "neg"}>{fmtMoney(summary.net, true)}</b>
        </p>
      )}
    </>
  );
}
