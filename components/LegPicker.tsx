"use client";
import { useMemo, useState } from "react";
import type { Game } from "@/lib/espn-parse";
import { fileBoardLeg, fileCustomLeg, removeLeg } from "@/app/actions";
import { fmtOdds, parseAmerican, toDecimal } from "@/lib/odds";
import OddsInput from "./OddsInput";
import Sheet from "./Sheet";
import { useAction } from "./useAction";

interface Props {
  week: number;
  games: Game[];
  /** marketKey -> team that already took it */
  taken: Record<string, string>;
  myKey: string | null;
  hasLeg: boolean;
  label: string;
  userId: string;
  team: string;
  isMe: boolean;
  /** "bet": the pick itself is the button (tap your leg to change it). */
  variant?: "primary" | "add" | "link" | "bet" | "change";
}

const kickoff = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET";

export default function LegPicker(p: Props) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"board" | "custom">("board");
  const [text, setText] = useState("");
  const [odds, setOdds] = useState("");
  const [gameId, setGameId] = useState("");
  const { run, pending, Toast } = useAction();
  const now = Date.now();
  const upcoming = useMemo(() => p.games.filter((g) => new Date(g.kickoff).getTime() > now), [p.games, now]);
  const dec = toDecimal(odds);
  const close = () => setOpen(false);

  const trigger =
    p.variant === "primary" ? (
      <button className="btn" onClick={() => setOpen(true)}>{p.label}</button>
    ) : p.variant === "link" ? (
      <button className="link" onClick={() => setOpen(true)}>{p.label}</button>
    ) : p.variant === "bet" ? (
      <button className="bet-btn" onClick={() => setOpen(true)} aria-label={`${p.label}. Tap to change`}>{p.label}</button>
    ) : p.variant === "change" ? (
      <button className="btn sm outline change-btn" onClick={() => setOpen(true)}>{p.label}</button>
    ) : (
      <button className="add" onClick={() => setOpen(true)}>+ {p.label}</button>
    );

  return (
    <>
      {trigger}
      {open && (
        <Sheet onClose={close} label="Pick a leg">
            <div className="sheet-h">
              <div>
                <div className="small faint">{p.isMe ? "Your leg" : p.team} · Week {p.week}</div>
                <h3>Pick a line</h3>
              </div>
              <div className="btn-row">
                {p.hasLeg && (
                  <button className="btn sm secondary" disabled={pending} onClick={() => run(() => removeLeg(p.week, p.userId), close)}>
                    Remove
                  </button>
                )}
                <button className="btn sm outline" onClick={close}>Done</button>
              </div>
            </div>
            <div className="seg-tabs" role="tablist">
              <button role="tab" aria-selected={tab === "board"} onClick={() => setTab("board")}>Game lines</button>
              <button role="tab" aria-selected={tab === "custom"} onClick={() => setTab("custom")}>Prop / other</button>
            </div>

            <div className="sheet-body">
            {tab === "board" && (
              <>
                {!upcoming.length && <p className="muted">No games left to bet this week.</p>}
                {upcoming.map((g) => {
                  const by = (type: string, side: string) => g.markets.find((m) => m.type === type && m.side === side);
                  const cols = [
                    ["Spread", [by("spread", g.away.abbr), by("spread", g.home.abbr)]],
                    ["Money", [by("ml", g.away.abbr), by("ml", g.home.abbr)]],
                    ["Total", [by("total", "over"), by("total", "under")]],
                  ] as const;
                  return (
                    <div className="game" key={g.espnId}>
                      <div className="game-h">
                        <b>{g.away.name} @ {g.home.name}</b>
                        <span className="tiny faint">{kickoff(g.kickoff)}</span>
                      </div>
                      {!g.markets.length ? (
                        <p className="small muted" style={{ margin: 0 }}>Lines aren&rsquo;t posted yet.</p>
                      ) : (
                        <div className="mkts">
                          {cols.map(([h]) => <div key={h} className="mkt-h">{h}</div>)}
                          {[0, 1].map((row) =>
                            cols.map(([h, ms]) => {
                              const m = ms[row];
                              if (!m) return <div key={h + row} />;
                              const key = `${m.espnId}:${m.type}:${m.side}`;
                              const takenBy = p.taken[key];
                              const mine = p.myKey === key;
                              const top =
                                m.type === "total" ? `${m.side === "over" ? "O" : "U"} ${m.line}` : m.type === "spread" ? `${m.side} ${m.line! > 0 ? "+" : ""}${m.line}` : m.side;
                              return (
                                <button
                                  key={key}
                                  className={`mkt${mine ? " mine" : ""}`}
                                  disabled={pending || (!!takenBy && !mine)}
                                  title={takenBy && !mine ? `Taken by ${takenBy}` : m.label}
                                  aria-label={`${m.label} ${fmtOdds(m.odds)}${takenBy && !mine ? `, taken by ${takenBy}` : ""}`}
                                  onClick={() => run(() => fileBoardLeg(p.week, p.userId, key), close)}
                                >
                                  <b>{top}</b>
                                  <small>{fmtOdds(m.odds)}</small>
                                </button>
                              );
                            }),
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                <p className="tiny faint">DraftKings lines, live. The price locks in when you tap. Each line can only be taken once.</p>
              </>
            )}

            {tab === "custom" && (
              <div className="card card-pad">
                <label className="field">
                  <span>Game this bet is on</span>
                  <select className="input" value={gameId} onChange={(e) => setGameId(e.target.value)}>
                    <option value="">Choose a game…</option>
                    {p.games.map((g) => (
                      <option key={g.espnId} value={g.espnId}>{g.away.name} @ {g.home.name} · {g.completed ? "final" : g.state === "in" ? "live" : kickoff(g.kickoff)}</option>
                    ))}
                  </select>
                </label>
                <p className="tiny faint" style={{ margin: "-6px 0 12px" }}>Pick the game the player or team is actually in; it&rsquo;s used to grade the bet.</p>
                <label className="field">
                  <span>Bet</span>
                  <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Bijan Robinson anytime TD" />
                </label>
                <OddsInput label="Odds (from DraftKings)" value={odds} onChange={setOdds} />
                {odds && !dec && <p className="small" style={{ color: "var(--loss)", marginTop: -4 }}>Odds are at least 100, like −115 or +150.</p>}
                <button className="btn block" disabled={pending || !dec || text.trim().length < 3 || !gameId} onClick={() => run(() => fileCustomLeg(p.week, p.userId, text, parseAmerican(odds)!, gameId), close)}>
                  Add leg
                </button>
                <p className="tiny faint" style={{ marginBottom: 0 }}>Props get graded by the commish after the game.</p>
              </div>
            )}
            </div>
        </Sheet>
      )}
      <Toast />
    </>
  );
}
