export const CURRENCIES = ["BDT", "USD", "EUR", "GBP", "INR", "AED", "SAR", "SGD", "MYR", "AUD", "CAD", "JPY", "CNY"] as const;

/** e.g. formatMoney(150000, "BDT") -> "BDT 1,50,000" (South Asian grouping for BDT/INR). */
export function formatMoney(value: number | null | undefined, currency: string, opts: { compact?: boolean } = {}) {
  if (value === null || value === undefined) return "";
  const locale = currency === "BDT" || currency === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay: "code",
      maximumFractionDigits: opts.compact || Number.isInteger(value) ? 0 : 2,
      notation: opts.compact ? "compact" : "standard",
    }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString()}`;
  }
}

/** "Industry type" -> "industry_type" (custom field keys). */
export function slugKey(label: string) {
  const base = label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 36);
  return /^[a-z]/.test(base) ? base : `f_${base || "field"}`.slice(0, 36);
}
