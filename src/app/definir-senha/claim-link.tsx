"use client";

import { useEffect, useRef, useState } from "react";
import { claimAuthLink } from "@/server/actions";

export function ClaimLink({
  code,
  tokenHash,
  type,
}: {
  code?: string;
  tokenHash?: string;
  type?: string;
}) {
  const [error, setError] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    claimAuthLink({ code, tokenHash, type }).then((result) => {
      if (result.redirectTo) {
        window.location.replace(result.redirectTo);
        return;
      }
      setError(result.error ?? "Não consegui abrir o link.");
    });
  }, [code, tokenHash, type]);

  return (
    <main className="app">
      <h1>Definir senha</h1>
      {error ? <p className="error">{error}</p> : <p className="muted">Confirmando o link…</p>}
    </main>
  );
}
