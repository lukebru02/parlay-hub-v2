"use client";
import { useState } from "react";
import { logPayout, markPlaced, unmarkPlaced } from "@/app/actions";
import { fmtMoney, fmtOdds, toDecimal } from "@/lib/odds";
import type { Placement } from "@/lib/types";
import { useAction } from "./useAction";

interface Props {
  week: number;
  bookerTeam: string | null;
  slipText: string;
  dkLink: string | null;
  dkLegs: { label: string; href: string }[];
  customCount: number;
  combinedOdds: number | null;
  unit: number;
  placed: Placement | null;
  status: string;
  allFiled: boolean;
  editable: boolean;
}

export default function PlacePanel(p: Props) {
  const { run, pending, Toast } = useAction();
  const [copied, setCopied] = useState(false);
  const [odds, setOdds] = useState(p.combinedOdds ? String(p.combinedOdds) : "");
  const [stake, setStake] = useState(String(p.unit));
  const [payout, setPayout] = useState("");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(p.slipText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert(p.slipText);
    }
  };

  return (
    <section className="card" aria-label="Place the bet">
      <div className="card-h">
        <h2>Place the bet</h2>
        {p.placed && <span className="badge live">Placed</span>}
      </div>
      <div className="card-pad" style={{ paddingTop: 6 }}>
        <p className="small muted" style={{ margin: "0 0 12px" }}>
          {p.placed
            ? `Placed${p.placed.odds ? ` at ${fmtOdds(p.placed.odds)}` : ""} for ${fmtMoney(p.placed.stake)}.`
            : p.allFiled
              ? `${p.bookerTeam ?? "The booker"}: one tap loads every leg into DraftKings.`
              : `${p.bookerTeam ?? "The booker"} places it once every leg is in.`}
        </p>
        <div className="btn-row">
          {p.dkLink && <a className="btn dk" href={p.dkLink} target="_blank" rel="noopener noreferrer" style={{ flex: "1 1 200px" }}>Open in DraftKings</a>}
          <button className="btn secondary" onClick={copy} style={{ flex: "1 1 140px" }}>{copied ? "Copied" : "Copy slip"}</button>
        </div>
        {p.customCount > 0 && (
          <p className="tiny faint" style={{ margin: "10px 0 0" }}>
            {p.customCount === 1 ? "1 prop isn't" : `${p.customCount} props aren't`} on the DraftKings link. Add {p.customCount === 1 ? "it" : "them"} by hand.
          </p>
        )}
        {p.dkLegs.length > 1 && (
          <details className="mt">
            <summary className="small muted">Add legs one at a time instead</summary>
            <div className="btn-row mt">
              {p.dkLegs.map((l) => (
                <a key={l.href} className="btn sm outline" href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</a>
              ))}
            </div>
          </details>
        )}
      </div>

      {p.editable && !p.placed && p.allFiled && (
        <>
          <div className="divider" />
          <div className="card-pad">
            <div className="small" style={{ fontWeight: 600, marginBottom: 10 }}>Placed it? Log the ticket</div>
            <div className="grid2">
              <label className="field"><span>Ticket odds</span><input className="input num" value={odds} onChange={(e) => setOdds(e.target.value)} inputMode="numeric" /></label>
              <label className="field"><span>Stake ($)</span><input className="input num" value={stake} onChange={(e) => setStake(e.target.value)} inputMode="decimal" /></label>
            </div>
            <button className="btn block" disabled={pending || !(Number(stake) > 0) || (odds !== "" && !toDecimal(odds))} onClick={() => run(() => markPlaced(p.week, odds === "" ? null : Number(odds), Number(stake)))}>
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
