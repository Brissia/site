import Link from "next/link";
import type { ReactNode } from "react";
import { hasPassword } from "@/lib/metrics/auth";
import { hasDatabase } from "@/lib/metrics/db";
import { ranges } from "@/lib/metrics/queries";
import { signOut } from "./actions";
import { isSignedIn } from "./guard";
import { SignIn } from "./sign-in";

const number = new Intl.NumberFormat("es-419");
export const count = (n: number) => number.format(n);
export const duration = (s: number) => (s === 0 ? "–" : s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`);

export const percent = (part: number, whole: number) => (whole === 0 ? "–" : `${Math.round((part / whole) * 100)} %`);

export const UNKNOWN = "Sin identificar";
const names = (type: "region" | "language") => {
  const list = new Intl.DisplayNames("es-419", { type });
  return (code: string | null) => {
    try {
      const name = code ? list.of(code) : undefined;
      return name ? name[0].toUpperCase() + name.slice(1) : UNKNOWN;
    } catch {
      return UNKNOWN; // not a valid code
    }
  };
};
export const countryName = names("region");
export const languageName = names("language");

export const rangeOf = (value?: string) => ranges.find((r) => r === Number(value)) ?? 30;

export function Ranges({ days, href }: { days: number; href: (days: number) => string }) {
  return (
    <nav aria-label="Periodo" className="flex gap-4 text-[14px]">
      {ranges.map((r) => (
        <Choice key={r} href={href(r)} active={r === days}>
          {r === 365 ? "1 año" : `${r} días`}
        </Choice>
      ))}
    </nav>
  );
}

export function Choice({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className="py-2 text-muted underline-offset-4 hover:text-foreground aria-[current=page]:text-foreground aria-[current=page]:underline"
    >
      {children}
    </Link>
  );
}

/** A name with a bar under it, as long as its part of the largest value. */
export function Bar({ label, value, max }: { label: ReactNode; value: number; max: number }) {
  return (
    <div className="min-w-36">
      {label}
      <div aria-hidden className="mt-2 h-1.5 rounded-r-[4px] bg-foreground" style={{ width: `${(value / Math.max(1, max)) * 100}%` }} />
    </div>
  );
}

/** What to show instead of the panel: missing setup or the sign-in form. Undefined when everything is in place. */
export async function gate(): Promise<ReactNode | undefined> {
  const missing = [!hasDatabase && "DATABASE_URL", !hasPassword() && "PANEL_PASSWORD"].filter(Boolean);
  if (missing.length > 0) {
    return (
      <main className="mx-auto max-w-lg px-6 py-24">
        <h1 className="font-display text-4xl tracking-tight">Falta configurar el panel</h1>
        <p className="mt-4 text-[15px] leading-relaxed">
          Agrega en Vercel: {missing.join(" y ")}. La contraseña debe tener al menos 12 caracteres. Después, vuelve a desplegar el sitio.
        </p>
      </main>
    );
  }
  return (await isSignedIn()) ? undefined : <SignIn />;
}

export function Shell({ active, children }: { active: "canales" | "audiencia" | "links"; children: ReactNode }) {
  const tab = (key: string, href: string, label: string) => (
    <Link
      href={href}
      aria-current={active === key ? "page" : undefined}
      className="border-b-2 border-transparent py-4 text-[15px] text-muted hover:text-foreground aria-[current=page]:border-foreground aria-[current=page]:text-foreground"
    >
      {label}
    </Link>
  );
  return (
    <>
      <header className="border-b border-border">
        <div className="shell flex items-center gap-6">
          {tab("canales", "/panel", "Canales")}
          {tab("audiencia", "/panel/audiencia", "Audiencia")}
          {tab("links", "/panel/links", "Links")}
          <form action={signOut} className="ml-auto">
            <button type="submit" className="py-4 text-[14px] text-muted hover:text-foreground">
              Salir
            </button>
          </form>
        </div>
      </header>
      <main className="shell space-y-14 py-10 md:py-14">{children}</main>
    </>
  );
}

export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="font-display text-2xl tracking-tight md:text-3xl">{title}</h2>
      {note && <p className="mt-1 max-w-2xl text-[14px] leading-relaxed text-muted">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** First column is text; the rest are figures aligned to the right. */
export function Table({
  head,
  rows,
  empty,
  narrow = false,
}: {
  head: string[];
  rows: { key: string; cells: ReactNode[] }[];
  empty: string;
  narrow?: boolean;
}) {
  if (rows.length === 0) return <p className="border-t border-border py-5 text-[15px] text-muted">{empty}</p>;
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={head[0]}>
      <table className={`w-full text-left text-[14px] ${narrow ? "" : "min-w-[40rem]"}`}>
        <thead>
          <tr className="border-b border-foreground">
            {head.map((label, i) => (
              <th key={label} scope="col" className={`py-2 font-medium ${i > 0 ? "pl-4 text-right" : ""}`}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, cells }) => (
            <tr key={key} className="border-b border-border">
              {cells.map((cell, i) => (
                <td key={head[i]} className={`py-3 align-top ${i > 0 ? "whitespace-nowrap pl-4 text-right tabular-nums" : ""}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
