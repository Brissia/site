import { DIRECT } from "@/lib/metrics/channels";
import { getOverview, type ChannelRow, type DayRow } from "@/lib/metrics/queries";
import { Bar, count, countryName, duration, gate, percent, rangeOf, Ranges, Section, Shell, Table } from "./ui";

/** Below this many visits, an average reading time says more about luck than about the channel. */
const ENOUGH = 30;

function summary(channels: ChannelRow[]): string {
  const known = channels.filter((c) => c.channel !== DIRECT && c.visits > 0);
  if (known.length === 0) return "Todavía no hay visitas con un canal identificado. Comparte tu primer link y aparecerá aquí.";
  const first = `${known[0].channel} es el canal que más visitas trae (${count(known[0].visits)}).`;
  const solid = known.filter((c) => c.visits >= ENOUGH && c.seconds > 0).sort((a, b) => b.seconds - a.seconds);
  if (solid.length < 2) return `${first} Para comparar dónde te leen con más atención hacen falta al menos dos canales con ${ENOUGH} visitas.`;
  return `${first} Quienes más tiempo se quedan leyendo llegan desde ${solid[0].channel}: ${duration(solid[0].seconds)} por página.`;
}

function Change({ now, before }: { now: number; before: number }) {
  if (before === 0) return <span>sin datos del periodo anterior</span>;
  const change = Math.round(((now - before) / before) * 100);
  return <span>{change === 0 ? "igual que el periodo anterior" : `${change > 0 ? "+" : "−"}${Math.abs(change)} % frente al periodo anterior`}</span>;
}

const dayLabel = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("es-419", { day: "numeric", month: "short", timeZone: "UTC" });

function Daily({ days }: { days: DayRow[] }) {
  const max = Math.max(1, ...days.map((d) => d.visits));
  return (
    <figure>
      <div className="flex gap-3">
        <div aria-hidden className="flex h-44 flex-col justify-between text-right text-[12px] tabular-nums text-muted">
          <span>{count(max)}</span>
          <span>0</span>
        </div>
        <div role="img" aria-label={`Visitas por día. Máximo: ${count(max)}.`} className="flex h-44 flex-1 items-stretch border-b border-border">
          {days.map((d, i) => (
            <div key={d.day} className="group relative flex min-w-0 flex-1 items-end justify-center hover:bg-hover">
              <div
                className={`w-full max-w-6 rounded-t-[4px] bg-foreground ${days.length <= 90 ? "mx-px" : ""}`}
                style={{ height: `${(d.visits / max) * 100}%` }}
              />
              <span
                className={`pointer-events-none absolute top-0 z-10 hidden whitespace-nowrap border border-border bg-background px-2 py-1 text-[12px] tabular-nums group-hover:block ${
                  i < days.length / 2 ? "left-0" : "right-0"
                }`}
              >
                {dayLabel(d.day)}: {count(d.visits)}
              </span>
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mt-2 flex justify-between pl-8 text-[12px] text-muted">
        <span>{dayLabel(days[0].day)}</span>
        <span>{dayLabel(days[days.length - 1].day)}</span>
      </figcaption>
    </figure>
  );
}

const actionNames: Record<string, string> = {
  suscripcion: "Suscripción",
  descarga: "Descarga",
  contacto: "Contacto",
  salida: "Clic hacia otro sitio",
};

export default async function PanelPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const blocked = await gate();
  if (blocked) return blocked;

  const days = rangeOf((await searchParams).d);
  const { now, before, daily, channels, pages, pieces, actions } = await getOverview(days);
  const most = Math.max(...channels.map((c) => c.visits));
  // One person can arrive through two channels on the same day, so the parts are taken from their own sum.
  const sum = channels.reduce((total, c) => total + c.visits, 0);

  return (
    <Shell active="canales">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <h1 className="font-display text-4xl tracking-tight md:text-5xl">De dónde llegan</h1>
          <Ranges days={days} href={(d) => `/panel?d=${d}`} />
        </div>
        <p className="mt-4 max-w-2xl text-[17px] leading-relaxed">{summary(channels)}</p>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-8 border-y border-border py-8 lg:grid-cols-4">
        {(
          [
            ["Visitas", now.visits, before.visits, count],
            ["Páginas vistas", now.views, before.views, count],
            ["Tiempo por página", now.seconds, before.seconds, duration],
            ["Clics en tus links", now.clicks, before.clicks, count],
          ] as const
        ).map(([label, value, previous, format]) => (
          <div key={label}>
            <dt className="text-[14px] text-muted">{label}</dt>
            <dd className="mt-1 font-display text-4xl tracking-tight">{format(value)}</dd>
            <dd className="mt-1 text-[13px] text-muted">
              <Change now={value} before={previous} />
            </dd>
          </div>
        ))}
      </dl>

      <Section title="Canales" note="Directo son quienes escriben tu dirección o llegan sin dejar rastro de su origen.">
        <Table
          head={["Canal", "Visitas", "Parte del total", "Clics en links", "Tiempo por página", "Avance de lectura", "País principal"]}
          empty=""
          rows={channels.map((c) => ({
            key: c.channel,
            cells: [
              <Bar key="c" label={c.channel} value={c.visits} max={most} />,
              count(c.visits),
              percent(c.visits, sum),
              // Nobody shares a link for these, so there are no clicks to count.
              c.channel === DIRECT ? "–" : count(c.clicks),
              duration(c.seconds),
              c.scroll ? `${c.scroll} %` : "–",
              c.visits ? countryName(c.country) : "–",
            ],
          }))}
        />
      </Section>

      <Section title="Visitas por día">
        <Daily days={daily} />
      </Section>

      <Section title="Contenido más leído" note="La versión en inglés y la versión en español se cuentan juntas.">
        <Table
          head={["Página", "Visitas", "Tiempo por página", "Avance de lectura", "Canal principal", "País principal"]}
          empty="Todavía no hay visitas en este periodo."
          rows={pages.map((p) => ({
            key: p.path,
            cells: [
              <a key="p" href={p.path} className="link-quiet break-all">
                {p.path}
              </a>,
              count(p.visits),
              duration(p.seconds),
              p.scroll ? `${p.scroll} %` : "–",
              p.channel ?? DIRECT,
              countryName(p.country),
            ],
          }))}
        />
      </Section>

      <Section title="Contenido compartido" note="Todos los links de una misma pieza, sumados.">
        <Table
          head={["Pieza", "Clics", "Visitas", "Tiempo por página"]}
          empty="Aún no hay clics en links compartidos."
          rows={pieces.map((p) => ({ key: p.piece, cells: [p.piece, count(p.clicks), count(p.visits), duration(p.seconds)] }))}
        />
      </Section>

      {actions.length > 0 && (
        <Section title="Qué hacen además de leer">
          <Table
            head={["Acción", "Veces", "Canal principal"]}
            empty=""
            rows={actions.map((a) => ({
              key: `${a.name}-${a.label}`,
              cells: [
                <span key="a" className="break-all">
                  {actionNames[a.name] ?? a.name}
                  {a.label && <span className="text-muted"> · {a.label}</span>}
                </span>,
                count(a.total),
                a.channel,
              ],
            }))}
          />
        </Section>
      )}
    </Shell>
  );
}
