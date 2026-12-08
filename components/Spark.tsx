"use client";
import { useState } from "react";

/** Tiny line of playoff % by week with a hover readout. One series, so no legend. */
export default function Spark({ points, label }: { points: { week: number; playoff: number }[]; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 120;
  const H = 32;
  if (points.length < 2) return <span className="t-note">—</span>;
  const x = (i: number) => 4 + (i * (W - 8)) / (points.length - 1);
  const y = (v: number) => 4 + (1 - v) * (H - 8);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.playoff).toFixed(1)}`).join("");
  const h = hover != null ? points[hover] : points[points.length - 1];
  const hi = hover ?? points.length - 1;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <svg
        className="spark"
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${label} playoff odds by week: ${points.map((p) => `week ${p.week} ${Math.round(p.playoff * 100)}%`).join(", ")}`}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const i = Math.round(((e.clientX - r.left - 4) / (r.width - 8)) * (points.length - 1));
          setHover(Math.max(0, Math.min(points.length - 1, i)));
        }}
      >
        <line x1={4} x2={W - 4} y1={y(0.5)} y2={y(0.5)} stroke="var(--paper-edge)" strokeDasharray="2 3" />
        <path d={d} fill="none" stroke="var(--blue)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {hover != null && <line x1={x(hi)} x2={x(hi)} y1={2} y2={H - 2} stroke="var(--ink-soft)" strokeWidth={1} />}
        <circle cx={x(hi)} cy={y(h.playoff)} r={4} fill="var(--blue)" stroke="var(--paper)" strokeWidth={2} />
      </svg>
      <span className="t-note" style={{ minWidth: 70, fontFamily: "var(--mono)" }}>
        {hover != null ? `wk ${h.week}: ${Math.round(h.playoff * 100)}%` : ""}
      </span>
    </div>
  );
}
