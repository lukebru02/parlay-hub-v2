"use client";
import { useState } from "react";
import { logPayout, markPlaced, unmarkPlaced } from "@/app/actions";
import { fmtMoney, fmtOdds, parseAmerican, toDecimal } from "@/lib/odds";
import OddsInput from "./OddsInput";
import type { Placement } from "@/lib/types";
import { useAction } from "./useAction";

interface Props {
  week: number;
  bookerTeam: string | null;
  combinedOdds: number | null;
  unit: number;
  placed: Placement | null;
  status: string;
  allFiled: boolean;
  editable: boolean;
}

export default function PlacePanel(p: Props) {
  const { run, pending, Toast } = useAction();
  const [odds, setOdds] = useState(p.combinedOdds ? (p.combinedOdds > 0 ? `+${p.combinedOdds}` : String(p.combinedOdds)) : "");
  const [stake, setStake] = useState(String(p.unit));
  const [payout, setPayout] = useState("");

  return (
    <section className="card" aria-label="Place the bet">
      <div className="card-h">
        <h2>Place the bet</h2>
        {p.placed && <span className="badge live">Placed</span>}
      </div>
      <div className="card-pad" style={{ paddingTop: 6 }}>
        <p className="small muted" style={{ margin: 0 }}>
          {p.placed
            ? `Placed${p.placed.odds ? ` at ${fmtOdds(p.placed.odds)}` : ""} for ${fmtMoney(p.placed.stake)}.`
            : p.allFiled
              ? `${p.bookerTeam ?? "The booker"}: every leg is in. Place it, then log the ticket below.`
              : `${p.bookerTeam ?? "The booker"} places it once every leg is in.`}
        </p>
      </div>

      {p.editable && !p.placed && p.allFiled && (
        <>
          <div className="divider" />
          <div className="card-pad">
            <div className="small" style={{ fontWeight: 600, marginBottom: 10 }}>Placed it? Log the ticket</div>
            <div className="grid2">
              <OddsInput label="Ticket odds" value={odds} onChange={setOdds} defaultSign="+" />
              <label className="field"><span>Stake ($)</span><input className="input num" value={stake} onChange={(e) => setStake(e.target.value)} inputMode="decimal" /></label>
            </div>
            <button className="btn block" disabled={pending || !(Number(stake) > 0) || (odds !== "" && !toDecimal(odds))} onClick={() => run(() => markPlaced(p.week, odds === "" ? null : parseAmerican(odds), Number(stake)))}>
              Mark as placed
            </button>
          </div>
        </>
      )}

      {p.editable && p.placed && (
        <>
          <div className="divider" />
          <div className="card-pad">
            {p.status === "cashed" && (
              <div className="btn-row" style={{ marginBottom: 10 }}>
                <input className="input num" style={{ flex: "1 1 160px" }} placeholder={p.placed.payout ? `Paid ${fmtMoney(p.placed.payout)}` : "Total payout ($)"} value={payout} onChange={(e) => setPayout(e.target.value)} inputMode="decimal" />
                <button className="btn" disabled={pending || !(Number(payout) > 0)} onClick={() => run(() => logPayout(p.week, Number(payout)))}>Save payout</button>
              </div>
            )}
            <button className="link" disabled={pending} onClick={() => run(() => unmarkPlaced(p.week))}>Undo &ldquo;placed&rdquo;</button>
          </div>
        </>
      )}
      <Toast />
    </section>
  );
}
