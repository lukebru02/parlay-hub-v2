import Link from "next/link";
import { getConfig } from "@/lib/league";
import { ensureBootstrapped } from "@/lib/import";
import { allWeeks } from "@/lib/weeks";
import { slipLegs, summarizeSlip } from "@/lib/stats";
import { fmtMoney, fmtOdds, toAmerican } from "@/lib/odds";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  await ensureBootstrapped();
  const cfg = await getConfig();
  const weeks = (await allWeeks(cfg.season)).filter((w) => Object.keys(w.legs).length).reverse();
  return (
    <>
      <div className="eyebrow">Season {cfg.season}</div>
      <h1 className="h1">EVERY SLIP</h1>
      <p className="sub" style={{ marginBottom: 14 }}>
        Tap a week to see the full slip.
      </p>
      {weeks.map((w) => {
        const s = summarizeSlip(w, cfg.unit);
        const legs = slipLegs(w);
        const killers = legs.filter((x) => x.leg?.grade === "loss");
        const booker = w.standings.find((x) => x.userId === w.bookerId)?.team;
        return (
          <Link key={w.pickWeek} href={`/week/${w.pickWeek}`} className="ticket" style={{ display: "block", textDecoration: "none" }}>
            <div className="t-sec" style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
              <div style={{ minWidth: 0 }}>
                <div className="t-label">Week {w.pickWeek}</div>
                <div className="t-mid" style={{ marginTop: 2 }}>
                  {s.legs} legs @ {s.dec ? fmtOdds(toAmerican(s.dec)) : "—"}
                </div>
                <div className="t-note">
                  Booked by {booker ?? "—"}
                  {s.net != null ? ` · ${fmtMoney(s.net, true)}` : ""}
                </div>
                {killers.length > 0 && (
                  <div className="t-note" style={{ marginTop: 4 }}>
                    {killers.length === 1 ? "Killed by " : `${killers.length} losers: `}
                    {killers.map((k) => `${k.member.team} (${k.leg!.leg})`).join(", ")}
                  </div>
                )}
              </div>
              <span className={`stamp ${s.status === "cashed" ? "cashed" : s.status === "busted" ? "busted" : "placed"}`}>
                {s.status === "cashed" ? "CASHED" : s.status === "busted" ? "BUSTED" : "LIVE"}
              </span>
            </div>
          </Link>
        );
      })}
    </>
  );
}
