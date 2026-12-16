"use server";

import { revalidatePath } from "next/cache";
import { commishLogin, commishLogout, getSession, setMe } from "@/lib/auth";
import { scoreboard } from "@/lib/espn";
import { marketKey } from "@/lib/espn-parse";
import { checkFile, legLocked } from "@/lib/rules";
import { loadWeek, saveWeek } from "@/lib/weeks";
import { importV1 } from "@/lib/import";
import { aiGradeAll } from "@/lib/aigrade";
import { aiConfigured } from "@/lib/interpret";
import { getConfig } from "@/lib/league";
import { getLiveWeek } from "@/lib/league";
import type { Grade, Leg } from "@/lib/types";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const fail = (error: string): ActionResult => ({ ok: false, error });

function refresh(week?: number) {
  if (week) revalidatePath(`/week/${week}`);
  revalidatePath("/", "layout");
}

async function currentWeekOnly(week: number, isCommish: boolean): Promise<string | null> {
  if (isCommish) return null;
  return week === (await getLiveWeek()) ? null : "Only this week's slip takes legs.";
}

async function guard(fn: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await fn();
  } catch (e) {
    return fail((e as Error).message || "Something went wrong.");
  }
}

/* ---------- "this is me" ---------- */

export async function chooseMe(userId: string | null): Promise<ActionResult> {
  await setMe(userId || null);
  refresh();
  return { ok: true };
}

/* ---------- legs (no login: anyone can file for a team on the slip) ---------- */

export async function fileBoardLeg(week: number, userId: string, key: string): Promise<ActionResult> {
  return guard(async () => {
    const s = await getSession();
    const closed = await currentWeekOnly(week, s.isCommish);
    if (closed) return fail(closed);
    const { doc } = await loadWeek(week);
    if (!doc) return fail("This week isn't open.");
    // Re-read the board so the saved odds are the real current price.
    const games = await scoreboard(doc.season, week, true);
    const market = games.flatMap((g) => g.markets).find((m) => marketKey(m) === key);
    if (!market) return fail("That line just came off the board. Refresh and pick again.");
    const err = checkFile(doc, userId, { kind: "board", market }, Date.now(), s.isCommish);
    if (err) return fail(err);
    const { label, odds, ...m } = market;
    doc.legs[userId] = { leg: label, odds, book: "DK", at: Date.now(), source: "dk", market: m, grade: null, filedBy: s.me };
    await saveWeek(doc);
    if (!s.me) await setMe(userId);
    refresh(week);
    return { ok: true, message: `Filed ${label} (${odds > 0 ? "+" : ""}${odds})` };
  });
}

export async function fileCustomLeg(week: number, userId: string, text: string, odds: number, espnId: string): Promise<ActionResult> {
  return guard(async () => {
    const s = await getSession();
    const closed = await currentWeekOnly(week, s.isCommish);
    if (closed) return fail(closed);
    const { doc } = await loadWeek(week);
    if (!doc) return fail("This week isn't open.");
    const games = await scoreboard(doc.season, week, true);
    const game = games.find((g) => g.espnId === espnId);
    if (!game) return fail("Pick the game this bet is on.");
    const err = checkFile(doc, userId, { kind: "custom", text, odds, game }, Date.now(), s.isCommish);
    if (err) return fail(err);
    const leg: Leg = {
      leg: text.trim().slice(0, 120),
      odds: Math.round(odds),
      book: "custom",
      at: Date.now(),
      source: "custom",
      espnId: game.espnId,
      kickoff: game.kickoff,
      grade: null,
      filedBy: s.me,
    };
    doc.legs[userId] = leg;
    await saveWeek(doc);
    if (!s.me) await setMe(userId);
    refresh(week);
    return { ok: true, message: "Custom leg filed. The commish grades this one." };
  });
}

export async function removeLeg(week: number, userId: string): Promise<ActionResult> {
  return guard(async () => {
    const s = await getSession();
    const closed = await currentWeekOnly(week, s.isCommish);
    if (closed) return fail(closed);
    const { doc } = await loadWeek(week);
    const leg = doc?.legs[userId];
    if (!doc || !leg) return fail("No leg to remove.");
    if ((doc.placed || doc.locked) && !s.isCommish) return fail("The slip is locked in.");
    if (legLocked(leg, Date.now()) && !s.isCommish) return fail("That game already kicked off.");
    delete doc.legs[userId];
    await saveWeek(doc);
    refresh(week);
    return { ok: true, message: "Leg removed." };
  });
}

/* ---------- placing (the booker does this; no login needed) ---------- */

export async function markPlaced(week: number, odds: number | null, stake: number): Promise<ActionResult> {
  return guard(async () => {
    const s = await getSession();
    const { doc } = await loadWeek(week);
    if (!doc) return fail("No slip.");
    if (odds != null && (!Number.isFinite(odds) || Math.abs(odds) < 100)) return fail("Ticket odds go in like +25000.");
    if (!(stake > 0)) return fail("Stake has to be more than $0.");
    doc.placed = { at: Date.now(), by: s.me ?? doc.bookerId ?? "", odds, stake, payout: doc.placed?.payout ?? null };
    await saveWeek(doc);
    refresh(week);
    return { ok: true, message: "Marked placed. Good luck." };
  });
}

export async function unmarkPlaced(week: number): Promise<ActionResult> {
  return guard(async () => {
    const { doc } = await loadWeek(week);
    if (!doc) return fail("No slip.");
    doc.placed = null;
    await saveWeek(doc);
    refresh(week);
    return { ok: true };
  });
}

export async function logPayout(week: number, payout: number): Promise<ActionResult> {
  return guard(async () => {
    const { doc } = await loadWeek(week);
    if (!doc?.placed) return fail("Mark it placed first.");
    doc.placed.payout = payout;
    await saveWeek(doc);
    refresh(week);
    return { ok: true, message: "Payout saved." };
  });
}

/* ---------- commish (PIN from the server's COMMISH_PIN) ---------- */

async function commishOnly(fn: () => Promise<ActionResult>): Promise<ActionResult> {
  return guard(async () => {
    if (!(await getSession()).isCommish) return fail("Commish only. Enter the PIN on the Commish page.");
    return fn();
  });
}

export async function commishSignIn(_: unknown, form: FormData): Promise<ActionResult> {
  const err = await commishLogin(String(form.get("pin") || ""));
  if (err) return fail(err);
  refresh();
  return { ok: true, message: "Commish tools unlocked on this device." };
}

export async function commishSignOut(): Promise<void> {
  await commishLogout();
  refresh();
}

export async function gradeLeg(week: number, userId: string, grade: Grade | null): Promise<ActionResult> {
  return commishOnly(async () => {
    const { doc } = await loadWeek(week);
    const leg = doc?.legs[userId];
    if (!doc || !leg) return fail("No leg there.");
    leg.grade = grade;
    leg.gradedBy = grade ? "commish" : undefined;
    await saveWeek(doc);
    refresh(week);
    return { ok: true };
  });
}

export async function setLocked(week: number, locked: boolean): Promise<ActionResult> {
  return commishOnly(async () => {
    const { doc } = await loadWeek(week);
    if (!doc) return fail("No slip.");
    doc.locked = locked;
    await saveWeek(doc);
    refresh(week);
    return { ok: true, message: locked ? "Slip locked." : "Slip unlocked." };
  });
}

export async function adminImport(source: "bundle" | "live"): Promise<ActionResult> {
  return commishOnly(async () => {
    const r = await importV1(source);
    refresh();
    return { ok: true, message: `Imported weeks ${r.imported.join(", ") || "none"}${r.skipped.length ? `; kept V2 weeks ${r.skipped.join(", ")}` : ""}.` };
  });
}

export async function adminAiGrade(): Promise<ActionResult> {
  return commishOnly(async () => {
    const [cfg, live] = await Promise.all([getConfig(), getLiveWeek()]);
    if (!aiConfigured()) return fail("Add ANTHROPIC_API_KEY in Vercel first.");
    const results = await aiGradeAll(cfg.season, live);
    refresh();
    if (!results.length) return { ok: true, message: "No typed-in legs waiting on a result." };
    return {
      ok: true,
      message: results.map((r) => `Week ${r.week}: ${r.skipped ? r.skipped : `${r.graded} graded${r.needsCommish ? `, ${r.needsCommish} left for you` : ""}`}`).join(" · "),
    };
  });
}

export async function adminResync(week: number): Promise<ActionResult> {
  return commishOnly(async () => {
    await loadWeek(week, { force: true });
    refresh(week);
    return { ok: true, message: "Pulled fresh scores." };
  });
}
