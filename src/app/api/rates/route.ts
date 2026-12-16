import { NextResponse } from "next/server";
import { getExchangeRate, normalizeCurrency } from "@/lib/currency";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const from = normalizeCurrency(searchParams.get("from") ?? "USD", "USD");
  const to = normalizeCurrency(searchParams.get("to") ?? "CAD", "CAD");

  const result = await getExchangeRate(from, to);
  return NextResponse.json(
    { from, to, ...result },
    { headers: { "cache-control": "private, no-store" } },
  );
}
