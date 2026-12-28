"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";

/**
 * Data that moves, for essays. Every piece is rendered on the server in its final state,
 * so readers without JavaScript, search engines and "reduce motion" get the finished figure.
 * In the browser each one rewinds before it is seen and plays once when it enters the screen.
 *
 * MDX passes text only, so every prop is a string. See docs/CONTENT_GUIDE.md.
 */

type Phase = "done" | "pre" | "play";
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** "done" on the server, "pre" once mounted, "play" when it is on screen. */
function useEntrance(ref: RefObject<HTMLElement | null>, amount = 0.35, margin = "0px 0px -8% 0px"): Phase {
  const [phase, setPhase] = useState<Phase>("done");
  useBeforePaint(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setPhase("pre");
    const play = () => setPhase("play");
    const observer = new IntersectionObserver(
      ([entry]) => {
        // Pieces taller than the screen never reach `amount`, so filling half the screen also counts.
        if (entry.isIntersecting && (entry.intersectionRatio >= amount || entry.intersectionRect.height > innerHeight * 0.5)) {
          play();
          observer.disconnect();
        }
      },
      { threshold: [0, 0.1, 0.2, amount, 0.6], rootMargin: margin },
    );
    observer.observe(el);
    addEventListener("beforeprint", play);
    return () => {
      observer.disconnect();
      removeEventListener("beforeprint", play);
    };
  }, [ref, amount, margin]);
  return phase;
}

const NUMBER = /\d{1,3}(?:\.\d{3})+|\d+/;
const dotted = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, ".");
const easeOut = (x: number) => 1 - Math.pow(1 - x, 4);

/** Rewrites the first number of `text` for a moment `k` between 0 and 1. The rest stays as written. */
function numberAt(text: string, k: number): string {
  if (k >= 1) return text;
  return text.replace(NUMBER, (raw) => {
    const value = Number(raw.replace(/\./g, "")) * k;
    return raw.includes(".") ? dotted(value) : String(Math.round(value));
  });
}

/** Runs `draw` from 0 to 1. Returns a function that jumps to the end. */
function run(duration: number, delay: number, draw: (k: number) => void): () => void {
  let frame = 0;
  const start = performance.now() + delay;
  const tick = (now: number) => {
    const x = Math.min(1, Math.max(0, (now - start) / duration));
    draw(easeOut(x));
    if (x < 1) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    draw(1);
  };
}

/** A number inside a sentence: <N>+44%</N>. Counts up in place without moving the line. */
export function N({ children }: { children?: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const phase = useEntrance(ref, 0.5, "0px");
  const text = typeof children === "string" ? children : null;
  useBeforePaint(() => {
    const el = ref.current;
    if (!el || text === null || phase === "done") return;
    // The finished text stays in the document and holds the space; only the drawn copy counts.
    if (phase === "pre") {
      el.dataset.shown = numberAt(text, 0);
      return;
    }
    const stop = run(1100, 120, (k) => {
      if (k >= 1) delete el.dataset.shown;
      else el.dataset.shown = numberAt(text, k);
    });
    return stop;
  }, [phase, text]);
  return (
    <span ref={ref} className="count">
      {children}
    </span>
  );
}

function Figure({ label, note, children, innerRef, phase }: { label: string; note?: string; children: ReactNode; innerRef: RefObject<HTMLElement | null>; phase: Phase }) {
  return (
    <figure ref={innerRef} data-phase={phase} className="story not-prose">
      <div role="img" aria-label={label}>
        {children}
      </div>
      {note && <figcaption>{note}</figcaption>}
    </figure>
  );
}

/** Large figure that follows the same clock as the drawing next to it. */
function Count({ text, phase, delay = 0, duration = 1300, align = "justify-items-start" }: { text: string; phase: Phase; delay?: number; duration?: number; align?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useBeforePaint(() => {
    const el = ref.current;
    if (!el || phase === "done") return;
    if (phase === "pre") {
      el.textContent = numberAt(text, 0);
      return;
    }
    return run(duration, delay, (k) => {
      el.textContent = numberAt(text, k);
    });
  }, [phase, text, delay, duration]);
  return (
    <span className={`inline-grid whitespace-nowrap ${align}`}>
      {/* Holds the width of the finished number, so nothing around it moves. */}
      <span className="invisible col-start-1 row-start-1" aria-hidden>
        {text}
      </span>
      <span ref={ref} className="col-start-1 row-start-1">
        {text}
      </span>
    </span>
  );
}

/** A fixed shuffle, so server and browser draw the same picture. */
function shuffledRank(total: number): number[] {
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const order = Array.from({ length: total }, (_, i) => i);
  for (let i = total - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const rank: number[] = [];
  order.forEach((item, i) => (rank[item] = i));
  return rank;
}

const css = (vars: Record<string, string | number>) => vars as CSSProperties;

/** Every dot is one unit. All of them arrive, some empty out, and the balance is left. */
export function DotBalance({ total, lost, start, middle, end, note }: { total: string; lost: string; start: string; middle: string; end: string; note?: string }) {
  const ref = useRef<HTMLElement>(null);
  const phase = useEntrance(ref, 0.45);
  const all = Number(total);
  const gone = Number(lost);
  const left = all - gone;
  const rank = shuffledRank(all);
  const [view, setView] = useState({ n: left, text: end });
  useBeforePaint(() => {
    if (phase === "done") return;
    if (phase === "pre") {
      setView({ n: 0, text: start });
      return;
    }
    const stopUp = run(1400, 0, (k) => setView({ n: Math.round(all * k), text: start }));
    let stopDown = () => {};
    const say = window.setTimeout(() => setView({ n: all, text: middle }), 1900);
    const fall = window.setTimeout(() => {
      stopDown = run(1500, 0, (k) => setView({ n: Math.round(all - gone * k), text: k >= 1 ? end : middle }));
    }, 2500);
    return () => {
      stopUp();
      clearTimeout(say);
      clearTimeout(fall);
      stopDown();
      setView({ n: left, text: end });
    };
  }, [phase, all, gone, left, start, middle, end]);
  const columns = 20;
  return (
    <Figure innerRef={ref} phase={phase} note={note} label={`${total} ${start}, ${middle}: ${left} ${end}`}>
      <p className="story-number">{view.n}</p>
      <p className="story-label">{view.text}</p>
      <svg viewBox={`0 0 ${columns * 10} ${Math.ceil(all / columns) * 10}`} className="mt-6 w-full" aria-hidden>
        {rank.map((r, i) => (
          <circle
            key={i}
            cx={(i % columns) * 10 + 5}
            cy={Math.floor(i / columns) * 10 + 5}
            r={3.4}
            className={r < gone ? "dot dot-lost" : "dot"}
            style={css({ "--in": `${Math.round((i / all) * 1000)}ms`, "--out": `${2500 + Math.round((r / gone) * 900)}ms` })}
          />
        ))}
      </svg>
    </Figure>
  );
}

/** A share of a hundred, drawn as a hundred dots. */
export function DotShare({ part, label, note }: { part: string; label: string; note?: string }) {
  const ref = useRef<HTMLElement>(null);
  const phase = useEntrance(ref, 0.5);
  const rank = shuffledRank(100);
  return (
    <Figure innerRef={ref} phase={phase} note={note} label={`${part} ${label}`}>
      <p className="story-number">
        <Count text={part} phase={phase} delay={700} duration={1100} />
      </p>
      <p className="story-label">{label}</p>
      <svg viewBox="0 0 200 50" className="mt-6 w-full" aria-hidden>
        {rank.map((r, i) => (
          <g key={i}>
            <circle cx={(i % 20) * 10 + 5} cy={Math.floor(i / 20) * 10 + 5} r={3.2} className="ring" style={css({ "--in": `${i * 5}ms` })} />
            {r < Number(part) && (
              <circle cx={(i % 20) * 10 + 5} cy={Math.floor(i / 20) * 10 + 5} r={3.4} className="dot" style={css({ "--in": `${700 + r * 75}ms` })} />
            )}
          </g>
        ))}
      </svg>
    </Figure>
  );
}

/** Two amounts as circles whose areas are to scale. */
export function CircleGrowth({ from, to, fromLabel, toLabel, fromNote, toNote, note }: { from: string; to: string; fromLabel: string; toLabel: string; fromNote: string; toNote: string; note?: string }) {
  const ref = useRef<HTMLElement>(null);
  const phase = useEntrance(ref, 0.5);
  const ratio = Math.sqrt(Number(from) / Number(to));
  return (
    <Figure innerRef={ref} phase={phase} note={note} label={`${fromNote}: ${fromLabel}. ${toNote}: ${toLabel}`}>
      <div className="flex items-end gap-4 sm:gap-8" style={css({ "--ratio": ratio })}>
        <div className="w-[30%] shrink-0 pb-2">
          <div className="circle-from" />
          <p className="mt-3 font-display text-xl leading-tight sm:text-2xl">{fromLabel}</p>
          <p className="story-small">{fromNote}</p>
        </div>
        <div className="relative aspect-square min-w-0 flex-1">
          <div className="circle-to absolute inset-0" />
          <div className="circle-text absolute inset-0 flex flex-col items-center justify-center text-background">
            <p className="font-display text-5xl leading-none tracking-tight tabular-nums sm:text-7xl">
              <Count text={toLabel} phase={phase} delay={700} duration={1700} align="justify-items-center" />
            </p>
            <p className="mt-2 text-sm sm:text-base">{toNote}</p>
          </div>
        </div>
      </div>
    </Figure>
  );
}

type Item = { name: string; value: number };
const parse = (data: string): Item[] =>
  data.split("|").map((pair) => {
    const cut = pair.lastIndexOf(":");
    return { name: pair.slice(0, cut).trim(), value: Number(pair.slice(cut + 1)) };
  });
const written = (value: number, prefix: string, suffix: string, signed: boolean) =>
  `${value < 0 ? "-" : signed ? "+" : ""}${prefix}${dotted(Math.abs(value))}${suffix}`;

/** Horizontal bars. Negative values grow to the left of a shared axis and are drawn as outlines. */
export function Bars({ data, prefix = "", suffix = "", signed, note }: { data: string; prefix?: string; suffix?: string; signed?: string; note?: string }) {
  const ref = useRef<HTMLElement>(null);
  const phase = useEntrance(ref, 0.4);
  const items = parse(data);
  const up = Math.max(0, ...items.map((i) => i.value));
  const down = Math.max(0, ...items.map((i) => -i.value));
  const span = up + down;
  const text = (v: number) => written(v, prefix, suffix, signed === "true");
  return (
    <Figure innerRef={ref} phase={phase} note={note} label={items.map((i) => `${i.name}: ${text(i.value)}`).join(". ")}>
      <div className="space-y-5">
        {items.map((item, i) => (
          <div key={item.name}>
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-[15px] leading-snug sm:text-base">{item.name}</span>
              <span className="shrink-0 font-display text-3xl leading-none tabular-nums sm:text-4xl">
                <Count text={text(item.value)} phase={phase} delay={i * 140} align="justify-items-end" />
              </span>
            </div>
            <div className="relative mt-2 h-3 sm:h-4">
              <div
                className={item.value < 0 ? "bar bar-down" : "bar"}
                style={css({
                  left: `${((item.value < 0 ? down + item.value : down) / span) * 100}%`,
                  width: `${(Math.abs(item.value) / span) * 100}%`,
                  "--in": `${i * 140}ms`,
                })}
              />
            </div>
          </div>
        ))}
      </div>
    </Figure>
  );
}

/** Two or three columns on the same scale, for a comparison that should be felt. */
export function Columns({ data, prefix = "", suffix = "", note }: { data: string; prefix?: string; suffix?: string; note?: string }) {
  const ref = useRef<HTMLElement>(null);
  const phase = useEntrance(ref, 0.45);
  const items = parse(data);
  const max = Math.max(...items.map((i) => i.value));
  return (
    <Figure innerRef={ref} phase={phase} note={note} label={items.map((i) => `${i.name}: ${prefix}${dotted(i.value)}${suffix}`).join(". ")}>
      <div className="flex gap-4 sm:gap-6">
        {items.map((item, i) => (
          <div key={item.name} className="flex min-w-0 flex-1 flex-col">
            <div className="flex h-72 flex-col justify-end sm:h-80">
              <p className="mb-2 font-display text-3xl leading-none tracking-tight tabular-nums sm:text-5xl">
                <Count text={`${prefix}${dotted(item.value)}${suffix}`} phase={phase} delay={i * 700} duration={i ? 1600 : 800} />
              </p>
              <div
                className={item.value === max ? "column" : "column column-quiet"}
                style={css({ "--h": `${(item.value / max) * 82}%`, "--in": `${i * 700}ms`, "--for": i ? "1500ms" : "700ms" })}
              />
            </div>
            <p className="mt-3 text-sm leading-snug sm:text-[15px]">{item.name}</p>
          </div>
        ))}
      </div>
    </Figure>
  );
}

/**
 * Wraps a Markdown table: rows arrive one by one and numbers count up.
 * `bars` lists the columns (from 1) that also get a thin bar; they share one scale.
 */
export function LiveTable({ bars = "", children }: { bars?: string; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const phase = useEntrance(ref, 0.3);
  useBeforePaint(() => {
    const columns = bars.split(",").map(Number).filter(Boolean);
    const rows = [...(ref.current?.querySelectorAll("tbody tr") ?? [])] as HTMLTableRowElement[];
    const value = (cell?: HTMLTableCellElement) => Number((cell?.textContent ?? "").match(NUMBER)?.[0].replace(/\./g, "") ?? 0);
    const max = Math.max(1, ...rows.flatMap((row) => columns.map((c) => value(row.cells[c - 1]))));
    rows.forEach((row, i) => {
      row.style.setProperty("--in", `${i * 110}ms`);
      columns.forEach((c) => {
        const cell = row.cells[c - 1];
        if (!cell) return;
        cell.classList.add("has-bar");
        cell.style.setProperty("--v", String(value(cell) / max));
      });
    });
  }, [bars]);
  useBeforePaint(() => {
    if (phase !== "play" || !ref.current) return;
    const stops: (() => void)[] = [];
    ref.current.querySelectorAll("tbody tr").forEach((row, i) => {
      row.querySelectorAll("td:not(:first-child)").forEach((cell) => {
        const node = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT).nextNode();
        const text = node?.nodeValue ?? "";
        if (!node || !NUMBER.test(text)) return;
        stops.push(run(1000, i * 110, (k) => (node.nodeValue = numberAt(text, k))));
      });
    });
    return () => stops.forEach((stop) => stop());
  }, [phase]);
  return (
    <div ref={ref} data-phase={phase} className="live-table">
      {children}
    </div>
  );
}
