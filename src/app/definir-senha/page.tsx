"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PendingForm } from "@/components/forms";
import { friendlyAuthError, parseAuthHash } from "@/lib/auth-hash";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import { claimAuthLink, setPasswordFromLink } from "@/server/actions";

type Phase = { kind: "checking" } | { kind: "form" } | { kind: "error"; message: string } | { kind: "need-link" };

export default function DefinirSenhaPage() {
  const [phase, setPhase] = useState<Phase>({ kind: "checking" });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const hash = parseAuthHash(window.location.hash);
    const params = new URLSearchParams(window.location.search);
    if (hash.kind === "error") {
      clearHash();
      setPhase(hash);
      return;
    }
    if (hash.kind === "session") {
      const supabase = createBrowserSupabase();
      if (!supabase) {
        setPhase({ kind: "error", message: "Configure o Supabase." });
        return;
      }
      supabase.auth
        .setSession({ access_token: hash.accessToken, refresh_token: hash.refreshToken })
        .then(({ error }) => {
          clearHash();
          if (error) setPhase({ kind: "error", message: friendlyAuthError(error.message) });
          else setPhase({ kind: "form" });
        });
      return;
    }
    const code = params.get("code");
    const tokenHash = params.get("token_hash");
    const type = params.get("type");
    const queryError = params.get("error_description") || params.get("error");
    if (queryError && !code && !tokenHash) {
      setPhase({ kind: "error", message: friendlyAuthError(queryError) });
      return;
    }
    if (code || tokenHash) {
      claimAuthLink({ code, tokenHash, type }).then((result) => {
        if (result.redirectTo) {
          window.location.replace(result.redirectTo);
          return;
        }
        setPhase({ kind: "error", message: result.error ?? "Este link expirou ou já foi usado. Peça outro." });
      });
      return;
    }
    const supabase = createBrowserSupabase();
    if (!supabase) {
      setPhase({ kind: "need-link" });
      return;
    }
    supabase.auth.getUser().then(({ data }) => {
      setPhase(data.user ? { kind: "form" } : { kind: "need-link" });
    });
  }, []);

  if (phase.kind === "checking") {
    return (
      <main className="app">
        <h1>Definir senha</h1>
        <p className="muted">Confirmando o link…</p>
      </main>
    );
  }
  if (phase.kind === "error") {
    return (
      <main className="app">
        <h1>Link inválido</h1>
        <p className="error">{phase.message}</p>
        <p><Link href="/recuperar">Pedir outro link</Link></p>
      </main>
    );
  }
  if (phase.kind === "need-link") {
    return (
      <main className="app">
        <h1>Definir senha</h1>
        <p>Abra o link do e-mail para criar a senha. Ele vale uma vez.</p>
        <p><Link href="/recuperar">Pedir outro link</Link></p>
      </main>
    );
  }
  return (
    <main className="app">
      <h1>Definir senha</h1>
      <p className="muted">Escolha uma senha de pelo menos 10 caracteres. Depois você entra na sua casa.</p>
      <PendingForm action={setPasswordFromLink}>
        <label className="field">Nova senha
          <input name="password" type="password" autoComplete="new-password" required minLength={10} />
        </label>
        <button className="btn primary full" type="submit">Salvar senha</button>
      </PendingForm>
    </main>
  );
}

function clearHash() {
  const url = new URL(window.location.href);
  url.hash = "";
  window.history.replaceState(null, "", `${url.pathname}${url.search}`);
}
