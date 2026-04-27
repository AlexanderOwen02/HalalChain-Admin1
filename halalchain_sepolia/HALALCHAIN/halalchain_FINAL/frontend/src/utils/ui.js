export const CATEGORY_OPTIONS = [
  { value: "Makanan & Minuman", label: "Food & Beverages" },
  { value: "Kosmetik & Perawatan", label: "Cosmetics & Personal Care" },
  { value: "Farmasi & Suplemen", label: "Pharmaceuticals & Supplements" },
  { value: "Produk Bayi", label: "Baby Products" },
  { value: "Produk Rumah Tangga", label: "Household Products" },
  { value: "Lainnya", label: "Other" },
];

const CATEGORY_LABELS = {
  Makanan: "Food",
  Minuman: "Beverages",
  Kosmetik: "Cosmetics",
  Obat: "Medicine",
  Suplemen: "Supplements",
  Umum: "General",
  "Makanan & Minuman": "Food & Beverages",
  "Kosmetik & Perawatan": "Cosmetics & Personal Care",
  "Farmasi & Suplemen": "Pharmaceuticals & Supplements",
  "Produk Bayi": "Baby Products",
  "Produk Rumah Tangga": "Household Products",
  Lainnya: "Other",
};

export function getCategoryLabel(category) {
  if (!category) return "General";
  return CATEGORY_LABELS[category] || category;
}

export function formatDate(value, options = {}) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-US", options).format(new Date(value));
}

export function formatDateTime(value, options = {}) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    ...options,
  }).format(new Date(value));
}
