import type { ReactNode } from "react";
import { channels, mainChannels } from "@/lib/metrics/channels";
import { getAudience, type Group } from "@/lib/metrics/queries";
import { Bar, Choice, count, countryName, duration, gate, languageName, percent, rangeOf, Ranges, Section, Shell, Table, UNKNOWN } from "../ui";

const names = [...mainChannels, ...channels.map((c) => c.name).filter((name) => !mainChannels.includes(name))];

function Breakdown<T extends Group>({
  title,
  head,
  rows,
  total,
  label,
  empty = "Todavía no hay visitas en este periodo.",
}: {
  title: string;
  head: string;
  rows: T[];
  total: number;
  label: (row: T) => ReactNode;
  empty?: string;
}) {
  return (
    <Section title={title}>
      <Table
        narrow
        head={[head, "Visitas", "Parte", "Tiempo por página"]}
        empty={empty}
        rows={rows.map((row, i) => ({
          key: `${row.value}-${i}`,
          cells: [
            <Bar key="b" label={label(row)} value={row.visits} max={rows[0].visits} />,
            count(row.visits),
            percent(row.visits, total),
            duration(row.seconds),
          ],
        }))}
      />
    </Section>
  );
}

export default async function AudiencePage({ searchParams }: { searchParams: Promise<{ d?: string; canal?: string }> }) {
  const blocked = await gate();
  if (blocked) return blocked;

  const { d, canal } = await searchParams;
  const days = rangeOf(d);
  const channel = names.find((name) => name === canal) ?? null;
  const { visits, countries, cities, languages, devices, reading } = await getAudience(days, channel);
  const href = (range: number, name: string | null) => `/panel/audiencia?d=${range}${name ? `&canal=${encodeURIComponent(name)}` : ""}`;

  const country = countries.find((c) => c.value);
  const city = cities[0];
  const byCountry = [...new Set(reading.map((r) => r.country))].map((code) => ({ code, pages: reading.filter((r) => r.country === code) }));

  return (
    <Shell active="audiencia">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <h1 className="font-display text-4xl tracking-tight md:text-5xl">Quiénes te leen</h1>
          <Ranges days={days} href={(range) => href(range, channel)} />
        </div>
        <p className="mt-4 max-w-2xl text-[17px] leading-relaxed">
          {country
            ? `${count(visits)} ${visits === 1 ? "visita" : "visitas"}${channel ? ` desde ${channel}` : ""}. El país que más te lee es ${countryName(country.value)} (${percent(country.visits, visits)})${city ? ` y la ciudad, ${city.value}` : ""}.`
            : "Todavía no hay visitas con un lugar identificado en este periodo."}
        </p>
        <nav aria-label="Canal" className="mt-6 flex flex-wrap gap-x-5 text-[14px]">
          <Choice href={href(days, null)} active={!channel}>
            Todos los canales
          </Choice>
          {names.map((name) => (
            <Choice key={name} href={href(days, name)} active={name === channel}>
              {name}
            </Choice>
          ))}
        </nav>
      </div>

      <div className="grid gap-14 lg:grid-cols-2 lg:gap-x-16">
        <Breakdown title="Países" head="País" rows={countries} total={visits} label={(r) => countryName(r.value)} />
        <Breakdown
          title="Ciudades"
          head="Ciudad"
          rows={cities}
          total={visits}
          empty="Todavía no hay ciudades identificadas en este periodo."
          label={(r) => (
            <>
              {r.value} <span className="text-muted">· {countryName(r.country)}</span>
            </>
          )}
        />
        <Breakdown title="Idioma del navegador" head="Idioma" rows={languages} total={visits} label={(r) => languageName(r.value)} />
        <Breakdown title="Dispositivo" head="Dispositivo" rows={devices} total={visits} label={(r) => r.value ?? UNKNOWN} />
      </div>

      <Section title="Qué lee cada país" note="Las tres páginas más leídas en los cinco países con más visitas.">
        {byCountry.length === 0 ? (
          <p className="border-t border-border py-5 text-[15px] text-muted">Todavía no hay visitas con un país identificado.</p>
        ) : (
          <dl className="border-t border-foreground text-[14px]">
            {byCountry.map(({ code, pages }) => (
              <div key={code} className="grid gap-x-6 gap-y-2 border-b border-border py-4 md:grid-cols-[12rem_1fr]">
                <dt className="font-medium">{countryName(code)}</dt>
                <dd>
                  <ul className="space-y-2">
                    {pages.map((p) => (
                      <li key={p.path} className="flex justify-between gap-6">
                        <a href={p.path} className="link-quiet break-all">
                          {p.path}
                        </a>
                        <span className="shrink-0 tabular-nums">
                          {count(p.visits)} {p.visits === 1 ? "visita" : "visitas"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </Section>

      <p className="max-w-2xl text-[14px] leading-relaxed text-muted">
        El lugar es aproximado: sale de la conexión, y una VPN lo cambia. Edad, género y cargo no se pueden saber desde una página web; LinkedIn
        e Instagram los muestran, agrupados, en sus propias estadísticas.
      </p>
    </Shell>
  );
}
