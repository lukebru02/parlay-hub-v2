import { NextResponse } from "next/server";
import { getConfig, getLiveWeek } from "@/lib/league";
import { aiGradeAll } from "@/lib/aigrade";

// Vercel Cron calls this daily (see vercel.json). With CRON_SECRET set, Vercel sends it as a bearer token.
export const maxDuration = 120;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const [cfg, live] = await Promise.all([getConfig(), getLiveWeek()]);
  const results = await aiGradeAll(cfg.season, live);
  return NextResponse.json({ results });
}
