"use client";
import { adminResync, gradeLeg, setLocked } from "@/app/actions";
import type { Grade } from "@/lib/types";
import { useAction } from "./useAction";

export function GradeButtons({ week, userId, grade }: { week: number; userId: string; grade: Grade | null | undefined }) {
  const { run, pending, Toast } = useAction();
  const opts: [Grade, string][] = [
    ["win", "Win"],
    ["loss", "Loss"],
    ["push", "Push"],
  ];
  return (
    <>
      {opts.map(([g, label]) => (
        <button
          key={g}
          className={`btn small${grade === g ? "" : " ghost"}`}
          aria-pressed={grade === g}
          disabled={pending}
          onClick={() => run(() => gradeLeg(week, userId, grade === g ? null : g))}
        >
          {label}
        </button>
      ))}
      <Toast />
    </>
  );
}

export function SlipCommishBar({ week, locked }: { week: number; locked: boolean }) {
  const { run, pending, Toast } = useAction();
  return (
    <div className="btnrow">
      <button className="btn felt small" disabled={pending} onClick={() => run(() => adminResync(week))}>
        Pull fresh scores
      </button>
      <button className="btn felt small" disabled={pending} onClick={() => run(() => setLocked(week, !locked))}>
        {locked ? "Unlock slip" : "Lock slip"}
      </button>
      <Toast />
    </div>
  );
}
