"use client";
import { useState } from "react";

/** Sleeper team picture, or initials if there isn't one (or it fails to load). */
export default function Avatar({ src, name, size }: { src?: string | null; name: string; size?: "sm" }) {
  const [failed, setFailed] = useState(false);
  const cls = `avatar${size === "sm" ? " sm" : ""}`;
  if (src && !failed) return <img className={cls} src={src} alt="" loading="lazy" onError={() => setFailed(true)} />;
  const initials = name
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return <span className={cls} aria-hidden="true">{initials || "?"}</span>;
}
