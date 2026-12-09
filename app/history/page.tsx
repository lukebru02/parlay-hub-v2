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
      <div className="ph"><div><h1>History</h1><p>Every slip this season</p></div></div>
      <section className="card">
        <ul className="list">
          {weeks.map((w) => {
            const s = summarizeSlip(w, cfg.unit);
            const killers = slipLegs(w).filter((x) => x.leg?.grade === "loss");
            const booker = w.standings.find((x) => x.userId === w.bookerId)?.name;
            const badge = s.status === "cashed" ? ["win", "Cashed"] : s.status === "busted" ? ["loss", "Busted"] : ["live", "In play"];
            return (
              <li key={w.pickWeek}>
                <Link href={`/week/${w.pickWeek}`} className="li" style={{ display: "flex" }}>
                  <div className="li-main">
                    <div className="li-title">
                      <span>Week {w.pickWeek}</span>
                      <span className="faint num">{s.legs} legs · {s.dec ? fmtOdds(toAmerican(s.dec)) : "—"}</span>
                    </div>
                    <div className="li-sub">
                      {booker ? `${booker} booked it` : ""}
                      {s.net != null ? ` · ${fmtMoney(s.net, true)}` : ""}
                    </div>
                    {killers.length > 0 && (
                      <div className="li-meta">
                        {killers.length === 1 ? "Killed by " : `${killers.length} losses: `}
                        {killers.map((k) => `${k.member.name} (${k.leg!.leg})`).join(", ")}
                      </div>
                    )}
                  </div>
                  <span className={`badge ${badge[0]}`}>{badge[1]}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
