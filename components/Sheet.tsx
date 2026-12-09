"use client";
import { useEffect, useRef } from "react";

/**
 * Bottom sheet that behaves like a phone's: slides up when opened, and can be
 * dragged down to close from the handle/header, or from the list once it's
 * scrolled to the top. A short drag snaps back; a long drag or a flick closes.
 * Tapping outside or pressing Escape closes it too.
 */
export default function Sheet({ onClose, label, children }: { onClose: () => void; label: string; children: React.ReactNode }) {
  const scrimRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const sheet = sheetRef.current!;
    const scrim = scrimRef.current!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduce) sheet.animate([{ transform: "translateY(100%)" }, { transform: "translateY(0)" }], { duration: 240, easing: "cubic-bezier(.2,.8,.2,1)" });

    let startY = 0, lastY = 0, lastT = 0, vel = 0, dy = 0;
    let armed = false, dragging = false, closing = false;

    const dismiss = () => {
      if (closing) return;
      closing = true;
      if (reduce) return closeRef.current();
      sheet.style.transition = "transform .18s ease-in";
      sheet.style.transform = "translateY(100%)";
      scrim.style.transition = "background-color .18s ease-in";
      scrim.style.backgroundColor = "rgba(8,10,15,0)";
      setTimeout(() => closeRef.current(), 170);
    };
    const reset = () => {
      sheet.style.transition = "transform .22s cubic-bezier(.2,.8,.2,1)";
      sheet.style.transform = "";
      scrim.style.transition = "background-color .22s";
      scrim.style.backgroundColor = "";
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || closing) return;
      const t = e.target as HTMLElement;
      const body = sheet.querySelector<HTMLElement>(".sheet-body");
      // Don't hijack text fields, and let the list scroll unless it's already at the top.
      armed = !t.closest("input, textarea, select") && !(body && body.contains(t) && body.scrollTop > 0);
      startY = lastY = e.touches[0].clientY;
      lastT = e.timeStamp;
      vel = 0;
      dy = 0;
      dragging = false;
    };
    const onMove = (e: TouchEvent) => {
      if (!armed) return;
      const y = e.touches[0].clientY;
      const d = y - startY;
      if (!dragging) {
        if (d > 6) {
          dragging = true;
          sheet.style.transition = "none";
          scrim.style.transition = "none";
        } else if (d < -6) {
          armed = false; // an upward swipe is a scroll
          return;
        } else return;
      }
      e.preventDefault();
      dy = Math.max(0, d);
      const dt = e.timeStamp - lastT;
      if (dt > 0) vel = (y - lastY) / dt;
      lastY = y;
      lastT = e.timeStamp;
      sheet.style.transform = `translateY(${dy}px)`;
      scrim.style.backgroundColor = `rgba(8,10,15,${(0.45 * Math.max(0, 1 - dy / sheet.offsetHeight)).toFixed(3)})`;
    };
    const onEnd = () => {
      if (!dragging) return;
      dragging = false;
      armed = false;
      if (dy > Math.min(140, sheet.offsetHeight * 0.25) || (vel > 0.5 && dy > 30)) dismiss();
      else reset();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && dismiss();

    sheet.addEventListener("touchstart", onStart, { passive: true });
    sheet.addEventListener("touchmove", onMove, { passive: false });
    sheet.addEventListener("touchend", onEnd);
    sheet.addEventListener("touchcancel", onEnd);
    window.addEventListener("keydown", onKey);
    (sheet as HTMLDivElement & { dismiss?: () => void }).dismiss = dismiss;
    return () => {
      sheet.removeEventListener("touchstart", onStart);
      sheet.removeEventListener("touchmove", onMove);
      sheet.removeEventListener("touchend", onEnd);
      sheet.removeEventListener("touchcancel", onEnd);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const closeAnimated = () => (sheetRef.current as (HTMLDivElement & { dismiss?: () => void }) | null)?.dismiss?.() ?? onClose();

  return (
    <div className="scrim" ref={scrimRef} onClick={closeAnimated}>
      <div className="sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <div className="grab" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
