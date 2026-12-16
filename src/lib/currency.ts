export interface CurrencyInfo {
  code: string;
  symbol: string;
  name: string;
  decimals: number;
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: "CAD", symbol: "CA$", name: "Canadian Dollar", decimals: 2 },
  { code: "USD", symbol: "US$", name: "US Dollar", decimals: 2 },
  { code: "EUR", symbol: "€", name: "Euro", decimals: 2 },
  { code: "GBP", symbol: "£", name: "British Pound", decimals: 2 },
  { code: "JPY", symbol: "¥", name: "Japanese Yen", decimals: 0 },
  { code: "MXN", symbol: "MX$", name: "Mexican Peso", decimals: 2 },
  { code: "AUD", symbol: "A$", name: "Australian Dollar", decimals: 2 },
  { code: "CHF", symbol: "CHF ", name: "Swiss Franc", decimals: 2 },
  { code: "NZD", symbol: "NZ$", name: "New Zealand Dollar", decimals: 2 },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar", decimals: 2 },
  { code: "KRW", symbol: "₩", name: "South Korean Won", decimals: 0 },
  { code: "THB", symbol: "฿", name: "Thai Baht", decimals: 2 },
  { code: "INR", symbol: "₹", name: "Indian Rupee", decimals: 2 },
  { code: "BRL", symbol: "R$", name: "Brazilian Real", decimals: 2 },
];

export const CURRENCY_MAP = new Map<string, CurrencyInfo>(
  CURRENCIES.map((c) => [c.code, c]),
);

// Approximate USD base fallback rates if live rate fetch is unavailable
const FALLBACK_PER_USD: Record<string, number> = {
  USD: 1,
  CAD: 1.4,
  EUR: 0.92,
  GBP: 0.79,
  JPY: 154,
  MXN: 20.1,
  AUD: 1.54,
  CHF: 0.88,
  NZD: 1.69,
  SGD: 1.34,
  KRW: 1400,
  THB: 34.5,
  INR: 84.5,
  BRL: 5.8,
};

export function isSupportedCurrency(code: string): boolean {
  return CURRENCY_MAP.has(code.toUpperCase());
}

export function normalizeCurrency(code: string, fallback = "CAD"): string {
  const upper = code.trim().toUpperCase();
  return CURRENCY_MAP.has(upper) ? upper : fallback;
}

export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

export function formatMoney(cents: number, currencyCode: string): string {
  const code = normalizeCurrency(currencyCode);
  const info = CURRENCY_MAP.get(code)!;
  const amount = cents / 100;
  const absFormatted = new Intl.NumberFormat("en-CA", {
    minimumFractionDigits: info.decimals,
    maximumFractionDigits: info.decimals,
  }).format(Math.abs(amount));
  const sign = cents < 0 ? "-" : "";
  return `${sign}${info.symbol}${absFormatted}`;
}

export function fallbackRate(from: string, to: string): number {
  const f = normalizeCurrency(from);
  const t = normalizeCurrency(to);
  if (f === t) return 1;
  const perUsdFrom = FALLBACK_PER_USD[f] ?? 1;
  const perUsdTo = FALLBACK_PER_USD[t] ?? 1;
  return Number((perUsdTo / perUsdFrom).toFixed(6));
}

const rateCache = new Map<string, { rate: number; expiresAt: number }>();
const CACHE_TTL_MS = 60 * 60 * 1000;

export async function getExchangeRate(
  from: string,
  to: string,
): Promise<{ rate: number; source: "live" | "fallback"; date: string }> {
  const f = normalizeCurrency(from);
  const t = normalizeCurrency(to);
  const today = new Date().toISOString().slice(0, 10);

  if (f === t) {
    return { rate: 1, source: "live", date: today };
  }

  const key = `${f}:${t}`;
  const cached = rateCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return { rate: cached.rate, source: "live", date: today };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    // f and t are strictly allowlisted ISO codes from CURRENCY_MAP
    const url = `https://api.frankfurter.app/latest?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    clearTimeout(timeout);

    if (response.ok) {
      const data = (await response.json()) as {
        rates?: Record<string, number>;
        date?: string;
      };
      const liveRate = data.rates?.[t];
      if (typeof liveRate === "number" && Number.isFinite(liveRate) && liveRate > 0) {
        rateCache.set(key, {
          rate: liveRate,
          expiresAt: Date.now() + CACHE_TTL_MS,
        });
        return {
          rate: liveRate,
          source: "live",
          date: data.date ?? today,
        };
      }
    }
  } catch {
    // Fall back to static table when offline or rate-limited
  }

  return {
    rate: fallbackRate(f, t),
    source: "fallback",
    date: today,
  };
}
