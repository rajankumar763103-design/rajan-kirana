import type { Language } from "./types";

const commonNames = [
  { en: "Chini", hi: "चीनी", aliases: ["Sugar", "Cheeni", "Chhini"] },
  { en: "Chawal", hi: "चावल", aliases: ["Rice", "Chaawal"] },
  { en: "Aata", hi: "आटा", aliases: ["Atta", "Wheat Flour"] },
  { en: "Sarso Tel", hi: "सरसों का तेल", aliases: ["Mustard Oil", "Sarson Tel"] },
  { en: "Dal", hi: "दाल", aliases: ["Daal"] },
];

export function suggestName(name: string, language: Language) {
  const next = name.trim().normalize("NFC").toLowerCase();
  const common = commonNames.find((entry) =>
    [entry.en, entry.hi, ...entry.aliases].some(
      (value) => value.toLowerCase() === next,
    ),
  );
  return common?.[language];
}

export function displayName(name: string, language: Language) {
  if (language === "hi") return suggestName(name, "hi") ?? name;
  return name
    .replace(/\b(?:mustard oil|sarson tel)\b/gi, "Sarso Tel")
    .replace(/\b(?:wheat flour|atta)\b/gi, "Aata")
    .replace(/\b(?:sugar|cheeni|chhini)\b/gi, "Chini")
    .replace(/\b(?:rice|chaawal)\b/gi, "Chawal")
    .replace(/\bdaal\b/gi, "Dal");
}
