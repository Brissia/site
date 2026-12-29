"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * The site's own analytics: no cookies, nothing stored in the visitor's browser.
 * Sends page views, active reading time, scroll depth and four actions
 * (subscribe, download, contact, leaving for another site) to /api/m.
 */
type View = { id: string; path: string; shownAt: number | null; active: number; scroll: number };

let current: View | null = null;
let landed = false;

function send(data: Record<string, unknown>) {
  const body = JSON.stringify(data);
  if (!navigator.sendBeacon?.("/api/m", body)) {
    fetch("/api/m", { method: "POST", body, keepalive: true }).catch(() => {});
  }
}

function pause() {
  if (current && current.shownAt !== null) {
    current.active += Date.now() - current.shownAt;
    current.shownAt = null;
  }
}

function leave() {
  if (!current) return;
  pause();
  send({ type: "leave", id: current.id, seconds: Math.round(current.active / 1000), scroll: current.scroll });
}

function measureScroll() {
  if (!current) return;
  const { scrollHeight } = document.documentElement;
  const seen = Math.round(((window.scrollY + window.innerHeight) / Math.max(1, scrollHeight)) * 100);
  current.scroll = Math.max(current.scroll, Math.min(100, seen));
}

/** After reading the labels, remove them, so a copied address does not carry the old channel. */
function takeLabels() {
  const url = new URL(window.location.href);
  const labels = {
    source: url.searchParams.get("utm_source") ?? "",
    campaign: url.searchParams.get("utm_campaign") ?? "",
    link: url.searchParams.get("utm_content") ?? "",
  };
  const tracked = [...url.searchParams.keys()].filter((key) => /^utm_/.test(key));
  if (tracked.length > 0) {
    tracked.forEach((key) => url.searchParams.delete(key));
    window.history.replaceState(null, "", url);
  }
  return labels;
}

function open() {
  const path = window.location.pathname;
  if (current?.path === path) return;
  leave();
  // crypto.randomUUID needs https; on other addresses there is nothing to measure.
  if (!crypto.randomUUID) return;
  current = { id: crypto.randomUUID(), path, shownAt: document.hidden ? null : Date.now(), active: 0, scroll: 0 };
  const first = landed ? {} : { referrer: document.referrer, ...takeLabels() };
  landed = true;
  send({ type: "view", id: current.id, path, ...first });
}

const goal = (name: string, label: string) => send({ type: "goal", name, label, path: window.location.pathname });

function onClick(event: MouseEvent) {
  const anchor = (event.target as Element | null)?.closest?.("a");
  if (!anchor?.href) return;
  if (anchor.protocol === "mailto:") return goal("contacto", "Correo");
  if (anchor.hasAttribute("download") || anchor.pathname.startsWith("/downloads/")) {
    return goal("descarga", decodeURIComponent(anchor.pathname.split("/").pop() ?? ""));
  }
  if (/^https?:$/.test(anchor.protocol) && anchor.host !== window.location.host) {
    goal("salida", `${anchor.host.replace(/^www\./, "")}${anchor.pathname}`);
  }
}

function onSubmit(event: SubmitEvent) {
  const form = event.target as HTMLFormElement;
  const action = form.getAttribute("action") ?? "";
  if (/kit\.com|convertkit\.com/.test(action)) goal("suscripcion", form.closest("[role=dialog]") ? "Ventana" : "Formulario");
  else if (form.closest("#fit")) goal("contacto", "Programa People");
}

function onVisibility() {
  if (document.hidden) leave();
  else if (current) current.shownAt ??= Date.now();
}

export function Analytics() {
  const pathname = usePathname();

  useEffect(() => {
    open();
    // Once the new page has settled. A timer, because animation frames do not run in background tabs.
    const timer = setTimeout(measureScroll, 500);
    return () => clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    // Capture phase: runs before a component can stop or replace the event.
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", leave);
    window.addEventListener("scroll", measureScroll, { passive: true });
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("scroll", measureScroll);
    };
  }, []);

  return null;
}
