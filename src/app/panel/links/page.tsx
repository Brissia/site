import { site } from "@/data/site";
import { contentTitle, getAllContent } from "@/lib/content";
import { fixedLinks } from "@/lib/metrics/channels";
import { getFixedLinkTotals, getLinks, type LinkRow } from "@/lib/metrics/queries";
import { toggleLink } from "../actions";
import { count, gate, Section, Shell, Table } from "../ui";
import { Copy } from "./copy";
import { LinkForm } from "./link-form";

function LinkTable({ links, empty }: { links: LinkRow[]; empty: string }) {
  return (
    <Table
      head={["Link", "Canal", "Clics", "Visitas", "En la lista"]}
      empty={empty}
      rows={links.map((l) => ({
        key: l.slug,
        cells: [
          <div key="l" className="max-w-md">
            <p className="flex flex-wrap gap-x-4">
              /l/{l.slug} <Copy text={`${site.url}/l/${l.slug}`} />
            </p>
            <p className="mt-0.5 break-all text-[13px] text-muted">
              {l.piece} → {l.destination}
            </p>
          </div>,
          l.channel,
          count(l.clicks),
          l.destination.startsWith("/") || l.destination.startsWith(site.url) ? count(l.visits) : "–",
          <form key="a" action={toggleLink}>
            <input type="hidden" name="slug" value={l.slug} />
            <button type="submit" className="link-quiet">
              {l.hidden ? "Mostrar" : "Ocultar"}
            </button>
          </form>,
        ],
      }))}
    />
  );
}

export default async function LinksPage() {
  const blocked = await gate();
  if (blocked) return blocked;

  const [links, totals] = await Promise.all([getLinks(), getFixedLinkTotals(fixedLinks.map((l) => l.slug))]);
  const hidden = links.filter((l) => l.hidden);
  const pieces = getAllContent().map((item) => ({ url: item.url, title: contentTitle(item) }));

  return (
    <Shell active="links">
      <div>
        <h1 className="font-display text-4xl tracking-tight md:text-5xl">Links para compartir</h1>
        <p className="mt-4 max-w-2xl text-[17px] leading-relaxed">
          Usa en cada red solo el link que le corresponde. Así cada visita llega con su origen.
        </p>
      </div>
      <Section title="Un link fijo por red" note="Llevan a tu portada. Son para la biografía o el perfil, y no cambian nunca. Quien escribe tu dirección a mano cuenta como Directo.">
        <Table
          narrow
          head={["Link", "Clics", "Visitas"]}
          empty=""
          rows={fixedLinks.map((l) => {
            const total = totals.find((t) => t.link === l.slug);
            const url = `${site.url}/l/${l.slug}`;
            return {
              key: l.slug,
              cells: [
                <div key="l" className="flex flex-wrap gap-x-4 gap-y-1">
                  <span className="break-all">{url.replace(/^https?:\/\//, "")}</span>
                  <Copy text={url} />
                </div>,
                count(total?.clicks ?? 0),
                count(total?.visits ?? 0),
              ],
            };
          })}
        />
      </Section>
      <h2 className="!mb-5 font-display text-2xl tracking-tight md:text-3xl">Links para un contenido</h2>
      <LinkForm pieces={pieces} host={site.url} />
      <Section title="Tus links" note="Ocultar un link solo lo saca de la lista: los que ya publicaste siguen funcionando.">
        <LinkTable links={links.filter((l) => !l.hidden)} empty="Aún no creaste links." />
      </Section>
      {hidden.length > 0 && (
        <details>
          <summary className="cursor-pointer text-[15px]">Links ocultos ({hidden.length})</summary>
          <div className="mt-5">
            <LinkTable links={hidden} empty="" />
          </div>
        </details>
      )}
    </Shell>
  );
}
