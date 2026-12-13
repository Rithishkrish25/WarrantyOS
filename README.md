# WarrantyOS — QR-based warranty & after-sales platform

**One QR code is the complete life of a product.** A customer scans the sticker on their
fridge, washing machine, AC, TV or purifier to activate warranty, see the bill and expiry,
raise a service claim, track the technician, view service history and renew AMC — no app,
no password. The brand validates warranty instantly, blocks duplicate claims, assigns
technicians by pincode/skill/workload, tracks spare parts, calculates service-centre
payouts, and analyses model-wise failures and claim cost in ₹.

**Live demo: https://warrantyos-two.vercel.app** · **Source: https://github.com/Rithishkrish25/WarrantyOS** — one-click demo logins on `/login`,
customer QR demo at `/w/avr_demo_fridge_2026`. The live deployment runs on permanent
hosted PostgreSQL (Neon, Singapore region, via the Vercel Marketplace integration), so
demo changes persist across deployments.

Demo brand **Aurevia Appliances** is fictional. The seeded network is a realistic Tamil Nadu
service operation: Rajapalayam, Madurai, Coimbatore, Salem, Trichy and Chennai.

## Run it

```bash
npm install
npm run build
npm start          # http://localhost:3000
```

No database setup needed for the demo: without `DATABASE_URL`, an embedded PGlite
(WASM PostgreSQL) database auto-creates tables and seeds realistic data on first request
(persisted in `.data/`). Seed dates are relative to the seed day, so SLA breaches, expiring
warranties and AMC renewals always look current.

For production, set `DATABASE_URL` to Neon/Supabase PostgreSQL — the same code then uses
real Postgres via `pg` (this is how the live demo is deployed: Neon free tier, Singapore
`sin1`, functions pinned to `sin1` in `vercel.json`). Tables auto-create and seed only
when the database is empty (advisory-lock guarded), so existing data is never overwritten.
Schema source of truth: `src/lib/schema.ts` (Drizzle), with
`drizzle.config.ts` for `npx drizzle-kit push`. See `.env.example`.

## Demo accounts (one-click on `/login`, password `demo1234`)

| Role | Account | Sees |
|---|---|---|
| Brand Admin | `admin@aurevia.in` | Command centre, registry, analytics, payouts, audit |
| Dealer | `dealer@aurevia.in` | Sri Murugan Electronics (Rajapalayam) sales & customers only |
| Service Centre Manager | `centre@aurevia.in` | Aurevia Care Rajapalayam jobs, technicians, payouts |
| Technician | `tech@aurevia.in` | Murugan Selvam's assigned jobs only |
| Customer | `/w/avr_demo_fridge_2026` | Kavitha Rajendran's fridge QR page (no login) |
| Customer (activation) | `/w/avr_demo_activate_2026` | A sold-but-not-activated unit to activate live |

Role scoping is enforced **on the server** for every page and API (dealer = own units,
centre = own jobs, technician = own assigned jobs, customer = unguessable QR token only).

## What's inside

- **Landing** with interactive 3D refrigerator (React Three Fiber + Drei): rotate/zoom,
  clickable service hotspots (compressor, PCB, door gasket, display), exploded view,
  lazy-loaded, reduced-motion + WebGL-failure fallback.
- **Admin command centre**: active warranties, open claims, SLA breaches, AMC renewals,
  claim cost, model-wise failure chart, serial validation, claim pipeline.
- **Product & serial registry** (TanStack Table): search, status/category filters, sorting,
  pagination, CSV export, register-sale flow with duplicate-serial blocking and QR generation.
- **Product detail**: printable QR sticker, warranty window, service history, AMC cover, 3D view.
- **Claims**: duplicate-open-claim prevention, enforced state machine
  `New → Verified → Assigned → Technician On The Way → Diagnosis → Waiting For Part →
  Repaired → Quality Check → Closed` (illegal transitions return 400), smart assignment
  scoring with visible reasons, diagnosis, spare parts with stock decrement, labour cost,
  customer OTP **or** signature-pad confirmation, rating, printable service report, CSV.
- **Technician mobile job view**: customer, address + Google Maps navigation, product
  history, diagnosis, parts, completion flow.
- **Dealer / centre dashboards**, AMC plans + renewal pipeline, spare-parts stock with
  low-stock alerts, payouts (labour + 18% parts margin ± SLA adjustment + first-time-fix
  bonus, auto-calculated on closure).
- **Analytics** (Recharts): claims trend, issue categories, model failure rate & cost/unit,
  repeat repairs, average resolution, SLA %, technician & centre performance, AMC conversion.
- **Notification centre**: WhatsApp/SMS/email events written on activation, claim,
  assignment, transitions and AMC purchase, with a full log. **Audit log** for every
  important action.

## Architecture

- Next.js 16 App Router, React 19, strict TypeScript, Tailwind CSS 4, Lucide, Motion.
- PostgreSQL via Drizzle schema; runtime query layer over `pg` (production) or embedded
  PGlite (zero-setup demo / serverless `/tmp` fallback).
- Auth: scrypt password hashing + JWT (`jose`) in an httpOnly cookie. Zod validation on
  every API; React Hook Form on login.
- QR codes generated server-side (`qrcode`); customer access via unguessable token.
- Uploads (bills, claim photos) validated for type/size server-side.

## Tests

```bash
npm test            # Vitest: warranty calc, duplicates, transitions, payout, assignment (13 tests)
npm run test:e2e    # Playwright: landing, QR activation, claim + duplicate, admin flow, technician scope
npm run lint && npm run typecheck && npm run build
```

## Screenshots

Captured from the running production build. The PNG files live in the project zip
(`screenshots/` folder) and the live demo above; they are not committed to GitHub:

- `01-landing-desktop.png` — landing with 3D service viewer
- `02-landing-mobile.png` — landing on mobile
- `03-admin-dashboard.png` — brand command centre
- `04-claims.png` — claims pipeline
- `05-analytics.png` — analytics
- `06-customer-qr-mobile.png` — customer QR service pass on mobile
- `08-customer-qr-desktop.png` — customer QR service pass on desktop (3D product view, warranty cover, live tracking)
- `07-technician-mobile.png` — technician jobs on mobile

## Honest limitations (demo scope)

- **Payments**: AMC checkout is a clearly labelled **Razorpay test-mode simulation** — no
  real keys, no real charge. Set `RAZORPAY_KEY_ID/SECRET` and swap the simulated order for
  the Razorpay Orders API to go live.
- **Notifications**: WhatsApp/SMS/email are simulated events written to a real log table;
  no provider is connected yet.
- **File storage**: uploads go to local disk (`.data/uploads`, `/tmp` on serverless).
  `S3_*` env vars are documented for an S3-compatible swap; live S3 is not claimed.
- **shadcn/ui**: primitives are hand-built in `src/components/ui.tsx` in shadcn style
  (accessible, Tailwind-driven) rather than the full Radix component set.
- **TanStack Query** is not used — server components + fetch cover this app's data flow.
  TanStack Table *is* used in the registry.
- **3D model** is a procedural PBR refrigerator (brushed steel, glass shelves, copper
  lines), not a scanned GLTF asset. It is framed as a service visualisation, lazy-loaded,
  and never blocks the core app.
- Demo OTP is surfaced on the claim page so the closure flow can be demoed end-to-end;
  in production it only reaches the customer's phone.

## Roadmap

1. Neon Postgres for durable production data; custom domain.
2. Real Razorpay checkout + webhook-verified AMC activation.
3. WhatsApp Business API + SMS provider for live notifications.
4. S3-compatible storage for bills/photos with signed URLs.
5. Gemini-powered Tamil voice/text claim intake on the QR page.
6. Technician route optimisation, barcode scanning, GST invoicing for AMC.
7. Dealer incentive/commission module; multi-brand tenancy.

See `DEMO_SCRIPT.md` for the two-minute walkthrough.
