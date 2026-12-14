"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Check, Pause, Play, Plus } from "lucide-react";
import { AnimatePresence, animate, useInView, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { site } from "@/data/site";
import { getDictionary, type Lang } from "@/i18n";
import type { Program } from "@/lib/people-program";

/*
 * The People page as an experience: same words, same black and white, more movement.
 * Everything still reads top to bottom without JavaScript-only meaning, honors
 * "reduce motion" (MotionConfig + the global CSS rule) and keeps focus states visible.
 */

const EASE = [0.16, 1, 0.3, 1] as const;
const SESSION_MS = 7000;
const QUOTE_MS = 9000;

type Labels = ReturnType<typeof getDictionary>["program"];

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

/** Words rise one after another from behind a mask. */
function RisingTitle({ text, className }: { text: string; className?: string }) {
  const words = text.split(" ");
  return (
    <h1 className={className} aria-label={text}>
      {words.map((word, i) => (
        <span key={i} aria-hidden className="inline-block overflow-hidden pb-[0.08em] align-bottom">
          <m.span
            className="inline-block"
            initial={{ y: "110%" }}
            animate={{ y: 0 }}
            transition={{ duration: 0.9, delay: 0.08 + i * 0.07, ease: EASE }}
          >
            {word}
            {i < words.length - 1 && " "}
          </m.span>
        </span>
      ))}
    </h1>
  );
}

/** A number that counts up the first time it is seen. */
function CountUp({ to, pad = 0, suffix = "" }: { to: number; pad?: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!inView) return;
    if (reduce) return void setValue(to);
    const controls = animate(0, to, { duration: 1.6, ease: EASE, onUpdate: (v) => setValue(Math.round(v)) });
    return () => controls.stop();
  }, [inView, reduce, to]);
  return (
    <span ref={ref} className="tabular-nums">
      {String(value).padStart(pad, "0")}
      {suffix}
    </span>
  );
}

/** A slow "North Star": four orbits, one per session, around a fixed point. */
function NorthStar({ active }: { active: number[] }) {
  const orbits = [42, 72, 102, 132];
  return (
    <div aria-hidden className="relative mx-auto aspect-square w-full max-w-[22rem] lg:max-w-none">
      <svg viewBox="-150 -150 300 300" className="absolute inset-0 h-full w-full">
        {orbits.map((r, i) => (
          <m.circle
            key={r}
            r={r}
            fill="none"
            stroke="var(--foreground)"
            strokeWidth={active.includes(i + 1) ? 1.4 : 0.6}
            strokeOpacity={active.length === 0 || active.includes(i + 1) ? 0.9 : 0.25}
            strokeDasharray={i % 2 ? "2 6" : undefined}
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 1.6, delay: 0.3 + i * 0.15, ease: EASE }}
          />
        ))}
        {/* The star */}
        <m.path
          d="M0 -18 L4 -4 L18 0 L4 4 L0 18 L-4 4 L-18 0 L-4 -4 Z"
          fill="var(--foreground)"
          initial={{ scale: 0, rotate: -90 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ duration: 1.1, delay: 0.2, ease: EASE }}
        />
      </svg>
      {orbits.map((r, i) => (
        <div
          key={r}
          className="orbit absolute inset-0"
          style={{ animationDuration: `${18 + i * 9}s`, animationDirection: i % 2 ? "reverse" : "normal" }}
        >
          <span
            className={`absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-foreground font-mono text-[10px] transition-all duration-500 ${
              active.includes(i + 1) ? "h-8 w-8 bg-foreground text-background" : "h-6 w-6 bg-background text-foreground"
            }`}
            style={{ marginTop: `${(-r / 300) * 100}%` }}
          >
            {/* counter-rotates so the number stays upright */}
            <span className="orbit block" style={{ animationDuration: `${18 + i * 9}s`, animationDirection: i % 2 ? "normal" : "reverse" }}>
              {String(i + 1).padStart(2, "0")}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Endless band of words, alternating filled and outlined serif. */
function Marquee({ words }: { words: string[] }) {
  const row = [...words, ...words];
  return (
    <div aria-hidden className="relative overflow-hidden border-y border-border py-5 md:py-7">
      <div className="marquee flex w-max gap-10 whitespace-nowrap font-display text-4xl tracking-tight md:text-6xl">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex gap-10">
            {row.map((word, i) => (
              <span key={`${copy}-${i}`} className="flex items-center gap-10">
                <span className={i % 2 ? "text-outline italic" : ""}>{word}</span>
                <span className="text-xl text-muted md:text-3xl">✦</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Hero + self-check + sessions (they share the selection)            */
/* ------------------------------------------------------------------ */

export function PeopleProgram({
  program,
  focus,
  lang,
  label,
}: {
  program: Program;
  /** For each audience item, the sessions (1-based) it points to. */
  focus: number[][];
  lang: Lang;
  label: string;
}) {
  const t = getDictionary(lang).program;
  const [picked, setPicked] = useState<number[]>([]);

  const focusSessions = useMemo(() => {
    const score = new Map<number, number>();
    picked.forEach((i) => (focus[i] ?? []).forEach((s) => score.set(s, (score.get(s) ?? 0) + 1)));
    return [...score.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([s]) => s);
  }, [picked, focus]);

  const toggle = (i: number) => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i].sort((a, b) => a - b)));

  return (
    <>
      <Hero program={program} t={t} label={label} focusSessions={focusSessions} />
      <Marquee words={program.sessions.map((s) => s.name).filter(Boolean)} />
      <FitCheck program={program} t={t} lang={lang} picked={picked} toggle={toggle} focusSessions={focusSessions} />
      <Sessions program={program} t={t} focusSessions={focusSessions} />
    </>
  );
}

function Hero({ program, t, label, focusSessions }: { program: Program; t: Labels; label: string; focusSessions: number[] }) {
  return (
    <header className="shell grid items-center gap-12 pb-16 pt-14 md:pb-24 md:pt-20 lg:grid-cols-12 lg:gap-x-6">
      <div className="lg:col-span-7">
        <m.p className="meta" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }}>
          {label}
        </m.p>
        <RisingTitle text={program.title} className="mt-5 font-display text-[3.25rem] leading-[0.95] tracking-tight md:text-8xl" />
        <m.p
          className="mt-8 max-w-xl font-display text-2xl italic leading-snug md:text-3xl"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.55, ease: EASE }}
        >
          {program.tagline}
        </m.p>
        {program.intro.map((p, i) => (
          <m.p
            key={i}
            className="mt-6 max-w-xl text-[1.0625rem] leading-relaxed text-muted"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.7 + i * 0.1, ease: EASE }}
          >
            {p}
          </m.p>
        ))}

        <m.dl
          className="mt-10 grid max-w-xl grid-cols-3 border-t border-border"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.9 }}
        >
          {[
            { value: <CountUp to={program.sessions.length} pad={2} />, label: t.sessions },
            { value: <CountUp to={100} suffix="%" />, label: t.online },
            { value: "∞", label: t.global },
          ].map((stat, i) => (
            <div key={i} className={`pt-5 ${i ? "border-l border-border pl-4 md:pl-6" : ""}`}>
              <dd className="font-display text-4xl tracking-tight md:text-5xl">{stat.value}</dd>
              <dt className="meta mt-2">{stat.label}</dt>
            </div>
          ))}
        </m.dl>

        <m.a
          href="#fit"
          className="group mt-12 inline-flex items-center gap-3 bg-foreground px-6 py-4 text-[15px] text-background transition-transform duration-300 ease-out hover:-translate-y-0.5"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 1.1, ease: EASE }}
        >
          {t.findOut}
          <ArrowDown size={16} className="nudge-down" aria-hidden />
        </m.a>
      </div>
      <div className="lg:col-span-5">
        <NorthStar active={focusSessions} />
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* "This program is for you if"                                        */
/* ------------------------------------------------------------------ */

function Ring({ value, total }: { value: number; total: number }) {
  const r = 52;
  return (
    <div className="relative h-36 w-36 shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r={r} fill="none" stroke="currentColor" strokeOpacity={0.2} strokeWidth={2} />
        <m.circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          initial={false}
          animate={{ pathLength: total ? value / total : 0 }}
          transition={{ duration: 0.7, ease: EASE }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <AnimatePresence mode="popLayout" initial={false}>
          <m.span
            key={value}
            className="font-display text-5xl tabular-nums"
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -24, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
          >
            {value}
          </m.span>
        </AnimatePresence>
      </div>
    </div>
  );
}

function FitCheck({
  program,
  t,
  lang,
  picked,
  toggle,
  focusSessions,
}: {
  program: Program;
  t: Labels;
  lang: Lang;
  picked: number[];
  toggle: (i: number) => void;
  focusSessions: number[];
}) {
  const total = program.audience.length;
  const n = picked.length;
  const verdict = n === 0 ? t.none : n >= Math.ceil(total / 2) ? t.many : t.some;
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");

  const send = (e: FormEvent) => {
    e.preventDefault();
    const lines = [
      t.mailHello,
      "",
      t.mailMatches,
      ...picked.map((i) => `· ${program.audience[i]}`),
      ...(goal.trim() ? ["", t.mailGoal, goal.trim()] : []),
      "",
      name.trim(),
    ];
    const subject = name.trim() ? `${t.mailSubject} · ${name.trim()}` : t.mailSubject;
    window.location.href = `mailto:${site.social.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`;
  };

  return (
    <section id="fit" aria-labelledby="fit-title" className="scroll-mt-16 bg-foreground text-background">
      <div className="shell grid gap-12 py-20 md:py-28 lg:grid-cols-12 lg:gap-x-6">
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-24">
            <p className="meta !text-background/60">{t.fitLabel}</p>
            <h2 id="fit-title" className="mt-4 font-display text-5xl leading-[1] tracking-tight md:text-7xl">
              {program.audienceLead.replace(/:$/, "…")}
            </h2>
            <p className="mt-6 max-w-sm text-[15px] leading-relaxed text-background/70">{t.fitHint}</p>

            <div className="mt-10 flex items-center gap-6" aria-live="polite">
              <Ring value={n} total={total} />
              <div>
                <p className="meta !text-background/60">
                  {n} {t.of} {total}
                </p>
                <AnimatePresence mode="wait" initial={false}>
                  <m.p
                    key={verdict}
                    className="mt-2 font-display text-2xl italic leading-snug"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.3 }}
                  >
                    {verdict}
                  </m.p>
                </AnimatePresence>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {focusSessions.length > 0 && (
                <m.div
                  className="mt-10 overflow-hidden"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.45, ease: EASE }}
                >
                  <p className="meta !text-background/60">{t.focus}</p>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {focusSessions.map((s, i) => (
                      <m.li
                        key={s}
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.3, delay: i * 0.05 }}
                      >
                        <a
                          href={`#session-${s}`}
                          className="block border border-background/40 px-3 py-2 text-[14px] transition-colors duration-200 hover:bg-background hover:text-foreground"
                        >
                          <span className="font-mono text-[11px]">{String(s).padStart(2, "0")}</span>{" "}
                          {program.sessions[s - 1]?.name || program.sessions[s - 1]?.label}
                        </a>
                      </m.li>
                    ))}
                  </ul>
                </m.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="lg:col-span-7">
          <fieldset>
            <legend className="sr-only">{program.audienceLead}</legend>
            <ul className="grid gap-3 sm:grid-cols-2">
              {program.audience.map((item, i) => {
                const on = picked.includes(i);
                return (
                  <m.li
                    key={item}
                    initial={{ opacity: 0, y: 24 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "0px 0px -10% 0px" }}
                    transition={{ duration: 0.5, delay: i * 0.06, ease: EASE }}
                  >
                    <m.label
                      whileTap={{ scale: 0.98 }}
                      className={`group relative flex min-h-28 cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-background flex-col justify-between gap-6 overflow-hidden border p-5 transition-colors duration-300 md:min-h-44 md:p-6 ${
                        on ? "border-background bg-background text-foreground" : "border-background/25 hover:border-background/70"
                      }`}
                    >
                      <input type="checkbox" className="peer sr-only" checked={on} onChange={() => toggle(i)} />
                      <span className="flex items-start justify-between">
                        <span className={`font-mono text-[11px] ${on ? "text-muted" : "text-background/50"}`}>
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-full border transition-all duration-300 ${
                            on ? "border-foreground bg-foreground text-background" : "border-background/40 group-hover:border-background"
                          }`}
                        >
                          <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
                            <m.path
                              d="M5 12.5l4.5 4.5L19 7.5"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={2.2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              initial={false}
                              animate={{ pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }}
                              transition={{ duration: 0.35, ease: EASE }}
                            />
                          </svg>
                        </span>
                      </span>
                      <span className="font-display text-2xl leading-tight tracking-tight md:text-[1.7rem]">{item}</span>
                    </m.label>
                  </m.li>
                );
              })}
            </ul>
          </fieldset>

          <AnimatePresence initial={false}>
            {n > 0 && (
              <m.form
                onSubmit={send}
                className="mt-10 border-t border-background/25 pt-10"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 24 }}
                transition={{ duration: 0.5, ease: EASE }}
              >
                <h3 className="font-display text-3xl tracking-tight md:text-4xl">{t.formTitle}</h3>
                <div className="mt-8 grid gap-8 md:grid-cols-2">
                  <label className="block">
                    <span className="meta !text-background/60">{t.name}</span>
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                      className="mt-2 w-full border-b border-background/40 bg-transparent py-3 text-lg outline-none transition-colors placeholder:text-background/40 focus:border-background"
                    />
                  </label>
                  <label className="block md:col-span-2">
                    <span className="meta !text-background/60">{t.goal}</span>
                    <textarea
                      value={goal}
                      onChange={(e) => setGoal(e.target.value)}
                      rows={3}
                      placeholder={t.goalPlaceholder}
                      className="mt-2 w-full resize-none border-b border-background/40 bg-transparent py-3 text-lg outline-none transition-colors placeholder:text-background/40 focus:border-background"
                    />
                  </label>
                </div>
                <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
                  <button
                    type="submit"
                    className="group inline-flex items-center gap-3 bg-background px-7 py-4 text-[15px] text-foreground transition-transform duration-300 ease-out hover:-translate-y-0.5"
                  >
                    {t.send}
                    <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
                  </button>
                  <a
                    href={site.social.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[15px] underline decoration-background/30 underline-offset-4 transition-colors hover:decoration-background"
                  >
                    {t.linkedin}
                    <ArrowUpRight size={14} aria-hidden />
                  </a>
                </div>
                <p className="mt-5 max-w-md text-[13px] leading-relaxed text-background/60" lang={lang}>
                  {t.sendNote}
                </p>
              </m.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* The four sessions                                                   */
/* ------------------------------------------------------------------ */

function Sessions({ program, t, focusSessions }: { program: Program; t: Labels; focusSessions: number[] }) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { margin: "-20% 0px -20% 0px" });
  const reduce = useReducedMotion();
  const running = playing && inView && !reduce;
  const count = program.sessions.length;

  useEffect(() => {
    if (!running) return;
    const id = setTimeout(() => setActive((a) => (a + 1) % count), SESSION_MS);
    return () => clearTimeout(id);
  }, [running, active, count]);

  // Arriving from a "#session-N" link opens that session.
  useEffect(() => {
    const open = () => {
      const match = window.location.hash.match(/^#session-(\d+)$/);
      if (match) {
        setActive(Math.min(count, Math.max(1, Number(match[1]))) - 1);
        setPlaying(false);
      }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [count]);

  const pick = (i: number) => {
    setActive(i);
    setPlaying(false);
  };
  const session = program.sessions[active];

  return (
    <section ref={ref} aria-labelledby="route-title" className="border-b border-border">
      <div className="shell py-20 md:py-28">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="meta">{t.route}</p>
            <h2 id="route-title" className="mt-4 font-display text-5xl leading-[1] tracking-tight md:text-7xl">
              {program.programTitle}
            </h2>
            {program.programIntro && <p className="mt-6 max-w-xl text-[1.0625rem] leading-relaxed text-muted">{program.programIntro}</p>}
          </div>
          {!reduce && (
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="meta inline-flex items-center gap-2 border border-border px-3 py-2 transition-colors hover:border-foreground hover:text-foreground"
            >
              {playing ? <Pause size={12} aria-hidden /> : <Play size={12} aria-hidden />}
              {playing ? t.pause : t.play}
            </button>
          )}
        </div>

        <div className="mt-14 grid gap-10 lg:grid-cols-12 lg:gap-x-6">
          <div role="tablist" aria-label={program.programTitle} className="lg:col-span-5">
            {program.sessions.map((s, i) => {
              const on = i === active;
              const inFocus = focusSessions.includes(i + 1);
              return (
                <button
                  key={s.label}
                  id={`session-${i + 1}`}
                  role="tab"
                  aria-selected={on}
                  aria-controls="session-panel"
                  onClick={() => pick(i)}
                  className="group relative block w-full scroll-mt-24 border-t border-border py-6 text-left last:border-b"
                >
                  <span className="flex items-baseline gap-5">
                    <span className={`font-mono text-[12px] transition-colors ${on ? "text-foreground" : "text-muted"}`}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span
                      className={`font-display text-2xl leading-tight tracking-tight transition-all duration-500 md:text-3xl ${
                        on ? "translate-x-2 text-foreground" : "text-muted group-hover:text-foreground"
                      }`}
                    >
                      {s.name || s.label}
                    </span>
                    {inFocus && (
                      <m.span
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="meta ml-auto shrink-0 border border-foreground px-2 py-1 !text-foreground"
                      >
                        {t.inFocus}
                      </m.span>
                    )}
                  </span>
                  {/* Progress of the autoplay */}
                  <span aria-hidden className="absolute inset-x-0 -top-px h-px overflow-hidden">
                    {on && (
                      <m.span
                        key={`${active}-${running}`}
                        className="block h-full origin-left bg-foreground"
                        initial={{ scaleX: running ? 0 : 1 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: running ? SESSION_MS / 1000 : 0.4, ease: "linear" }}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div id="session-panel" role="tabpanel" aria-live="polite" className="relative min-h-[28rem] overflow-hidden bg-card p-8 md:p-12 lg:col-span-6 lg:col-start-7">
            <AnimatePresence mode="wait" initial={false}>
              <m.div
                key={active}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -30 }}
                transition={{ duration: 0.5, ease: EASE }}
              >
                <span aria-hidden className="text-outline pointer-events-none absolute -bottom-10 -right-3 font-display text-[10rem] leading-none opacity-40 md:text-[14rem]">
                  {String(active + 1).padStart(2, "0")}
                </span>
                <p className="meta relative">{session.label}</p>
                <h3 className="relative mt-3 max-w-md font-display text-4xl leading-[1.05] tracking-tight md:text-5xl">{session.name || session.label}</h3>
                <ul className="relative mt-10 space-y-5">
                  {session.points.map((point, i) => (
                    <m.li
                      key={point}
                      className="flex gap-4 border-t border-border pt-5 text-[1.0625rem] leading-relaxed"
                      initial={{ opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.45, delay: 0.15 + i * 0.09, ease: EASE }}
                    >
                      <Check size={18} className="mt-1 shrink-0" aria-hidden />
                      {point}
                    </m.li>
                  ))}
                </ul>
              </m.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Testimonials                                                        */
/* ------------------------------------------------------------------ */

export function TestimonialCarousel({
  items,
  title,
  note,
  lang,
  language,
}: {
  items: { name: string; country?: string; quote: string }[];
  title: string;
  note?: string;
  lang: Lang;
  language: string;
}) {
  const t = getDictionary(lang).program;
  const [index, setIndex] = useState(0);
  const [hover, setHover] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { margin: "-25% 0px -25% 0px" });
  const reduce = useReducedMotion();
  const running = inView && !hover && !reduce && items.length > 1;

  useEffect(() => {
    if (!running) return;
    const id = setTimeout(() => setIndex((i) => (i + 1) % items.length), QUOTE_MS);
    return () => clearTimeout(id);
  }, [running, index, items.length]);

  const go = (d: number) => setIndex((i) => (i + d + items.length) % items.length);
  const item = items[index];

  return (
    <section
      ref={ref}
      aria-labelledby="testimonials"
      aria-roledescription="carousel"
      className="border-b border-border"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
    >
      <div className="shell py-20 md:py-28">
        <div className="flex items-center justify-between gap-6">
          <h2 id="testimonials" className="meta">
            {title}
          </h2>
          <div className="flex items-center gap-2">
            <span className="meta tabular-nums">
              {String(index + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}
            </span>
            <button type="button" onClick={() => go(-1)} aria-label={t.previous} className="ml-3 flex h-10 w-10 items-center justify-center border border-border transition-colors hover:border-foreground">
              <ArrowLeft size={16} aria-hidden />
            </button>
            <button type="button" onClick={() => go(1)} aria-label={t.next} className="flex h-10 w-10 items-center justify-center border border-border transition-colors hover:border-foreground">
              <ArrowRight size={16} aria-hidden />
            </button>
          </div>
        </div>

        <div className="relative mt-12 min-h-[22rem] md:min-h-[20rem]" aria-live={running ? "off" : "polite"}>
          <span aria-hidden className="pointer-events-none absolute -left-2 -top-16 font-display text-[10rem] leading-none text-border md:text-[14rem]">
            &ldquo;
          </span>
          <AnimatePresence mode="wait" initial={false}>
            <m.figure
              key={index}
              lang={language}
              className="relative max-w-4xl"
              initial={{ opacity: 0, y: 20, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -20, filter: "blur(6px)" }}
              transition={{ duration: 0.6, ease: EASE }}
            >
              <blockquote className="font-display text-2xl italic leading-snug md:text-4xl md:leading-tight">{item.quote}</blockquote>
              <figcaption className="meta mt-8">
                {item.name}
                {item.country && <> · {item.country}</>}
              </figcaption>
            </m.figure>
          </AnimatePresence>
        </div>

        <div className="mt-10 grid gap-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
          {items.map((it, i) => (
            <button key={it.name} type="button" onClick={() => setIndex(i)} aria-label={it.name} className="group py-3">
              <span className="block h-px w-full overflow-hidden bg-border">
                {i === index ? (
                  <m.span
                    key={`${index}-${running}`}
                    className="block h-full origin-left bg-foreground"
                    initial={{ scaleX: running ? 0 : 1 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: running ? QUOTE_MS / 1000 : 0.3, ease: "linear" }}
                  />
                ) : (
                  <span className={`block h-full bg-foreground transition-opacity ${i < index ? "opacity-100" : "opacity-0 group-hover:opacity-40"}`} />
                )}
              </span>
            </button>
          ))}
        </div>
        {note && <p className="meta mt-8">{note}</p>}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* FAQ                                                                 */
/* ------------------------------------------------------------------ */

export function Faq({ items, title, lang, language }: { items: { question: string; answer: string[] }[]; title: string; lang: Lang; language: string }) {
  const t = getDictionary(lang).program;
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section aria-labelledby="faq-title" className="border-b border-border">
      <div className="shell grid gap-10 py-20 md:py-28 lg:grid-cols-12 lg:gap-x-6">
        <div className="lg:col-span-4">
          <p className="meta">{t.faqLabel}</p>
          <h2 id="faq-title" className="mt-4 font-display text-5xl leading-[1] tracking-tight md:text-6xl">
            {title}
          </h2>
        </div>
        <ul lang={language} className="lg:col-span-7 lg:col-start-6">
          {items.map((item, i) => {
            const on = open === i;
            return (
              <li key={item.question} className="border-t border-border last:border-b">
                <h3>
                  <button
                    type="button"
                    aria-expanded={on}
                    aria-controls={`faq-${i}`}
                    onClick={() => setOpen(on ? null : i)}
                    className="group flex w-full items-start justify-between gap-6 py-6 text-left"
                  >
                    <span className="font-display text-xl leading-snug tracking-tight md:text-2xl">{item.question}</span>
                    <span className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${on ? "rotate-45 border-foreground bg-foreground text-background" : "border-border group-hover:border-foreground"}`}>
                      <Plus size={14} aria-hidden />
                    </span>
                  </button>
                </h3>
                <div id={`faq-${i}`} className={`grid transition-[grid-template-rows] duration-500 ease-editorial ${on ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                  <div className="overflow-hidden">
                    <div className={`max-w-xl pb-8 text-[1.0625rem] leading-relaxed text-muted transition-opacity duration-500 ${on ? "opacity-100" : "opacity-0"}`}>
                      {item.answer.map((p, j) => (
                        <p key={j} className={j ? "mt-4" : ""}>
                          {p}
                        </p>
                      ))}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
