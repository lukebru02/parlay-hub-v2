import "server-only";
import crypto from "node:crypto";

/** The weekly grader authenticates with the commish PIN in an x-commish-pin header. */
export function graderAuthorized(req: Request): boolean {
  const pin = process.env.COMMISH_PIN;
  const got = req.headers.get("x-commish-pin") ?? "";
  if (!pin || !got) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(pin);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
