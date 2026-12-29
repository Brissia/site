"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { checkPassword, COOKIE, createSession, SESSION_DAYS } from "@/lib/metrics/auth";
import { channels } from "@/lib/metrics/channels";
import { sql } from "@/lib/metrics/db";
import { visitorOf } from "@/lib/metrics/visitor";
import { isSignedIn } from "./guard";

export type FormState = { error?: string; created?: { slug: string; channel: string }[] };

const MAX_FAILURES = 8;

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const visitor = visitorOf(await headers());
  const [{ total }] = await sql<{ total: number }>(
    `select count(*)::int as total from login_failures where visitor = $1 and at > now() - interval '15 minutes'`,
    [visitor],
  );
  if (total >= MAX_FAILURES) return { error: "Demasiados intentos. Espera 15 minutos y vuelve a probar." };
  if (!checkPassword(String(form.get("password") ?? ""))) {
    await sql(`insert into login_failures (visitor) values ($1)`, [visitor]);
    return { error: "La contraseña no coincide." };
  }
  (await cookies()).set(COOKIE, createSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  redirect("/panel");
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
  redirect("/panel");
}

const slugify = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/, "");

/** One piece of content becomes one link per channel: growth-li, growth-ig, growth-wa. */
export async function createLinks(_: FormState, form: FormData): Promise<FormState> {
  if (!(await isSignedIn())) return { error: "Tu sesión venció. Vuelve a entrar." };

  const raw = String(form.get("destination") ?? "").trim();
  const piece = String(form.get("piece") ?? "").trim().slice(0, 120);
  const base = slugify(String(form.get("slug") ?? "") || piece);
  const chosen = channels.filter((c) => form.getAll("channel").includes(c.code));

  const internal = /^\/(?![/\\])/.test(raw);
  const external = /^https?:\/\//i.test(raw) && URL.canParse(raw);
  if ((!internal && !external) || raw.length > 1500) {
    return { error: "El destino debe ser una página de tu sitio (/ideas/…) o una dirección completa (https://…)." };
  }
  if (!piece) return { error: "Ponle un nombre al contenido." };
  if (base.length < 2) return { error: "El final del link necesita al menos dos letras o números." };
  if (chosen.length === 0) return { error: "Elige al menos un canal." };

  const slugs = chosen.map((c) => `${base}-${c.code}`);
  const taken = await sql<{ slug: string }>(`select slug from links where slug = any($1::text[])`, [slugs]);
  if (taken.length > 0) return { error: `Ya existe ${taken.map((t) => `/l/${t.slug}`).join(", ")}. Cambia el final del link.` };

  const created = await sql<{ slug: string; channel: string }>(
    `insert into links (slug, destination, channel, piece)
     select s, $3, c, $4 from unnest($1::text[], $2::text[]) as t(s, c)
     on conflict (slug) do nothing returning slug, channel`,
    [slugs, chosen.map((c) => c.name), raw, piece],
  );
  revalidatePath("/panel/links");
  return { created };
}

/** A hidden link leaves the list but keeps working: it may already be in a post. */
export async function toggleLink(form: FormData) {
  if (!(await isSignedIn())) redirect("/panel");
  await sql(`update links set hidden = not hidden where slug = $1`, [String(form.get("slug") ?? "")]);
  revalidatePath("/panel/links");
}
