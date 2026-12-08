"use client";
import { useMemo, useState } from "react";
import type { Game } from "@/lib/espn-parse";
import { fileBoardLeg, fileCustomLeg, removeLeg } from "@/app/actions";
import { fmtOdds, toDecimal } from "@/lib/odds";
import { useAction } from "./useAction";

interface Props {
  week: number;
  games: Game[];
  /** marketKey -> team name that already took it */
  taken: Record<string, string>;
  myKey: string | null;
  hasLeg: boolean;
  label: string;
  /** The team whose leg this is. */
  userId: string;
  team: string;
  isMe: boolean;
  variant?: "primary" | "inline";
}

const kickoffFmt = (iso: string) =>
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

  const pick = (key: string) => run(() => fileBoardLeg(p.week, p.userId, key), () => setOpen(false));
  const submitCustom = () => run(() => fileCustomLeg(p.week, p.userId, text, Number(odds), gameId), () => setOpen(false));

  return (
    <>
      {p.variant === "primary" ? (
        <button className="btn amber" onClick={() => setOpen(true)}>
          {p.label}
        </button>
      ) : (
        <button className={p.hasLeg ? "change" : "addleg"} onClick={() => setOpen(true)}>
          {p.label}
        </button>
      )}
      {open && (
        <div className="scrim" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Pick your leg" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <div>
                <div className="t-label">{p.isMe ? "Your leg" : `Leg for ${p.team}`} · week {p.week}</div>
                <div className="t-mid">Tap a line to file it</div>
              </div>
              <span className="btnrow">
                {p.hasLeg && (
                  <button className="btn ghost small" disabled={pending} onClick={() => run(() => removeLeg(p.week, p.userId), () => setOpen(false))}>
                    Remove leg
                  </button>
                )}
                <button className="btn ghost small" onClick={() => setOpen(false)}>
                  Close
                </button>
              </span>
            </div>
            <div className="tabs" role="tablist">
              <button className="tab" role="tab" aria-selected={tab === "board"} onClick={() => setTab("board")}>
                DraftKings board
              </button>
              <button className="tab" role="tab" aria-selected={tab === "custom"} onClick={() => setTab("custom")}>
                Custom / prop
              </button>
            </div>

            {tab === "board" && (
              <>
                {!upcoming.length && <p className="t-note">No games left to bet this week.</p>}
                {upcoming.map((g) => {
                  const by = (type: string, side: string) => g.markets.find((m) => m.type === type && m.side === side);
                  const cols: [string, ReturnType<typeof by>[]][] = [
                    ["Spread", [by("spread", g.away.abbr), by("spread", g.home.abbr)]],
                    ["Moneyline", [by("ml", g.away.abbr), by("ml", g.home.abbr)]],
                    ["Total", [by("total", "over"), by("total", "under")]],
                  ];
                  return (
                    <div className="game" key={g.espnId}>
                      <div className="game-top">
                        <span className="game-name">
                          {g.away.abbr} @ {g.home.abbr}
                        </span>
                        <span className="game-time">{kickoffFmt(g.kickoff)}</span>
                      </div>
                      {!g.markets.length ? (
                        <p className="t-note">No lines posted yet. Use Custom, or check back.</p>
                      ) : (
                        <div className="mkts">
                          {cols.map(([h]) => (
                            <div key={h} className="mkt-h">
                              {h}
                            </div>
                          ))}
                          {[0, 1].map((row) =>
                            cols.map(([h, ms]) => {
                              const m = ms[row];
                              if (!m) return <div key={h + row} />;
                              const key = `${m.espnId}:${m.type}:${m.side}`;
                              const takenBy = p.taken[key];
                              const mine = p.myKey === key;
                              const top =
                                m.type === "total"
                                  ? `${m.side === "over" ? "O" : "U"} ${m.line}`
                                  : m.type === "spread"
                                    ? `${m.side} ${m.line! > 0 ? "+" : ""}${m.line}`
                                    : m.side;
                              return (
                                <button
                                  key={key}
                                  className={`mkt${mine ? " mine" : ""}`}
                                  disabled={pending || (!!takenBy && !mine)}
                                  title={takenBy && !mine ? `Taken by ${takenBy}` : m.label}
                                  aria-label={`${m.label} ${fmtOdds(m.odds)}${takenBy && !mine ? `, taken by ${takenBy}` : ""}`}
                                  onClick={() => pick(key)}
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
                <p className="t-note">
                  Odds are DraftKings&rsquo; current lines and get saved the moment you tap. Lines nobody can share: one person per side.
                </p>
              </>
            )}

            {tab === "custom" && (
              <div>
                <p className="t-note" style={{ marginTop: 0 }}>
                  For props and anything not on the board. Copy the odds from DraftKings. The commish grades custom legs.
                </p>
                <label className="field">
                  <span>Game</span>
                  <select className="input" value={gameId} onChange={(e) => setGameId(e.target.value)}>
                    <option value="">Pick the game…</option>
                    {upcoming.map((g) => (
                      <option key={g.espnId} value={g.espnId}>
                        {g.away.abbr} @ {g.home.abbr} · {kickoffFmt(g.kickoff)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>The bet</span>
                  <textarea className="input" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Bijan Robinson anytime TD" />
                </label>
                <label className="field">
                  <span>American odds</span>
                  <input className="input" value={odds} onChange={(e) => setOdds(e.target.value)} placeholder="+150" inputMode="numeric" />
                </label>
                <p className="t-note" style={{ color: odds && !dec ? "var(--loss)" : undefined }}>
                  {odds ? (dec ? `Decimal ${dec.toFixed(3)}` : "Odds go in as +150 or -115") : " "}
                </p>
                <button className="btn" disabled={pending || !dec || text.trim().length < 3 || !gameId} onClick={submitCustom}>
                  File this leg
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      <Toast />
    </>
  );
}
