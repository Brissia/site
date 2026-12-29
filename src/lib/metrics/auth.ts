import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE = "panel";
export const SESSION_DAYS = 30;

const password = () => process.env.PANEL_PASSWORD ?? "";
export const hasPassword = () => password().length >= 12;

const same = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

export const checkPassword = (value: string) => hasPassword() && same(value, password());

const sign = (expires: string) => createHmac("sha256", password()).update(`panel:${expires}`).digest("hex");

/** Changing PANEL_PASSWORD closes every open session. */
export function createSession(): string {
  const expires = String(Date.now() + SESSION_DAYS * 86_400_000);
  return `${expires}.${sign(expires)}`;
}

export function validSession(value: string | undefined): boolean {
  if (!value || !hasPassword()) return false;
  const [expires = "", signature = ""] = value.split(".");
  return same(signature, sign(expires)) && Number(expires) > Date.now();
}
