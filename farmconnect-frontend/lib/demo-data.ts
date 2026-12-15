import type { Crop, Profile } from "@/types/database";

function makeCropIllustration(
  emoji: string,
  title: string,
  bgStart: string,
  bgEnd: string
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="560" viewBox="0 0 800 560">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgStart}"/>
        <stop offset="100%" stop-color="${bgEnd}"/>
      </linearGradient>
    </defs>
    <rect width="800" height="560" fill="url(#g)"/>
    <circle cx="680" cy="95" r="140" fill="rgba(255,255,255,0.14)"/>
    <circle cx="110" cy="480" r="170" fill="rgba(255,255,255,0.10)"/>
    <text x="400" y="275" font-size="150" text-anchor="middle" dominant-baseline="middle">${emoji}</text>
    <text x="400" y="425" font-family="system-ui, -apple-system, sans-serif" font-size="30" font-weight="700" fill="rgba(255,255,255,0.95)" text-anchor="middle">${title}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const SEED_PROFILES: Profile[] = [
  {
    id: "farmer-1",
    full_name: "Ramesh Gowda",
    email: "ramesh.farm@localmarket.test",
    phone: "+91 98450 11223",
    role: "farmer",
    farm_name: "Green Valley Organic Farm",
    location: "Mandya, Karnataka",
    bio: "Third-generation vegetable and paddy farmer practicing zero-pesticide cultivation.",
    created_at: "2026-11-10T08:00:00Z",
  },
  {
    id: "farmer-2",
    full_name: "Lakshmi Devi",
    email: "lakshmi.orchard@localmarket.test",
    phone: "+91 97412 55432",
    role: "farmer",
    farm_name: "Sunrise Orchard & Apiary",
    location: "Kolar, Karnataka",
    bio: "Growing seasonal fruits, heirloom tomatoes, and raw wildflower honey.",
    created_at: "2026-11-14T09:30:00Z",
  },
  {
    id: "farmer-3",
    full_name: "Suresh Patil",
    email: "suresh.grains@localmarket.test",
    phone: "+91 99001 77889",
    role: "farmer",
    farm_name: "Sahyadri Spice & Grain Co-op",
    location: "Belagavi, Karnataka",
    bio: "Direct-from-harvest pulses, millets, and sun-dried whole spices.",
    created_at: "2026-11-18T11:15:00Z",
  },
  {
    id: "consumer-1",
    full_name: "Ananya Sharma",
    email: "consumer@localmarket.test",
    phone: "+91 98800 33445",
    role: "consumer",
    farm_name: null,
    location: "Bengaluru, Karnataka",
    bio: "Home cook looking for fresh local produce directly from nearby farms.",
    created_at: "2026-11-20T12:00:00Z",
  },
  {
    id: "admin-1",
    full_name: "Market Coordinator",
    email: "admin@localmarket.test",
    phone: "+91 98000 00001",
    role: "admin",
    farm_name: "Local Market Oversight",
    location: "Bengaluru, Karnataka",
    bio: "Verifying farmer crop listings for quality, pricing clarity, and contact accuracy.",
    created_at: "2026-11-01T07:00:00Z",
  },
];

export const SEED_CROPS: Crop[] = [
  {
    id: "crop-101",
    farmer_id: "farmer-2",
    name: "Heirloom Roma Tomatoes",
    category: "Vegetables",
    description:
      "Vine-ripened heirloom tomatoes picked at dawn. Ideal for cooking, sauces, and fresh salads. Naturally grown without synthetic sprays.",
    price_per_unit: 42,
    unit: "kg",
    quantity_available: 180,
    location: "Kolar, Karnataka",
    harvest_date: "2026-12-10",
    is_organic: true,
    image_url: makeCropIllustration("🍅", "Heirloom Roma Tomatoes", "#dc2626", "#991b1b"),
    status: "approved",
    created_at: "2026-12-10T06:30:00Z",
  },
  {
    id: "crop-102",
    farmer_id: "farmer-1",
    name: "Aged Sona Masoori Rice",
    category: "Grains",
    description:
      "Lightweight aromatic Sona Masoori paddy milled in small batches. Harvested from canal-irrigated fields with minimal water wastage.",
    price_per_unit: 64,
    unit: "kg",
    quantity_available: 500,
    location: "Mandya, Karnataka",
    harvest_date: "2026-11-28",
    is_organic: true,
    image_url: makeCropIllustration("🌾", "Sona Masoori Rice", "#d97706", "#92400e"),
    status: "approved",
    created_at: "2026-12-09T09:15:00Z",
  },
  {
    id: "crop-103",
    farmer_id: "farmer-2",
    name: "Kesar Mango Crates",
    category: "Fruits",
    description:
      "Sweet, saffron-fleshed mangoes naturally ripened in hay without carbide. Packed in ventilated 5 kg farm crates.",
    price_per_unit: 480,
    unit: "crate",
    quantity_available: 35,
    location: "Kolar, Karnataka",
    harvest_date: "2026-12-08",
    is_organic: true,
    image_url: makeCropIllustration("🥭", "Kesar Mango Crates", "#f59e0b", "#b45309"),
    status: "approved",
    created_at: "2026-12-08T11:00:00Z",
  },
  {
    id: "crop-104",
    farmer_id: "farmer-1",
    name: "Fresh Baby Spinach",
    category: "Vegetables",
    description:
      "Tender crisp palak leaves harvested every morning. Washed in clean borewell water and tied into generous farm bunches.",
    price_per_unit: 25,
    unit: "bunch",
    quantity_available: 95,
    location: "Mandya, Karnataka",
    harvest_date: "2026-12-11",
    is_organic: true,
    image_url: makeCropIllustration("🥬", "Fresh Baby Spinach", "#16a34a", "#14532d"),
    status: "approved",
    created_at: "2026-12-11T05:45:00Z",
  },
  {
    id: "crop-105",
    farmer_id: "farmer-3",
    name: "Unpolished Toor Dal",
    category: "Pulses",
    description:
      "Farm-split pigeon peas with zero oil or artificial polish. High protein, cooks fast, and retains natural earthy aroma.",
    price_per_unit: 138,
    unit: "kg",
    quantity_available: 240,
    location: "Belagavi, Karnataka",
    harvest_date: "2026-12-02",
    is_organic: false,
    image_url: makeCropIllustration("🫘", "Unpolished Toor Dal", "#ca8a04", "#713f12"),
    status: "approved",
    created_at: "2026-12-07T14:20:00Z",
  },
  {
    id: "crop-106",
    farmer_id: "farmer-3",
    name: "Salem Turmeric Fingers & Powder",
    category: "Spices",
    description:
      "High-curcumin sun-dried turmeric harvested from red loamy soil and stone-ground fresh upon request.",
    price_per_unit: 210,
    unit: "kg",
    quantity_available: 80,
    location: "Belagavi, Karnataka",
    harvest_date: "2026-12-01",
    is_organic: true,
    image_url: makeCropIllustration("🫚", "Salem Turmeric", "#ea580c", "#9a3412"),
    status: "approved",
    created_at: "2026-12-06T10:10:00Z",
  },
  {
    id: "crop-107",
    farmer_id: "farmer-1",
    name: "Red Pearl Onions",
    category: "Vegetables",
    description:
      "Cured, pungent red onions sorted by size for bulk household or restaurant buyers. Stored in well-ventilated bamboo cribs.",
    price_per_unit: 38,
    unit: "kg",
    quantity_available: 320,
    location: "Mandya, Karnataka",
    harvest_date: "2026-12-10",
    is_organic: false,
    image_url: makeCropIllustration("🧅", "Red Pearl Onions", "#9333ea", "#581c87"),
    status: "pending",
    created_at: "2026-12-11T08:15:00Z",
  },
  {
    id: "crop-108",
    farmer_id: "farmer-2",
    name: "Raw Wildflower Farm Honey",
    category: "Dairy & Honey",
    description:
      "Unheated, single-origin multifloral honey harvested sustainably from orchard beehives. Rich in natural pollen.",
    price_per_unit: 520,
    unit: "litre",
    quantity_available: 24,
    location: "Kolar, Karnataka",
    harvest_date: "2026-12-09",
    is_organic: true,
    image_url: makeCropIllustration("🍯", "Raw Wildflower Honey", "#d97706", "#78350f"),
    status: "pending",
    created_at: "2026-12-11T09:40:00Z",
  },
];
