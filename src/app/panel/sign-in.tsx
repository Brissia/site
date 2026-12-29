"use client";

import { useActionState } from "react";
import { signIn } from "./actions";
import { button, field } from "./styles";

export function SignIn() {
  const [state, action, pending] = useActionState(signIn, {});
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <h1 className="font-display text-4xl tracking-tight">Panel</h1>
      <form action={action} className="mt-8 flex flex-col gap-3">
        <label htmlFor="password" className="text-[14px]">
          Contraseña
        </label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className={field} />
        <button type="submit" disabled={pending} className={button}>
          Entrar
        </button>
        <p role="alert" className="min-h-6 text-[14px]">
          {state.error}
        </p>
      </form>
    </main>
  );
}
