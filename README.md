# GadgetHub BD

A mobile-first e-commerce store for mobile gadgets and accessories (earbuds, fast chargers, charging cables, screen protectors) for Android and iPhone.

- **Framework:** Next.js 16 (App Router) + TypeScript
- **Styling:** Tailwind CSS v4 with light/dark theme toggle
- **Database & storage:** Supabase (PostgreSQL + Storage)
- **Icons:** lucide-react
- **Payments:** Cash on Delivery (live), bKash / Nagad / Stripe (ready behind env flags)

## Features

### Storefront
- Homepage with hero banner, featured categories and a device filter (All / Android / iPhone / Universal)
- Product grid with image, compatibility tag, price in BDT (৳) and **Add to Cart**
- Slide-over cart drawer with quantity controls and subtotal (persisted in `localStorage`)
- Checkout with Full Name, Phone, Delivery Address, Delivery Zone (Inside Dhaka ৳60 / Outside Dhaka ৳120, calculated automatically), optional note and live order summary
- Order confirmation page (`/order/success?order=GH-...`)

### Admin panel (`/admin`)
- Protected by Supabase Auth; only users listed in `public.admin_users` can enter
- **Products:** add-product form with drag-and-drop image upload (stored in the `products` Supabase Storage bucket), plus a searchable table with Edit, Delete, In Stock and Visible toggles
- **Orders (`/admin/orders`):** incoming orders with customer/delivery details, payment badges, expandable line items, status dropdown (Pending → Confirmed → Shipped → Delivered / Cancelled) and "Mark paid" for COD

### Payment API (`/api/checkout/*`)
| Route | Purpose |
|---|---|
| `POST /api/checkout/cod` | Cash on Delivery — works immediately |
| `POST /api/checkout/bkash/create` · `GET /api/checkout/bkash/callback` | bKash Tokenized Checkout |
| `POST /api/checkout/nagad/create` · `GET /api/checkout/nagad/callback` | Nagad PG |
| `POST /api/checkout/stripe` · `POST /api/checkout/stripe/webhook` | Stripe Checkout |
| `GET /api/checkout/methods` | Which methods are enabled |

Orders are created atomically by the `public.create_order()` database function: it validates input, recomputes prices from the database, locks product rows, checks and decrements stock, and creates the order + items in one transaction. Online gateways stay disabled until their `ENABLE_*=true` flag and keys are set in the environment.

## Getting started

### 1. Install dependencies

```bash
npm install
```

### 2. Set up Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql) and run it. This creates the tables, RLS policies, storage bucket `products`, and the `create_order()` / `restock_product()` functions.
3. Create an admin user in **Authentication → Users → Add user** (tick *Auto Confirm User*), then run this in the SQL editor to promote them:

   ```sql
   insert into public.admin_users (user_id, email)
   select id, email from auth.users where email = 'you@example.com'
   on conflict (user_id) do nothing;
   ```

### 3. Configure environment variables

Copy `.env.example` to `.env.local` and fill in the values from **Project Settings → API**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...     # server-only — never expose to the browser
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Payment keys (`BKASH_*`, `NAGAD_*`, `STRIPE_*`) are optional — Cash on Delivery works without any.

### 4. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Admin panel: [http://localhost:3000/admin/login](http://localhost:3000/admin/login).

Without Supabase credentials the storefront loads with an empty catalog and the admin panel shows a setup notice.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server (hot reload) |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |

## Deploying (to use it from a phone)

The app is a standard Next.js project and deploys to Vercel (recommended) or any Node host.

1. Push this repository to GitHub.
2. On [vercel.com](https://vercel.com): **Add New → Project → Import** the GitHub repo (framework is auto-detected as Next.js).
3. Add the environment variables from `.env.local` in **Project Settings → Environment Variables** — set `NEXT_PUBLIC_SITE_URL` to your deployed URL (e.g. `https://your-app.vercel.app`).
4. Deploy. Your store is now reachable from any browser, including on your phone.
5. For online payments, update the gateway callback URLs and set the Stripe webhook endpoint to `https://your-domain/api/checkout/stripe/webhook`.

## Project structure

```
src/
├─ proxy.ts                      # Next.js 16 proxy: refreshes Supabase Auth cookies
├─ app/
│  ├─ layout.tsx, globals.css, icon.svg
│  ├─ (storefront)/              # /, /checkout, /order/success
│  ├─ (admin-auth)/admin/login/  # /admin/login (Supabase Auth)
│  ├─ admin/                     # /admin (products), /admin/orders
│  └─ api/
│     ├─ admin/products/…        # admin CRUD (auth-checked)
│     ├─ admin/orders/[id]/      # order status updates
│     └─ checkout/…              # cod, bkash, nagad, stripe, methods
├─ components/
│  ├─ storefront/                # Hero, CategoryTiles, Catalog, ProductCard, header/footer
│  ├─ cart/                      # CartProvider (localStorage), CartDrawer
│  ├─ checkout/                  # CheckoutForm
│  ├─ admin/                     # ProductForm (image upload), ProductsManager, OrdersManager, AdminHeader
│  └─ ui/                        # Toast
└─ lib/
   ├─ supabase/                  # browser / server / admin clients, auth helpers
   ├─ payments/                  # bkash, nagad, stripe gateway modules
   ├─ catalog.ts, orders.ts      # data access
   ├─ validation.ts              # shared validators
   ├─ constants.ts, format.ts, types.ts
   └─ storage.ts                 # product image upload to Storage
supabase/schema.sql              # database schema, RLS, RPCs, storage bucket
```
