import type { NextRequest } from "next/server";
import { COOKIE, validSession } from "@/lib/metrics/auth";
import { channelOf, DIRECT, hostOf } from "@/lib/metrics/channels";
import { hasDatabase, sql } from "@/lib/metrics/db";
import { cityOf, countryOf, deviceOf, isBot, languageOf, recording, visitorOf } from "@/lib/metrics/visitor";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** "salida" is a click towards another site. The other three count as results. */
const GOALS = new Set(["suscripcion", "descarga", "contacto", "salida"]);

const text = (value: unknown, max = 200) => (typeof value === "string" ? value.slice(0, max) : "");
const whole = (value: unknown, max: number) => Math.min(max, Math.max(0, Math.round(Number(value) || 0)));

const done = () => new Response(null, { status: 204 });

/** Receives visits, reading time and results from src/components/analytics.tsx. */
export async function POST(request: NextRequest) {
  const { headers } = request;
  if (!hasDatabase || !recording || isBot(headers)) return done();
  // Only this site may write, and Brissia's own visits do not count while her panel is open.
  const origin = headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== headers.get("host")) return new Response(null, { status: 403 });
  if (validSession(request.cookies.get(COOKIE)?.value)) return done();

  const raw = await request.text();
  if (raw.length > 4000) return new Response(null, { status: 413 });
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    return new Response(null, { status: 400 });
  }

  const visitor = visitorOf(headers);
  const id = text(body.id, 36);
  const path = text(body.path, 300);

  try {
    if (body.type === "leave" && UUID.test(id)) {
      await sql(
        `update events set seconds = greatest(seconds, $2::int), scroll = greatest(scroll, $3::int)
         where id = $1::uuid and visitor = $4 and kind = 'view'`,
        [id, whole(body.seconds, 3600), whole(body.scroll, 100), visitor],
      );
    } else if (path.startsWith("/") && ((body.type === "view" && UUID.test(id)) || (body.type === "goal" && GOALS.has(text(body.name))))) {
      const view = body.type === "view";
      const host = hostOf(text(body.referrer, 500));
      const referrer = host === hostOf(origin) ? "" : host;
      let channel = view ? channelOf(text(body.source), referrer) : undefined;
      let campaign = text(body.campaign) || null;
      let link = text(body.link, 80) || null;
      if (!channel) {
        // No signal of its own: keep the channel that brought this person earlier today.
        const [earlier] = await sql<{ channel: string; campaign: string | null; link: string | null }>(
          `select channel, campaign, link from events
           where visitor = $1 and kind = 'view' and channel <> $2 order by at desc limit 1`,
          [visitor, DIRECT],
        );
        channel = earlier?.channel ?? DIRECT;
        campaign = earlier?.campaign ?? null;
        link = earlier?.link ?? null;
      }
      await sql(
        `insert into events (id, kind, name, label, path, visitor, channel, referrer, campaign, link, country, device, city, language)
         values (coalesce($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         on conflict (id) do nothing`,
        [
          view ? id : null,
          view ? "view" : "goal",
          view ? null : text(body.name),
          view ? null : text(body.label, 300) || null,
          path,
          visitor,
          channel,
          referrer || null,
          campaign,
          link,
          countryOf(headers),
          deviceOf(headers),
          cityOf(headers),
          languageOf(headers),
        ],
      );
    } else {
      return new Response(null, { status: 400 });
    }
  } catch (error) {
    // Measuring must never break the page being measured.
    console.error("[metrics]", error);
  }
  return done();
}
