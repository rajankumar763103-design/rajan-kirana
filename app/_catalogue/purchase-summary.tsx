import { formatMoney, purchaseBasis, variantCaption } from "./register";
import type { Language, PurchaseSummary } from "./types";

export function RateSummary({
  rates,
  language,
}: {
  rates: PurchaseSummary[];
  language: Language;
}) {
  return rates.map((rate) => {
    if (rate.amount == null) return null;
    const basis = purchaseBasis(rate);
    const variant = variantCaption(rate, language);
    return (
      <span className="rate-summary" key={rate.variant_id}>
        {variant && <span>{variant} · </span>}
        <strong>{formatMoney(rate.amount)}</strong>
        {basis && <span> / {basis}</span>}
      </span>
    );
  });
}
