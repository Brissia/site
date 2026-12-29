"use client";

import { useActionState, useState } from "react";
import { channels } from "@/lib/metrics/channels";
import { createLinks, type FormState } from "../actions";
import { button, field } from "../styles";
import { Copy } from "./copy";

const preselected = ["li", "ig", "nl"];

export function LinkForm({ pieces, host }: { pieces: { url: string; title: string }[]; host: string }) {
  const [destination, setDestination] = useState("");
  const [piece, setPiece] = useState("");
  const [slug, setSlug] = useState("");
  const [chosen, setChosen] = useState<string[]>(preselected);
  const [state, action, pending] = useActionState(async (previous: FormState, form: FormData) => {
    const next = await createLinks(previous, form);
    if (next.created) {
      setDestination("");
      setPiece("");
      setSlug("");
    }
    return next;
  }, {});

  const pickDestination = (value: string) => {
    const before = pieces.find((p) => p.url === destination);
    const match = pieces.find((p) => p.url === value);
    setDestination(value);
    // Fill in the name from the chosen piece, unless a different one was typed.
    if (match && (!piece || piece === before?.title)) setPiece(match.title);
  };

  return (
    <div className="grid gap-10 border-y border-border py-8 lg:grid-cols-2 lg:gap-16">
      <form action={action} className="space-y-5">
        <div>
          <label htmlFor="destination" className="text-[14px]">
            Destino
          </label>
          <input
            id="destination"
            name="destination"
            list="pieces"
            required
            value={destination}
            onChange={(e) => pickDestination(e.target.value)}
            placeholder="Busca un contenido o pega una dirección"
            autoComplete="off"
            className={`${field} mt-2`}
          />
          <datalist id="pieces">
            {pieces.map((p) => (
              <option key={`${p.url}-${p.title}`} value={p.url}>
                {p.title}
              </option>
            ))}
          </datalist>
        </div>
        <div>
          <label htmlFor="piece" className="text-[14px]">
            Nombre del contenido
          </label>
          <input id="piece" name="piece" required maxLength={120} value={piece} onChange={(e) => setPiece(e.target.value)} className={`${field} mt-2`} />
        </div>
        <div>
          <label htmlFor="slug" className="text-[14px]">
            Final del link (opcional, mejor corto)
          </label>
          <input
            id="slug"
            name="slug"
            maxLength={50}
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="growth"
            autoComplete="off"
            autoCapitalize="none"
            className={`${field} mt-2`}
          />
        </div>
        <fieldset>
          <legend className="text-[14px]">Canales donde lo vas a compartir</legend>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
            {channels.map((c) => (
              <label key={c.code} className="flex min-h-10 items-center gap-2 text-[15px]">
                <input
                  type="checkbox"
                  name="channel"
                  value={c.code}
                  checked={chosen.includes(c.code)}
                  onChange={(e) => setChosen((now) => (e.target.checked ? [...now, c.code] : now.filter((x) => x !== c.code)))}
                  className="size-4 accent-[var(--foreground)]"
                />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
        <button type="submit" disabled={pending} className={button}>
          Crear links
        </button>
        <p role="alert" className="text-[14px]">
          {state.error}
        </p>
      </form>

      <div aria-live="polite">
        {state.created && (
          <>
            <h2 className="font-display text-2xl tracking-tight">Listos para compartir</h2>
            <ul className="mt-4 border-t border-border text-[15px]">
              {state.created.map((l) => (
                <li key={l.slug} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-border py-3">
                  <span className="w-24 shrink-0">{l.channel}</span>
                  <span className="min-w-0 flex-1 break-all">{`${host.replace(/^https?:\/\//, "")}/l/${l.slug}`}</span>
                  <Copy text={`${host}/l/${l.slug}`} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
