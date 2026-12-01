import type {
  Language,
  PurchaseSnapshot,
  PurchaseSummary,
  Variant,
} from "./types";
import { hi } from "./translations/hi";
import { en } from "./translations/en";

export const dictionary = { en, hi };
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
export const formatMoney = (value: number) => money.format(value);

export function variantName(variant: Variant, language: Language) {
  return (
    variantCaption(
      {
        label_en: variant.label_en,
        label_hi: variant.label_hi,
        size_value: variant.size_value,
        size_unit: variant.sizeUnit?.name.en ?? null,
      },
      language,
    ) || dictionary[language].pack
  );
}

export function variantCaption(
  variant: Pick<
    PurchaseSummary,
    "label_en" | "label_hi" | "size_value" | "size_unit"
  >,
  language: Language,
) {
  const label =
    language === "hi"
      ? (variant.label_hi ?? variant.label_en)
      : (variant.label_en ?? variant.label_hi);
  const size =
    variant.size_value != null && variant.size_unit
      ? `${variant.size_value} ${variant.size_unit}`
      : "";
  return [label, size].filter(Boolean).join(" · ");
}

export function purchaseBasis({
  quantity,
  unit,
  packing,
}: Pick<PurchaseSnapshot, "quantity" | "unit" | "packing">) {
  if (quantity === 1 && unit === packing) return packing ?? "";
  return [quantity != null && unit ? `${quantity} ${unit}` : "", packing]
    .filter(Boolean)
    .join(" ");
}

export function registerDate(date: string, lang: Language) {
  return new Intl.DateTimeFormat(`${lang}-IN`, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(date));
}
