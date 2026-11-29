import type { Category, LocalizedText, Product, Variant } from "./types";

export const categories: readonly Category[] = [
  { slug: "rasan", name: { en: "Rasan", hi: "राशन" } },
  { slug: "daily-use", name: { en: "Daily Use", hi: "दैनिक उपयोग" } },
  { slug: "tobacco", name: { en: "Tobacco", hi: "तंबाकू" } },
  {
    slug: "snacks-toffee",
    name: { en: "Snacks & Toffee", hi: "नाश्ता और टॉफी" },
  },
  {
    slug: "cosmetics",
    name: { en: "Cosmetics", hi: "सौंदर्य सामग्री" },
  },
  {
    slug: "pooja-samagri",
    name: { en: "Pooja Samagri", hi: "पूजा सामग्री" },
  },
  {
    slug: "general-items",
    name: { en: "General Items", hi: "सामान्य वस्तुएँ" },
  },
  {
    slug: "rakesh-masala",
    name: { en: "Rakesh Masala", hi: "राकेश मसाला" },
  },
];

function pack(
  id: string,
  size: LocalizedText | null,
  values: Partial<Omit<Variant, "id" | "size">> = {},
): Variant {
  return {
    id,
    size,
    label: { en: "Pack", hi: "पैक" },
    mrp: null,
    retail: null,
    wholesale: null,
    ...values,
  };
}

// Fictional examples for the UI. Keep actual shop records in the private directory.
export const products: readonly Product[] = [
  {
    slug: "demo-yellow-lentils",
    category: "rasan",
    name: { en: "Yellow Lentils", hi: "पीली दाल" },
    brand: { en: "Sample Grove", hi: "सैंपल ग्रोव" },
    aliases: ["peeli dal", "yellow dal", "दाल"],
    variants: [
      pack(
        "lentils-500g",
        { en: "500 g", hi: "500 ग्राम" },
        {
          label: { en: "Small pouch", hi: "छोटी थैली" },
          mrp: 52,
          retail: 48,
        },
      ),
      pack(
        "lentils-1kg",
        { en: "1 kg", hi: "1 किलो" },
        { label: { en: "Large pouch", hi: "बड़ी थैली" }, unverified: true },
      ),
    ],
  },
  {
    slug: "demo-white-rice",
    category: "rasan",
    name: { en: "White Rice", hi: "सफेद चावल" },
    brand: { en: "Demo Harvest", hi: "डेमो हार्वेस्ट" },
    aliases: ["chawal", "rice grain"],
    variants: [
      pack(
        "rice-1kg",
        { en: "1 kg", hi: "1 किलो" },
        { mrp: 75, retail: 70, wholesale: 63 },
      ),
    ],
  },
  {
    slug: "demo-dishwashing-bar",
    category: "daily-use",
    name: { en: "Dishwashing Bar", hi: "बर्तन धोने का साबुन" },
    brand: { en: "Sample Home", hi: "सैंपल होम" },
    aliases: ["bartan sabun"],
    variants: [
      pack(
        "wash-bar",
        { en: "100 g", hi: "100 ग्राम" },
        { mrp: 24, retail: 20 },
      ),
    ],
  },
  {
    slug: "demo-tobacco",
    category: "tobacco",
    name: { en: "Tobacco Sample", hi: "तंबाकू नमूना" },
    brand: { en: "Example Label", hi: "एग्ज़ाम्पल लेबल" },
    aliases: ["tambaku"],
    unverified: true,
    variants: [],
  },
  {
    slug: "demo-butter-biscuits",
    category: "snacks-toffee",
    name: { en: "Butter Biscuits", hi: "मक्खन बिस्कुट" },
    brand: { en: "Demo Bakery", hi: "डेमो बेकरी" },
    aliases: ["makhan biscuit"],
    variants: [
      pack("biscuit-pack", { en: "150 g", hi: "150 ग्राम" }, { retail: 28 }),
    ],
  },
  {
    slug: "demo-almond-lotion",
    category: "cosmetics",
    name: { en: "Almond Lotion", hi: "बादाम लोशन" },
    brand: { en: "Sample Care", hi: "सैंपल केयर" },
    aliases: ["badam lotion"],
    unverified: true,
    variants: [
      pack("lotion-bottle", null, { label: { en: "Bottle", hi: "बोतल" } }),
    ],
  },
  {
    slug: "demo-cotton-wicks",
    category: "pooja-samagri",
    name: { en: "Cotton Wicks", hi: "रुई की बाती" },
    brand: { en: "Sample Craft", hi: "सैंपल क्राफ्ट" },
    aliases: ["rui bati", "battihar"],
    variants: [
      pack("wick-pack", { en: "20 count", hi: "20 पीस" }, { retail: 15 }),
    ],
  },
  {
    slug: "demo-paper-cups",
    category: "general-items",
    name: { en: "Paper Cups", hi: "कागज़ के कप" },
    brand: { en: "Example Supply", hi: "एग्ज़ाम्पल सप्लाई" },
    aliases: ["kagaz ke cup"],
    variants: [
      pack(
        "cup-bundle",
        { en: "25 count", hi: "25 पीस" },
        { label: { en: "Bundle", hi: "बंडल" } },
      ),
    ],
  },
  {
    slug: "demo-spice-blend",
    category: "rakesh-masala",
    name: { en: "Spice Blend Example", hi: "मसाले का नमूना" },
    brand: { en: "Demo Spice", hi: "डेमो स्पाइस" },
    aliases: ["masala"],
    unverified: true,
    variants: [
      pack(
        "spice-sample",
        { en: "50 g", hi: "50 ग्राम" },
        { label: { en: "Pouch", hi: "थैली" } },
      ),
    ],
  },
];
