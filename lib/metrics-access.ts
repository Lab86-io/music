import { createHash, timingSafeEqual } from "node:crypto";

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Checks an HTTP Basic header. Any user name works. Without a password set, nobody gets in. */
export function canSeeMetrics(authorization: string | null): boolean {
  const password = process.env.METRICS_PASSWORD;
  if (!password || !authorization?.startsWith("Basic ")) return false;
  const login = Buffer.from(authorization.slice(6), "base64").toString("utf8");
  return timingSafeEqual(digest(login.slice(login.indexOf(":") + 1)), digest(password));
}
