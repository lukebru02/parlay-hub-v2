"use client";
import { adminResync, gradeLeg, setLocked } from "@/app/actions";
import type { Grade } from "@/lib/types";
import { useAction } from "./useAction";

export function GradeButtons({ week, userId, grade }: { week: number; userId: string; grade: Grade | null | undefined }) {
  const { run, pending, Toast } = useAction();
  const opts: [Grade, string][] = [["win", "Win"], ["loss", "Loss"], ["push", "Push"]];
  return (
    <span className="seg">
      {opts.map(([g, label]) => (
        <button key={g} className={`btn ${grade === g ? "" : "secondary"}`} aria-pressed={grade === g} disabled={pending} onClick={() => run(() => gradeLeg(week, userId, grade === g ? null : g))}>
          {label}
        </button>
      ))}
      <Toast />
    </span>
  );
}

export function SlipCommishBar({ week, locked }: { week: number; locked: boolean }) {
  const { run, pending, Toast } = useAction();
  return (
    <div className="btn-row mt">
      <button className="btn sm outline" disabled={pending} onClick={() => run(() => adminResync(week))}>Refresh scores</button>
      <button className="btn sm outline" disabled={pending} onClick={() => run(() => setLocked(week, !locked))}>{locked ? "Unlock slip" : "Lock slip"}</button>
      <Toast />
    </div>
  );
}
