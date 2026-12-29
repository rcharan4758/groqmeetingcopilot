import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "meeting_copilot_session";
export const SESSION_SECONDS = 60 * 60 * 12;

function signature(payload: string, password: string) {
  return createHmac("sha256", password).update("meeting-copilot-session:" + payload).digest("hex");
}

export async function isAuthorized() {
  const password = process.env.APP_PASSWORD;
  if (!password) return false;
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value || "";
  const parts = token.split(".");
  if (parts.length !== 4) return false;
  const [version, expiry, nonce, supplied] = parts;
  if (version !== "v2" || !/^\d{1,12}$/.test(expiry) || !/^[a-f0-9]{32}$/.test(nonce) || !/^[a-f0-9]{64}$/.test(supplied)) return false;
  if (Number(expiry) <= Math.floor(Date.now() / 1000)) return false;
  const expected = signature([version, expiry, nonce].join("."), password);
  return timingSafeEqual(Buffer.from(supplied, "hex"), Buffer.from(expected, "hex"));
}

export function createSessionToken() {
  const password = process.env.APP_PASSWORD;
  if (!password) return "";
  const expiry = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const payload = `v2.${expiry}.${randomBytes(16).toString("hex")}`;
  return `${payload}.${signature(payload, password)}`;
}

export { COOKIE_NAME };
