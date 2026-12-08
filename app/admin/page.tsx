import { getSession } from "@/lib/auth";
import { getConfig, getLiveWeek } from "@/lib/league";
import { kv, usingRedis } from "@/lib/store";
import { allWeeks } from "@/lib/weeks";
import { slipLegs } from "@/lib/stats";
import Link from "next/link";
import { CommishSignIn, ImportButtons, SignOut } from "@/components/AdminTools";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [session, cfg, live] = await Promise.all([getSession(), getConfig(), getLiveWeek()]);
  if (!session.isCommish) {
    return (
      <section className="ticket" style={{ maxWidth: 460, margin: "0 auto" }}>
        <div className="t-sec">
          <div className="t-label">Commish</div>
          <div className="t-mid" style={{ margin: "4px 0 6px" }}>Unlock commish tools</div>
          <p className="t-note" style={{ marginTop: 0 }}>
            Only needed for grading custom legs, locking a slip, or importing V1 data. Everyone else can file legs without it.
          </p>
          <CommishSignIn />
        </div>
      </section>
    );
  }
  const weeks = await allWeeks(cfg.season);
  const needsGrading = weeks
    .map((w) => ({ w, n: slipLegs(w).filter((x) => x.leg && !x.leg.grade).length }))
    .filter((x) => x.n > 0 && x.w.pickWeek < live);
  const lastImport = await kv.get<{ at: number; imported: number[]; source: string }>("meta:v1import");

  return (
    <>
      <div className="eyebrow">Commish</div>
      <h1 className="h1">TOOLS</h1>
      <section className="ticket mt">
        <div className="t-sec">
          <div className="t-label">Needs grading</div>
          {needsGrading.length ? (
            <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
              {needsGrading.map(({ w, n }) => (
                <li key={w.pickWeek} style={{ marginBottom: 4 }}>
                  <Link href={`/week/${w.pickWeek}`}>Week {w.pickWeek}</Link>: {n} ungraded leg{n > 1 ? "s" : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-note">Everything from past weeks is graded. Board legs grade themselves once games go final.</p>
          )}
        </div>
        <div className="t-sec">
          <div className="t-label">V1 data</div>
          <p className="t-note" style={{ margin: "6px 0 10px" }}>
            {lastImport
              ? `Last import ${new Date(lastImport.at).toLocaleString()} from ${lastImport.source === "live" ? "the live V1 site" : "the saved backup"}: weeks ${lastImport.imported.join(", ")}.`
              : "Not imported yet."}{" "}
            Re-importing refreshes weeks that came from V1 and never touches weeks started in V2. Grades added in V2 are kept.
          </p>
          <ImportButtons hasLive={Boolean(process.env.V1_URL)} />
        </div>
        <div className="t-sec">
          <div className="t-label">Setup</div>
          <div className="t-note" style={{ lineHeight: 1.9, marginTop: 6 }}>
            League <b>{cfg.leagueName}</b> · Sleeper ID {cfg.leagueId}
            <br />
            Season {cfg.season} · stake ${cfg.unit} per slip
            <br />
            Storage: {usingRedis ? "Upstash Redis" : "local file (dev only, won't persist on Vercel)"}
          </div>
        </div>
        <div className="t-sec">
          <SignOut />
        </div>
      </section>
    </>
  );
}
