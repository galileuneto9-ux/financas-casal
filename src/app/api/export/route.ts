import { NextResponse, type NextRequest } from "next/server";
import { currentMonth } from "@/lib/dates";
import { loadBundle } from "@/server/load";
import { gate } from "@/server/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const current = await gate();
  if (current.kind !== "ready") return NextResponse.json({ error: "auth" }, { status: 401 });
  const bundle = await loadBundle(current.supabase, current.session, currentMonth());
  await current.supabase.from("audit_log").insert({
    household_id: current.session.householdId,
    user_id: current.session.userId,
    action: "export",
    entity: "household",
    entity_id: current.session.householdId,
  });
  const format = request.nextUrl.searchParams.get("format");
  if (format === "json") {
    const body = {
      exportedAt: new Date().toISOString(),
      household: current.session.householdName,
      accounts: bundle.accounts,
      transactions: bundle.transactions,
      categories: bundle.categories,
      rules: bundle.rules.filter((rule) => rule.householdId),
      fixed: bundle.fixed,
      budgets: bundle.budgets,
      goals: bundle.goals,
      plan: bundle.plan,
    };
    return new NextResponse(JSON.stringify(body, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": "attachment; filename=casa-clara.json",
      },
    });
  }
  const names = new Map(bundle.categories.map((category) => [category.id, category.name]));
  const accounts = new Map(bundle.accounts.map((account) => [account.id, account.name]));
  const lines = ["data;descricao;valor;direcao;categoria;conta;tipo;ignorado"];
  for (const tx of bundle.transactions) {
    const signed = tx.direction === "out" ? -tx.amountCents : tx.amountCents;
    const abs = Math.abs(signed);
    const amount = `${signed < 0 ? "-" : ""}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")}`;
    const cells = [
      tx.postedAt,
      tx.descriptionRaw.replaceAll(";", ","),
      amount,
      tx.direction === "out" ? "saida" : "entrada",
      names.get(tx.categoryId ?? "") ?? "",
      accounts.get(tx.accountId) ?? "",
      tx.kind,
      tx.excluded ? "sim" : "nao",
    ];
    lines.push(cells.join(";"));
  }
  return new NextResponse(`\uFEFF${lines.join("\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=casa-clara.csv",
    },
  });
}
