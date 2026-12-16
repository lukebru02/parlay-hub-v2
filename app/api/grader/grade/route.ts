import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { graderAuthorized } from "@/lib/grader-auth";
import { getConfig } from "@/lib/league";
import { kv } from "@/lib/store";
import { weekKey } from "@/lib/weeks";
import type { WeekDoc } from "@/lib/types";

const Body = z.object({
  week: z.number().int().min(1).max(18),
  userId: z.string().min(1),
  /** null = couldn't decide; leaves it for the commish with the note. */
  grade: z.enum(["win", "loss", "push"]).nullable(),
  reading: z.string().min(1).max(160),
  confidence: z.enum(["high", "medium", "low"]),
  evidence: z.string().max(300).optional(),
  problem: z.string().max(300).optional(),
});

/**
 * For the weekly grader: record how a typed-in leg was read and its result.
 * Never overwrites a grade that's already set (the commish's call stands).
 */
export async function POST(req: Request) {
  if (!graderAuthorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, { status: 400 });
  const b = parsed.data;
  const cfg = await getConfig();
  const key = weekKey(cfg.season, b.week);
  const doc = await kv.get<WeekDoc>(key);
  const leg = doc?.legs[b.userId];
  if (!doc || !leg) return NextResponse.json({ error: "no such leg" }, { status: 404 });
  if (leg.grade) return NextResponse.json({ ok: true, unchanged: true, grade: leg.grade, note: "already graded" });
  if (leg.market) return NextResponse.json({ error: "preset lines grade themselves" }, { status: 400 });

  leg.ai = {
    reading: b.reading,
    confidence: b.confidence,
    at: Date.now(),
    ...(b.evidence ? { evidence: b.evidence } : {}),
    ...(b.grade ? {} : { problem: b.problem ?? "Couldn't confirm the result." }),
  };
  if (b.grade) {
    leg.grade = b.grade;
    leg.gradedBy = "ai";
  }
  await kv.set(key, doc);
  revalidatePath("/", "layout");
  return NextResponse.json({ ok: true, week: b.week, userId: b.userId, grade: leg.grade ?? null });
}
