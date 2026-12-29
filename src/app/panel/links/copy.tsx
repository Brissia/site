"use client";

import { useState } from "react";

export function Copy({ text }: { text: string }) {
  const [state, setState] = useState("Copiar");
  return (
    <button
      type="button"
      aria-live="polite"
      aria-label={`${state}: ${text}`}
      className="link-quiet"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState("Copiado");
        } catch {
          setState("No se pudo copiar");
        }
        setTimeout(() => setState("Copiar"), 2000);
      }}
    >
      {state}
    </button>
  );
}
