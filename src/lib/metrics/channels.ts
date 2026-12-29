/**
 * Channels: the answer to "where did this person come from?".
 * A short link names its channel; without one, it is worked out from the referrer.
 * `code` is the ending of the short link: /l/growth-li is LinkedIn.
 */
export const channels = [
  { name: "LinkedIn", code: "li", source: "linkedin", medium: "social", hosts: ["linkedin.com", "lnkd.in", "com.linkedin.android"] },
  { name: "Instagram", code: "ig", source: "instagram", medium: "social", hosts: ["instagram.com", "com.instagram.android"] },
  { name: "WhatsApp", code: "wa", source: "whatsapp", medium: "message", hosts: ["whatsapp.com", "wa.me", "com.whatsapp"] },
  { name: "Newsletter", code: "nl", source: "newsletter", medium: "email", hosts: ["kit.com", "convertkit.com", "kit-mail.com"] },
  { name: "X", code: "x", source: "x", medium: "social", hosts: ["x.com", "twitter.com", "t.co"] },
  { name: "Facebook", code: "fb", source: "facebook", medium: "social", hosts: ["facebook.com", "fb.com", "com.facebook.katana"] },
  { name: "TikTok", code: "tt", source: "tiktok", medium: "social", hosts: ["tiktok.com"] },
  { name: "YouTube", code: "yt", source: "youtube", medium: "social", hosts: ["youtube.com", "youtu.be"] },
] as const;

export type Channel = (typeof channels)[number];

/** People who type the address, use a bookmark, or arrive without any sign of origin. */
export const DIRECT = "Directo";

/** Always listed in the panel, even with zero visits. Any other channel appears once it brings someone. */
export const mainChannels: string[] = ["LinkedIn", "Instagram", DIRECT, "Newsletter"];

/**
 * Permanent links to the homepage, one per network: /l/linkedin, /l/instagram, /l/newsletter.
 * For the profile or bio. They need no setup and cannot clash with created links, which end in a channel code.
 */
export const FIXED_PIECE = "Link fijo";
export const fixedLinks = channels
  .filter((c) => mainChannels.includes(c.name))
  .map((c) => ({ slug: c.source as string, channel: c.name as string, destination: "/", piece: FIXED_PIECE }));
export const SEARCH = "Buscadores";
export const ASSISTANTS = "Asistentes de IA";
export const OTHER = "Otros sitios";

const matches = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

const searchHost = /(^|\.)(google|bing|duckduckgo|ecosia|yahoo|yandex|startpage|qwant)\.[a-z.]+$|^search\.brave\.com$|googlequicksearchbox/;
const assistantHost = /(^|\.)(chatgpt\.com|chat\.openai\.com|claude\.ai|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com)$/;

/** Hostname of a referrer. Android apps send "android-app://com.linkedin.android/". */
export function hostOf(referrer: string): string {
  try {
    return new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** Undefined means "no signal": a direct visit, or a page opened from inside the site. */
export function channelOf(source: string, referrerHost: string): string | undefined {
  const s = source.trim().toLowerCase();
  if (s) {
    const known = channels.find((c) => c.source === s || c.name.toLowerCase() === s || c.hosts.some((h) => matches(s, h)));
    if (known) return known.name;
    if (assistantHost.test(s)) return ASSISTANTS;
    if (/^(google|bing)$/.test(s)) return SEARCH;
    return OTHER;
  }
  if (!referrerHost) return undefined;
  const known = channels.find((c) => c.hosts.some((h) => matches(referrerHost, h)));
  if (known) return known.name;
  // Before search: gemini.google.com is an assistant, not a search engine.
  if (assistantHost.test(referrerHost)) return ASSISTANTS;
  if (searchHost.test(referrerHost)) return SEARCH;
  return OTHER;
}
