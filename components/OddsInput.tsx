"use client";
import { useState } from "react";

/**
 * American odds with a +/− toggle. Phone number keypads have no minus key,
 * so the sign is a tap and the keypad only needs digits. A sign typed or
 * pasted into the box (including the typographic minus) is picked up too.
 */
export default function OddsInput({
  value,
  onChange,
  label,
  defaultSign = "-",
}: {
  value: string;
  onChange: (american: string) => void;
  label: string;
  defaultSign?: "+" | "-";
}) {
  const initialSign = /^\s*[-−–—]/.test(value) ? "-" : /^\s*\+/.test(value) ? "+" : value ? "+" : defaultSign;
  const [sign, setSign] = useState<"+" | "-">(initialSign);
  const digits = value.replace(/[^\d.]/g, "");

  const emit = (s: "+" | "-", d: string) => onChange(d ? `${s}${d}` : "");
  const onType = (raw: string) => {
    const t = raw.trim();
    let s = sign;
    if (/^[-−‒–—﹣－]/.test(t)) s = "-";
    else if (t.startsWith("+")) s = "+";
    setSign(s);
    emit(s, t.replace(/[^\d.]/g, ""));
  };
  const pick = (s: "+" | "-") => {
    setSign(s);
    emit(s, digits);
  };

  return (
    <div className="field">
      <span>{label}</span>
      <div className="odds-in">
        <div className="seg-sign" role="radiogroup" aria-label="Favorite or underdog">
          <button type="button" role="radio" aria-checked={sign === "-"} onClick={() => pick("-")} title="Favorite (minus odds)">−</button>
          <button type="button" role="radio" aria-checked={sign === "+"} onClick={() => pick("+")} title="Underdog (plus odds)">+</button>
        </div>
        <input
          className="input num"
          value={digits}
          onChange={(e) => onType(e.target.value)}
          onPaste={(e) => {
            e.preventDefault();
            onType(e.clipboardData.getData("text"));
          }}
          inputMode="numeric"
          placeholder="115"
          aria-label={`${label}, ${sign === "-" ? "minus" : "plus"}`}
        />
      </div>
    </div>
  );
}
