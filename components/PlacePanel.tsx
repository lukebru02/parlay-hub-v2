"use client";
import { useState } from "react";
import { logPayout, markPlaced, unmarkPlaced } from "@/app/actions";
import { fmtMoney, fmtOdds, toDecimal } from "@/lib/odds";
import type { Placement } from "@/lib/types";
import { useAction } from "./useAction";

interface Props {
  week: number;
  canPlace: boolean;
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
    <section className="ticket" aria-label="Place the bet">
      <div className="t-sec">
        <div className="t-label">Build the bet</div>
        <p className="t-note" style={{ margin: "6px 0 12px" }}>
          {p.placed
            ? `Placed ${new Date(p.placed.at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}${p.placed.odds ? ` at ${fmtOdds(p.placed.odds)}` : ""} for ${fmtMoney(p.placed.stake)}.`
            : p.allFiled
              ? `${p.bookerTeam ?? "The booker"} places it. One tap loads every DraftKings leg into the bet slip.`
              : `Waiting on legs. ${p.bookerTeam ?? "The booker"} places it once everyone's filed.`}
        </p>
        <div className="btnrow stack">
          {p.dkLink && (
            <a className="btn dk" href={p.dkLink} target="_blank" rel="noopener noreferrer">
              Open slip in DraftKings
            </a>
          )}
          <button className="btn ghost" onClick={copy}>
            {copied ? "Copied" : "Copy slip text"}
          </button>
        </div>
        {p.dkLegs.length > 0 && (
          <details className="mt">
            <summary className="t-note" style={{ cursor: "pointer" }}>
              If the one-tap link misses a leg, add them one at a time
            </summary>
            <div className="btnrow mt">
              {p.dkLegs.map((l) => (
                <a key={l.href} className="btn ghost small" href={l.href} target="_blank" rel="noopener noreferrer">
                  {l.label}
                </a>
              ))}
            </div>
          </details>
        )}
        {p.customCount > 0 && (
          <p className="t-note mt">
            {p.customCount === 1 ? "1 leg was typed in" : `${p.customCount} legs were typed in`}, so {p.customCount === 1 ? "it isn't" : "they aren't"} on the DraftKings link. Add {p.customCount === 1 ? "it" : "them"} by hand.
          </p>
        )}
      </div>

      {p.canPlace && !p.placed && p.allFiled && (
        <div className="t-sec">
          <div className="t-label">{p.bookerTeam ?? "Booker"}: placed it? Log the ticket</div>
          <div className="row2 mt">
            <label className="field">
              <span>Ticket odds</span>
              <input className="input" value={odds} onChange={(e) => setOdds(e.target.value)} inputMode="numeric" />
            </label>
            <label className="field">
              <span>Stake ($)</span>
              <input className="input" value={stake} onChange={(e) => setStake(e.target.value)} inputMode="decimal" />
            </label>
          </div>
          <button
            className="btn"
            disabled={pending || !(Number(stake) > 0) || (odds !== "" && !toDecimal(odds))}
            onClick={() => run(() => markPlaced(p.week, odds === "" ? null : Number(odds), Number(stake)))}
          >
            Mark placed
          </button>
        </div>
      )}

      {p.canPlace && p.placed && (
        <div className="t-sec">
          {p.status === "cashed" && (
            <>
              <div className="t-label">It hit. What did it pay?</div>
              <div className="btnrow mt">
                <input className="input" style={{ maxWidth: 180 }} placeholder={p.placed.payout ? String(p.placed.payout) : "Total payout $"} value={payout} onChange={(e) => setPayout(e.target.value)} inputMode="decimal" />
                <button className="btn" disabled={pending || !(Number(payout) > 0)} onClick={() => run(() => logPayout(p.week, Number(payout)))}>
                  Save payout
                </button>
              </div>
            </>
          )}
          <button className="btn ghost small mt" disabled={pending} onClick={() => run(() => unmarkPlaced(p.week))}>
            Undo &ldquo;placed&rdquo;
          </button>
        </div>
      )}
      <Toast />
    </section>
  );
}
