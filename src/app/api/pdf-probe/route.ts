import { parseItauCheckingPdf } from "@/lib/parsers/pdf-itau";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Só existe para o teste do bundle de produção. Fora isso responde 404. */
export async function POST(request: Request) {
  if (process.env.PDF_PROBE !== "1") {
    return new Response("not found", { status: 404 });
  }
  const bytes = new Uint8Array(await request.arrayBuffer());
  const parsed = await parseItauCheckingPdf(bytes);
  const rows = parsed.rows.filter((row) => !row.suspicious);
  return Response.json({
    balanceCents: parsed.balanceCents,
    descriptions: rows.map((row) => row.descriptionRaw),
  });
}
