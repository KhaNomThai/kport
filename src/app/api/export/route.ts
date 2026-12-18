import { bangkokToday, loadPortfolio } from "@/lib/data/portfolio";
import { holdingsCsv, transactionsCsv } from "@/lib/export/csv";
import { backupJson } from "@/lib/export/json";
import { buildWorkbook } from "@/lib/export/xlsx";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const CSV = "text/csv; charset=utf-8";

/**
 * GET /api/export?type=xlsx|transactions-csv|holdings-csv|json&portfolio=<id>
 * Built on the server from the signed-in user's rows (RLS scopes every query),
 * so the browser never downloads the SheetJS library.
 */
export async function GET(request: Request) {
  const db = await createClient();
  const { data: claims } = await db.auth.getClaims();
  if (!claims)
    return Response.json({ error: "Not signed in" }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const type = params.get("type");
  const portfolioId = z.uuid().safeParse(params.get("portfolio"));
  if (!portfolioId.success)
    return Response.json({ error: "Unknown portfolio" }, { status: 400 });
  const date = bangkokToday();
  const data = await loadPortfolio(db, portfolioId.data);
  if (!data)
    return Response.json(
      { error: "No transactions to export" },
      { status: 404 },
    );

  // A ledger that fails validation can still be backed up (CSV, JSON), but
  // its holdings can't be computed until it is fixed.
  const needsFix = () =>
    Response.json(
      {
        error: `Fix the ledger first: ${data.status === "invalid" ? data.errors[0]?.message : ""}`,
      },
      { status: 409 },
    );

  let body: BodyInit;
  let mime: string;
  let name: string;
  switch (type) {
    case "xlsx":
      if (data.status !== "ok") return needsFix();
      body = new Blob([buildWorkbook({ ...data, date }) as BlobPart]);
      mime =
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      name = `KPort ${date}.xlsx`;
      break;
    case "transactions-csv":
      body = transactionsCsv(data.ledger, data.securities);
      mime = CSV;
      name = `KPort transactions ${date}.csv`;
      break;
    case "holdings-csv":
      if (data.status !== "ok") return needsFix();
      body = holdingsCsv(data.holdings);
      mime = CSV;
      name = `KPort holdings ${date}.csv`;
      break;
    case "json": {
      const { data: portfolios } = await db
        .from("portfolios")
        .select("name, base_currency")
        .eq("id", portfolioId.data);
      body = backupJson({
        exportedAt: new Date().toISOString(),
        portfolios: (portfolios ?? []).map((p) => ({
          name: p.name,
          baseCurrency: p.base_currency,
        })),
        securities: data.securities,
        transactions: data.ledger,
        manualPrices: data.manual.map(({ symbol, price, prevClose }) => ({
          symbol,
          price,
          prevClose,
        })),
      });
      mime = "application/json";
      name = `KPort backup ${date}.json`;
      break;
    }
    default:
      return Response.json({ error: "Unknown export type" }, { status: 400 });
  }

  return new Response(body, {
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `attachment; filename="${name}"`,
      // Personal financial data: never keep it in a shared cache.
      "Cache-Control": "private, no-store",
    },
  });
}
