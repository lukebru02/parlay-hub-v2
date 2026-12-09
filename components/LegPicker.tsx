"use client";
import { useMemo, useState } from "react";
import type { Game } from "@/lib/espn-parse";
import { fileBoardLeg, fileCustomLeg, removeLeg } from "@/app/actions";
import { fmtOdds, toDecimal } from "@/lib/odds";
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
  variant?: "primary" | "add" | "link";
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
    ) : (
      <button className="add" onClick={() => setOpen(true)}>+ {p.label}</button>
    );

  return (
    <>
      {trigger}
      {open && (
        <div className="scrim" onClick={close}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Pick a leg" onClick={(e) => e.stopPropagation()}>
            <div className="grab" />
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
                  <span>Game</span>
                  <select className="input" value={gameId} onChange={(e) => setGameId(e.target.value)}>
                    <option value="">Choose a game…</option>
                    {upcoming.map((g) => (
                      <option key={g.espnId} value={g.espnId}>{g.away.name} @ {g.home.name} · {kickoff(g.kickoff)}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Bet</span>
                  <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Bijan Robinson anytime TD" />
                </label>
                <label className="field">
                  <span>Odds (from DraftKings)</span>
                  <input className="input" value={odds} onChange={(e) => setOdds(e.target.value)} placeholder="+150" inputMode="numeric" />
                </label>
                {odds && !dec && <p className="small" style={{ color: "var(--loss)", marginTop: -4 }}>Use American odds, like +150 or -115.</p>}
                <button className="btn block" disabled={pending || !dec || text.trim().length < 3 || !gameId} onClick={() => run(() => fileCustomLeg(p.week, p.userId, text, Number(odds), gameId), close)}>
                  Add leg
                </button>
                <p className="tiny faint" style={{ marginBottom: 0 }}>Props get graded by the commish after the game.</p>
              </div>
            )}
            </div>
          </div>
        </div>
      )}
      <Toast />
    </>
  );
}
