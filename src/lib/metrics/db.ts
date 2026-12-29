import { neon } from "@neondatabase/serverless";

/**
 * Postgres. Production uses Neon through DATABASE_URL. On your computer, without
 * that variable, a small local Postgres lives in the .data folder instead.
 */
type Row = Record<string, unknown>;
type Query = (text: string, params?: unknown[]) => Promise<Row[]>;

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
const isDev = process.env.NODE_ENV === "development";

export const hasDatabase = Boolean(url) || isDev;

const schema = [
  `create table if not exists links (
    slug text primary key,
    destination text not null,
    channel text not null,
    piece text not null,
    hidden boolean not null default false,
    created_at timestamptz not null default now()
  )`,
  `create table if not exists events (
    id uuid primary key default gen_random_uuid(),
    at timestamptz not null default now(),
    kind text not null,
    name text,
    label text,
    path text,
    visitor text not null,
    channel text not null,
    referrer text,
    campaign text,
    link text,
    country text,
    city text,
    language text,
    device text,
    seconds int not null default 0,
    scroll int not null default 0
  )`,
  `create index if not exists events_at on events (at)`,
  `create index if not exists events_visitor on events (visitor, at)`,
  `create index if not exists events_link on events (link)`,
  `create table if not exists login_failures (visitor text not null, at timestamptz not null default now())`,
];

// Kept on globalThis so development reloads do not open the local database twice.
const store = globalThis as unknown as { metricsDb?: Promise<Query> };

async function connect(): Promise<Query> {
  let query: Query;
  if (url) {
    const sql = neon(url);
    query = (text, params = []) => sql.query(text, params) as Promise<Row[]>;
  } else if (process.env.NODE_ENV === "development") {
    const { PGlite } = await import("@electric-sql/pglite");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(".data", { recursive: true });
    const local = await PGlite.create(".data/metrics");
    query = async (text, params = []) => (await local.query<Row>(text, params)).rows;
  } else {
    throw new Error("[metrics] DATABASE_URL is not set");
  }
  for (const statement of schema) await query(statement);
  return query;
}

export async function sql<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  store.metricsDb ??= connect().catch((error) => {
    store.metricsDb = undefined; // try again on the next request
    throw error;
  });
  return (await (await store.metricsDb)(text, params)) as T[];
}
