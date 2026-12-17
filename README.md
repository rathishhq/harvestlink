# HarvestLink — Local Farmer Market Information System (Frontend)

Next.js (App Router + TypeScript + Tailwind CSS) frontend connecting farmers directly with consumers by providing crop availability, transparent prices, and direct contact information.

## Directory Structure

```text
frontend/
├── app/
│   ├── page.tsx                  # Home: Project introduction & navigation
│   ├── login/page.tsx            # Login: User authentication (+ Demo Role Sign-In)
│   ├── register/page.tsx         # Register: Farmer / Consumer registration
│   ├── farmer/
│   │   ├── page.tsx              # Farmer Dashboard: Profile & crop listings
│   │   └── add-crop/page.tsx     # Add Crop: Crop details & image upload
│   ├── marketplace/
│   │   ├── page.tsx              # Marketplace: Browse, search & filter crops
│   │   └── [id]/page.tsx         # Crop Details: Price, quantity & farmer contact
│   └── admin/page.tsx            # Admin Dashboard: Approve/reject listings
├── components/
│   ├── AuthContext.tsx
│   ├── CropCard.tsx
│   ├── Footer.tsx
│   ├── Navbar.tsx
│   └── StatusBadge.tsx
├── lib/
│   ├── demo-data.ts              # Pre-seeded local sample data for Demo Mode
│   └── supabase.ts               # Supabase client initialization
├── services/
│   └── api.ts                    # Auth, crop, image upload & admin moderation APIs
└── types/
    └── database.ts               # TypeScript models & Supabase Database types
```

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Connecting to Supabase (Optional for Demo)

Copy `.env.example` to `.env.local` and supply your Supabase project URL and anon key:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

When `.env.local` is omitted, the frontend automatically runs in **Demo Mode** backed by `localStorage` so every page and role workflow can be tested immediately.
