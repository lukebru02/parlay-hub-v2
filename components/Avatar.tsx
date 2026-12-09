"use client";
import { useEffect, useRef, useState } from "react";

/** Sleeper team picture, or initials if there isn't one (or it fails to load). */
export default function Avatar({ src, name, size }: { src?: string | null; name: string; size?: "sm" }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // An image that failed before the page became interactive never fires onError, so check once mounted.
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, [src]);
  const cls = `avatar${size === "sm" ? " sm" : ""}`;
  if (src && !failed) return <img ref={ref} className={cls} src={src} alt="" loading="lazy" onError={() => setFailed(true)} />;
  const initials = name
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return <span className={cls} aria-hidden="true">{initials || "?"}</span>;
}
