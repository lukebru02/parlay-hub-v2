import { getSession } from "@/lib/auth";
import { getConfig, getLiveWeek } from "@/lib/league";
import { kv, usingRedis } from "@/lib/store";
import { allWeeks } from "@/lib/weeks";
import { slipLegs } from "@/lib/stats";
import Link from "next/link";
import { AiGradeButton, CommishSignIn, ImportButtons, SignOut } from "@/components/AdminTools";
import { aiConfigured } from "@/lib/interpret";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [session, cfg, live] = await Promise.all([getSession(), getConfig(), getLiveWeek()]);
  if (!session.isCommish) {
    return (
      <>
        <div className="ph"><div><h1>Commish</h1><p>Grading, locking and imports. Nobody else needs this.</p></div></div>
        <section className="card card-pad" style={{ maxWidth: 420 }}>
          <CommishSignIn />
        </section>
      </>
    );
  }
  const weeks = await allWeeks(cfg.season);
  const needsGrading = weeks
    .map((w) => ({ w, n: slipLegs(w).filter((x) => x.leg && !x.leg.grade).length }))
    .filter((x) => x.n > 0 && x.w.pickWeek < live);
  const lastImport = await kv.get<{ at: number; imported: number[]; source: string }>("meta:v1import");

  return (
    <>
      <div className="ph"><div><h1>Commish</h1><p>Tools for whoever runs the slip.</p></div></div>
      <section className="card">
        <div className="card-pad">
          <div style={{ fontWeight: 600 }}>Needs grading</div>
          {needsGrading.length ? (
            <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
              {needsGrading.map(({ w, n }) => (
                <li key={w.pickWeek} style={{ marginBottom: 4 }}>
                  <Link href={`/week/${w.pickWeek}`}>Week {w.pickWeek}</Link>: {n} ungraded leg{n > 1 ? "s" : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="small muted" style={{ margin: "6px 0 0" }}>All caught up.</p>
          )}
          <p className="small muted" style={{ margin: "10px 0 12px" }}>
            Preset lines grade themselves when their game ends. Typed-in legs get read and graded from the box scores once the whole week is over
            (daily, or when someone opens that week). Anything it isn&rsquo;t sure about stays here for you.
            {!aiConfigured() && <b> Reading typed-in legs is off until ANTHROPIC_API_KEY is added in Vercel.</b>}
          </p>
          <AiGradeButton ready={aiConfigured()} />
        </div>
        <div className="divider" />
        <div className="card-pad">
          <div style={{ fontWeight: 600 }}>V1 data</div>
          <p className="small muted" style={{ margin: "6px 0 12px" }}>
            {lastImport
              ? `Last import ${new Date(lastImport.at).toLocaleString()} from ${lastImport.source === "live" ? "the live V1 site" : "the saved backup"}: weeks ${lastImport.imported.join(", ")}.`
              : "Not imported yet."}{" "}
            Re-importing refreshes weeks that came from V1 and never touches weeks started in V2. Grades added in V2 are kept.
          </p>
          <ImportButtons hasLive={Boolean(process.env.V1_URL)} />
        </div>
        <div className="divider" />
        <div className="card-pad">
          <div style={{ fontWeight: 600 }}>Setup</div>
          <div className="small muted" style={{ lineHeight: 1.9, marginTop: 6 }}>
            League <b>{cfg.leagueName}</b> · Sleeper ID {cfg.leagueId}
            <br />
            Season {cfg.season} · stake ${cfg.unit} per slip
            <br />
            Storage: {usingRedis ? "Upstash Redis" : "local file (dev only, won't persist on Vercel)"}
          </div>
        </div>
        <div className="divider" />
        <div className="card-pad">
          <SignOut />
        </div>
      </section>
    </>
  );
}
