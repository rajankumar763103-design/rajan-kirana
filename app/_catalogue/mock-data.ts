import type { Category, Product, Variant } from "./types";

export const categories: readonly Category[] = [
  { slug: "rasan", name: "Rasan", hindiName: "राशन", icon: "🌾" },
  { slug: "daily-use", name: "Daily Use", hindiName: "दैनिक उपयोग", icon: "🫧" },
  { slug: "tobacco", name: "Tobacco", hindiName: "तंबाकू", icon: "🍂" },
  {
    slug: "snacks-toffee",
    name: "Snacks & Toffee",
    hindiName: "नाश्ता और टॉफी",
    icon: "🍪",
  },
  {
    slug: "cosmetics",
    name: "Cosmetics",
    hindiName: "सौंदर्य सामग्री",
    icon: "🧴",
  },
  {
    slug: "pooja-samagri",
    name: "Pooja Samagri",
    hindiName: "पूजा सामग्री",
    icon: "🪔",
  },
  {
    slug: "general-items",
    name: "General Items",
    hindiName: "सामान्य वस्तुएँ",
    icon: "🧺",
  },
  {
    slug: "rakesh-masala",
    name: "Rakesh Masala",
    hindiName: "राकेश मसाला",
    icon: "🌶️",
  },
];

function pack(
  id: string,
  size: string | null,
  values: Partial<Omit<Variant, "id" | "size">> = {},
): Variant {
  return {
    id,
    size,
    label: "Pack",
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
    name: "Yellow Lentils",
    hindiName: "पीली दाल",
    brand: "Sample Grove",
    aliases: ["peeli dal", "yellow dal", "दाल"],
    variants: [
      pack("lentils-500g", "500 g", {
        label: "Small pouch",
        mrp: 52,
        retail: 48,
      }),
      pack("lentils-1kg", "1 kg", { label: "Large pouch", unverified: true }),
    ],
  },
  {
    slug: "demo-white-rice",
    category: "rasan",
    name: "White Rice",
    hindiName: "सफेद चावल",
    brand: "Demo Harvest",
    aliases: ["chawal", "rice grain"],
    variants: [
      pack("rice-1kg", "1 kg", { mrp: 75, retail: 70, wholesale: 63 }),
    ],
  },
  {
    slug: "demo-dishwashing-bar",
    category: "daily-use",
    name: "Dishwashing Bar",
    hindiName: "बर्तन धोने का साबुन",
    brand: "Sample Home",
    aliases: ["bartan sabun"],
    variants: [pack("wash-bar", "100 g", { mrp: 24, retail: 20 })],
  },
  {
    slug: "demo-tobacco",
    category: "tobacco",
    name: "Tobacco Sample",
    hindiName: "तंबाकू नमूना",
    brand: "Example Label",
    aliases: ["tambaku"],
    unverified: true,
    variants: [],
  },
  {
    slug: "demo-butter-biscuits",
    category: "snacks-toffee",
    name: "Butter Biscuits",
    hindiName: "मक्खन बिस्कुट",
    brand: "Demo Bakery",
    aliases: ["makhan biscuit"],
    variants: [pack("biscuit-pack", "150 g", { retail: 28 })],
  },
  {
    slug: "demo-almond-lotion",
    category: "cosmetics",
    name: "Almond Lotion",
    hindiName: "बादाम लोशन",
    brand: "Sample Care",
    aliases: ["badam lotion"],
    unverified: true,
    variants: [pack("lotion-bottle", null, { label: "Bottle" })],
  },
  {
    slug: "demo-cotton-wicks",
    category: "pooja-samagri",
    name: "Cotton Wicks",
    hindiName: "रुई की बाती",
    brand: "Sample Craft",
    aliases: ["rui bati", "battihar"],
    variants: [pack("wick-pack", "20 count", { retail: 15 })],
  },
  {
    slug: "demo-paper-cups",
    category: "general-items",
    name: "Paper Cups",
    hindiName: "कागज़ के कप",
    brand: "Example Supply",
    aliases: ["kagaz ke cup"],
    variants: [pack("cup-bundle", "25 count", { label: "Bundle" })],
  },
  {
    slug: "demo-spice-blend",
    category: "rakesh-masala",
    name: "Spice Blend Example",
    hindiName: "मसाले का नमूना",
    brand: "Demo Spice",
    aliases: ["masala"],
    unverified: true,
    variants: [pack("spice-sample", "50 g", { label: "Pouch" })],
  },
];
