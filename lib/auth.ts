import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "meeting_copilot_session";

function signature() {
  const password = process.env.APP_PASSWORD;
  if (!password) return "";
  return createHmac("sha256", password).update("meeting-copilot-session-v1").digest("hex");
}

export async function isAuthorized() {
  const expected = signature();
  if (!expected) return false;
  const jar = await cookies();
  const value = jar.get(COOKIE_NAME)?.value || "";
  const [version, supplied] = value.split(".");
  if (version !== "v1" || !supplied || supplied.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

export function createSessionToken() {
  const value = signature();
  return value ? `v1.${value}` : "";
}

export { COOKIE_NAME };
