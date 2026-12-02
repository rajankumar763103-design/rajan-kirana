const words = (s) =>
  (s ?? "")
    .normalize("NFC")
    .toLowerCase()
    .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const folded = (s) => words(s).join("");
const vocabulary = [
  ["chini", "chhini", "cheeni", "sugar", "चीनी"],
  ["chawal", "chaawal", "rice", "चावल"],
  ["aata", "atta", "wheatflour", "आटा"],
  ["sarsotel", "sarsontel", "mustardoil", "सरसोंतेल", "सरसोंकातेल"],
  ["dal", "daal", "दाल"],
];

export function productName(product, language) {
  if (language === "hi") return product.name_hi ?? product.name_en;
  return (product.name_en ?? product.name_hi)
    .replace(/\b(?:mustard oil|sarson tel)\b/gi, "Sarso Tel")
    .replace(/\b(?:wheat flour|atta)\b/gi, "Aata")
    .replace(/\b(?:sugar|cheeni|chhini)\b/gi, "Chini")
    .replace(/\b(?:rice|chaawal)\b/gi, "Chawal")
    .replace(/\bdaal\b/gi, "Dal");
}

export function makeIndex(products, language) {
  const compare = new Intl.Collator(language === "hi" ? "hi-IN" : "en-IN", {
    numeric: true,
    sensitivity: "base",
  }).compare;
  return products
    .map((product) => {
      const name = productName(product, language);
      const fields = [
        product.name_en,
        product.name_hi,
        product.brand_en,
        product.brand_hi,
        name,
        ...product.aliases,
      ];
      return {
        product,
        name,
        compact: fields.map(folded),
        words: fields.flatMap(words),
      };
    })
    .sort(
      (a, b) =>
        compare(a.name, b.name) || a.product.slug.localeCompare(b.product.slug),
    );
}

export function oneTypo(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  if (b.length > a.length) return b.slice(i + 1) === a.slice(i);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] &&
      b[i] === a[i + 1] &&
      a.slice(i + 2) === b.slice(i + 2))
  );
}

export function searchIndex(index, query, categoryId) {
  const parts = words(query).slice(0, 20),
    phrase = parts.join("");
  if (query.trim() && !parts.length) return [];
  const equivalents = vocabulary.find((group) => group.includes(phrase)) ?? [];
  const ranked = [[], [], [], []];
  for (const entry of index) {
    if (categoryId && entry.product.category_id !== categoryId) continue;
    if (!phrase || entry.compact.includes(phrase))
      ranked[0].push(entry.product);
    else if (
      entry.compact.some(
        (value) =>
          value.includes(phrase) || equivalents.some((v) => value.includes(v)),
      )
    )
      ranked[1].push(entry.product);
    else if (
      parts.every((part) => entry.words.some((term) => term.includes(part)))
    )
      ranked[2].push(entry.product);
    else if (
      parts.every((part) =>
        entry.words.some(
          (term) =>
            term.includes(part) ||
            (/^[a-z]{5,}$/.test(part) && oneTypo(part, term)),
        ),
      )
    )
      ranked[3].push(entry.product);
  }
  return ranked.flat();
}

export function packingText({ quantity, unit, packing }) {
  if (quantity === 1 && unit === packing) return packing ?? "";
  return [quantity != null && unit ? `${quantity} ${unit}` : "", packing]
    .filter(Boolean)
    .join(" ");
}
