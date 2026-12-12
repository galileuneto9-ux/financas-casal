"use client";

import { useActionState, useEffect, type ReactNode } from "react";
import type { ActionResult } from "@/server/actions";

export function PendingForm({
  action,
  children,
  className,
}: {
  action: (formData: FormData) => Promise<ActionResult>;
  children: ReactNode;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(
    async (_prev: ActionResult, formData: FormData) => action(formData),
    {},
  );
  useEffect(() => {
    if (state.redirectTo) window.location.assign(state.redirectTo);
  }, [state.redirectTo]);
  return (
    <form action={formAction} className={className}>
      {children}
      {pending ? <p className="faint">Salvando…</p> : null}
      {state.error ? <p className="error" role="alert">{state.error}</p> : null}
      {state.ok && !state.link ? <p className="note">Pronto.</p> : null}
      {state.link ? (
        <p className="note">
          Este link abre a tela de aceite e só vale uma vez. Ele não fica salvo no app.
          <br />
          <strong>{state.link}</strong>
        </p>
      ) : null}
    </form>
  );
}
