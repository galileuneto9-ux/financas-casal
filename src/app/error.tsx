"use client";

export default function ErrorScreen({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main className="app">
      <h1>Algo saiu do lugar</h1>
      <p className="error">{error.message || "Não consegui carregar esta tela."}</p>
      <button className="btn primary" type="button" onClick={reset}>Tentar de novo</button>
    </main>
  );
}
