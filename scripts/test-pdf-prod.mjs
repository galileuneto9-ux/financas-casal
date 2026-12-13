import { spawn } from "node:child_process";
import { once } from "node:events";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const port = 3456;
const origin = `http://127.0.0.1:${port}`;

const pdf = await syntheticPdf();
const child = spawn("npx", ["next", "start", "-p", String(port)], {
  cwd: new URL("..", import.meta.url),
  env: {
    ...process.env,
    PDF_PROBE: "1",
    NEXT_PUBLIC_SUPABASE_URL: "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
  },
  detached: true,
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
child.stdout.on("data", (chunk) => {
  log += chunk.toString();
});
child.stderr.on("data", (chunk) => {
  log += chunk.toString();
});

try {
  await waitForServer();
  const response = await fetch(`${origin}/api/pdf-probe`, {
    method: "POST",
    headers: { "content-type": "application/pdf" },
    body: pdf,
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`POST /api/pdf-probe ${response.status}: ${text}\n${log}`);
  }
  const body = JSON.parse(text);
  const joined = (body.descriptions ?? []).join(" | ");
  if (body.balanceCents !== 120000) throw new Error(`saldo inesperado: ${body.balanceCents}`);
  if (!joined.includes("PAGAMENTO DE PIX QR CODE")) {
    throw new Error(`descrição fora de ordem ou ausente: ${joined}`);
  }
  if (joined.includes("CODE PAGAMENTO")) throw new Error(`continuação invertida: ${joined}`);
  console.log("PDF no next start ok:", joined);
} finally {
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
  await Promise.race([once(child, "exit").catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 2000))]);
  try {
    process.kill(-child.pid, "SIGKILL");
  } catch {
    // já encerrou
  }
}

async function waitForServer() {
  const started = Date.now();
  while (Date.now() - started < 30000) {
    try {
      const response = await fetch(`${origin}/entrar`);
      if (response.ok || response.status === 307 || response.status === 302) return;
    } catch {
      // servidor ainda subindo
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`next start não respondeu\n${log}`);
}

async function syntheticPdf() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const text = (value, x, y, size = 9) => page.drawText(value, { x, y, size, font, color: rgb(0, 0, 0) });
  text("FULANO DE TAL EXEMPLO", 330, 800, 11);
  text("CPF: 000.000.000-00 agencia: 0000 conta: 00000-0", 200, 784, 9);
  text("Saldo em conta", 40, 750, 10);
  text("R$ 1.200,00", 40, 734, 12);
  text("Data", 40, 700);
  text("Lancamentos", 130, 700);
  text("Descricao", 280, 700);
  text("Valor (R$)", 430, 700);
  text("Saldo (R$)", 510, 700);
  text("10/12/2026", 40, 680);
  text("PAGAMENTO DE PIX QR", 130, 680);
  text("PADARIA EXEMPLO", 280, 680);
  text("-32,90", 430, 680);
  text("CODE", 130, 666);
  text("LTDA", 280, 666);
  text("Posicao consolidada", 40, 80, 10);
  return Buffer.from(await doc.save());
}
