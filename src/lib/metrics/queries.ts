import { DIRECT, mainChannels } from "./channels";
import { sql } from "./db";

/** Days in the panel start at midnight in this time zone. */
export const TIME_ZONE = "America/La_Paz";
export const ranges = [7, 30, 90, 365] as const;

/** Start of the range that is `days` long, today included, moved `back` days into the past. */
const from = (days: string, back = "0") =>
  `((date_trunc('day', now() at time zone '${TIME_ZONE}') - ((${days}::int - 1 + ${back}::int) * interval '1 day')) at time zone '${TIME_ZONE}')`;

// A person counts once per day: the anonymous code changes every night.
const visits = `count(distinct visitor) filter (where kind = 'view')::int`;
const views = `count(*) filter (where kind = 'view')::int`;
const seconds = `coalesce(avg(seconds) filter (where kind = 'view' and seconds > 0), 0)::int`;
const scroll = `coalesce(avg(scroll) filter (where kind = 'view' and scroll > 0), 0)::int`;
const clicks = `count(*) filter (where kind = 'click')::int`;
const totals = `${visits} as visits, ${views} as views, ${seconds} as seconds, ${clicks} as clicks`;

/** English and Spanish versions of a page are the same page. */
const page = `regexp_replace(path, '^/es(/|$)', '/')`;

export type Totals = { visits: number; views: number; seconds: number; clicks: number };
export type ChannelRow = Totals & { channel: string; scroll: number; country: string | null };
export type PageRow = { path: string; visits: number; seconds: number; scroll: number; channel: string | null; country: string | null };
export type PieceRow = Totals & { piece: string };
export type ActionRow = { name: string; label: string | null; total: number; channel: string };
export type DayRow = { day: string; visits: number };
export type LinkRow = { slug: string; destination: string; channel: string; piece: string; hidden: boolean; clicks: number; visits: number };

export async function getOverview(days: number) {
  const since = `at >= ${from("$1")}`;
  const [now, before, daily, found, pages, pieces, actions] = await Promise.all([
    sql<Totals>(`select ${totals} from events where ${since}`, [days]),
    sql<Totals>(`select ${totals} from events where at >= ${from("$1", "$1")} and at < ${from("$1")}`, [days]),
    sql<DayRow>(
      `select to_char(d.day, 'YYYY-MM-DD') as day, count(distinct e.visitor)::int as visits
       from generate_series(
         date_trunc('day', now() at time zone '${TIME_ZONE}') - ($1::int - 1) * interval '1 day',
         date_trunc('day', now() at time zone '${TIME_ZONE}'), interval '1 day') as d(day)
       left join events e on e.kind = 'view' and e.${since}
         and date_trunc('day', e.at at time zone '${TIME_ZONE}') = d.day
       group by d.day order by d.day`,
      [days],
    ),
    sql<ChannelRow>(
      `select channel, ${totals}, ${scroll} as scroll,
              mode() within group (order by country) filter (where kind = 'view') as country
       from events where ${since} group by channel order by visits desc, clicks desc`,
      [days],
    ),
    sql<PageRow>(
      `select ${page} as path, ${visits} as visits, ${seconds} as seconds, ${scroll} as scroll,
              mode() within group (order by channel) filter (where channel <> '${DIRECT}') as channel,
              mode() within group (order by country) as country
       from events where kind = 'view' and ${since} group by 1 order by visits desc, seconds desc limit 15`,
      [days],
    ),
    sql<PieceRow>(
      `select campaign as piece, ${totals} from events
       where ${since} and campaign is not null group by campaign order by clicks desc, visits desc limit 15`,
      [days],
    ),
    sql<ActionRow>(
      `select name, label, count(*)::int as total, mode() within group (order by channel) as channel
       from events where kind = 'goal' and ${since} group by name, label order by total desc limit 15`,
      [days],
    ),
  ]);
  const empty = { visits: 0, views: 0, seconds: 0, clicks: 0, scroll: 0, country: null };
  const missing = mainChannels.filter((name) => !found.some((c) => c.channel === name)).map((channel) => ({ channel, ...empty }));
  return { now: now[0], before: before[0], daily, channels: [...found, ...missing], pages, pieces, actions };
}

export type Group = { value: string | null; visits: number; seconds: number };
export type CityRow = Group & { country: string | null };
export type ReadingRow = { country: string; path: string; visits: number };

/** Who reads: place, language and device. `channel` narrows it to the people one channel brought. */
export async function getAudience(days: number, channel: string | null) {
  const where = `kind = 'view' and at >= ${from("$1")} and ($2::text is null or channel = $2::text)`;
  const by = (column: string) =>
    sql<Group>(
      `select ${column} as value, ${visits} as visits, ${seconds} as seconds
       from events where ${where} group by ${column} order by visits desc, value limit 12`,
      [days, channel],
    );
  const [total, countries, cities, languages, devices, reading] = await Promise.all([
    sql<{ visits: number }>(`select ${visits} as visits from events where ${where}`, [days, channel]),
    by("country"),
    sql<CityRow>(
      `select city as value, country, ${visits} as visits, ${seconds} as seconds
       from events where ${where} and city is not null group by city, country order by visits desc, value limit 12`,
      [days, channel],
    ),
    by("language"),
    by("device"),
    // The three most read pages in each of the five countries that read the most.
    sql<ReadingRow>(
      `with pages as (
         select country, ${page} as path, ${visits} as visits from events
         where ${where} and country is not null group by 1, 2
       ), top as (
         select country, ${visits} as total from events
         where ${where} and country is not null group by country order by total desc, country limit 5
       ), ranked as (
         select pages.*, total, row_number() over (partition by country order by visits desc, path) as place
         from pages join top using (country)
       )
       select country, path, visits from ranked where place <= 3 order by total desc, country, place`,
      [days, channel],
    ),
  ]);
  return { visits: total[0].visits, countries, cities, languages, devices, reading };
}

const perLink = `select link, ${clicks} as clicks, ${visits} as visits from events where link is not null group by link`;

export const getLinks = () =>
  sql<LinkRow>(
    `select l.slug, l.destination, l.channel, l.piece, l.hidden, coalesce(e.clicks, 0)::int as clicks, coalesce(e.visits, 0)::int as visits
     from links l left join (${perLink}) e on e.link = l.slug
     order by l.created_at desc, l.slug`,
  );

export const getFixedLinkTotals = (slugs: string[]) =>
  sql<{ link: string; clicks: number; visits: number }>(`select * from (${perLink}) e where link = any($1::text[])`, [slugs]);
