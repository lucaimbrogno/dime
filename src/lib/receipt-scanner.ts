import { normalizeCurrency } from "./currency";
import type { ExpenseCategory, ReceiptScanResult } from "./types";

const ALLOWED_CATEGORIES = new Set<ExpenseCategory>([
  "food",
  "lodging",
  "transport",
  "activities",
  "groceries",
  "other",
]);

export async function scanReceiptImage(params: {
  imageBase64: string;
  mimeType: string;
  defaultCurrency: string;
}): Promise<ReceiptScanResult> {
  const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
  const defaultCurrency = normalizeCurrency(params.defaultCurrency, "CAD");
  const today = new Date().toISOString().slice(0, 10);

  if (!apiKey) {
    return buildSampleScan(defaultCurrency, today);
  }

  const prompt = `Extract receipt details from this image and return ONLY valid JSON with these exact keys:
{
  "merchant": string (short store/restaurant name),
  "date": string (YYYY-MM-DD, use "${today}" if unreadable),
  "currency": string (3-letter ISO code like CAD, USD, EUR, GBP, JPY, MXN; use "${defaultCurrency}" if unclear),
  "total": number (final total paid, positive number),
  "subtotal": number | null,
  "tax": number | null,
  "tip": number | null,
  "category": "food" | "lodging" | "transport" | "activities" | "groceries" | "other",
  "items": Array<{ "name": string, "amount": number }> (main line items, up to 20),
  "notes": string (brief 1-line summary or empty string)
}`;

  const requestBody = JSON.stringify({
    model: "gpt-6-luna",
    reasoning_effort: "none",
    response_format: { type: "json_object" },
    max_completion_tokens: 900,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          {
            type: "image_url",
            image_url: {
              url: `data:${params.mimeType};base64,${params.imageBase64}`,
              detail: "auto",
            },
          },
        ],
      },
    ],
  });

  let response: Response | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: requestBody,
    });

    if (response.ok) break;

    let errCode = "";
    let errMessage = "";
    try {
      const errBody = (await response.json()) as {
        error?: { code?: string; message?: string };
      };
      errCode = errBody.error?.code ?? "";
      errMessage = errBody.error?.message ?? "";
    } catch {
      // ignore parse errors
    }

    if (response.status === 429 && errCode === "insufficient_quota") {
      throw new Error(
        "OpenAI API has no billing credit left — add API credits at platform.openai.com/settings/organization/billing.",
      );
    }

    if (response.status === 429 && attempt === 0) {
      await new Promise((r) => setTimeout(r, 1500));
      continue;
    }

    if (response.status === 429) {
      throw new Error(
        "OpenAI rate limit reached — please wait a few seconds and try again.",
      );
    }

    throw new Error(
      errMessage
        ? `OpenAI receipt scan failed (${response.status}): ${errMessage}`
        : `OpenAI receipt scan failed (${response.status})`,
    );
  }

  if (!response || !response.ok) {
    throw new Error("OpenAI receipt scan failed");
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("OpenAI returned an empty receipt response");
  }

  const parsed = JSON.parse(content) as Record<string, unknown>;
  const rawTotal = Number(parsed.total);
  const total =
    Number.isFinite(rawTotal) && rawTotal > 0 ? Number(rawTotal.toFixed(2)) : 0;

  const rawCategory = String(parsed.category ?? "other") as ExpenseCategory;
  const category = ALLOWED_CATEGORIES.has(rawCategory) ? rawCategory : "other";

  const items = Array.isArray(parsed.items)
    ? parsed.items
        .filter(
          (i): i is { name: string; amount: number } =>
            Boolean(i) &&
            typeof i === "object" &&
            typeof (i as Record<string, unknown>).name === "string" &&
            Number.isFinite(Number((i as Record<string, unknown>).amount)),
        )
        .slice(0, 25)
        .map((i) => ({
          name: i.name.trim().slice(0, 100),
          amount: Number(Number(i.amount).toFixed(2)),
        }))
    : [];

  const dateStr =
    typeof parsed.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
      ? parsed.date
      : today;

  return {
    mode: "live",
    merchant:
      typeof parsed.merchant === "string" && parsed.merchant.trim()
        ? parsed.merchant.trim().slice(0, 100)
        : "Receipt Expense",
    date: dateStr,
    currency: normalizeCurrency(String(parsed.currency ?? ""), defaultCurrency),
    total,
    subtotal: parseOptionalNumber(parsed.subtotal),
    tax: parseOptionalNumber(parsed.tax),
    tip: parseOptionalNumber(parsed.tip),
    category,
    items,
    notes: typeof parsed.notes === "string" ? parsed.notes.trim().slice(0, 300) : "",
  };
}

function parseOptionalNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(2)) : null;
}

function buildSampleScan(
  defaultCurrency: string,
  today: string,
): ReceiptScanResult {
  const isJpy = defaultCurrency === "JPY";
  return {
    mode: "sample",
    merchant: "Izakaya Torikizoku",
    date: today,
    currency: isJpy ? "JPY" : defaultCurrency,
    total: isJpy ? 8640 : 86.4,
    subtotal: isJpy ? 7500 : 75.0,
    tax: isJpy ? 750 : 7.5,
    tip: isJpy ? 390 : 3.9,
    category: "food",
    items: isJpy
      ? [
          { name: "Yakitori Platter x2", amount: 3600 },
          { name: "Karaage & Edamame", amount: 1800 },
          { name: "Draft Drinks x4", amount: 2100 },
        ]
      : [
          { name: "Shared Appetizers", amount: 24.5 },
          { name: "Main Dishes x2", amount: 36.0 },
          { name: "Drinks", amount: 14.5 },
        ],
    notes: "Sample scan result — add OPENAI_API_KEY to enable live AI receipt reading.",
  };
}
