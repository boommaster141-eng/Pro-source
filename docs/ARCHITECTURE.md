# Architecture

## 1. Scope and hard rules
| Rule | How it is enforced |
|---|---|
| No real-money collection | Every money/ledger table has `is_sandbox boolean CHECK (is_sandbox)`. There is no payment gateway code. |
| A token is not legal title | Ledger tables record *units*; UI and statements say so; no field or screen calls a unit a deed. |
| No issuance before legal review | `investment_offers` cannot be `open` unless a legal structure, verification reference and verifier are recorded (CHECK constraint). |
| No guaranteed returns | No return/yield field exists in the schema. |
| No fake listings | Migrations seed only reference data (roles, permissions, destinations). Test fixtures live in `tests/` and are never loaded by migrations. |
| No blockchain | The ledger is an append-only PostgreSQL table. |

## 2. System
```
Browser ── Next.js (App Router, TS, Tailwind, React Three Fiber)
   │            └─ middleware: session refresh + role-based route guard
   │
   ├─ Supabase Auth      email+password, email verification, reset, phone OTP
   ├─ PostgREST (RLS)    reads and owner-editable content
   ├─ Postgres RPCs      every state transition (approve, hold, allocate, refund…)
   ├─ Supabase Storage   kyc-documents, property-documents (private); property-media (public)
   └─ Supabase Realtime  notification inserts
Production edge: Cloudflare (DNS, CDN, WAF, DDoS, SSL) → Vercel → Supabase
```
The browser only holds the **anon** key. The app never needs the service-role key.

## 3. Authorization model
* Roles: `investor`, `owner`, `seller`, `admin_staff`, `super_admin`. Self-registration can only produce the first three.
* Account status: `pending → approved | rejected | suspended`, changed only by `admin_set_account_status`.
* Staff permissions (granular): `users.manage`, `kyc.review`, `properties.review`, `offers.manage`, `applications.review`, `wallet.manage`, `commissions.manage`, `support.manage`, `content.manage`, `settings.manage`, `audit.read`, `reports.read`. `super_admin` holds all. A suspended staff member holds none.
* Defence in depth: (1) table/column `GRANT`s, (2) RLS policies, (3) `SECURITY DEFINER` RPCs that re-check the caller, (4) CHECK/FK constraints. The middleware guard is convenience only; the database is the boundary.

## 4. Data model
`users` (app record of `auth.users`) → `profiles`, `kyc_records`, `wallets`.
`destinations` → `properties` → `buildings` → `floors` → `apartments` → `rooms`.
Child tables carry `property_id` with composite FKs, so a floor cannot point at another property's building and RLS stays a single lookup.
`property_assets` (images, GLB, panoramas; licence required for 3D/panorama), `property_documents` (private).
`investment_offers` → `investment_applications` → `token_allocations` (append-only ledger) → `ownership_records` (current holdings).
`wallets` → `wallet_transactions` (append-only), `payment_requests`, `withdrawal_requests`.
`enquiries`, `sales_offers`, `seller_commissions`, `rental_income_records`, `notifications`, `support_tickets`, `support_messages`, `audit_logs`, `site_content`, `system_settings`.

## 5. State machines
* Property: `draft → submitted → approved | rejected`; `approved → suspended`. Owners edit content only in `draft`/`rejected`; on approved listings they may change apartment availability only.
* Offer: `draft → (legal verification) → open → closed`.
* Application: `pending → approved | rejected | cancelled`; `approved → refunded`. Funds are held at application, captured at approval, released on rejection/cancel.
* Deposit: `pending → approved | rejected`. Withdrawal: `pending → approved | rejected` (funds held while pending).
* Allocation locks the offer row, so eligible units can never be exceeded.

## 6. 3D pipeline
City → building → floor → apartment, all driven by database rows (`buildings.pos_x/pos_z/width/depth`, `floors.level`, `rooms.x/z/width/depth`).
Unclickable background skylines and landmark silhouettes are procedural scenery, not listings.
Furniture is self-generated GLB (`scripts/generate-models.mjs`, see `public/assets/LICENSES.md`). Owner-uploaded equirectangular panoramas are shown on an inward sphere; otherwise the 360° mode looks around the live 3D room.

## 7. Deferred until legal approval / credentials
Real payment provider, real token issuance, secondary transfers between investors, automated KYC vendor, SMS provider, production e-mail.
