import { after, type NextRequest } from "next/server";
import { site } from "@/data/site";
import { COOKIE, validSession } from "@/lib/metrics/auth";
import { channels, fixedLinks } from "@/lib/metrics/channels";
import { hasDatabase, sql } from "@/lib/metrics/db";
import { countryOf, deviceOf, isBot, recording, visitorOf } from "@/lib/metrics/visitor";

type Link = { slug: string; destination: string; channel: string; piece: string };

/** Short links: /l/<slug> counts the click and sends the person to the destination. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase();
  const base = process.env.NODE_ENV === "development" ? request.nextUrl.origin : site.url;
  let target = new URL("/", base);

  try {
    const fixed = fixedLinks.find((l) => l.slug === slug);
    const [link]: Link[] = fixed
      ? [fixed]
      : hasDatabase
        ? await sql<Link>(`select slug, destination, channel, piece from links where slug = $1`, [slug])
        : [];
    if (link) {
      target = new URL(link.destination, base);
      // Only this site reads these labels; other people's addresses stay untouched.
      if (target.host === new URL(base).host) {
        const channel = channels.find((c) => c.name === link.channel);
        target.searchParams.set("utm_source", channel?.source ?? link.channel.toLowerCase());
        target.searchParams.set("utm_medium", channel?.medium ?? "link");
        target.searchParams.set("utm_campaign", link.piece);
        target.searchParams.set("utm_content", link.slug);
      }
      const { headers } = request;
      const prefetch = /prefetch|preview/i.test(`${headers.get("purpose")} ${headers.get("sec-purpose")} ${headers.get("x-purpose")}`);
      const own = validSession(request.cookies.get(COOKIE)?.value);
      if (hasDatabase && recording && request.method === "GET" && !prefetch && !own && !isBot(headers)) {
        const values = [visitorOf(headers), link.channel, link.piece, link.slug, countryOf(headers), deviceOf(headers)];
        // Written after the redirect is on its way, so counting never slows the reader down.
        after(() =>
          sql(
            `insert into events (kind, visitor, channel, campaign, link, country, device) values ('click', $1, $2, $3, $4, $5, $6)`,
            values,
          ).catch((error) => console.error("[metrics]", error)),
        );
      }
    }
  } catch (error) {
    console.error("[metrics]", error); // without a database, the link still lands on the homepage
  }

  return new Response(null, {
    status: 302,
    headers: { Location: target.toString(), "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
