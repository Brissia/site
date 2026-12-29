import { createHmac } from "node:crypto";

const BOT =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|facebookcatalog|meta-external|whatsapp\/|telegram|skypeuri|embedly|headless|lighthouse|curl|wget|python|axios|node-fetch|go-http|okhttp|java\/|monitor|uptime|scanner|validator/i;

/** Crawlers and the robots that build link previews in LinkedIn, WhatsApp or Slack. */
export const isBot = (headers: Headers) => {
  const agent = headers.get("user-agent") ?? "";
  return agent.length < 20 || BOT.test(agent);
};

/**
 * An anonymous code for "the same person, today". It mixes address and browser
 * with a key that changes every day, so nobody can be followed from one day to
 * the next. The address itself is never stored.
 */
export function visitorOf(headers: Headers): string {
  const ip = headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const day = new Date().toISOString().slice(0, 10);
  const key = createHmac("sha256", process.env.DATABASE_URL || process.env.POSTGRES_URL || "local").update(day).digest();
  return createHmac("sha256", key).update(`${ip}|${headers.get("user-agent") ?? ""}`).digest("hex").slice(0, 24);
}

export function deviceOf(headers: Headers): string {
  const agent = headers.get("user-agent") ?? "";
  if (/ipad|tablet/i.test(agent)) return "Tablet";
  return /mobi|iphone|android/i.test(agent) ? "Celular" : "Computadora";
}

/** Approximate place, worked out by Vercel from the connection. The address itself is not kept. */
export const countryOf = (headers: Headers) => headers.get("x-vercel-ip-country");

export function cityOf(headers: Headers): string | null {
  const city = headers.get("x-vercel-ip-city");
  if (!city) return null;
  try {
    return decodeURIComponent(city).slice(0, 100);
  } catch {
    return null;
  }
}

/** First language of the browser, without the region: "es-BO,es;q=0.9" is "es". */
export const languageOf = (headers: Headers) =>
  /^\s*([a-z]{2,3})(?=[-,;\s]|$)/i.exec(headers.get("accept-language") ?? "")?.[1].toLowerCase() ?? null;

/** Preview deployments share the database, so they never write visits. */
export const recording = process.env.VERCEL_ENV !== "preview";
