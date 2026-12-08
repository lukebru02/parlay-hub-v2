import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { Session } from "./types";

/**
 * No logins. Two cookies:
 *  - ph_me: which team this device belongs to (just a convenience; set the
 *    first time someone files a leg, changeable any time).
 *  - ph_commish: proof this device entered the commish PIN (env COMMISH_PIN).
 */
const ME = "ph_me";
const COMMISH = "ph_commish";
const YEAR = 60 * 60 * 24 * 365;

function commishToken(): string | null {
  const pin = process.env.COMMISH_PIN;
  if (!pin) return null;
  const secret = process.env.SESSION_SECRET || pin;
  return crypto.createHmac("sha256", secret).update(`commish:${pin}`).digest("base64url");
}

export async function getSession(): Promise<Session> {
  const jar = await cookies();
  const me = jar.get(ME)?.value || null;
  const tok = commishToken();
  const got = jar.get(COMMISH)?.value;
  const isCommish = Boolean(tok && got && got.length === tok.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(tok)));
  return { me, isCommish };
}

export async function setMe(userId: string | null): Promise<void> {
  const jar = await cookies();
  if (!userId) jar.delete(ME);
  else jar.set(ME, userId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: YEAR, path: "/" });
}

/** Returns an error message, or null if the PIN was right. */
export async function commishLogin(pin: string): Promise<string | null> {
  const expected = process.env.COMMISH_PIN;
  if (!expected) return "COMMISH_PIN isn't set on the server yet.";
  const a = Buffer.from(pin.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return "Wrong PIN.";
  (await cookies()).set(COMMISH, commishToken()!, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: YEAR, path: "/" });
  return null;
}

export async function commishLogout(): Promise<void> {
  (await cookies()).delete(COMMISH);
}
