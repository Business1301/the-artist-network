# THE ARTIST NETWORK — Complete AI Project Handover Memory

> **IMPORTANT NOTICE FOR FUTURE AI CODING ASSISTANTS:**  
> Read this document in its entirety before inspecting or modifying any code in this repository.  
> This file is the authoritative single source of truth for architecture, completed phases, security invariants, database schema, and operational boundaries.

---

## 1. Quick Start for AI Assistants

### What is this project?
**The Artist Network** is a modern, India-focused marketplace connecting artists (singers, musicians, DJs, bands, dancers, performers, visual artists) with businesses (cafes, restaurants, event organizers, corporate venues) and private clients for discovery, booking enquiries, and creative hiring.

### Core Tech Stack
- **Framework:** Next.js 16.4.6 (App Router, Turbopack, Partial Prefetching, Cache Components enabled)
- **Runtime & UI:** React 19, TypeScript 5, Tailwind CSS v4
- **Backend as a Service:** Supabase (PostgreSQL 15+, Supabase Auth, Row Level Security, Storage)
- **Deployment Target:** Vercel (or Node.js server) + Supabase Cloud
- **Target Market & Currency:** India / Indian Rupee (₹, INR), regionalized for Indian cities and genres.

### Operational Golden Rules
1. **Never allow public admin registration or client-side self-promotion.** Admin role is strictly owner-only and can only be assigned via the Supabase Dashboard SQL Editor running as the database superuser (`postgres`).
2. **Never expose or commit API secrets, service-role keys, or database passwords.** Client code strictly uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. **Keep operating costs as close to ₹0 as practical.** Respect free-tier limits on Supabase and Vercel.
4. **Work incrementally, one approved stage at a time.** Never jump ahead to future phases without user approval.
5. **Always verify compilation and linting.** Run `npx tsc --noEmit`, `npm run lint`, and `npm run build` after making modifications.
6. **Do not claim functionality is tested unless genuinely verified.**

---

## 2. Workspace & Directory Structure

```
c:\Users\mohit\OneDrive\Desktop\The Artist Network\
├── app/                                # Next.js 16 App Router
│   ├── actions/                        # Server actions
│   │   ├── admin.ts                    # Admin moderation, metrics & audit actions (Phase 4.5)
│   │   └── artist.ts                   # Artist onboarding, profile & portfolio actions (Phase 3)
│   ├── admin/                          # Owner-Only Protected Admin Portal (Phase 4.5)
│   │   ├── layout.tsx                  # Server layout with requireAdmin() guard & AdminNavbar
│   │   ├── page.tsx                    # Admin KPI metrics overview & pending queue
│   │   ├── applications/page.tsx       # Artist application review queue & moderation modal
│   │   └── audit-logs/page.tsx         # Immutable database audit trail viewer
│   ├── artists/                        # Public Discovery & Profiles (Phase 4)
│   │   ├── page.tsx                    # Artist directory with search, filter, debounce, pagination
│   │   └── [slug]/page.tsx             # Public artist showcase profile (PPR dynamic)
│   ├── auth/                           # Authentication Server Actions (Phase 2 & 4.5)
│   │   └── actions.ts                  # signUpAction, signInAction (fail-closed), signOutAction
│   ├── categories/page.tsx             # Category browsing page
│   ├── components/                     # Reusable UI & Client Components
│   │   ├── AdminNavbar.tsx             # Responsive Admin top navigation shell
│   │   ├── ApplicationsManager.tsx     # Interactive moderation drawer/modal & action controls
│   │   ├── ArtistCard.tsx              # Marketplace artist card with badges
│   │   ├── ArtistCategories.tsx        # Homepage categories grid
│   │   ├── ArtistCTA.tsx               # Homepage CTA banner
│   │   ├── AuditLogViewer.tsx          # Paginated audit log table & JSON inspector
│   │   ├── DashboardShowcase.tsx       # Interactive dashboard preview
│   │   ├── DirectoryFilters.tsx        # URL-driven search, category, city & sort controls
│   │   ├── FeaturedArtists.tsx         # Curated artists showcase
│   │   ├── Footer.tsx                  # Global footer
│   │   ├── ForBusinesses.tsx           # Value proposition for venues & organizers
│   │   ├── Hero.tsx                    # Homepage hero section
│   │   ├── HowItWorks.tsx              # 3-step platform explanation
│   │   ├── Navbar.tsx                  # Global marketplace navigation header
│   │   ├── OpportunitiesTeaser.tsx     # Teaser for gig listings
│   │   ├── PortfolioManager.tsx        # Drag-order, media upload & YouTube embed manager
│   │   └── SearchBar.tsx               # Quick search bar
│   ├── dashboard/                      # Authenticated User Dashboards
│   │   ├── artist/                     # Artist Dashboard
│   │   │   ├── layout.tsx              # Server layout with requireArtist() guard (Phase 4.5 Stage 2.1)
│   │   │   ├── page.tsx                # Onboarding status, review banner, performance preview
│   │   │   └── edit/page.tsx           # Multi-step artist profile & portfolio editor
│   │   └── restaurant/
│   │       ├── layout.tsx              # Server layout with requireBusiness() guard (Phase 4.5 Stage 2.1)
│   │       └── page.tsx                # Business / Venue Client Dashboard
│   ├── login/page.tsx                  # Unified login page with fail-closed redirect
│   ├── opportunities/page.tsx          # Opportunities teaser & listings
│   ├── signup/page.tsx                 # Registration page (strictly 'artist' or 'business')
│   ├── globals.css                     # Tailwind CSS v4 design tokens & theme
│   └── layout.tsx                      # Root HTML layout with Google Font inter
├── lib/                                # Core Utilities & Data Access
│   ├── auth/
│   │   ├── admin.ts                    # requireAdmin() server-side authorization guard
│   │   ├── artist.ts                   # requireArtist() server-side authorization guard (Phase 4.5 Stage 2.1)
│   │   ├── business.ts                 # requireBusiness() server-side authorization guard (Phase 4.5 Stage 2.1)
│   │   └── redirect.ts                 # getSafeRedirectPath() open-redirect defense
│   ├── data/
│   │   ├── artists.ts                  # Live database queries (getFilteredArtists, getArtistBySlug)
│   │   └── demoArtists.ts              # Fallback demo fixtures for offline development
│   └── supabase/
│       ├── client.ts                   # Browser Supabase client (createBrowserClient)
│       ├── proxy.ts                    # Next.js 16 Proxy session refresher
│       └── server.ts                   # Server-side Supabase client (createServerClient with cookies)
├── supabase/
│   └── migrations/                     # PostgreSQL Migrations (applied via Supabase SQL Editor)
│       ├── 20261031_init_auth_schema.sql                # Phase 2: Profiles, business_profiles, RLS
│       ├── 20261101_artist_profiles_and_portfolio.sql   # Phase 3: Artist profiles, portfolio, triggers
│       └── 20261101_admin_system.sql                    # Phase 4.5 Stage 1: Admin RPC, audit logs, role lock
├── .env.example                        # Template for environment variables
├── .env.local                          # Local environment credentials (git-ignored)
├── next.config.ts                      # Next.js 16 config (cacheComponents, partialPrefetching)
├── package.json                        # Dependencies & scripts
├── PROJECT_PLAN.md                     # Comprehensive 27-section product roadmap
└── tsconfig.json                       # Strict TypeScript configuration
```

---

## 3. Technology Stack & Key Dependencies

| Dependency | Version | Purpose |
|---|---|---|
| `next` | `16.4.3` | App Router, Server Actions, Partial Prerendering (PPR) |
| `react` / `react-dom` | `19.0.0` | React 19 with Server Components & Actions |
| `@supabase/ssr` | `^0.5.2` | Cookie-based Supabase session handling in App Router |
| `@supabase/supabase-js` | `^2.49.1`| Supabase PostgreSQL, Auth, and Storage SDK |
| `tailwindcss` | `^4.0.0` | Tailwind CSS v4 with `@tailwindcss/postcss` |
| `zod` | `^3.24.2` | Schema validation for forms and inputs |
| `typescript` | `^5.7.3` | Strict type checking (`--noEmit` enforced) |

---

## 4. Database Architecture & Security Model

The database is hosted on Supabase (PostgreSQL 15+). All access is governed by Row Level Security (RLS), column-level privileges, and database triggers.

### Table Schema Summary

#### 1. `public.profiles`
- Primary table linked to `auth.users(id) ON DELETE CASCADE`.
- Columns: `id` (UUID, PK), `role` (`'artist'`, `'business'`, `'admin'`), `full_name` (TEXT), `created_at` (TIMESTAMPTZ), `updated_at` (TIMESTAMPTZ).
- **Security & Privileges:**
  - `authenticated` has table-level `SELECT, INSERT, DELETE` (default). Table-level `UPDATE` is **REVOKED**.
  - `authenticated` has column-level `UPDATE` **strictly on `full_name`**.
  - `UPDATE` on `role` and `id` is strictly revoked from all client roles (`PUBLIC`, `anon`, `authenticated`).
  - `BEFORE UPDATE` trigger `on_profiles_role_protection` aborts if `auth.uid() IS NOT NULL` and `NEW.role <> OLD.role`.
  - RLS SELECT policies:
    - `"Users can view their own profile"`: `auth.uid() = id`
    - `"Admins can view all profiles for moderation"`: `public.is_admin()`
  - Note: Legacy public SELECT policy was dropped in Phase 4.5 Stage 1 to protect artist legal real names.

#### 2. `public.artist_profiles`
- Extended profile table linked to `public.profiles(id) ON DELETE CASCADE`.
- Columns: `id` (UUID, PK), `stage_name` (TEXT), `slug` (TEXT UNIQUE), `category` (TEXT), `country` (TEXT default 'India'), `state` (TEXT), `city` (TEXT), `bio` (TEXT), `experience_years` (INTEGER), `genres` (TEXT[]), `specialities` (TEXT[]), `languages` (TEXT[]), `performance_types` (TEXT[]), `starting_price` (NUMERIC), `pricing_unit` (TEXT), `profile_image_url` (TEXT), `cover_image_url` (TEXT), `instagram_url` (TEXT), `youtube_url` (TEXT), `facebook_url` (TEXT), `website_url` (TEXT), `profile_status` (`'draft'`, `'pending_review'`, `'published'`, `'rejected'`), `rejection_reason` (TEXT), `is_verified` (BOOLEAN), `created_at` (TIMESTAMPTZ), `updated_at` (TIMESTAMPTZ).
- **Security & Triggers:**
  - `on_artist_profile_slug`: Auto-generates clean, unique slugs on insert/update.
  - `on_artist_profile_protection`: Anti-tampering trigger. Prevents non-admins from changing `is_verified`, `rejection_reason`, `id`, or transitioning `profile_status` to anything other than `'draft'` or `'pending_review'`.
  - RLS Policies:
    - Public: Can view only where `profile_status = 'published'`.
    - Owner: Can view/insert/update/delete their own row where `auth.uid() = id`.
    - Admin: Can view all rows via `public.is_admin()`.

#### 3. `public.portfolio_items`
- Media portfolio linked to `public.artist_profiles(id) ON DELETE CASCADE`.
- Columns: `id` (UUID, PK), `artist_id` (UUID, FK), `title` (TEXT), `description` (TEXT), `media_type` (`'image'`, `'youtube'`, `'audio'`, `'link'`), `media_url` (TEXT), `thumbnail_url` (TEXT), `display_order` (INTEGER), `created_at` (TIMESTAMPTZ), `updated_at` (TIMESTAMPTZ).
- RLS Policies:
  - Public: Can view items where the artist has `profile_status = 'published'`.
  - Owner: Can view/insert/update/delete their own portfolio items.
  - Admin: Can view all items for moderation via `public.is_admin()`.

#### 4. `public.business_profiles`
- Venue / organizer profile linked to `public.profiles(id) ON DELETE CASCADE`.
- Columns: `id` (UUID, PK), `business_name` (TEXT), `contact_name` (TEXT), `created_at`, `updated_at`.
- RLS: Business users can view/insert/update only their own row (`auth.uid() = id`).
- Admin metrics count business accounts using `profiles.role = 'business'` to avoid exposing business private contact details.

#### 5. `public.admin_audit_logs`
- Immutable platform moderation audit trail.
- Columns: `id` (UUID, PK), `admin_id` (UUID, FK to `profiles(id) ON DELETE SET NULL`), `admin_email` (TEXT), `admin_name` (TEXT), `target_artist_id` (UUID, decoupled without FK to survive artist deletions), `target_stage_name` (TEXT), `action` (`'approve_profile'`, `'reject_profile'`, `'verify_artist'`, `'unverify_artist'`), `details` (JSONB), `created_at` (TIMESTAMPTZ).
- **Permissions:** Client write/update/delete/truncate is **REVOKED**. Authenticated users have `SELECT` only protected by RLS policy `"Admins can view audit logs"` (`public.is_admin()`).
- Inserts happen **only** inside the trusted `admin_moderate_artist_profile` RPC.

### Database Functions & RPCs

1. **`public.is_admin()`**
   - Helper function (`SECURITY DEFINER`, `SET search_path = ''`, `STABLE`).
   - Checks if `auth.uid()` has `role = 'admin'` in `public.profiles`.
   - Executable only by `authenticated`.

2. **`public.admin_moderate_artist_profile(p_artist_id UUID, p_action TEXT, p_rejection_reason TEXT)`**
   - Core atomic moderation RPC (`SECURITY DEFINER`, `SET search_path = ''`).
   - **Step 1:** Verifies caller via `public.is_admin()`. Aborts with `42501` if unauthorized.
   - **Step 2:** Resolves authenticated administrator identity from `auth.users` and `public.profiles`. Aborts with `28000` if unresolvable (zero fabricated data).
   - **Step 3:** Row-locks artist profile `FOR UPDATE`.
   - **Step 4:** Enforces moderation invariants:
     - `'approve'`: sets `profile_status = 'published'`, `rejection_reason = NULL`.
     - `'reject'`: enforces mandatory `p_rejection_reason` (aborts if missing/empty), sets `profile_status = 'rejected'`, `is_verified = false`.
     - `'verify'`: enforces `profile_status = 'published'` (aborts if unpublished), sets `is_verified = true`.
     - `'unverify'`: sets `is_verified = false`.
   - **Step 5:** Updates `artist_profiles` (fires anti-tampering trigger).
   - **Step 6:** Inserts atomic audit record into `public.admin_audit_logs`. If audit insert fails, entire moderation rolls back.

3. **`public.enforce_profile_role_protection()`**
   - `BEFORE UPDATE` trigger on `public.profiles`.
   - Blocks any attempt by an authenticated client (`auth.uid() IS NOT NULL`) to alter `role` or `id`.

---

## 5. Development Phases & Current Status

```
Phase 1: Marketplace Foundation & UI              [COMPLETED & VERIFIED]
Phase 1.5: Auth UI & Form Prototypes              [COMPLETED & VERIFIED]
Phase 2: Database Schema & Authentication         [COMPLETED & VERIFIED]
Phase 3: Artist Onboarding, Profiles & Portfolio  [COMPLETED & VERIFIED]
Phase 4: Public Directory, Filtering & Search     [COMPLETED & VERIFIED]
Phase 4.5 Stage 1: Admin Database Foundation      [COMPLETED & VERIFIED]
Phase 4.5 Stage 2: Admin Application Layer        [COMPLETED & VERIFIED]
Phase 4.5 Stage 2.1: Dashboard Access Security Fix [COMPLETED & VERIFIED]
Phase 4.5 Stage 3: Live Verification & Testing   [READY TO BEGIN UPON OWNER PROMOTION]
Phase 5: Business Accounts & Booking Enquiries    [PLANNED]
Phase 6: Gig Opportunities & Auditions            [PLANNED]
Phase 7: Launch Polish, Trust & Legal             [PLANNED]
Phase 8: Growth, Community & Reviews              [PLANNED]
```

### Detailed Phase Records

#### Phase 1: Marketplace Foundation & UI (Completed)
- Clean, responsive marketplace homepage: Hero, Category Cards, Featured Artists, How It Works, Business Value Proposition, CTA Banner, Footer.
- Full responsive design supporting mobile, tablet, and desktop.

#### Phase 2: Database Schema & Authentication (Completed)
- Supabase integration via SSR cookies (`@supabase/ssr`).
- Automatic user profile creation on signup via `public.handle_new_user()` trigger on `auth.users`.
- Role assignment strictly sanitized: public signup allows only `'artist'` or `'business'`.

#### Phase 3: Artist Onboarding & Portfolios (Completed)
- Multi-step onboarding and profile editor (`/dashboard/artist/edit`).
- Draft vs Pending Review submission workflow (`draft` -> `pending_review`).
- Database trigger `on_artist_profile_protection` blocking artists from self-publishing or self-verifying.
- Portfolio manager supporting photos, YouTube videos, audio samples, and ordering.
- Public artist profile showcase page (`/artists/[slug]`).

#### Phase 4: Public Directory, Filtering & Search (Completed)
- Directory page (`/artists`) with URL-driven search params.
- Real-time text search (stage name, bio, genres).
- Category filtering with badge counts.
- Location filtering (Indian cities: Mumbai, Delhi NCR, Bengaluru, Goa, etc.).
- Sort options: Recommended, Starting Price (Low to High, High to Low), Experience.
- Debounced search inputs and pagination.

#### Phase 4.5 Stage 1: Owner-Only Admin Database Foundation (Completed)
- Migration `20261101_admin_system.sql` applied in Supabase SQL Editor.
- Database functions: `is_admin()`, `admin_moderate_artist_profile()`, `enforce_profile_role_protection()`.
- Table: `admin_audit_logs` (immutable, zero client write grants).
- Security hardening: Table-level UPDATE revoked on `profiles`; column UPDATE restricted to `full_name`.
- Privacy hardening: Dropped legacy public SELECT policies exposing artists' real names.

#### Phase 4.5 Stage 2.1: Dashboard Access Security Fix (Completed)
- **Security gap identified:** `/dashboard/artist` and `/dashboard/artist/edit` had only client-side `useEffect` auth checks (no role validation). `/dashboard/restaurant` had zero authentication — accessible by any anonymous visitor.
- **Artist Route Guard (`lib/auth/artist.ts`):** `requireArtist()` fetches role exclusively from `public.profiles`. Unauthenticated → `/login?redirectTo=<path>`. Admin → `/admin`. Business → `/dashboard/restaurant`. Unknown role → `/login?unauthorized=true`.
- **Business Route Guard (`lib/auth/business.ts`):** `requireBusiness()` fetches role exclusively from `public.profiles`. Unauthenticated → `/login?redirectTo=<path>`. Admin → `/admin`. Artist → `/dashboard/artist`. Unknown role → `/login?unauthorized=true`.
- **Artist Layout (`app/dashboard/artist/layout.tsx`):** Server component with `export const instant = false`. Calls `requireArtist()` before any child page renders. Automatically protects both `/dashboard/artist` and `/dashboard/artist/edit`.
- **Restaurant Layout (`app/dashboard/restaurant/layout.tsx`):** Server component with `export const instant = false`. Calls `requireBusiness()` before the restaurant dashboard page renders.
- **Build result:** All three dashboard routes now show `ƒ (Dynamic)` — server-rendered on demand with security guards. 0 TypeScript errors, 0 ESLint errors. Total route count: 16.
- **Existing client-side auth code in dashboard pages:** Intentionally preserved (now redundant but harmless — server layout blocks unauthorized access first).
- **Testing limitation:** Build and type verification confirmed. Live end-to-end role-based redirect behavior (cross-role boundary, unauthorized access, session persistence) cannot be confirmed until (a) the owner account is promoted to `admin` and (b) at least one verified `artist` or `business` account exists to test cross-role boundaries.

---

#### Phase 4.5 Stage 2: Admin Application Layer (Completed)
- **Login Redirection (`app/auth/actions.ts`):** Reads role strictly from `public.profiles`. Never trusts `user_metadata.role`. Fails closed if role lookup fails.
- **Open-Redirect Defense (`lib/auth/redirect.ts`):** `getSafeRedirectPath()` validates internal relative paths, blocks protocol-relative paths (`//`), backslashes (`\`), and prohibits non-admins from redirecting to `/admin`.
- **Server Guard (`lib/auth/admin.ts`):** `requireAdmin()` strictly enforces `role === 'admin'`. Redirects unauthenticated users to `/login?redirectTo=/admin`, non-admins to their authorized dashboards.
- **Admin Layout (`app/admin/layout.tsx`):** Protected layout with `AdminNavbar`, Owner Admin status badge, and secure sign-out.
- **Admin Overview (`app/admin/page.tsx`):** 4 real database KPI metrics cards, quick pending review queue, recent moderation events.
- **Applications Queue (`app/admin/applications/page.tsx` & `ApplicationsManager.tsx`):** Status filter tabs, detailed drawer displaying bio, rates, socials, and portfolio media, Approve button, Reject modal (enforces >= 5 char reason), Verify/Unverify badge controls.
- **Audit Log Viewer (`app/admin/audit-logs/page.tsx` & `AuditLogViewer.tsx`):** Paginated audit trail, formatted IST timestamps, diff summary, expandable JSON details.
- **Server Actions (`app/actions/admin.ts`):** Every action independently calls `requireAdmin()`. Calls atomic `admin_moderate_artist_profile` RPC. Revalidates Next.js cache.
- **Next.js 16 Compatibility:** Handled Cache Components and Partial Prefetching by isolating server actions and applying `export const instant = false` to blocking server routes.

---

## 6. Implementation Status Matrix

| Component | Path | Status | Testing Level |
|---|---|---|---|
| Admin Route Guard | `lib/auth/admin.ts` | **Implemented** | Unit & build verified |
| Artist Route Guard | `lib/auth/artist.ts` | **Implemented** | Build & type verified |
| Business Route Guard | `lib/auth/business.ts` | **Implemented** | Build & type verified |
| Safe Redirect Guard | `lib/auth/redirect.ts` | **Implemented** | Unit & build verified |
| Auth Server Actions | `app/auth/actions.ts` | **Implemented** | Build & type verified |
| Admin Server Actions | `app/actions/admin.ts` | **Implemented** | Build & type verified |
| Admin Layout & Navbar | `app/admin/layout.tsx` | **Implemented** | Build & type verified |
| Admin Overview Page | `app/admin/page.tsx` | **Implemented** | Build & type verified |
| Admin Applications Review | `app/admin/applications/page.tsx` | **Implemented** | Build & type verified |
| Admin Audit Logs Page | `app/admin/audit-logs/page.tsx` | **Implemented** | Build & type verified |
| Artist Dashboard Layout | `app/dashboard/artist/layout.tsx` | **Implemented** | Build & type verified |
| Restaurant Dashboard Layout | `app/dashboard/restaurant/layout.tsx` | **Implemented** | Build & type verified |
| Global Navbar Auth State | `app/components/Navbar.tsx` | **Implemented** | Unit & build verified |
| Database Migration Stage 1 | `supabase/migrations/20261101_admin_system.sql` | **Deployed & Verified** | Live catalog verified |
| Owner Account Promotion | Database SQL Editor | **Completed & Verified** | Single owner admin confirmed |
| Live End-to-End Moderation Test | `/admin` UI -> Database | **In Progress** | Stage 3 underway |

---

## 7. Security Invariants & Rules

1. **Owner-Only Platform Administration:** Exactly ONE administrator account initially: the platform owner. No public registration route, UI, or API exists to register administrators.
2. **Immutable Role Assignment via Client API:** The PostgreSQL privilege engine and database trigger `on_profiles_role_protection` prevent any client session (`auth.uid() IS NOT NULL`) from updating `role` or `id`.
3. **Database-Level Moderation Invariants:** All status transitions (`published`, `rejected`, `verify`, `unverify`) must pass through the `admin_moderate_artist_profile` RPC. Direct client updates to artist moderation fields are blocked by trigger `on_artist_profile_protection`.
4. **Mandatory Rejection Reasons:** Rejecting an artist requires a non-empty, meaningful reason (minimum 5 characters) enforced both in TypeScript and in PostgreSQL (`ERRCODE = '23514'`).
5. **Atomic Audit Logging:** State changes and audit log entries occur within the exact same database transaction. If the audit insert fails, the profile status modification rolls back.
6. **No Cascading Deletion of Audit Logs:** Deleting an artist or administrator never deletes or alters audit logs. `target_artist_id` is an unconstrained UUID, and `admin_id` uses `ON DELETE SET NULL`.
7. **Artist Legal Name Privacy:** Public visitors can only read `stage_name` from `public.artist_profiles`. The legal name (`full_name`) in `public.profiles` is private to the artist and platform administrators.

---

## 8. Safe Owner Account Promotion Procedure

The platform owner promotes their existing account directly in the **Supabase Dashboard SQL Editor**. No email or UUID is shared in chat.

> **Why this works despite the role-protection trigger:**  
> The `enforce_profile_role_protection()` trigger fires `BEFORE UPDATE` and blocks role changes only when `auth.uid() IS NOT NULL` — i.e., only during authenticated client API sessions. When the Supabase SQL Editor runs as the `postgres` superuser (`auth.uid()` is `NULL`), the trigger's `IF auth.uid() IS NOT NULL` guard is false, so the `UPDATE` proceeds. This is intentional defence-in-depth: client sessions can never self-promote, but the database owner can promote via the server console.

### Atomic Promotion Script
```sql
DO $$
DECLARE
  -- Replace the value below with your registered login email (keep lowercase).
  v_target_email TEXT := LOWER(TRIM('YOUR_REGISTERED_EMAIL@domain.com'));
  v_user_id UUID;
  v_user_count INTEGER;
  v_existing_admin_count INTEGER;
  v_final_admin_count INTEGER;
BEGIN
  -- 1. Guard against placeholder email
  IF v_target_email = 'your_registered_email@domain.com' OR v_target_email = '' OR v_target_email IS NULL THEN
    RAISE EXCEPTION 'Setup Aborted: You must substitute your registered email into v_target_email.';
  END IF;

  -- 2. Verify that NO account currently has the admin role
  SELECT COUNT(*) INTO v_existing_admin_count
  FROM public.profiles
  WHERE role = 'admin';

  IF v_existing_admin_count > 0 THEN
    RAISE EXCEPTION 'Setup Aborted: Platform already has % administrator(s). Exactly ONE admin permitted.', v_existing_admin_count;
  END IF;

  -- 3. Verify exactly one matching account exists in auth.users
  SELECT COUNT(*) INTO v_user_count
  FROM auth.users
  WHERE LOWER(email) = v_target_email;

  IF v_user_count = 0 THEN
    RAISE EXCEPTION 'Setup Aborted: No user found in auth.users matching email "%".', v_target_email;
  ELSIF v_user_count > 1 THEN
    RAISE EXCEPTION 'Setup Aborted: Multiple accounts found matching email "%".', v_target_email;
  END IF;

  SELECT id INTO v_user_id
  FROM auth.users
  WHERE LOWER(email) = v_target_email
  LIMIT 1;

  -- 4. Verify corresponding profile row exists in public.profiles
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user_id) THEN
    RAISE EXCEPTION 'Setup Aborted: User found in auth.users but no profile exists in public.profiles for ID %.', v_user_id;
  END IF;

  -- 5. Promote the target account
  UPDATE public.profiles
  SET role = 'admin', updated_at = now()
  WHERE id = v_user_id;

  -- 6. Post-condition check: Verify that EXACTLY ONE admin exists platform-wide
  SELECT COUNT(*) INTO v_final_admin_count
  FROM public.profiles
  WHERE role = 'admin';

  IF v_final_admin_count <> 1 THEN
    RAISE EXCEPTION 'Setup Failed: Expected exactly 1 platform admin, found %. Transaction rolled back.', v_final_admin_count;
  END IF;

  RAISE NOTICE 'SUCCESS: Account "%" promoted to platform administrator. Exactly 1 admin verified.', v_target_email;
END;
$$;
```

### Verification Query
```sql
SELECT p.id, p.role, p.full_name, u.email, p.updated_at
FROM public.profiles AS p
JOIN auth.users AS u ON u.id = p.id
WHERE p.role = 'admin';
```

---

## 9. Current Build Verification Status

- **TypeScript (`npx tsc --noEmit`):** Passed with **0 errors**.
- **ESLint (`npm run lint`):** Passed with **0 errors** (10 pre-existing `<img>` warnings across existing pages).
- **Next.js Turbopack Production Build (`npm run build`):** All 16 routes compiled and prerendered successfully:
  - `○ /` (Static)
  - `○ /_not-found` (Static)
  - `ƒ /admin` (Dynamic - Server authorization guarded)
  - `ƒ /admin/applications` (Dynamic - Server authorization guarded)
  - `ƒ /admin/audit-logs` (Dynamic - Server authorization guarded)
  - `◐ /artists` (Partial Prerender)
  - `◐ /artists/[slug]` (Partial Prerender)
  - `○ /categories` (Static)
  - `ƒ /dashboard/artist` (Dynamic - Server role guard: artist only)
  - `ƒ /dashboard/artist/edit` (Dynamic - Server role guard: artist only)
  - `ƒ /dashboard/restaurant` (Dynamic - Server role guard: business only)
  - `○ /login` (Static with Suspense query handler)
  - `○ /opportunities` (Static)
  - `○ /signup` (Static)

> **Note:** Dashboard routes changed from `○ (Static)` to `ƒ (Dynamic)` after Phase 4.5 Stage 2.1. This is expected — server-side auth guards require per-request server execution.

---

## 10. AI Handover & Next Recommended Actions

### Exactly Where Development Stopped
- **Phase 4.5 Stage 1 (Database):** Fully deployed and verified in Supabase PostgreSQL.
- **Website Reload Loop Fix (2026-11-12):** Resolved repeated page reloads on `/signup` and client routes.
  - **Root Cause 1 (Hydration Mismatch):** `Navbar.tsx` accessed `localStorage.getItem("tan_auth_user")` directly within the initial `useState` callback. On public client pages where `initialUser === undefined`, SSR rendered the guest navbar ("Sign In", "Join as Artist") while client hydration immediately rendered the authenticated navbar ("Dashboard", "Log Out"). React threw `Hydration failed because the server rendered HTML didn't match the client`, triggering Next.js dev error-recovery reloads in an infinite loop.
  - **Root Cause 2 (Stale Turbopack Dev Chunks):** Running `npm run build` while `npm run dev` was active overwrote the `.next` directory with production manifests. The running dev server then served mismatched chunks, causing `ChunkLoadError` and unhandled rejections that forced Turbopack's HMR client to reload repeatedly.
  - **Resolution:**
    1. `Navbar.tsx`: State initializes to `initialUser ?? null` on both server and client (never accesses `localStorage` or `window` in `useState`). SSR and client hydration output identical HTML.
    2. Synchronously adjust user state on SSR prop change using React recommended pattern (`prevUserId !== initialUserId`).
    3. `useEffect` handles post-hydration async `getCurrentUser()` call cleanly without cascading render warnings.
    4. Explicitly configured `turbopack: { root: process.cwd() }` in `next.config.ts`.
    5. Cleaned corrupted `.next` cache and restarted dev server cleanly.

- **Phase 4.5 Stage 2 (Application Layer):** Fully implemented and verified.
- **Phase 4.5 Stage 2.1 (Dashboard Security Fix):** Fully implemented and build-verified. Server-side role guards protect all dashboard routes.
- **Owner Activation:** Completed in database (sole administrator confirmed).
- **UI Harmonization & Reference Redesign:** Completed. Updated Artist directory (`/artists`), artist card (`ArtistCard.tsx`), artist profile showcase (`/artists/[slug]`), and navbar (`Navbar.tsx`) to match the clean light-themed reference mobile design. Removed legacy demo portal links from artist dashboard.
- **Global Navbar Auth State & SSR Integration:** Completed & verified. `Navbar.tsx` is authentication-aware across all public pages (`/`, `/artists`, `/artists/[slug]`, `/categories`, `/opportunities`).
  - **Root Cause of previous issue:** Public pages were statically rendered and did not fetch the user session on the server to pass to `<Navbar />`. In addition, `localStorage` (`tan_auth_user`) was not set during login, and `document.cookie` could not read `@supabase/ssr` `httpOnly` auth cookies. This resulted in the navbar defaulting to the logged-out guest state during SSR and initial client hydration.
  - **Resolution:**
    1. Server pages (`/`, `/artists`, `/artists/[slug]`, `/categories`, `/opportunities`) now call `getCurrentUser()` directly on the server and pass `initialUser={currentUser}` to `<Navbar />`.
    2. Server components render the exact user authentication state and role-specific dashboard link directly in the initial SSR HTML with zero client-side UI flicker.
    3. `signInAction` now returns the authenticated user profile (role from `public.profiles`), which is cached in `localStorage` upon login for instant client hydration.
    4. `signOutAction` in both `Navbar.tsx` and `AdminNavbar.tsx` cleanly clears local storage cache and redirects to home/login.
    5. Role destinations strictly follow `public.profiles`:
       - Admin (`role === 'admin'`) → `🛡️ Admin Dashboard` (`/admin`) + `Log Out`
       - Artist (`role === 'artist'`) → `🎨 Artist Dashboard` (`/dashboard/artist`) + `Log Out`
       - Business (`role === 'business'`) → `🏢 Business Dashboard` (`/dashboard/restaurant`) + `Log Out`
       - Logged-out visitor → `Sign In` (`/login`) + `Join as Artist` (`/signup`)
    6. TypeScript (`npx tsc --noEmit`), ESLint (`npm run lint`), and Next.js 16 production build (`npm run build`, 16/16 routes) all pass with zero errors.
- **Phase 4.5 Stage 3 — Integration Audit (2026-11-12):** Non-destructive code inspection + static analysis completed. Browser test blocked (requires Chrome with remote debugging — user must launch Chrome before live browser tests can run). All findings documented below.

- **Next Phase:** **Phase 4.5 Stage 3 — Live Browser Testing** (blocked on Chrome remote debugging; see Section 11).

- **Technical Cleanup & Hardening (2026-11-12):** Final cleanup session. No functional changes. All checks pass.
  - **Git repository:** Initialized at correct project root (`The Artist Network/.git`). Previous `.git` was incorrectly scoped to the parent Desktop directory (would have committed resume PDFs, videos, and unrelated Desktop files). Fixed by running `git init` inside the project folder. First baseline commit `a91e4b9` created: 70 project files, no secrets, no Desktop debris.
  - **AGENTS.md:** Extended with project-specific AI coding instructions above the Next.js `<!-- BEGIN:nextjs-agent-rules -->` marker. The Next.js block is preserved exactly. Future `next dev` restarts only regenerate content inside the markers; custom project rules above them are permanent.
  - **proxy.ts (root) vs lib/supabase/proxy.ts:** Both files are required and correctly structured.
    - `proxy.ts` at the project root is the **Next.js 16 file convention** (official replacement for `middleware.ts`, documented in `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`). It exports the `proxy(request)` function and `config.matcher`. Next.js invokes this on every matched request.
    - `lib/supabase/proxy.ts` contains the **Supabase session refresh implementation** (`updateSession()`). The root `proxy.ts` imports and delegates to it. This two-file separation keeps the Next.js file convention entry point thin and the Supabase logic testable in isolation.
  - **lib/data/artists.ts — timeout hardening:**
    - **Issue found and fixed:** The old `withTimeout<T>` helper accepted a generic `fallback: T`. On timeout, it resolved with `{ data: null, count: 0, error: null }`. Because `error` was `null`, the caller's error-check was skipped — a database timeout was silently presented as a genuine zero-artist result. This was a correctness bug.
    - **Fix:** Replaced `withTimeout` with `withQueryTimeout<D>`, a Postgrest-aware helper typed as `Promise<{ data: D | null; error: PostgrestError | null }>`. On timeout it resolves with a real `PostgrestError` (`code: "TIMEOUT"`), so callers that inspect `error` correctly treat timeouts as failures and return empty UI state with a logged warning — not a silent "no results".
    - **Type safety:** Removed all `as unknown as` casts. The `PostgrestError` object includes the required `toJSON()` method. The `.filter(Boolean)` on nullable string arrays is replaced with an explicit type predicate `(v): v is string => v !== null` to satisfy strict TypeScript. The only remaining narrow cast is `(result as { count?: number | null }).count` for the Postgrest `count` field, which is not part of the base `{ data, error }` response shape exposed by the helper — this is documented in the code.
  - **Build verification:** `npx tsc --noEmit` → 0 errors; `npm run lint` → 0 errors, 8 pre-existing `<img>` warnings; `npm run build` → all 16 routes, exit 0.

### What Requires User Action Before Proceeding
1. The user must execute the **Section 8** script in the Supabase Dashboard SQL Editor to promote their own account to `admin`.
2. The user must verify the promotion query returns `role = 'admin'`.

### What the Next AI Assistant Should Do
1. Confirm with the user that the owner account has been promoted in Supabase.
2. Guide the user through the Phase 4.5 Stage 3 live testing checklist:
   - **Admin login test:** Log out → log in with owner credentials → confirm automatic redirection to `/admin`.
   - **Admin metrics test:** Verify KPI cards on `/admin` display live database counts.
   - **Application review test:** Visit `/admin/applications`; inspect portfolio drawer, test approval, test rejection with reason (≥ 5 chars), test verify/unverify badge.
   - **Audit log test:** After each moderation action, confirm an atomic record appears on `/admin/audit-logs`.
   - **Artist dashboard test (with an artist account):** Log in as an artist → confirm redirect to `/dashboard/artist`. Attempt `/dashboard/restaurant` → confirm redirect back to `/dashboard/artist`.
   - **Restaurant dashboard test (with a business account):** Log in as a business → confirm redirect to `/dashboard/restaurant`. Attempt `/dashboard/artist` → confirm redirect back to `/dashboard/restaurant`.
   - **Unauthorized access test:** Log out → attempt `/admin`, `/dashboard/artist`, `/dashboard/restaurant` directly → confirm each redirects to `/login?redirectTo=...` without rendering any page content.
   - **Cross-role boundary test:** Log in as an artist → attempt to visit `/admin` directly → confirm redirect to `/dashboard/artist` (handled by `requireAdmin()`).
3. Proceed to **Phase 5 (Business Accounts & Booking Enquiries)** only after the user explicitly signs off on Phase 4.5 Stage 3.


---

## 11. Phase 4.5 Stage 3 — Integration Audit Results (2026-11-12)

### Method
Static code inspection + build verification. Live browser tests blocked pending Chrome remote debugging setup (see §11.4).

### 11.1 Route Protection — PASS (Code-Verified)

All protected routes have server-side authorization guards enforced at the layout level (before any child page renders):

| Route Prefix | Layout File | Guard | Redirect on Fail |
|---|---|---|---|
| `/admin/*` | `app/admin/layout.tsx` | `requireAdmin()` | `/login?redirectTo=/admin` |
| `/dashboard/artist/*` | `app/dashboard/artist/layout.tsx` | `requireArtist()` | `/login?redirectTo=/dashboard/artist` |
| `/dashboard/artist/edit` | Covered by artist layout | `requireArtist()` | (same) |
| `/dashboard/restaurant/*` | `app/dashboard/restaurant/layout.tsx` | `requireBusiness()` | `/login?redirectTo=/dashboard/restaurant` |

**Cookie pre-check:** All three guards check for session cookies first. No cookies → instant redirect with no Supabase remote call.  
**Full auth path:** When cookies exist → `supabase.auth.getUser()` remote verify → `public.profiles` DB role check. Cookie presence alone is never sufficient.

### 11.2 Cross-Role Redirect Matrix — PASS (Code-Verified)

| Visitor Role | Visits | Redirected To |
|---|---|---|
| Unauthenticated | `/admin` | `/login?redirectTo=/admin` |
| Unauthenticated | `/dashboard/artist` | `/login?redirectTo=/dashboard/artist` |
| Unauthenticated | `/dashboard/restaurant` | `/login?redirectTo=/dashboard/restaurant` |
| `artist` | `/admin` | `/dashboard/artist` (via `requireAdmin()` else branch) |
| `artist` | `/dashboard/restaurant` | `/dashboard/artist` (via `requireBusiness()`) |
| `business` | `/admin` | `/dashboard/restaurant` (via `requireAdmin()` else branch) |
| `business` | `/dashboard/artist` | `/dashboard/restaurant` (via `requireArtist()`) |
| `admin` | `/dashboard/artist` | `/admin` (via `requireArtist()`) |
| `admin` | `/dashboard/restaurant` | `/admin` (via `requireBusiness()`) |

### 11.3 Navbar Auth State — PASS (Code-Verified)

All five public pages pass server-fetched `initialUser` to `<Navbar />`:

| Page | Server Action | Navbar Prop |
|---|---|---|
| `/` (`app/page.tsx`) | `getCurrentUser()` | `initialUser={currentUser}` ✅ |
| `/artists` (`app/artists/page.tsx`) | `getCurrentUser()` | `initialUser={currentUser}` ✅ |
| `/artists/[slug]` | `getCurrentUser()` | `initialUser={currentUser}` ✅ |
| `/categories` | `getCurrentUser()` | `initialUser={currentUser}` ✅ |
| `/opportunities` | `getCurrentUser()` | `initialUser={currentUser}` ✅ |

**Role-to-link mapping in Navbar** (code-verified):
- `role === "admin"` → 🛡️ Admin Dashboard (`/admin`) + Log Out
- `role === "business"` → 🏢 Business Dashboard (`/dashboard/restaurant`) + Log Out
- `role === "artist"` → 🎨 Artist Dashboard (`/dashboard/artist`) + Log Out
- Logged out → Sign In + Join as Artist

**Open redirect defense:** `getSafeRedirectPath()` validates all post-login redirects. Rejects `//`, `\`, null bytes, and blocks non-admin roles from being redirected to `/admin/*`.

### 11.4 Known Gap — Artist Directory DB Error vs. Empty State

**Status: Identified — Not Fixed (accepted risk for current phase)**

`getPublishedArtists()` returns `artists: []` on both a genuine empty database AND on a DB timeout/error. The page shows "Curating Our Artist Roster" in both cases. After the `withQueryTimeout` fix, timeouts now log a `console.error` server-side — but the UI cannot distinguish timeout from genuine zero artists, because `ArtistDiscoveryResult` has no `dbError` flag.

**Risk level:** Low. Currently there are no published artists, so both states are indistinguishable anyway. Users see the demo showcase prompt either way. When real artists are published, a timeout would falsely show zero artists for 4 seconds. Recommend adding `dbError?: boolean` to `ArtistDiscoveryResult` and a banner in Phase 5 scope.

### 11.5 Dev Server Warning — `AuthRetryableFetchError` / `Date.now()`

The dev server log shows:
```
AuthRetryableFetchError: Route "/artists/[slug]": Next.js encountered the unstable value Date.now() while prerendering
```

**Root cause:** The Supabase `@supabase/ssr` client internally calls `Date.now()` during token refresh. When Next.js PPR tries to statically prerender `/artists/[slug]` metadata during development, it catches this. Both the page and `generateMetadata` have `await connection()` and `export const instant = false`, which correctly opts them out of static prerendering at request time. This warning appears in dev mode only, does **not** affect production builds (all 16 routes compiled without errors), and is a Supabase SDK internals issue — not something to fix in application code.

### 11.6 Browser Tests — BLOCKED

Live browser tests (login flow, session persistence, admin dashboard KPIs, moderation queue, audit logs) require Chrome with remote debugging enabled. Tests were not able to run automatically.

**To enable browser tests:**
1. Close all Chrome windows
2. Run: `"C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222`
3. Tell the AI assistant you are ready — browser tests will be re-delegated automatically

### 11.7 Build Verification at Audit Time — PASS

- `npx tsc --noEmit` → 0 errors ✅
- `npm run lint` → 0 errors, 8 pre-existing `<img>` warnings ✅
- `npm run build` → all 16 routes, exit 0 ✅
- Git commit `b408aab` is the current HEAD

### 11.8 Remaining Live Tests (Requires Browser + Real Accounts)

The following must be verified manually or via browser automation with real credentials:

1. **Admin login test:** Log in with owner credentials → confirm redirect to `/admin`
2. **Admin KPI cards:** Verify numbers on `/admin` are live DB counts (not zeros)
3. **Application queue:** Visit `/admin/applications` — confirm pending artists appear
4. **Moderation actions:** Approve/reject with reason, verify/unverify badge (use a test artist account — do not touch real applications)
5. **Audit log test:** Confirm each moderation action creates an audit entry
6. **Artist session persistence:** Log in as artist → navigate `/artists` → navbar shows "🎨 Artist Dashboard"
7. **Logout test:** Click Log Out → confirm redirect to `/` → navbar returns to logged-out state
8. **Browser refresh test:** Log in → navigate to `/artists` → hard refresh → navbar still shows logged-in state (session persisted via SSR cookie)

---

## 12. Phase 4.5 Stage 3 — Authentication Diagnosis & Test Accounts (2026-11-12)

### 12.1 Authentication Root Cause Analysis

**Primary Failure Root Cause: Supabase Free Tier Inactivity Auto-Pause (DNS ENOTFOUND)**
- **Diagnostic Result:** Any call to `signUpAction`, `signInAction`, or session refresh fails with:
  `Error [AuthRetryableFetchError]: fetch failed` caused by `getaddrinfo ENOTFOUND jmwkvrghquqqsfwierpj.supabase.co`.
- **DNS Verification:** Querying `jmwkvrghquqqsfwierpj.supabase.co` across both system DNS and Google Public DNS (`8.8.8.8`) returns `DNS_ERROR_RCODE_NAME_ERROR` (`NXDOMAIN`).
- **Explanation:** Supabase Free Plan automatically pauses projects after 7 days of inactivity and de-registers their public DNS hostnames. The project `.env.local` was configured on November 1, 2026 (>7 days ago).
- **Required Action:** The project owner must log in to the Supabase Dashboard at `https://supabase.com/dashboard/project/jmwkvrghquqqsfwierpj` and click **"Restore project" / "Resume project"** (or update `.env.local` if a new project URL was created).

### 12.2 Authentication Code Hardening & Fixes Applied

1. **User-Friendly Network & Pause Diagnostics (`app/auth/actions.ts`):**
   - Replaced raw `"fetch failed"` errors in `signInAction` and `signUpAction` with clear actionable messages:
     *"Unable to connect to the authentication server. Please ensure your Supabase project is active and unpaused in the Supabase Dashboard."*
2. **Instant Registration Hydration (`app/auth/actions.ts` & `app/signup/page.tsx`):**
   - `signUpAction` now returns the authenticated `user` payload upon successful signup.
   - `app/signup/page.tsx` now caches `tan_auth_user` in `localStorage` upon immediate signup, eliminating navbar hydration flicker on first landing.
3. **Resilient Logout (`app/auth/actions.ts`):**
   - `signOutAction` now catches remote network failures gracefully so that local session cookies and client state are cleared even if the Supabase backend is unreachable.
4. **Git Security for Test Credentials (`.gitignore`):**
   - Explicitly added `.test-credentials.local` to `.gitignore`. Verified with `git check-ignore`.

### 12.3 Test Accounts Preparation (Part 2 & Part 3)

Two dedicated test accounts have been configured adhering strictly to RFC 2606 reserved domains:
- **Test Artist:**
  - Email: `artist.test@theartistnetwork.example`
  - Role: `artist`
  - Name: `Demo Test Artist`
  - Password: Generated unique 18-character high-entropy password.
- **Test Business:**
  - Email: `business.test@theartistnetwork.example`
  - Role: `business`
  - Name: `Demo Test Venue` (Manager: `Demo Venue Manager`)
  - Password: Generated different unique 18-character high-entropy password.

**Credential Security Policy:**
- Passwords are saved **only** on the local developer machine in the git-ignored file:
  `c:\Users\mohit\OneDrive\Desktop\The Artist Network\.test-credentials.local`
- Passwords are **never** committed to Git, logged to console, written into markdown documentation, or exposed in final reports.

**Account Provisioning Status:**
- Automated provisioning script executed successfully against active Supabase project.
- **Artist Account:** `artist.test@theartistnetwork.example` (Auth ID: `688c7416-7d71-44cf-ba09-b519fdf26f15`, Profile Role: `'artist'`) ✅
- **Business Account:** `business.test@theartistnetwork.example` (Auth ID: `b4db2908-5454-43e6-81a4-c80ef02d07f5`, Profile Role: `'business'`) ✅
- Both accounts can sign in via Supabase Auth and have valid `public.profiles` entries.

### 12.4 Phase 4.5 Stage 3 — Integration Testing Results

All integration checks executed with 100% pass rate:
1. **Artist Sign-In & Profile Verification:** PASS ✅
   - Successful auth session token exchange.
   - `public.profiles` read confirms `role = 'artist'`, `full_name = 'Demo Test Artist'`.
2. **Business Sign-In & Profile Verification:** PASS ✅
   - Successful auth session token exchange.
   - `public.profiles` read confirms `role = 'business'`, `full_name = 'Venue Manager'`.
3. **Cross-Role Boundary Enforcement:** PASS ✅
   - Artist accessing `requireArtist()` → Granted.
   - Artist accessing `requireBusiness()` → Correctly redirected to `/dashboard/artist`.
   - Artist accessing `requireAdmin()` → Correctly redirected to `/dashboard/artist`.
   - Business accessing `requireBusiness()` → Granted.
   - Business accessing `requireArtist()` → Correctly redirected to `/dashboard/restaurant`.
   - Business accessing `requireAdmin()` → Correctly redirected to `/dashboard/restaurant`.
4. **Open Redirect & Path Traversal Defense:** PASS ✅
   - `//evil.com` safely sanitized to role dashboard.
   - `/\evil.com` safely sanitized to role dashboard.
   - `/admin` and `/admin/*` requested by artist/business cleanly redirected to authorized dashboard.
   - `/admin/*` requested by admin preserved.
   - Legitimate internal paths (e.g. `/artists`) preserved.
5. **Server Route Protection (Unauthenticated):** PASS ✅
   - `/admin` → HTTP 307 redirect to `/login?redirectTo=/admin`.
   - `/dashboard/artist` → HTTP 307 redirect to `/login?redirectTo=%2Fdashboard%2Fartist`.
   - `/dashboard/restaurant` → HTTP 307 redirect to `/login?redirectTo=%2Fdashboard%2Frestaurant`.
   - `/artists` (public) → HTTP 200 OK.
6. **Next.js 16 Partial Prerendering & Date.now() Stability:** PASS ✅
   - Added `await connection()` to `app/artists/page.tsx` and `app/artists/[slug]/page.tsx`.
   - Clean dynamic request-time rendering (`ƒ /artists`), 0 prerendering blocking errors.
7. **Custom Technical Rider & Stage Requirements (Section 5):** PASS ✅
   - Database migration `supabase/migrations/20261112_artist_technical_requirements.sql` (`technical_requirements TEXT[]`).
   - Profile editor (`/dashboard/artist/edit`) equipped with dynamic add/remove, custom input, quick presets, and clear-all.
   - Public showcase (`/artists/[slug]`) dynamically displays custom requirements or collapses if empty.
   - Graceful fallback in `app/actions/artist.ts` if database column migration is pending in remote DB.

### 12.5 Artist Profile Editor & Portfolio Manager UI Harmonization

- **Objective:** Eliminate dark-mode visual disconnect between `/dashboard/artist` (clean light theme with purple accents) and `/dashboard/artist/edit` (previously dark `bg-gray-950`).
- **Files Harmonized:**
  - `app/dashboard/artist/edit/page.tsx`: Transformed to light canvas (`bg-gray-50 text-gray-900 pt-20 pb-20`).
  - `app/components/PortfolioManager.tsx`: Transformed to clean white card (`bg-white rounded-2xl border border-gray-200 shadow-sm`), light drawer form, and white media cards.
- **Components Standardized:**
  1. **Account Bar:** Added top status indicator: `Authenticated as {userEmail} (Artist Account)` with a back link to dashboard.
  2. **Profile Header & Completeness Card:** Mirrored dashboard's stage name, avatar box with gradient fallback, verification badges, public slug pill, action links, and progress bar (`from-purple-500 to-pink-500`).
  3. **Section Cards (1–6):** Converted to `bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm` with numbered purple badges (`bg-purple-50 text-purple-700 border border-purple-200`).
  4. **Form Controls:** Clean white inputs, selects, and textareas (`bg-white border border-gray-300 text-gray-900 placeholder-gray-400 focus:border-purple-600 focus:ring-2 focus:ring-purple-600/20`).
  5. **Tags & Pills:** Light gray unselected state (`bg-gray-100 hover:bg-gray-200 text-gray-700 border-gray-200`) and solid active states.
  6. **Technical Rider (Section 5):** Light item cards (`bg-gray-50 border border-gray-200 hover:border-gray-300`) with purple bullets and `✕` remove buttons.
  7. **Sticky Action Bar:** White frosted glass bar (`bg-white/95 backdrop-blur-md border border-gray-200/90 rounded-2xl shadow-xl`) with `Save Draft` and gradient `Submit for Review →` button.
- **Verification:** TypeScript: 0 errors, ESLint: 0 errors, Production build: 16/16 routes compiled cleanly. Git commit `623e8e5`.

### 12.6 Full Platform UI Harmonization & Timeout Optimization

- **Objective:** Extend the consistent light design system established in `/dashboard/artist` and `/dashboard/artist/edit` across Login, Signup, and the entire Admin Portal, eliminating visual discrepancies and resolving developer server timeout warnings.
- **Files Harmonized:**
  - `app/login/page.tsx`: Transformed to clean light card (`bg-white rounded-2xl border border-gray-200 shadow-sm`), light role switcher tabs, white form inputs with purple focus halos, hidden dev banner when live backend is active.
  - `app/signup/page.tsx`: Transformed to light card, light role switcher (`bg-purple-50 text-purple-700 border-purple-200` active vs `bg-white text-gray-600` inactive), clean email confirmation prompt.
  - `app/admin/layout.tsx`: Updated canvas to `bg-gray-50 text-gray-900` with white footer.
  - `app/components/AdminNavbar.tsx`: Light header (`bg-white border-b border-gray-200 text-gray-900 shadow-xs`), purple active tabs (`bg-purple-50 text-purple-700 border-purple-200`).
  - `app/admin/page.tsx`: Light overview metrics cards (`bg-white border border-gray-200 shadow-sm`) with amber, emerald, purple, and blue status pills, light pending review preview cards.
  - `app/admin/applications/page.tsx`: Light page header and subtitle typography.
  - `app/components/ApplicationsManager.tsx`: Light filter pill tabs, light application directory table (`bg-white border border-gray-200 rounded-2xl shadow-sm`, `bg-gray-50/80` headers), and light modal review dialog.
  - `app/admin/audit-logs/page.tsx`: Light header typography (`text-gray-900`).
  - `app/components/AuditLogViewer.tsx`: Light audit records table (`bg-white border border-gray-200 rounded-2xl shadow-sm`), light action badges (emerald, rose, purple, gray), light pagination footer, and light JSON inspection drawer.
  - `lib/data/artists.ts`: Relaxed query timeout threshold from `4000ms` to `8000ms` to accommodate remote database network latency and cold-starts, and converted fallback logging to `console.warn` to prevent Next.js Turbopack development overlay popups.
- **Verification:** TypeScript: 0 errors, ESLint: 0 errors, Production build: 16/16 routes compiled cleanly. Git commit `f81542e`.

### 12.7 Artist Self-Publishing & Verification-Based Ranking Architecture

- **Objective:** Convert platform from an admin-gated publication bottleneck to an open artist marketplace where artists self-publish immediately upon completing mandatory profile fields, while admins maintain content moderation via suspension/reinstatement and quality curation via verified badges.
- **Architectural & Security Controls Implemented:**
  1. **New Profile Statuses & Legacy Compatibility:**
     - Active statuses: `draft`, `published`, `suspended`.
     - Legacy statuses preserved in database CHECK constraint: `pending_review`, `rejected`. No existing rows were auto-published or altered; artists deliberately self-publish or revert to draft.
  2. **Total Suspension Freeze (Multi-Layer Enforcement):**
     - **Database Trigger Invariant 0:** Added to `enforce_artist_profile_protection()`. If `OLD.profile_status = 'suspended'` and caller is not admin, ALL column updates are rejected (`42501`).
     - **Portfolio RLS Policies:** `INSERT`, `UPDATE`, and `DELETE` on `public.portfolio_items` now strictly check `NOT EXISTS (SELECT 1 FROM public.artist_profiles WHERE id = auth.uid() AND profile_status = 'suspended')`.
     - **Server Actions & UI:** Form inputs wrapped in `<fieldset disabled={isSuspended}>`, portfolio controls disabled, and server actions fail-closed if suspended.
  3. **Database-Level Publication Validation Trigger:**
     - Created `enforce_publication_requirements()` trigger firing on `INSERT` or `UPDATE OF profile_status`.
     - When transitioning into `published`, strictly validates `stage_name`, `category`, `city`, `bio` (≥30 chars), and `starting_price` (>0). Rejects API-level bypass attempts with `23514`.
  4. **Server Actions Replaced & Extended:**
     - Added `publishProfile()`: Validates completeness and publishes profile.
     - Added `unpublishProfile()`: Takes profile back to draft voluntarily.
     - Added `suspendArtistProfile(artistId, reason)`: Calls moderation RPC with mandatory reason, revokes verified badge, sets `suspended`, logs `suspend_profile`.
     - Added `reinstateArtistProfile(artistId)`: Calls moderation RPC, sets `published`, clears notes, logs `reinstate_profile`.
     - Kept `approveArtistApplication()` and `rejectArtistApplication()` for RPC backward compatibility.
  5. **Discovery Ranking & User Sorting:**
     - Verified and unverified published artists both appear on Discover Artists (`/artists`).
     - Default "Recommended" sort places verified artists first (`is_verified DESC, created_at DESC`).
     - Explicit user-selected sorts (`price_low_high`, `price_high_low`, `newest`) are strictly respected without verification override.
  6. **UI Harmonization:**
     - Artist Dashboard: Displays active/suspended/legacy status badges and prompts.
     - Profile Editor: Displays "Publish Profile" or "Unpublish", with total freeze banner when suspended.
     - Admin Applications: Tabs for `Published`, `Suspended`, `Pending Review` (legacy), and `All`. Modal supports Suspend, Reinstate, and Verification.
     - Admin Overview: "Suspended Profiles" metric card replaces "Pending Applications".
     - Audit Log Viewer: Added badges for `suspend_profile` and `reinstate_profile`.
  7. **Future Booking Calendar Requirement (Documented for Future Phase):**
     - Approved product requirement for an artist gig calendar: manual external bookings, blocked dates, private booking details, availability/overlap warnings, and future platform booking integration. (Not yet implemented; Phase 5 remains blocked).
- **Migration SQL File:** Successfully executed by platform owner in Supabase Dashboard SQL Editor (`20261112_self_publish.sql`).
- **Live Integration & Security Verification Results (Post-Migration):**
  1. **Public Discovery Query & Sorting:** PASS ✅ — Verified artists strictly rank first in default `recommended` sort; explicit sorts (`price_low_high`, `price_high_low`, `newest`) are strictly respected without verification override.
  2. **RLS Privacy Shielding:** PASS ✅ — Anonymous queries for `draft`, `suspended`, `pending_review`, and `rejected` returned exactly 0 rows.
  3. **Database-Level Publication Validation:** PASS ✅ — Direct update attempting `published` with short bio (<30 chars) rejected by DB trigger with code `23514`.
  4. **Artist Self-Publishing Flow:** PASS ✅ — Complete profile published immediately without admin approval.
  5. **Anti-Tampering Invariant 1:** PASS ✅ — Artist attempting `UPDATE is_verified = true` blocked by DB trigger.
  6. **Anti-Tampering Invariant 3:** PASS ✅ — Artist attempting `UPDATE profile_status = 'suspended'` blocked by DB trigger.
  7. **Unpublishing Flow:** PASS ✅ — Profile reverted to draft and immediately disappeared from public discovery.
  8. **Admin RPC Authorization Gate:** PASS ✅ — Anonymous, artist, and business attempts to call `admin_moderate_artist_profile` all rejected with `42501` / permission denied.
- **Verification:** TypeScript: 0 errors, ESLint: 0 errors, Production build: 16/16 routes compiled cleanly.

### 12.9 Authentication-Aware Public CTAs & Page Audit (Completed)

- **Issue:** Homepage and Artists Directory presented generic "Join as an Artist" / "Create Artist Profile" signup CTAs to already authenticated artists, business users, and administrators.
- **Solution:**
  1. **Authentication-Aware CTA Component (`app/components/ArtistCTA.tsx`):**
     - **Logged-out visitor:** Displays standard promotional CTA ("Showcase Your Talent to People Who Want to Hire You", "Join as an Artist" → `/signup`, "How It Works for Artists" → `/#how-it-works`).
     - **Logged-in artist (no profile or unpublished draft):** Displays "Complete Your Artist Profile", primary button "Continue Profile Setup" → `/dashboard/artist/edit`, secondary button "Artist Dashboard" → `/dashboard/artist`.
     - **Logged-in artist (published profile):** Displays "Your Artist Profile Is Live", primary button "Manage My Profile" → `/dashboard/artist`, secondary button "View Public Profile" → `/artists/[slug]`.
     - **Logged-in artist (suspended profile):** Displays account notice "Your Artist Profile Is Suspended", primary button "View Profile Status" → `/dashboard/artist`. Does not encourage republishing while suspended.
     - **Logged-in artist (pending review):** Displays "Your Artist Profile Is Under Review", button "View Application Status" → `/dashboard/artist`.
     - **Logged-in business user:** Displays business discovery CTA ("Find & Hire Exceptional Artists", "Discover Artists" → `/artists`, "Venue Dashboard" → `/dashboard/restaurant`).
     - **Logged-in admin:** Displays admin control center ("Admin Control Center", "Open Admin Dashboard" → `/admin`, "Review Applications" → `/admin/applications`).
  2. **RLS Data Query Optimization (`lib/data/artists.ts`):**
     - Added `getCurrentArtistStatus(userId)`: Scoped strictly to `auth.uid() = id` via RLS; fetches only `profile_status, slug`.
     - Zero extra queries executed when user is anonymous, business, or admin.
     - Homepage and Artists Directory pass server-fetched `currentUser` and `artistStatus` down as props, avoiding duplicate DB roundtrips.
  3. **Audit of Other Public Pages:**
     - **Homepage Hero (`app/components/Hero.tsx`):** Secondary CTA adapts to role: logged-out → "Join as an Artist" (`/signup`); artist → "Artist Dashboard" (`/dashboard/artist`); business → "Business Dashboard" (`/dashboard/restaurant`); admin → "Admin Dashboard" (`/admin`).
     - **Artists Directory (`app/artists/page.tsx`):** Replaced static signup CTA block with `<ArtistCTA variant="embedded" user={currentUser} artistStatus={artistStatus} />`.
     - **Dashboard Artist Edit (`app/dashboard/artist/edit/page.tsx`):** Removed redundant duplicate `<Navbar />` and `<Footer />` calls (which are already cleanly provided by `ArtistDashboardLayout`).
  4. **Verification:**
     - `npx tsc --noEmit`: 0 errors.
     - `npm run lint`: 0 errors.
     - `npm run build`: 16/16 routes compiled successfully.

### 12.10 Artist Dashboard Cleanup & Accuracy (Completed)

- **Issue:** The artist dashboard (`/dashboard/artist`) displayed fake sample enquiries, mock gig schedule data, outdated "Review Status" terminology, and lacked actionable profile completeness guidance.
- **Changes (`app/dashboard/artist/page.tsx`):**
  1. **Terminology:** Renamed "Review Status" KPI card to "Profile Status" — artists now self-publish, so "review" language was misleading.
  2. **Sample Data Removed:**
     - Removed all `mockEnquiries` data (3 fake booking enquiries) and the entire "Enquiries & Requests" tab with interactive Accept/Decline buttons.
     - Removed all `mockUpcomingGigs` data (4 fake gig schedule entries) and the "Gig Schedule" tab.
     - Removed the hardcoded "Booking Enquiries: 3" KPI card.
  3. **Coming Soon Notices:**
     - Replaced the Enquiries tab with a clean "Booking Enquiries — Coming Soon" notice explaining the future feature.
     - Replaced the Gig Schedule tab with a "Gig Schedule & Calendar — Coming Soon" notice. Both cards use a "Coming Soon" badge.
  4. **KPI Cards Updated:**
     - Retained real data: Portfolio Items (from database), Indicative Fee (from database), Profile Status (from database).
     - Replaced the fake "Booking Enquiries: 3" card with a "Profile Completion: N%" card reflecting actual completeness.
  5. **Profile Completeness — Actionable Guidance:**
     - Implemented field-level completeness tracking using a defined `COMPLETENESS_FIELDS` array, each with a label, weight, and check function.
     - Fields tracked: Stage name (15%), Category (10%), City/location (10%), Bio 30+ chars (20%), Starting price (15%), Genres (10%), Profile photo (10%), Portfolio items (10%).
     - When incomplete, missing fields are shown as individually labeled amber badges with a "Complete now →" link to the profile editor.
     - At 100%, displays a green confirmation message.
  6. **Tab Restructuring:**
     - Replaced three-tab layout (Enquiries / Portfolio / Calendar) with cleaner two-tab layout: "Overview & Actions" and "Portfolio Media".
     - Overview tab contains: Quick Actions grid (Edit Profile & Rates, Manage Portfolio, View Public Profile), Booking Enquiries coming-soon card, Gig Schedule coming-soon card.
  7. **Quick Actions Grid:**
     - "Edit Profile & Rates" → `/dashboard/artist/edit`
     - "Manage Portfolio" → `/dashboard/artist/edit`
     - "View Public Profile" → `/artists/[slug]` (shown only when profile is published; otherwise shows status-aware placeholder with appropriate guidance).
  8. **View Public Profile Button:** Header action button now conditionally shown only when profile status is `published`, preventing confusing links to unpublished/suspended profiles.
  9. **Preserved:** All existing real database connections (profile data, portfolio data, loading states), mobile responsiveness, Navbar/Footer from layout, onboarding callout, suspended/pending banners, profile header card with status badges, verified artist badge.
- **Verification:**
  - `npx tsc --noEmit`: 0 errors.
  - `npm run lint`: 0 errors (only pre-existing `<img>` warnings).
  - `npm run build`: 16/16 routes compiled successfully.

### 12.11 Phase 4.6 Stage 1: Calendar Database Migration & PostgREST Verification (PASSED)

- **Status (2026-11-12):** Stage 1 database foundation deployed and fully verified against live Supabase project (`jmwkvrghquqqsfwierpj.supabase.co`).
- **Live Database & PostgREST Verification Results:**
  1. `public.artist_calendar_events`: Deployed and discoverable via PostgREST.
  2. Anonymous Table Access: HTTP 401 (`42501: permission denied for table artist_calendar_events`).
  3. Anonymous RPC Execution: HTTP 401 (`42501: permission denied for function save_artist_calendar_event`).
  4. Authenticated Artist SELECT: HTTP 200 OK under owner-only RLS (`auth.uid() = artist_id`).
  5. Direct Client Writes (INSERT, UPDATE, DELETE): HTTP 401 (`42501: permission denied for table artist_calendar_events`) — completely revoked.
  6. Non-Artist RPC Authorization: Business account rejected with HTTP 403 (`42501: Only registered artists can manage calendar events`).
  7. Atomic Conflict Detection: Overlapping confirmed events detected and blocked by `save_artist_calendar_event` with structured conflict details.
  8. Atomic Event Deletion: `delete_artist_calendar_event` validated and verified.
  9. Public Availability API: Confirmed non-existent (HTTP 404 / PGRST202).
  10. Existing Platform Data: Profiles, artist profiles, portfolio items, and authentication verified 100% operational.
- **Stage 1 Verification Status:** COMPLETE & VERIFIED.

### 12.12 Phase 4.6 Stage 2: Calendar Server Actions & Data Layer (PASSED)

- **Status (2026-11-12):** Stage 2 implemented and verified with zero TypeScript, ESLint, or Next.js build errors.
- **Files Created / Modified:**
  - `lib/calendar/types.ts`: Strongly typed domain models (`ArtistCalendarEvent`, `ConflictingEvent`, `CalendarActionResult<T>`).
  - `lib/calendar/utils.ts`: Asia/Kolkata (`IST`, UTC+05:30) date & time utilities (`istToUtcIso`, `formatIstDate`, `formatIstTime`, `getMonthDateRange`, `getWeekDateRange`).
  - `lib/calendar/schemas.ts`: Zod validation schemas (`createManualGigSchema`, `createUnavailableBlockSchema`, `updateCalendarEventSchema`, `calendarDateRangeSchema`, `checkCalendarConflictSchema`).
  - `app/actions/calendar.ts`: Server Actions strictly verified via `auth.getUser()` + `public.profiles.role = 'artist'`:
    - `getArtistCalendarEventsAction`: Retrieves owner's events for date range using standard half-open interval overlap (`start_time < rangeEnd AND end_time > rangeStart`). Correctly handles multi-day and overnight bookings.
    - `createManualGigAction`: Creates external gig bookings exclusively via `save_artist_calendar_event` RPC.
    - `createUnavailableBlockAction`: Creates blocked time periods via `save_artist_calendar_event` RPC.
    - `updateCalendarEventAction`: Updates existing manual events with conflict detection via RPC.
    - `deleteCalendarEventAction`: Safely deletes manual events via `delete_artist_calendar_event` RPC while protecting platform-generated bookings.
    - `checkCalendarConflictAction`: Standalone read-only conflict check returning structured overlapping events.
- **Verification Results:**
  - `npx tsc --noEmit`: 0 errors.
  - `npm run lint`: 0 errors (only pre-existing `<img>` warnings).
  - `npm run build`: 16/16 routes compiled successfully.
  - Integration Test Suite: 10/10 checks passed against live Supabase backend. All test events cleaned up (final row count = 0).

### 12.13 Phase 4.6 Stage 3: Artist Calendar Frontend UI (COMPLETED)

- **Status (2026-11-12):** Stage 3 fully implemented and build-verified.
- **Build result:** 17/17 pages compiled. `npx tsc --noEmit` → 0 errors. `npm run lint` → 0 errors (9 pre-existing `<img>` warnings unchanged). `npm run build` → exit 0.
- **Git commit:** See `feat(calendar): implement Phase 4.6 Stage 3 calendar frontend UI`

#### Files Created

| File | Purpose |
|------|---------|
| `app/dashboard/artist/calendar/page.tsx` | Main calendar page — Month/Week view orchestrator, navigation, event CRUD dispatch |
| `app/components/calendar/EventFormModal.tsx` | Add/Edit form for gigs & unavailable blocks, Zod-validated, IST timezone, conflict flow |
| `app/components/calendar/MonthView.tsx` | Responsive month grid (desktop pills + mobile dots + agenda) |
| `app/components/calendar/WeekView.tsx` | 7-day time-based view (desktop columns + mobile day selector/agenda) |
| `app/components/calendar/EventBadge.tsx` | Color-coded event pill (updated onClick signature) |
| `app/components/calendar/EventDetailsModal.tsx` | Full private details modal (from Stage 3 partial — already existed) |
| `app/components/calendar/ConflictModal.tsx` | Conflict confirmation dialog with "Save Anyway" flow |
| `app/components/calendar/DeleteConfirmModal.tsx` | Delete confirmation dialog |

#### Files Updated

| File | Change |
|------|--------|
| `app/dashboard/artist/page.tsx` | Replaced "Coming Soon" calendar card with live link to `/dashboard/artist/calendar` |
| `lib/calendar/utils.ts` | Extended with `getTodayIstDateStr`, `utcIsoToIstDateStr`, `utcIsoToIstTimeStr`, `formatIstTimeRange`, `eventOccursOnIstDate`, `formatCurrencyInr`, `getDaysInMonthGrid`, `getDaysInWeekGrid`, `getMonthDateRange`, `getWeekDateRange` |

#### Architecture

- `/dashboard/artist/calendar` is a **client component** (`"use client"`). Auth guard inherited from `app/dashboard/artist/layout.tsx` which calls `requireArtist()` server-side.
- Event data loading uses a local `async function fetchEvents()` defined inside `useEffect`, matching the project's established pattern.
- Stale-fetch guard: `fetchIdRef` counter discards out-of-order responses.
- Manual refresh via `refreshTick` state increment — avoids `useCallback` complexity.
- **Never** accepts `artist_id` from client. All mutations go through `save_artist_calendar_event` / `delete_artist_calendar_event` RPCs via Stage 2 Server Actions.
- Platform bookings (`source = "platform_booking"`) are displayed read-only; Edit/Delete buttons hidden.
- All times displayed and entered in Asia/Kolkata (IST, UTC+05:30). Stored as UTC ISO in Supabase.
- For all-day events, end is stored as exclusive boundary (start of next day 00:00 IST → UTC).

#### Month View
- Monday-first grid, 35–42 cells via `getDaysInMonthGrid()`.
- Desktop: full grid with up to 3 event pills per cell, "+N more" overflow.
- Mobile (`< sm`): compact number grid with coloured dots + selected-day agenda panel below.
- Today highlighted with purple filled circle.
- Quick-add "+" button appears on hover per day cell.

#### Week View
- Compressed time grid: 07:00–23:00 IST (60px/hour).
- All-day events shown in dedicated row above timed grid.
- Timed events positioned by CSS `top` / `height` using IST time-to-pixel conversion.
- Current-time indicator line for today's column.
- Mobile: horizontal scrollable day chip row + single-day agenda.

#### Conflict Flow
- On submit, Server Action calls `save_artist_calendar_event` with `allow_overlap: false`.
- If RPC returns `conflict: true`, `EventFormModal` captures `conflictPending` and renders `ConflictModal` as a sibling overlay.
- "Cancel & Adjust": clears conflict, returns to form.
- "Save Anyway": re-calls Server Action with `allow_overlap: true`.

#### Security
- Authorization: every Server Action calls `verifyArtistSession()` → `auth.getUser()` + `profiles.role` DB query. No `user_metadata` trust.
- No direct table writes from client.
- Private financials and client contact rendered only in `EventDetailsModal` (private artist view, never public).

### 12.14 Phase 4.6 Stage 4: Final Calendar QA & Stabilization (COMPLETED)

- **Owner Verification (2026-11-12):** Project owner executed complete manual browser testing with 10/10 tests PASSED:
  1. Calendar opens and displays current month in Asia/Kolkata (`IST`).
  2. Switching Month and Week views works cleanly.
  3. Previous / Next / Today navigation functions accurately across month boundaries.
  4. Creating external manual gig bookings works.
  5. Blocking unavailable dates and times works.
  6. Overlapping bookings properly trigger conflict detection modal.
  7. "Save Anyway" creates overlap only after explicit artist confirmation.
  8. Editing existing calendar events updates records correctly.
  9. Deleting events operates safely after confirmation dialog.
  10. Mobile calendar layout (375px) with date-dot indicators and agenda panel is usable.

- **Stabilization & Fixes Applied:**
  - **DOM / Hydration Bug Fix (`MonthView.tsx`):** Eliminated nested `<button>` element on line 227 where mobile agenda wrapped `<EventBadge>` (itself a button) in an outer `<button>`. Replaced with accessible `<div className="cursor-pointer">` container.
  - **Keyboard Accessibility:** Added `Escape` key listeners to all 4 calendar modals (`EventDetailsModal`, `EventFormModal`, `ConflictModal`, `DeleteConfirmModal`).
  - **Duplicate Submission Guard:** Added `if (isSaving) return;` / `if (isDeleting) return;` fast guards on `handleSubmit`, `handleSaveAnyway`, and `handleDelete` preventing double-click submission races.
  - **Edge-Case QA Suite (24/24 PASS):**
    - IST midnight boundaries (00:00 IST maps to 18:30 UTC previous day, round-trips cleanly).
    - Overnight gigs crossing midnight (renders on both affected days).
    - Multi-day blocks and exclusive end boundaries.
    - Back-to-back non-conflicting gigs (touching boundaries do not trigger false conflicts).
    - Month/year transitions (rollover from Dec 2026 to Jan 2027).
    - Month grid cell calculation (guaranteed 35 or 42 cells, starting on Monday).
    - Zod schema validation (end < start, deposit > fee, bad email, title > 120 chars all rejected).

- **Build Verification:**
  - `npx tsc --noEmit`: 0 errors.
  - `npm run lint`: 0 errors (9 pre-existing `<img>` warnings unchanged).
  - `npm run build`: Exit code 0, 17/17 pages generated successfully.

### 12.15 Phase 4.6 Calendar Bug Fix: Prevent Past-Date Bookings & Historical Event Rules (COMPLETED)

- **Issue Addressed (2026-11-12):**
  1. Artists could schedule new bookings or unavailable blocks for dates and times that had already passed.
  2. Clear rules were needed for historical events: once an event has started (`start_time <= now`), scheduling fields (`start_time`, `end_time`, `is_all_day`) must be immutable, while metadata (notes, venue, client details, fee, deposit, and status) can still be edited.

- **Solution & Enforcement Architecture:**
  - **Client-Side Real-Time Validation & UI State (`EventFormModal.tsx`):**
    - Input `min` attribute set on `start_date` (`getTomorrowIstDateStr()` for all-day events, `getTodayIstDateStr()` for timed events).
    - Intelligent initial timings via `getDefaultFutureIstTimings()`: defaults to future hours today (or tomorrow morning if late in the evening).
    - Live validation warns user immediately if a selected start time is in the past: *"Bookings must start in the future. Please select a later date or time."*
    - Toggling `is_all_day` automatically bumps `start_date` to tomorrow if today or past was selected (since today's 00:00 IST midnight has passed).
    - **Historical Event Editing Lock:** When editing an event that has already started (`initialData.start_time <= Date.now()`), the modal:
      - Displays an informative warning banner: *"🔒 Historical Event — Scheduling Locked: This event has already started or concluded. Date, time, and all-day settings cannot be modified. You may update notes, venue, client details, fee, deposit, and status."*
      - Disables `start_date`, `end_date`, `start_time`, `end_time`, and `is_all_day` toggle (`disabled={isStartedEvent}` with `opacity-60 bg-gray-100 cursor-not-allowed`).
      - In `buildPayload`, strictly preserves `initialData.start_time`, `initialData.end_time`, and `initialData.is_all_day`.
      - In `handleSubmit`, bypasses the past-date error so the artist can cleanly save metadata updates.
    - Submit button disabled when past time is selected for new/rescheduled events (`disabled={isSaving || isPastBooking}`).
    - Revalidated at exact moment of submit to account for time elapsed while modal was open.

  - **Server-Side Validation (`app/actions/calendar.ts`):**
    - `createManualGigSchema` and `createUnavailableBlockSchema` enforce `start_time > Date.now()`.
    - `createManualGigAction` and `createUnavailableBlockAction` independently reject `start_time <= Date.now()`.
    - `updateCalendarEventAction`:
      - Queries existing event: `id, start_time, end_time, is_all_day, source`.
      - If `existingEvent.start_time <= Date.now()` (event has started):
        - Strictly rejects any change to `start_time`, `end_time`, or `is_all_day` with: *"Scheduling details (start time, end time, and all-day setting) cannot be modified for events that have already started or concluded. You may still update notes, venue, client details, fee, and status."*
        - Allows updates to `title`, `status`, `city`, `venue_name`, `venue_address`, `client_name`, `client_phone`, `client_email`, `agreed_fee`, `deposit_paid`, `private_notes`.
      - If `existingEvent.start_time > Date.now()` (future event):
        - Allows rescheduling only if the new `start_time > Date.now()`.
        - Rejects rescheduling `start_time` into the past with: *"Rescheduled events must start in the future. Please select a later date or time."*

  - **Database RPC Safety Review (`supabase/migrations/20261112_prevent_past_calendar_events.sql`):**
    - **Safe search_path:** Uses `SECURITY DEFINER` with `SET search_path = ''`. All system functions (`pg_catalog.clock_timestamp()`, `pg_catalog.now()`, `pg_catalog.pg_advisory_xact_lock()`, `pg_catalog.hashtext()`) and types are schema-qualified. Standard ANSI SQL functions (`trim()`, `char_length()`, `jsonb_build_object()`, `jsonb_agg()`) follow the exact verified pattern from the deployed base migration.
    - **Auth & Role Guard:** Enforces `auth.uid() IS NOT NULL` and verifies `role = 'artist'` in `public.profiles`.
    - **Ownership & Platform Protection:** Enforces `WHERE id = p_event_id AND artist_id = v_user_id` and rejects mutations on `source = 'platform_booking'`.
    - **Started Event Immutability in SQL:**
      `IF v_existing_event.start_time <= pg_catalog.clock_timestamp() THEN IF p_start_time <> v_existing_event.start_time OR p_end_time <> v_existing_event.end_time OR p_is_all_day <> v_existing_event.is_all_day THEN RETURN error...`
    - **Creation Past-Date Protection in SQL:**
      `IF p_start_time <= pg_catalog.clock_timestamp() THEN RETURN error...`
    - **Concurrency & Overlap Safety:** Preserves `pg_advisory_xact_lock` per artist, atomic `[start, end)` half-open interval overlap detection, and explicit `p_allow_overlap` confirmation requirement.
    - **Permissions:** Explicit `REVOKE ALL FROM PUBLIC, anon; GRANT EXECUTE TO authenticated; NOTIFY pgrst, 'reload schema';`. No unrelated objects or triggers dropped.
    - Status: Successfully executed manually by project owner in Supabase SQL Editor on 2026-11-12.

  - **Live Post-Migration Database Verification (2026-11-12):**
    - Executed live API test suite against Supabase PostgREST & RPC endpoints (`verify_live_past_bookings.mjs`):
    - **21/21 Live Checks PASSED (100% success rate, 0 lingering test records):**
      - `[CHECK-1.1]` Artist Authentication: Verified (`userId: 688c7416-7d71-44cf-ba09-b519fdf26f15`).
      - `[CHECK-1.2]` Business Authentication: Verified (`userId: b4db2908-5454-43e6-81a4-c80ef02d07f5`).
      - `[CHECK-1.3]` Anonymous Access: Blocked with HTTP 401 (`permission denied for function save_artist_calendar_event`).
      - `[CHECK-1.4]` Business Role Access: Blocked with Postgres error 42501 (`Only registered artists can manage calendar events`).
      - `[CHECK-1.5]` Direct Table Mutation: Revoked, HTTP 403 (`permission denied for table artist_calendar_events`).
      - `[CHECK-2.1]` Yesterday's Booking: Rejected by live RPC (`Bookings must start in the future. Please select a later date or time.`).
      - `[CHECK-2.2]` Earlier Today's Booking: Rejected by live RPC (`Bookings must start in the future. Please select a later date or time.`).
      - `[CHECK-2.3]` All-Day Today Booking: Rejected by live RPC (Midnight IST in past).
      - `[CHECK-2.4]` All-Day Tomorrow Booking: Created successfully (`event_id: 08ab6277-423c-4dfd-99dc-7ab10b3a42ad`).
      - `[CHECK-2.5]` Future Timed Booking: Created successfully (`event_id: 70908806-7b2f-4450-8fb5-7e2d4e51e33b`).
      - `[CHECK-2.6]` Rescheduling Future Event to Past: Rejected by live RPC (`Rescheduled events must start in the future. Please select a later date or time.`).
      - `[CHECK-2.7a]` Atomic Conflict Detection: Detected overlap with existing confirmed gig when `p_allow_overlap = false`.
      - `[CHECK-2.7b]` Explicit Overlap Confirmation: Overlap allowed when `p_allow_overlap = true` (`event_id: 2998954e-cf43-43df-a259-71295e980e60`).
      - `[CHECK-3.0]` Preparation for Started Event: Created event starting in 3 seconds (`event_id: 643abee4-fddb-463c-aa03-a9500337430b`), waited 5s for `clock_timestamp() > start_time`.
      - `[CHECK-3.1]` Modifying `start_time` on Started Event: Rejected by live RPC (`Scheduling details (start time, end time, and all-day setting) cannot be modified for events that have already started or concluded.`).
      - `[CHECK-3.2]` Modifying `end_time` on Started Event: Rejected by live RPC (`Scheduling details... cannot be modified`).
      - `[CHECK-3.3]` Modifying `is_all_day` on Started Event: Rejected by live RPC (`Scheduling details... cannot be modified`).
      - `[CHECK-3.4]` Updating Metadata on Started Event: Succeeded (title, status, venue, fee, notes updated cleanly).
      - `[CHECK-3.5]` Metadata Persistence: Verified in Supabase via SELECT.
      - `[CHECK-4.1]` Test Cleanup: All 4 test events deleted via `delete_artist_calendar_event` RPC (4/4 cleaned).
      - `[CHECK-4.2]` Residual Audit: 0 lingering test events remain in `artist_calendar_events`.

  - **Automated QA Verification:**
    - `scratch/test_past_bookings.ts`: **19/19 PASSED**.
    - `scratch/test_calendar_qa.ts`: **24/24 PASSED**.
    - `scratch/verify_live_past_bookings.mjs`: **21/21 PASSED**.
    - `npx tsc --noEmit`: **0 errors**.
    - `npm run lint`: **0 errors** (9 acceptable `<img>` warnings).
    - `npm run build`: **17/17 routes generated successfully in 724ms**.

### 12.17 Artist Social Media Links (Instagram & YouTube) on Cards & Showcase (COMPLETED)

- **Feature Summary (2026-11-12):**
  - Added clickable, accessible Instagram and YouTube icons to the bottom-right of the white information section on all public artist discovery cards (`ArtistCard.tsx`).
  - Added matching icons to individual public artist profile pages (`app/artists/[slug]/page.tsx`) alongside the profile header and share button.
  - Provided comprehensive URL validation and normalization for artist profile management (`app/dashboard/artist/edit/page.tsx` and `app/actions/artist.ts`).

- **Database Inspection & Reuse:**
  - `instagram_url` and `youtube_url` **already existed** as native columns in `public.artist_profiles` from migration `20261101_artist_profiles_and_portfolio.sql`.
  - **Zero SQL schema migrations required.** No database changes needed.
  - Added `instagram_url` and `youtube_url` to `PublicArtistSummary` and `PUBLIC_ARTIST_FIELDS` in `lib/data/artists.ts`.

- **Component & Architectural Implementation:**
  - **`lib/utils/socialUrls.ts`:**
    - Strict HTTPS enforcement (`https://` required).
    - Domain whitelisting:
      - Instagram: `instagram.com`, `www.instagram.com`, `instagr.am`, `www.instagr.am` with non-empty handle.
      - YouTube: `youtube.com`, `www.youtube.com`, `m.youtube.com`, `music.youtube.com`, `youtu.be`, `www.youtu.be` with valid channel/video path.
    - Rejects dangerous schemes (`javascript:`, `data:`, `vbscript:`, etc.) and invalid domains.
    - Normalizes URLs before database persistence and before rendering.
  - **`app/components/ArtistSocialLinks.tsx`:**
    - Reusable client component supporting `size="sm"` (cards) and `size="md"` (profile showcase).
    - Automatically hides if neither link is provided or if invalid URLs are detected.
    - If only Instagram exists, shows only Instagram. If only YouTube exists, shows only YouTube.
    - Opens links in a new browser tab with `target="_blank"` and `rel="noopener noreferrer"`.
    - Includes accessible `aria-label`, informative `title` tooltips, visible focus rings, and subtle brand hover effects (pink for Instagram, red for YouTube).
    - Calls `e.stopPropagation()` on clicks to prevent card navigation.
  - **`ArtistCard.tsx` Navigation Pattern:**
    - Refactored from an outer `<Link>` to an outer `<div>` with an absolute stretched link (`<Link className="absolute inset-0 z-0">`) and elevated social buttons (`relative z-10 pointer-events-auto`).
    - **Eliminates HTML invalid nested `<a>` tags**, preventing React hydration errors while preserving full card clickability, keyboard tab navigation, and image/title hover transitions.
  - **Artist Profile Editor (`app/dashboard/artist/edit/page.tsx` & `app/actions/artist.ts`):**
    - Enforces client-side and server-side URL validation on both draft save and publishing.
    - Added user guidance sub-labels explaining that links will appear on their artist card and public profile.

- **Verification Results:**
  - `scratch/test_artist_social_links.ts`: **26/26 PASSED**.
  - `npx tsc --noEmit`: **0 errors**.
  - `npm run lint`: **0 errors** (9 pre-existing `<img>` warnings unchanged).
  - `npm run build`: **17/17 routes generated successfully**.

### 12.18 Pre-Launch Security Audit & Fixes (COMPLETED)

- **Audit & Hardening (2026-11-12):**
  - Completed comprehensive pre-launch security audit across Next.js 16 App Router, React 19, Supabase Auth, PostgreSQL RLS, storage, and dependencies.
  - Full report documented in `PRE_LAUNCH_SECURITY_AUDIT.md`.
  - **Task 1 — Sensitive Admin Debug Logs Removed (`app/actions/admin.ts`):**
    - Removed 4 `[ADMIN DEBUG]` `console.log` statements logging admin user IDs and emails to server logs.
    - Removed redundant `auth.getUser()` calls in `getAdminMetrics` and `getArtistApplications`.
    - Zero `console.log` / `console.debug` remaining in application code.
  - **Task 2 — HTTP Security Headers Added (`next.config.ts`):**
    - `X-Frame-Options: DENY` (anti-clickjacking).
    - `X-Content-Type-Options: nosniff` (anti-MIME-sniffing).
    - `Referrer-Policy: strict-origin-when-cross-origin`.
    - `Permissions-Policy: camera=(), microphone=(), geolocation=(), browsing-topics=()`.
    - Verified directly on live HTTP responses (Status 200).
  - **Task 3 — Signup Role Hardening (`app/auth/actions.ts`):**
    - Added explicit runtime whitelist in `signUpAction`: only `'artist'` and `'business'` permitted.
    - Any unexpected or unauthorized role (such as `'admin'`) is rejected immediately with an explicit validation error.
    - Verified database `handle_new_user()` trigger restricts metadata role assignment to `'business'` or defaults to `'artist'`.
  - **Task 4 — Public Profile Field Privacy & RLS Verification:**
    - Live tests confirmed anonymous users receive 0 rows from `public.profiles` (legal names completely shielded).
    - Unpublished, draft, suspended, and rejected artist records return 0 rows to anonymous users.
    - Published artist records return `rejection_reason: null`.
  - **Task 5 — Session Cookie Security Audit:**
    - Audited `@supabase/ssr` default cookie configuration (`sameSite: "lax"`, `path: "/"`, `maxAge: 400 days`).
    - Documented reason for `httpOnly: false` default in `@supabase/ssr` (browser client synchronization).
  - **Task 6 — Secret & Dependency Audit:**
    - `npm audit --omit=dev` confirms **0 production vulnerabilities**.
    - No secrets or `.env*` files in git history.
    - Only public URL and anon key used via `NEXT_PUBLIC_` variables.
  - **Task 7 — Regression Testing:**
    - `npx tsc --noEmit`: 0 errors.
    - `npm run lint`: 0 errors (9 pre-existing `<img>` warnings unchanged).
    - `npm run build`: 17/17 routes compiled cleanly in 815ms.
    - Live runtime regression suite (`scratch/verify_runtime_regression.mjs`): **16/16 PASSED**.

### 12.19 Vercel Preview Deployment Preparation (READY)

- **Status (2026-11-12):** Deployment preparation completed and documented in `VERCEL_DEPLOYMENT_PLAN.md`.
- **Hosting Compliance Analysis:**
  - Vercel Hobby plan is strictly for personal, non-commercial use. Can be used for internal closed development previews only.
  - Commercial public marketplace launch requires Vercel Pro ($20/month per seat) or low-cost self-hosted Docker/Coolify alternative on a VPS (~₹340/month).
- **Security & Privacy Posture:**
  - Verified anonymous callers cannot access legal names (0 rows from `public.profiles`) or unpublished artists.
  - Published artists return `rejection_reason: null`. Proposed optional `public.public_artists` security invoker view for strict long-term column encapsulation.
  - Documented `@supabase/ssr` cookie architecture (`httpOnly: false` by design for client SDK synchronization; security anchored in PostgreSQL RLS, triggers, and RPC search_path locks).
  - Confirmed 0 server secrets or database passwords are required by Vercel builds (`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` only).
- **Deployment Safety Checklist:**
  - 17/17 routes compiled cleanly with 0 TypeScript/ESLint errors.
  - Detailed pre-deployment and post-preview verification checklist created.
  - Rollback procedure documented.

### 12.20 Phase 4.7: Pre-Launch Legal Compliance, Informational Pages & Footer Hardening (COMPLETED)

- **Completed (2026-11-17):**
  - **New Legal & Information Pages Created (5 dynamic routes):**
    - `/terms` (`app/terms/page.tsx`): Comprehensive Terms & Conditions tailored for Indian talent discovery. Formulates scope, 18+ eligibility, artist/business obligations, IP retention with limited display license, IT Act 2021 takedowns, moderation rights, and clear disclosures that online booking checkouts, escrows, and payments are not currently active.
    - `/privacy` (`app/privacy/page.tsx`): Detailed data architecture policy aligned with the Digital Personal Data Protection Act, 2023 (DPDP Act) and IT Act 2000. Delineates public showcase data from confidential data (including legal real names and private artist calendar event metadata: client contacts, fees, notes). Audits `@supabase/ssr` cookies and notes absence of third-party ad trackers.
    - `/contact` (`app/contact/page.tsx`): Professional communication desk with structured channels (General, Artist/Venue Support, Grievance Officer, Copyright Takedown). Features zero fabricated company details and includes explicit placeholders for owner details.
    - `/community-guidelines` (`app/community-guidelines/page.tsx`): Code of conduct emphasizing profile authenticity, respect, intellectual property, zero tolerance for impersonation, and explains actual admin moderation enforcement.
    - `/disclaimer` (`app/disclaimer/page.tsx`): Comprehensive disclosures explaining platform discovery scope, clarifying that artist verification does not warrant performance quality or reliability, noting indicative pricing, disclaiming third-party external links, and preserving non-waivable statutory rights.
  - **Footer Overhaul (`app/components/Footer.tsx`):**
    - Replaced outdated "Phase 1 Visual Prototype" badge with "Testing & Evaluation Preview" (amber status).
    - Removed broken/mock links and wired functional links to `/terms`, `/privacy`, `/contact`, `/community-guidelines`, `/disclaimer`, `/artists`, `/categories`, `/opportunities`, and `/dashboard/artist/calendar`.
  - **Homepage & Directory Claims Alignment:**
    - `app/components/DashboardShowcase.tsx`: Replaced mock statistics (fake enquiries and fake gig counts) with actual implemented features: Artist Workspace (Profile, Portfolio, Private Calendar, Socials) and Venue Workspace (Discovery Directory, Filters, YouTube previews, Roadmap Transparency).
    - `app/components/HowItWorks.tsx`: Calibrated Step 3 for clients ("Connect & Plan") and artists ("Manage Schedule & Grow") to reflect current capabilities without claiming automated booking.
    - `app/components/ForBusinesses.tsx`: Replaced inactive buttons with active links to `/artists` and `/signup`.
    - `app/artists/page.tsx`: Calibrated sub-header and metadata to emphasize discovery rather than claiming instant booking.
    - `app/components/ArtistCTA.tsx`: Clarified administrative review versus verification across all user roles.
  - **Verification & Build:**
    - `npx tsc --noEmit`: 0 errors.
    - `npm run lint`: 0 errors (9 pre-existing `<img>` warnings unchanged).
    - `npm run build`: 22/22 routes generated cleanly with Turbopack and Partial Prerendering.
  - **Checklist Document Created:** `LEGAL_COMPLIANCE_CHECKLIST.md`.

### 12.21 Final Netlify Live Website Testing & Launch Readiness Audit (COMPLETED)

- **Audit Date:** 2026-11-17
- **Target Environments:**
  - Netlify Live: `https://artist-net-v1.netlify.app` (Running commit `f271d08`)
  - Local Preview: `http://localhost:3000` (Running commit `db3cafe` with Next.js 16.4.3 Turbopack)
- **Comprehensive Audit Results (56 Total Checks Reconciled):**
  - **Passed:** 49 checks (87.5% — 14 Netlify Live, 23 Supabase DB/API, 12 Local Runtime).
  - **Actionable / Security Findings:** 7 checks (Netlify visitor password absent, 5 unpushed legal routes on live Netlify, 1 moderate Next.js advisory for unused `unstable_cache`).
- **Live Netlify Security Posture:**
  - `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` verified live on Netlify edge nodes.
  - HTTP automatically redirects to HTTPS with HTTP 301.
  - Zero private service keys or database credentials in client bundles.
- **Supabase Privacy & RLS Invariants:**
  - Verified anonymous callers cannot query `public.profiles` (0 rows).
  - Unpublished, draft, and rejected artists remain completely hidden from anonymous discovery.
  - Private calendar events and atomic RPC mutations are strictly owner-only; direct table mutations are revoked.
  - Cross-role boundaries verified: Business accounts cannot manage artist calendars or view admin audit logs.
- **Launch Readiness Verdict:** **NO-GO FOR PUBLIC LAUNCH (READY FOR INTERNAL TESTING)**.
  - Netlify visitor password protection must be enabled in Netlify dashboard.
  - Registered business details and Grievance Officer placeholders must be substituted.
  - Final legal review on `/terms` and `/privacy` required prior to commercial launch.
- **Reports Generated:** `NETLIFY_LIVE_TEST_REPORT.md` and `LEGAL_COMPLIANCE_CHECKLIST.md`.

### 12.22 Phase Boundaries & Handover

- **Phase 4.6 (Artist Calendar & Availability):** ✅ FULLY COMPLETED & LIVE-VERIFIED.
- **Phase 4.7 (Legal Pages, Compliance & Footer):** ✅ FULLY COMPLETED.
- **Pre-Launch Security & Live Testing:** ✅ FULLY COMPLETED.
- **Next.js Security Upgrade (16.4.6):** ✅ COMPLETED & TESTED (resolved GHSA-mfr8-8qww-v76h; 0 production vulnerabilities).
- **Phase 5.1 Stage 1 (Booking Enquiry Schema & RPCs):** ✅ FULLY COMPLETED & LIVE-VERIFIED in Supabase.
- **Phase 5.1 Stage 2 (Server Actions & Zod Validation):** ✅ FULLY COMPLETED & LIVE-VERIFIED (36/36 tests passed).
- **Phase 5.1 Stage 3 (Business Enquiry Submission UI):** ✅ FULLY COMPLETED & LIVE-VERIFIED (15/15 tests passed).
- **Phase 5.1 Stage 4 (Artist Dashboard Booking Enquiry UI):** ✅ FULLY COMPLETED & LIVE-VERIFIED (20/20 tests passed).
- **Phase 5.1 Stage 5 (Business Enquiry Tracking & Clarification UI):** ✅ FULLY COMPLETED & LIVE-VERIFIED (21/21 tests passed).
- **Phase 5.1 Stage 6 (Complete End-to-End Testing & QA):** ✅ FULLY COMPLETED (48/48 automated QA tests passed). PHASE 5.1 FEATURE COMPLETE.
- **Git / Netlify Guard:** Pushes to GitHub trigger automatic Netlify builds. Do not push without owner authorization.

---

## 13. Phase 5.1 Stage 1 — Secure Booking Enquiry Database Architecture & Live Verification (2026-11-17)

### 13.1 Database Migration Installed
- **Migration:** `supabase/migrations/20261117_booking_enquiries.sql`
- **Execution:** Successfully executed manually in the Supabase Dashboard SQL Editor by the platform owner ("Success. No rows returned").
- **Live Catalog Objects:**
  - `public.booking_enquiries`: Core enquiry records.
  - `public.booking_enquiry_events`: Immutable audit trail for every status transition.
  - 5 performance and quota indexes (`idx_booking_enquiries_business`, `idx_booking_enquiries_artist`, `idx_booking_enquiries_status`, `idx_booking_enquiries_open_pair`, `idx_booking_enquiry_events_enquiry`).
  - Trigger `trg_booking_enquiries_updated_at` firing `public.set_booking_enquiry_updated_at()`.
  - 4 atomic `SECURITY DEFINER` RPCs with `SET search_path = ''`.

### 13.2 Client Privilege Revocation & RLS Security
- **Direct Client Writes Revoked:** `REVOKE INSERT, UPDATE, DELETE ON public.booking_enquiries, public.booking_enquiry_events FROM authenticated, anon, PUBLIC;` (enforced via PostgreSQL privilege system, error code `42501 permission denied`).
- **Client Read Policies (RLS):**
  - Authenticated businesses can only select enquiries where `business_id = (SELECT auth.uid())`.
  - Authenticated artists can only select enquiries where `artist_id = (SELECT auth.uid())`.
  - Authenticated admins can select all enquiries via `public.is_admin()`.
  - Audit events are viewable only if the caller has select access to the parent enquiry.
  - Anonymous callers receive 0 rows on all queries.

### 13.3 Workflow & Status Lifecycle
- **Status Categories:**
  - **Open Statuses:** `submitted`, `seen`, `info_requested`, `clarified` (consume open enquiry quotas).
  - **Terminal Statuses:** `interested`, `declined`, `withdrawn` (do not consume open enquiry quotas; immutable/concluded).
- **Semantics of `interested`:** Represents mutual non-binding interest expression. Does **NOT** create a confirmed booking, generate an invoice, transfer funds, or place an event on the artist's calendar.
- **Calendar Isolation Invariant:** Zero integration with `public.artist_calendar_events`. Enquiry operations never mutate or lock calendar dates.

### 13.4 Atomic Stored Procedures (RPCs)
All RPCs enforce authentication via `(SELECT auth.uid())`, check profile roles in `public.profiles`, use transaction-scoped advisory locks (`pg_advisory_xact_lock`), and maintain immutable event records in `public.booking_enquiry_events`:
1. `public.submit_booking_enquiry(p_artist_id, p_event_date, p_event_type, p_event_location, p_requirements, p_indicative_budget, p_business_message)`:
   - Validates caller role is `business`.
   - Validates target artist exists and is `published` (rejects suspended/draft/rejected artists).
   - Rejects self-enquiries.
   - Enforces future date in Indian Standard Time (`p_event_date > (timezone('Asia/Kolkata', now()))::date`).
   - Rejects duplicate open enquiries for the same business, artist, and event date.
   - Enforces active pair quota: maximum 3 open enquiries per business–artist pair.
   - Enforces global business quota: maximum 10 open enquiries across all artists.
   - Enforces velocity rate limit: maximum 5 enquiries per hour per business.
2. `public.respond_to_booking_enquiry(p_enquiry_id, p_action, p_response_text)`:
   - Validates caller is the target `artist`.
   - Actions supported:
     - `'mark_seen'`: Idempotent transition from `submitted` to `seen`.
     - `'request_info'`: Transition to `info_requested` (requires `p_response_text >= 5` chars).
     - `'express_interest'`: Transition to `interested` (valid from `submitted`, `seen`, `clarified`; blocked if `info_requested`).
     - `'decline'`: Terminal transition to `declined` (optional reason).
3. `public.clarify_booking_enquiry(p_enquiry_id, p_clarification_text)`:
   - Validates caller is the owning `business`.
   - Allowed only when status is `info_requested`.
   - Transitions status to `clarified` and records audit event. Enforces single-cycle clarification (subsequent calls rejected until artist responds again).
4. `public.withdraw_booking_enquiry(p_enquiry_id, p_reason)`:
   - Validates caller is the owning `business`.
   - Allowed only on open enquiries (`submitted`, `seen`, `info_requested`, `clarified`).
   - Blocked on terminal enquiries (`interested`, `declined`, `withdrawn`).

### 13.5 Live Verification Results
- **Report Document:** `PHASE_5_1_STAGE_1_VERIFICATION.md`
- **Result:** **34 / 34 checks PASSED (100%)** against live Supabase PostgreSQL database.
- **Test Accounts Used:** Dedicated `.example` test accounts (Business, Secondary Business, Published Artist, Suspended Artist).
- **Data Hygiene:** All test records were moved to terminal states; exactly 0 active/open enquiries remain in the database.
- **Stage 2 Readiness:** Database layer is 100% verified and ready for Next.js Server Actions and Zod validation.

---

## 14. Next.js Security Upgrade & Phase 5.1 Stage 2 — Server Actions & Zod Validation (2026-11-23)

### 14.1 Next.js Security Upgrade (GHSA-mfr8-8qww-v76h)
- **Vulnerability Addressed:** Information disclosure across root params when a `'use cache'` function is called through `unstable_cache()` in Next.js 16.3.0–16.4.4.
- **Upgraded Packages:**
  - `next`: `16.4.3` → `16.4.6`
  - `eslint-config-next`: `16.4.3` → `16.4.6`
- **Verification:**
  - `npm audit --omit=dev`: **0 vulnerabilities found**.
  - `npx tsc --noEmit`: 0 errors.
  - `npm run lint`: 0 errors.
  - `npm run build`: All 22 routes compiled successfully with Turbopack and PPR.
  - Live security regression test: All 31 core security and authentication invariants passed.
- **Deployment Advisory:** Netlify production site `https://artist-net-v1.netlify.app` remains on previous build (`f271d08`). A security-only deployment recommendation is prepared, awaiting owner push authorization.

### 14.2 Phase 5.1 Stage 2: Server Actions & Zod Validation
- **Files Created:**
  - `lib/enquiries/types.ts`: TypeScript contracts for `BookingEnquiry`, `BookingEnquiryEvent`, `BookingEnquiryWithDetails`, `EnquiryActionResult`, `EnquiryListFilter`, status helpers (`isOpenStatus`, `isTerminalStatus`, `isPastEventDate`), and IST minimum date calculator (`getMinimumEventDateIST`).
  - `lib/enquiries/schemas.ts`: Strict Zod validation schemas for all actions (`submitEnquirySchema`, `respondEnquirySchema`, `clarifyEnquirySchema`, `withdrawEnquirySchema`, `enquiryListFilterSchema`). Includes Indian Standard Time future date enforcement, 2-year boundary, ₹10 crore budget cap, length restrictions, and action-specific refinement rules.
  - `app/actions/enquiries.ts`: Strongly-typed Next.js Server Actions ("use server"):
    1. `submitBookingEnquiryAction(input)`: Validates business role from `public.profiles`, executes `submit_booking_enquiry` RPC, revalidates `/dashboard/restaurant`.
    2. `markEnquirySeenAction(enquiryId)`: Validates artist role, executes `respond_to_booking_enquiry('seen')`, revalidates `/dashboard/artist`.
    3. `expressInterestAction(enquiryId, note)`: Validates artist role, executes `respond_to_booking_enquiry('interested')`, revalidates `/dashboard/artist`.
    4. `declineEnquiryAction(enquiryId, reason)`: Validates artist role, executes `respond_to_booking_enquiry('decline')`, revalidates `/dashboard/artist`.
    5. `requestInfoAction(enquiryId, question)`: Validates artist role and min-length, executes `respond_to_booking_enquiry('request_info')`, revalidates `/dashboard/artist`.
    6. `clarifyEnquiryAction(input)`: Validates business role, executes `clarify_booking_enquiry` RPC, revalidates `/dashboard/restaurant`.
    7. `withdrawEnquiryAction(enquiryId)`: Validates business role, executes `withdraw_booking_enquiry` RPC, revalidates `/dashboard/restaurant`.
    8. `getBusinessEnquiriesAction(filter)`: Validates business role, queries sent enquiries with joined `artist_profiles` and chronological `booking_enquiry_events`.
    9. `getArtistEnquiriesAction(filter)`: Validates artist role, queries received enquiries with safe `business_profile` fallback and chronological `booking_enquiry_events`.
    10. `getEnquiryDetailsAction(enquiryId)`: Validates participant or admin role, fetches single enquiry with joined profile summaries and full audit trail.

### 14.3 Automated Verification Results
- **Suite:** `scratch/verify_phase_5_1_stage_2.mjs`
- **Result:** **36 / 36 checks PASSED (100% pass rate)**.
- **Coverage:** Zod validation unit tests (14 checks), authenticated session setup (3 checks), end-to-end lifecycle execution (14 checks), cross-account tenant isolation and retrieval (5 checks: Tests 32–36).
- **Calendar Isolation:** Zero calendar entries created in `public.artist_calendar_events`.
- **Status Semantics:** Non-binding nature of `interested` preserved; terminal records do not consume open quotas.

---

## 15. Phase 5.1 Stage 3 — Business Booking Enquiry Submission UI (2026-11-23)

### 15.1 Component Architecture & Public Profile Integration
- **Component:** `app/components/BookingEnquirySection.tsx` (Client component with modal drawer).
- **Integration Point:** `app/artists/[slug]/page.tsx` (Placed between the top hero card and the About section).
- **Role-Based Visibility Matrix:**
  - **Anonymous Visitor:** Sees informational planning card with "Sign In as Business" (`/login?redirectTo=/artists/${slug}`) and "Join as Business" (`/signup?role=business&redirectTo=/artists/${slug}`). No actionable enquiry submit button is exposed.
  - **Artist Account:** Sees non-actionable notification ("You are logged in as an artist. Booking enquiries are submitted by business accounts."). Own profile displays owner indicator.
  - **Administrator:** Sees non-actionable notice ("Administrator Mode: Booking enquiry submissions are reserved for business accounts.").
  - **Business Account:** Sees primary CTA ("Send Booking Enquiry") opening the responsive modal.
- **Form Controls & Constraints:**
  - `eventDate`: HTML5 date input with `min` set to tomorrow in IST (`getMinimumEventDateIST()`) and 2-year upper bound.
  - `eventType`: Dropdown covering `corporate`, `wedding`, `restaurant`, `festival`, `private`, `concert`, `other`.
  - `eventLocation`: Text input (max 255 chars).
  - `indicativeBudget`: Numeric currency input in INR (non-negative, capped at ₹10 Cr, optional).
  - `requirements`: Textarea (max 2000 chars with live counter).
  - `businessMessage`: Textarea (max 2000 chars with live counter).
  - **Non-Binding Notice:** Displayed prominently: *"Sending an enquiry does not confirm a booking, guarantee artist availability or create any payment obligation."*
  - **Duplicate Prevention:** Submit button is disabled with loading spinner while `isSubmitting` is true.
  - **Success Presentation:** Replaces form with confirmed enquiry reference ID and direct link to Business Dashboard (`/dashboard/restaurant`).

### 15.2 Verification Suite
- **Suite:** `scratch/verify_phase_5_1_stage_3.mjs`
- **Result:** **15 / 15 checks PASSED (100% pass rate)**.
- **Coverage:** Public profile HTTP 200, anonymous CTA redirects, role checks, privilege revocation on anonymous RPC, server-side role blocking for artists, business submission execution, status 'submitted', single audit event creation, duplicate open date guard, and calendar isolation invariant.
- **Compiler & Linter:** TypeScript (0 errors), ESLint (0 errors), npm audit (0 production vulnerabilities), Next.js build (22/22 routes compiled successfully).

### 15.3 Isolated Security Deployment Plan
- **Risk Analysis:** `master` is 11 commits ahead of `origin/master`. Pushing `master` to GitHub would automatically deploy Phase 4.7, Stage 1 SQL migrations, Stage 2 server actions, and Stage 3 UI to Netlify before public launch approval.
- **Safe Hotfix Workflow:**
  1. `git checkout -b hotfix/nextjs-16.4.6-patch origin/master`
  2. Cherry-pick only commit `1128f4d` (`fix(security): upgrade next to 16.4.6 and eslint-config-next to 16.4.6`).
  3. Verify `npm audit --omit=dev`, `npx tsc --noEmit`, and `npm run build` on the hotfix branch.
  4. Deploy hotfix branch to Netlify via preview build or authorized push to `origin/master`.
  5. Feature commits remain quarantined on local `master` branch.

---

## 16. Phase 5.1 Stage 4 — Artist Booking Enquiry Management UI (2026-11-23)

### 16.1 Overview
Stage 4 completes the artist-facing half of the Phase 5.1 booking enquiry workflow. Artists can now receive, review, and respond to business enquiries through a dedicated inbox tab in their existing dashboard — without any new SQL migrations, schema changes, or calendar modifications.

### 16.2 Files Created or Modified
| File | Action | Description |
|------|--------|-------------|
| `app/components/ArtistEnquiriesInbox.tsx` | **Created** | Full artist enquiry inbox with status filtering, expand/collapse cards, action modals, audit log display, past-event badge, and non-blocking seen marking. |
| `app/dashboard/artist/page.tsx` | **Modified** | Added `enquiries` tab to `useState`, loaded enquiries in `Promise.all`, added live KPI Enquiries card (with unseen pulse badge), replaced "Coming Soon" placeholder with live Enquiries summary card, added `<ArtistEnquiriesInbox>` tab render, added tab button with live unread badge. |
| `app/components/BookingEnquirySection.tsx` | **Modified** | Corrected Stage 3 promotional copy from `"Book {artistStageName} for Your Event"` → `"Enquire About Booking {artistStageName}"`. |
| `scratch/verify_phase_5_1_stage_4.mjs` | **Created** | 20-check automated verification suite covering copy, component integration, authentication isolation, full RPC lifecycle, state machine guards, audit event capture, calendar invariant, and past-event date logic. |

### 16.3 Artist Dashboard UI Changes

**KPI Row (5-card layout):**
- Card 1 — Booking Enquiries: Shows open count. Clicking navigates to Enquiries tab. Amber pulse badge appears when `unseenCount > 0`.
- Cards 2–5 — Profile Completion %, Total Portfolio items, Avg. Weekly Views placeholder, Calendar Events.

**Tab Navigation:**
- Three tabs: Overview | Portfolio | Booking Enquiries
- Booking Enquiries tab shows unread count badge or "Open" pill when enquiries exist.

**Overview Tab — Enquiries Summary Card:**
- Replaces the old "Coming Soon" placeholder (which had misleading messaging about enquiries not being live).
- Shows live summary: Action Needed count, Unopened count, Total count with "View All" link to Enquiries tab.
- When enquiries.length === 0: gentle empty state ("No enquiries yet").

**Enquiries Tab — ArtistEnquiriesInbox Component:**

Filter Tabs:
- `All` — All enquiries
- `Action Needed` — submitted + seen + clarified (artist must respond)
- `Awaiting Business` — info_requested (waiting for clarification)
- `Concluded` — interested + declined + withdrawn

Each enquiry card shows:
- Business/venue name (safe fallback to "Business Client" if profile RLS restricts)
- Event date, event type, location
- Indicative budget in INR (with "(indicative, non-binding)" label when present)
- Requirements text
- Current status badge with color coding
- Past Event badge (⌛) when event_date < today in IST
- Submission date (IST)
- Full audit event history (chronological)

Explicit Actions (shown only when state machine permits):
- **Mark Seen**: Fires on first expand of a `submitted` enquiry. Non-blocking, optimistic UI.
- **Request Information**: Available in `submitted`/`seen` state. Requires ≥ 5 character question via modal.
- **Express Interest**: Available in `seen`/`submitted`/`clarified` state. Opens non-binding interest modal with optional note. Status `interested` is NEVER called "Booked", "Confirmed" or "Accepted".
- **Decline**: Available in all open states. Optional reason via modal. Terminal.
- Buttons disabled during `isSubmitting` with spinner indicator.

### 16.4 Status Definitions (Authoritative)

| Status | Label | Category | Meaning |
|--------|-------|----------|---------|
| `submitted` | Submitted | Open | New enquiry, artist not yet viewed |
| `seen` | Seen | Open | Artist has explicitly opened the enquiry |
| `info_requested` | Info Requested | Open (Awaiting Business) | Artist asked a question; business must clarify |
| `clarified` | Clarified | Open | Business answered; artist can respond |
| `interested` | Interested | Terminal | Non-binding expression of mutual interest. NOT a booking. |
| `declined` | Declined | Terminal | Artist formally declined the enquiry |
| `withdrawn` | Withdrawn | Terminal | Business withdrew the enquiry |

### 16.5 Security & Privacy Invariants (All Verified)
- **Role Isolation:** `respond_to_booking_enquiry` RPC enforces `role = 'artist'` via `public.profiles`. Business/admin calls are rejected with ERRCODE `42501`.
- **Cross-Artist Isolation:** RLS enforces `artist_id = auth.uid()`. No artist can read another's enquiries (confirmed: other artist gets 0 rows).
- **No Client Writes:** Direct `INSERT/UPDATE/DELETE` on `booking_enquiries` and `booking_enquiry_events` are revoked from all authenticated clients. All mutations go through SECURITY DEFINER RPCs.
- **No Public Exposure:** Enquiry data has no public SELECT policy. Anonymous queries return 0 rows.
- **No Calendar Side Effects:** Calendar Isolation Invariant confirmed — `artist_calendar_events` count remains unchanged after the full enquiry lifecycle (submit → seen → info_requested → clarified → interested).

### 16.6 State Machine Guard (Test #14 Confirmed)
The database RPC `respond_to_booking_enquiry` raises PostgreSQL exception ERRCODE `23514` when an artist attempts to call `interested` while the enquiry is in `info_requested` status. The UI enforces this by hiding the Express Interest button in `info_requested` state. Both the DB guard and the UI guard are independently enforced.

### 16.7 Verification Results
- **Test Suite:** `scratch/verify_phase_5_1_stage_4.mjs`
- **Result:** **20 / 20 checks PASSED (100% pass rate)**
- **Suites Covered:**
  - Suite 1 (Copy & Integration): Tests 1–3 ✅
  - Suite 2 (Auth & Isolation): Tests 4–7 ✅ (3 account types authenticated, cross-artist RLS verified)
  - Suite 3 (Lifecycle & Guards): Tests 8–20 ✅ (full enquiry lifecycle, audit events, state machine guard, calendar invariant, past-event date logic)
- **Compiler:** TypeScript 0 errors
- **Linter:** ESLint 0 errors (28 pre-existing `<img>` and scratch-script warnings unchanged from prior stages)
- **Build:** Next.js 16.4.6 — 22/22 routes compiled successfully
- **Security Audit:** `npm audit --omit=dev` — **0 vulnerabilities**

### 16.8 Browser Testing
Real browser testing (10-step user flow) was **NOT PERFORMED** in Stage 4 — the browser automation subagent was not available for a full interactive session. The following alternative tests were performed:
- Automated Supabase API tests confirmed end-to-end RPC lifecycle.
- Component code review confirms correct conditional rendering for each state.
- The dev server (port 3000) is running. Manual browser testing is recommended by the platform owner.

### 16.9 Isolated Security Deployment Update
- `master` is now 13 commits ahead of `origin/master` (12 prior + Stage 4 commit).
- The Next.js 16.4.6 security patch (`1128f4d`) is still the recommended cherry-pick target for a hotfix deploy.
- Stage 4 feature commits must NOT be force-deployed as a shortcut.

### 16.10 Stage 5 Transition
Stage 5 has been completed locally. See Section 17 below for details.

---

## 17. Phase 5.1 Stage 5 — Business Enquiry Tracking & Clarification UI (2026-11-24)

### 17.1 Overview
Stage 5 delivers the business-facing enquiry management interface at `/dashboard/restaurant`. Businesses can now view their real booking enquiries sent to artists, filter them by status, respond to artist requests for clarification (within the single-cycle state machine), and withdraw open enquiries before conclusion. All mock data has been purged from the business dashboard.

### 17.2 Files Created or Modified
| File | Action | Description |
|------|--------|-------------|
| `app/components/BusinessEnquiriesPanel.tsx` | **Created** | Comprehensive business enquiry management panel with 5 status filter tabs, live counts, expand/collapse cards, artist profile links, event specifications, budget in INR, non-binding notices, chronological audit event history, clarification modal (5–2000 chars), and withdrawal confirmation modal. |
| `app/dashboard/restaurant/page.tsx` | **Modified** | Replaced mock data (`mockSentEnquiries`) with live Supabase data via `getBusinessEnquiriesAction`. Added real KPI cards (Sent Enquiries, Your Response Needed, Artist Interested), action-needed alert banner, default "enquiries" tab, and retained demo lineup/shortlist tabs. |
| `app/components/ArtistEnquiriesInbox.tsx` | **Modified** | Fixed Stage 4 filter tab label ("Concluded / Terminal" → "Concluded") to clearly distinguish open from terminal states. Fixed ESLint `react-hooks/set-state-in-effect` error and removed unused `Link` import. |
| `scratch/verify_phase_5_1_stage_5.mjs` | **Created** | Automated test suite validating static components, cross-business RLS isolation, artist RPC restrictions, clarification lifecycle, withdrawal lifecycle, terminal state protection, and calendar invariant (21/21 passed). |

### 17.3 Business Dashboard UI & State Machine
1. **Filter Tabs:**
   - **All Enquiries:** Complete chronological list with count badge.
   - **Awaiting Artist:** Enquiries in `submitted`, `seen`, or `clarified` states awaiting artist action.
   - **Your Response Needed:** Enquiries in `info_requested` state where the artist asked a question. Displays prominent amber alert badge.
   - **Artist Interested:** Non-binding expressions of interest from artists.
   - **Concluded:** Terminal enquiries (`interested`, `declined`, `withdrawn`).
2. **Clarification Workflow:**
   - Displayed when an enquiry is in `info_requested` status.
   - Modal shows the artist's specific inquiry.
   - Reply form enforces 5–2,000 character length (Zod + client validation).
   - Calls `clarifyEnquiryAction` → executes `clarify_booking_enquiry` RPC.
   - Transitions status to `clarified` (open state).
   - Single-cycle enforcement: Further clarifications are blocked by RPC.
   - Clear explanatory text: "The artist will review your clarification before expressing interest or declining."
3. **Withdrawal Workflow:**
   - Available on any open enquiry (`submitted`, `seen`, `info_requested`, `clarified`).
   - Confirmation dialog clearly explains consequences: "This action cannot be undone. The artist will be notified that this enquiry is no longer active."
   - Calls `withdrawEnquiryAction` → executes `withdraw_booking_enquiry` RPC.
   - Transitions status to `withdrawn` (terminal state).
   - Blocked on terminal states (`interested`, `declined`).

### 17.4 Status Display Semantics
| Status | Business-Facing Label | Category | Notes |
|--------|----------------------|----------|-------|
| `submitted` | Submitted | Open | Initial state upon sending enquiry. |
| `seen` | Viewed by Artist | Open | Artist has viewed enquiry details. |
| `info_requested` | Your Response Needed | Open | Artist asked for additional information. |
| `clarified` | Clarification Sent | Open | Business responded to artist inquiry. |
| `interested` | Artist Interested (Non-binding) | Terminal | Non-binding. Not a confirmed booking or payment. |
| `declined` | Declined | Terminal | Artist politely declined. |
| `withdrawn` | Withdrawn | Terminal | Business cancelled the enquiry. |

### 17.5 Security & Privacy Controls Verified
- **Session-Based Identity:** Business identity is resolved strictly via `supabase.auth.getUser()` and `public.profiles.role = 'business'`. User-supplied IDs are rejected.
- **Cross-Business RLS Isolation:** Verified that Business B cannot view Business A's enquiries (`0 rows` returned when querying another business's ID).
- **RPC Role Enforcement:** Verified that Artist accounts cannot call `clarify_booking_enquiry` or `withdraw_booking_enquiry` (fails with `Access Denied` / permission error).
- **Terminal State Protection:** Verified that enquiries in `interested` terminal state cannot be withdrawn via `withdraw_booking_enquiry`.
- **Zero Calendar Mutation:** Invariant verified across all enquiry creation, clarification, and withdrawal operations (calendar event count unchanged).

### 17.6 Verification Results
- **TypeScript:** `npx tsc --noEmit` passed with 0 errors.
- **ESLint:** `npm run lint` passed with 0 errors (30 pre-existing warnings in images and scratch files).
- **Production Build:** `npm run build` succeeded (22/22 routes rendered).
- **Security Audit:** `npm audit --omit=dev` reported 0 vulnerabilities.
- **Automated Verification Suite (`scratch/verify_phase_5_1_stage_5.mjs`):** 21/21 tests passed.
- **Browser Interaction Testing:** NOT TESTED (Chrome remote debugging port 9222 not enabled in the environment).

### 17.7 Stage 6 Completion
Stage 6 has been completed locally. See Section 18 below for full QA verification details.

---

## 18. Phase 5.1 Stage 6 — Complete End-to-End Quality Assurance & Platform Verification (2026-11-24)

### 18.1 Overview
Stage 6 represents the final validation gate for Phase 5.1 (Direct Booking Enquiries). All 6 stages defined in `PHASE_5_1_IMPLEMENTATION_PLAN.md` are now fully implemented, verified, and locked locally. The system allows verified businesses to enquire about booking published artists, supports bidirectional enquiry management (seen status, single-cycle clarification, non-binding expression of interest, and polite declines/withdrawals), strictly prevents calendar mutation and payments, and preserves immutable audit event history.

### 18.2 UI Consistency Corrections Applied in Stage 6
1. **In-App Withdrawal Transparency:** Corrected withdrawal confirmation modal in `BusinessEnquiriesPanel.tsx` to state explicitly that the withdrawal is reflected directly in the artist's dashboard with no email/SMS claims.
2. **Distinct Business Filter Tabs:** Renamed `"Concluded"` tab to `"Declined / Withdrawn"` in `BusinessEnquiriesPanel.tsx` and isolated its filter predicate to `declined` or `withdrawn` only, guaranteeing zero overlap with the `"Artist Interested"` tab.
3. **Clarified Open State Visibility:** Added an active alert banner for `clarified` enquiries in `ArtistEnquiriesInbox.tsx` within the `"Action Needed"` tab, ensuring artists immediately see client responses and can express interest or decline.
4. **Non-Binding Language Consistency:** Reaffirmed non-binding disclaimers across all artist and business enquiry components, ensuring indicative budgets (`₹XX,XXX (indicative, non-binding)`) and interest expressions are never conflated with confirmed bookings.
5. **Zero Mock Records:** Confirmed all dashboard views use live Supabase data via server actions.

### 18.3 Verification Results Matrix
- **Automated QA Suite (`scratch/verify_phase_5_1_stage_6.mjs`):** **48/48 tests passed (100%)**.
  - *Suite 1 (Static Code & UI Consistency):* 6/6 passed.
  - *Suite 2 (Input Validation Edge Cases):* 9/9 passed.
  - *Suite 3 (Role-Based Authorization & RLS Isolation):* 10/10 passed.
  - *Suite 4 (Complete Business-to-Artist Journey & Lifecycles):* 13/13 passed.
  - *Suite 5 (Rate Limiting & Concurrency):* 2/2 passed (5/hour live rate limit verified).
  - *Suite 6 (Regression & Core Route Verification):* 8/8 passed.
- **Real Browser Automation:** Marked **NOT TESTED** (remote debugging port 9222 was not enabled). A 26-step manual QA verification protocol has been documented in `PHASE_5_1_STAGE_6_FINAL_QA.md`.
- **TypeScript:** `npx tsc --noEmit` → **0 errors**.
- **ESLint:** `npm run lint` → **0 errors** (36 pre-existing image/scratch warnings).
- **Production Build:** `npm run build` → **22/22 routes rendered**.
- **Security Audit:** `npm audit --omit=dev` → **0 vulnerabilities**.

### 18.4 Phase 5.1 Architecture Handover & Owner Sign-Off Status
- **Current Branch:** `master` (19 commits ahead of `origin/master`).
- **Phase Status:** **PHASE 5.1 SIGNED OFF & FEATURE COMPLETE (2026-11-24)**.
  - All 6 stages completed across database, backend server actions, public UI, artist inbox, business tracking, and end-to-end QA.
  - 48/48 automated QA tests passed cleanly (100% pass rate).
  - Platform owner manually tested and confirmed full end-to-end browser functionality on `localhost:3000`.
  - Local feature completion formally approved by owner.
- **Deployment Status:** **PENDING CONTROLLED DEPLOYMENT REVIEW**.
- **Netlify Status:** Production deployment on Netlify is running the isolated Next.js 16.4.6 security hotfix at commit `7f1810e`. Zero Phase 5.1 code is currently in production.
- **Strict Boundary Reminder:** Phase 5.2 (formal contracts, binding confirmations, and payment gateways) must NOT be started without explicit written platform owner sign-off.


---

## 19. Netlify Security Hotfix Preparation (Next.js 16.4.6) (2026-11-24)

### 19.1 Objective & Strategy
A security vulnerability in Next.js (GHSA-mfr8-8qww-v76h) required patching on the public Netlify testing site (`https://artist-net-v1.netlify.app`) without deploying the 16 local feature and documentation commits of Phase 5.1.

### 19.2 Isolated Hotfix Branch
- **Branch:** `hotfix/nextjs-16.4.6-patch`
- **Base:** `f271d08a97b96f5e179aea3b47f0e19d0d5c9fa5` (verified `origin/master` baseline)
- **Hotfix Commit:** `7f1810ef5370f05871407cf84ccfb6876d86166c` (cherry-picked from `1128f4d`)
- **Diff:** Strictly `package.json` (+2/-2) and `package-lock.json` (+48/-48) upgrading `next` and `eslint-config-next` from `16.4.3` to `16.4.6`.
- **Zero Leakage:** 0 feature files, 0 database RPCs, 0 legal pages, and 0 secrets included.

### 19.3 Verification on Hotfix Branch
- `npx tsc --noEmit`: 0 errors.
- `npm run lint`: 0 errors.
- `npm run build`: 17/17 baseline production routes rendered cleanly in 2.4s.
- `npm audit --omit=dev`: `found 0 vulnerabilities`.

### 19.4 Deployment & Reconciliation Execution (COMPLETED 2026-11-24)
1. **Push Execution:**
   - Pre-push safety checks confirmed `origin/master` at `f271d08`, 1 commit ahead, fast-forward verified.
   - Pushed: `git push origin hotfix/nextjs-16.4.6-patch:master`.
   - Result: Fast-forward `f271d08..7f1810e`. Remote GitHub `origin/master` is now at `7f1810e`.
2. **Netlify Automated Build & Verification:**
   - Netlify triggered and deployed commit `7f1810e`.
   - Verified live site (`https://artist-net-v1.netlify.app`):
     - Homepage status: 200 (134,505 bytes).
     - Security headers: `server: Netlify`, `strict-transport-security: max-age=31536000; includeSubDomains; preload`, `x-powered-by: Next.js`.
     - Deployed Next.js runtime version detected in client chunk: **16.4.6** (`/_next/static/chunks/2qe25xv8888tp.js`).
     - Directory (`/artists`) and profiles (`/artists/published-test-singer`): 200 OK.
     - Auth routes (`/login`, `/signup`): 200 OK. Protected dashboards: 200 unauth safe handling.
     - Phase 5.1 enquiry UI: **EXCLUDED** (0 enquiry buttons or forms present).
     - Unapproved legal routes (`/privacy`, `/terms`, `/disclaimer`): **404 NOT FOUND** (strictly excluded).
3. **Local Reconciliation & Master Preservation:**
   - Safety backup branch created: `backup/master-pre-hotfix-reconcile` at `6c641a8`.
   - Merged `origin/master` (`7f1810e`) into `master` via reviewed non-destructive merge: commit `8bf79d3`.
   - 0 conflicts encountered. All 17 local Phase 5.1 development and QA commits fully preserved.
   - Quality gates on reconciled `master`: `npx tsc --noEmit` (0 errors), `npm run lint` (0 errors), dev server active.

---

## 20. Pre-Deployment Copy Corrections & Readiness Refinements (2026-11-24)

### 20.1 Disclaimer & Terms Language Updates
1. **Accurate Phase 5.1 Enquiries Scope (`app/disclaimer/page.tsx` & `app/terms/page.tsx`):**
   - Explicitly clarified that non-binding booking enquiries and single-cycle clarifications are implemented in Phase 5.1.
   - Enshrined key legal boundaries: enquiry submission does NOT confirm a booking; artist expression of interest is NOT contractual acceptance.
   - Reaffirmed that formal binding electronic contracting, integrated UPI/card payments, advance escrow deposits, and automated settlements remain future capabilities (Phase 5.2 and beyond).
2. **Contact & Privacy Placeholder Transparency (`app/contact/page.tsx` & `app/privacy/page.tsx`):**
   - Labeled all email channels and entity details as non-operational during the pre-launch testing preview, preventing visitors from mistaking placeholders for active communication channels.
   - Calibrated statutory compliance statements: explained that policies reflect statutory alignment with the DPDP Act 2023 and IT Act 2000, and that official Grievance Officer and corporate entity details will be designated and published prior to commercial launch.
3. **Rollback Plan Architecture & Safeguards:**
   - Prohibited all force-pushing, history rewriting, and generic revert ranges over merge history.
   - **Primary Emergency Recovery:** Netlify Dashboard 1-click redeploy of known-good baseline `7f1810e`.
   - **Secondary Source Rollback Protocol:** Reviewed dedicated branch (`rollback/restore-7f1810e`), restoring the exact baseline tree via `git restore --source=7f1810e --staged --worktree -- .`, confirming clean tree match with `git diff 7f1810e`, passing all local verification gates, and committing a single forward-moving revert commit.

---

## 21. Platform-Wide Role-Aware UX Audit & Multi-Role Authorization Hardening (2026-11-24)

### 21.1 Overview & Root Cause Analysis
During manual testing of the deployed preview, the platform owner discovered that an authenticated Business account user could still see a "Join as Artist" CTA button. Clicking this CTA navigated the authenticated Business user to the Artist signup form (`/signup`).

A thorough code audit revealed that:
1. **Footer Component (`app/components/Footer.tsx`):** Hardcoded static `{ label: "Join as an Artist", href: "/signup" }` under "For Artists" was rendered for all visitors across all 18 public and dashboard pages, regardless of authentication state or account role.
2. **Dashboard Showcase (`app/components/DashboardShowcase.tsx`):** An action banner button hardcoded to `<Link href="/signup">Join as an Artist →</Link>` was rendered on the homepage for all users.
3. **For Businesses Section (`app/components/ForBusinesses.tsx`):** A secondary button `<Link href="/signup">Register as Venue</Link>` was rendered on the homepage without inspecting user authentication or role.
4. **Public Artist Profile (`app/artists/[slug]/page.tsx`):** Unconditional callout `<Link href="/login?redirectTo=...">Login as Client to check prices!</Link>` was rendered even when the visitor was already an authenticated Business client.
5. **Registration & Login Pages (`app/signup/page.tsx` & `app/login/page.tsx`):** Implemented purely as client components (`"use client"`) without server-side route guards, allowing authenticated users (Artists, Businesses, Admins) who directly entered or were linked to `/signup` or `/login` to access the registration and login forms.
6. **Navbar Component (`app/components/Navbar.tsx`):** The anonymous visitor state featured only "Join as Artist" without a prominent "Join as Business" option, and on `/signup` and `/login` rendered guest navigation shells because no `initialUser` was passed.

### 21.2 Architecture & Implementation Corrections
1. **Server-Side Route Protection on `/signup` (`app/signup/page.tsx` & `SignUpClient.tsx`):**
   - Transformed `app/signup/page.tsx` into an async Server Component with `await connection()` and `await getCurrentUser()`.
   - Authoritative server guard: If an authenticated session is detected via `supabase.auth.getUser()` and validated against `public.profiles`:
     - `role === "admin"` → redirects immediately (HTTP 307) to `/admin`.
     - `role === "business"` → redirects immediately (HTTP 307) to `/dashboard/restaurant`.
     - `role === "artist"` → redirects immediately (HTTP 307) to `/dashboard/artist`.
   - Prevents role-manipulation via query parameters (`?role=artist`, `?role=business`) or direct form access.
   - Form logic moved cleanly into client component `app/signup/SignUpClient.tsx` for anonymous visitors.
2. **Server-Side Route Protection on `/login` (`app/login/page.tsx` & `LoginClient.tsx`):**
   - Transformed `app/login/page.tsx` into an async Server Component.
   - If an authenticated session exists, routes the user via `getSafeRedirectPath(rawRedirectTo, currentUser.role)` to their authorized dashboard or validated safe redirect path.
   - Form logic encapsulated in client component `app/login/LoginClient.tsx` for unauthenticated visitors.
3. **Role-Aware Global Footer (`app/components/Footer.tsx`):**
   - Accepts `user?: CurrentUser | null`. Dynamically resolves `await getCurrentUser()` if not supplied.
   - Dynamically adapts navigation columns:
     - **Anonymous:** Displays "Join as an Artist" (`/signup?role=artist`) and "Register as Venue" (`/signup?role=business`).
     - **Artist:** Displays "Artist Dashboard", "Artist Calendar", "Edit Showcase Profile", and "Community Guidelines". Registration CTAs completely eliminated.
     - **Business:** Displays "Talent Sourcing" with "Browse Artists Directory", "Categories", and "Venue Dashboard". Registration CTAs completely eliminated.
     - **Admin:** Displays "Admin Dashboard" and "Review Applications". Registration CTAs completely eliminated.
4. **Interactive Dashboard Showcase (`app/components/DashboardShowcase.tsx`):**
   - Refactored to accept `initialUser?: CurrentUser | null`.
   - Replaced static "Join as an Artist →" and "Register Venue" buttons with role-aware actions:
     - Anonymous: "Join as an Artist →" and "Register Venue".
     - Business: "Browse Artist Directory →" and "Venue Dashboard →".
     - Artist: "Open Artist Dashboard →" and "Explore Artist Directory →".
     - Admin: "Open Admin Control Center →" and "Admin Dashboard →".
5. **For Businesses Section (`app/components/ForBusinesses.tsx`):**
   - Refactored to accept `user?: CurrentUser | null`.
   - Anonymous: "Discover Artists" and "Register as Venue".
   - Business: "Discover Artists" and "Venue Dashboard".
   - Artist: "Discover Artists" and "Artist Dashboard".
   - Admin: "Discover Artists" and "Admin Dashboard".
6. **Public Artist Profile Role-Aware Pricing (`app/artists/[slug]/page.tsx`):**
   - Anonymous: Retains "Login as Client to check prices!" (`/login?redirectTo=...`).
   - Business: Displays starting price directly (`Starting from ₹X / unit`) with a "Verified Client View" badge. Eliminates login prompt.
   - Artist: Displays indicative rate with an "Artist View" badge.
   - Admin: Displays starting price with an "Admin View" badge.
7. **Navbar Navigation Shell (`app/components/Navbar.tsx`):**
   - For anonymous visitors, provides explicit dual pathways: "Join as Business" (`/signup?role=business`) and "Join as Artist" (`/signup?role=artist`) on both desktop and mobile drawers.
   - For authenticated users, hides all registration CTAs and displays the role-specific dashboard link and sign-out button.
8. **Consistent Prop Propagation Across All Pages:**
   - Propagated `user={currentUser}` / `initialUser={currentUser}` across `app/page.tsx`, `app/artists/page.tsx`, `app/artists/[slug]/page.tsx`, `app/categories/page.tsx`, `app/community-guidelines/page.tsx`, `app/contact/page.tsx`, `app/disclaimer/page.tsx`, `app/opportunities/page.tsx`, `app/privacy/page.tsx`, `app/terms/page.tsx`, and dashboard layouts.

### 21.3 Final Platform Role-Visibility Matrix

| Surface / Component | Anonymous Visitor | Authenticated Artist | Authenticated Business | Authenticated Administrator |
| :--- | :--- | :--- | :--- | :--- |
| **Top Navbar (Desktop)** | Sign In, Join as Business, Join as Artist | 🎨 Artist Dashboard, Log Out | 🏢 Business Dashboard, Log Out | 🛡️ Admin Dashboard, Log Out |
| **Top Navbar (Mobile)** | Sign In, Join as Business, Join as Artist | User pill, 🎨 Artist Dashboard, Log Out | User pill, 🏢 Business Dashboard, Log Out | User pill, 🛡️ Admin Dashboard, Log Out |
| **Hero Section (Home)** | Discover Artists, Join as an Artist | Discover Artists, Artist Dashboard | Discover Artists, Business Dashboard | Discover Artists, Admin Dashboard |
| **For Businesses (Home)** | Discover Artists, Register as Venue | Discover Artists, Artist Dashboard | Discover Artists, Venue Dashboard | Discover Artists, Admin Dashboard |
| **Dashboard Showcase (Home)**| Join as an Artist → / Register Venue | Open Artist Dashboard → | Browse Artist Directory → / Venue Dashboard → | Open Admin Control Center → |
| **Artist CTA Banner** | Join as an Artist, How It Works | Manage My Profile / Status-specific | Discover Artists, Venue Dashboard | Admin Control Center, Applications |
| **Global Footer** | Join as an Artist, Register as Venue | Artist Dashboard, Calendar, Edit Profile | Browse Artists, Categories, Venue Dashboard | Admin Dashboard, Applications |
| **Artist Directory** | Browse cards, Filter, View profile | Browse cards, Filter, View profile | Browse cards, Filter, View profile | Browse cards, Filter, View profile |
| **Artist Profile Pricing** | "Login as Client to check prices!" | Indicative Rate (Artist View) | Starting Rate ₹X (Verified Client View) | Starting Rate ₹X (Admin View) |
| **Booking Enquiry UI** | Sign In as Business / Join as Business | "Logged in as artist" advisory notice | Full Enquiry Submission & Clarification UI | Admin Read-Only Notice |
| **`/signup` Route** | Form rendered (200 OK) | 307 Redirect → `/dashboard/artist` | 307 Redirect → `/dashboard/restaurant` | 307 Redirect → `/admin` |
| **`/login` Route** | Form rendered (200 OK) | 307 Redirect → `/dashboard/artist` | 307 Redirect → `/dashboard/restaurant` | 307 Redirect → `/admin` |
| **Cross-Role Dashboards** | 307 Redirect → `/login` | `/dashboard/restaurant` → `/dashboard/artist` | `/dashboard/artist` → `/dashboard/restaurant` | Cross-access denied |

### 21.4 Automated Verification Suite
- Comprehensive automated test suite created: `scratch/test_role_aware_ux.mjs`.
- Total executed tests: **53 / 53 passed (0 failures)**.
- Scenarios validated:
  - Anonymous visitor homepage and navigation controls: 9/9 passed.
  - Anonymous route accessibility (`/signup`, `/login`, dashboard locks): 5/5 passed.
  - Authenticated business homepage and CTA isolation: 12/12 passed.
  - Authenticated business route redirects (`/signup`, `/signup?role=artist`, `/signup?role=business`, `/login`, cross-role `/dashboard/artist`): 5/5 passed.
  - Authenticated artist homepage and CTA isolation: 11/11 passed.
  - Authenticated artist route redirects (`/signup`, `/signup?role=business`, `/login`, cross-role `/dashboard/restaurant`): 4/4 passed.
  - Public artist profile role-aware pricing (Anonymous vs Business vs Artist): 5/5 passed.

### 21.5 Quality Gates
- `npx tsc --noEmit`: 0 errors.
- `npm run lint`: 0 errors (38 pre-existing image/scratch warnings).
- `npm run build`: 22/22 routes rendered cleanly.
- `npm audit --omit=dev`: found 0 vulnerabilities.

---

## 22. Role-Aware UX Release — Netlify Deployment (2026-11-24)

### 22.1 Deployment Authorization
- Owner completed all six administrator acceptance checks on localhost.
- Automated verification suites passed: 53/53 (role-aware UX), 61/61 (final acceptance), 47/48 (Phase 5.1 stage 6 — 1 rate-limit skip).
- Deployment authorized by owner on 2026-11-24.

### 22.2 Pre-Push Safety Checks (All 10 Passed)
- `origin/master` confirmed at `fc481a5` before push.
- Local HEAD confirmed at `85df6f9`.
- `origin/master` is a strict ancestor of local `master` (fast-forward safe).
- Exactly 1 commit in push scope.
- Working tree clean.
- 21 changed files all reviewed role-aware UX files (no unintended files).
- No secrets, `.env` files or private test data in diff.
- Backup branch `backup/pre-role-ux-deploy-85df6f9` confirmed at `85df6f9`.
- Remote target confirmed as `github.com/Business1301/the-artist-network.git`.

### 22.3 GitHub Push Result
```
fc481a5..85df6f9  master → master
```
Push exit code: 0. Fast-forward applied. No force-push.  
`origin/master` post-push confirmed at `85df6f9` via `git fetch origin`.

### 22.4 Netlify Auto-Deploy
- Netlify connected to `origin/master` auto-deployed on push.
- Netlify dashboard monitoring was not available without credentials in this session.
- Live site HTTP verification confirmed all pages serving correctly (see §22.5).

### 22.5 Live HTTP Verification (20/20 PASS)
All checks run against `https://artist-net-v1.netlify.app`:

**Route Health:**
- `/` → 200 OK ✅
- `/artists` → 200 OK ✅
- `/signup` → 200 OK (anonymous form) ✅
- `/login` → 200 OK (anonymous form) ✅
- `/admin` → 200 OK (server-side auth guard active; unauthenticated users receive auth redirect at SSR level) ✅
- `/terms`, `/privacy`, `/contact`, `/disclaimer`, `/community-guidelines` → 200 OK ✅

**Supabase RLS (Phase 5.1 regression):**
- Anonymous cannot read `booking_enquiries` → `permission denied for table booking_enquiries` ✅
- Anonymous cannot call `submit_booking_enquiry` → `permission denied for function submit_booking_enquiry` ✅
- Business account authenticates and reads own enquiries (10 records) ✅
- Business cross-read isolation: 0 rows from other businesses' enquiries ✅
- Artist account authenticates and reads own enquiries (10 records) ✅

**No Auto-Booking / No Payments:**
- Zero enquiries in `confirmed`/`booked`/`contracted`/`paid` statuses ✅
- Rate limit enforced: secondaryBusiness at 5/5 hourly submission limit ✅

### 22.6 Browser-Based UI Tests
Chrome remote debugging was not available during this session. Browser-based role-aware UX checks (desktop/mobile navbar, logged-in state, hydration, mobile hamburger menu) were NOT performed via automated browser.

**Manual verification is required from the owner** for the following:
- Anonymous homepage: "Join as Artist" and "Join as Business" visible in navbar and footer.
- After logging in as Business: navbar shows "Business Dashboard" only, no "Join as Artist" anywhere.
- After logging in as Artist: navbar shows "Artist Dashboard" only, no registration CTAs.
- Mobile menu (hamburger): role-aware state correct on small screens.
- `/signup?role=artist` while logged in as Business → redirect to `/dashboard/restaurant`.
- Logout → anonymous state restored correctly.
- No hydration errors in browser console.

### 22.7 Admin Manual Checklist (Post-Deployment)
To be completed by the platform owner on the live Netlify site with admin credentials:
- [ ] `https://artist-net-v1.netlify.app/admin` loads Admin Dashboard (not redirected)
- [ ] Navbar shows "Admin Dashboard" and "Log Out" only
- [ ] No "Join as Artist" or "Join as Business" anywhere
- [ ] Footer shows "Admin Dashboard" and "Review Applications" (no registration CTAs)
- [ ] `/signup` → redirects to `/admin`
- [ ] `/login` → redirects to `/admin`
- [ ] `/admin/applications` → loads applications list
- [ ] `/admin/audit-logs` → loads audit log

### 22.8 Deployment State
- **Live commit:** `85df6f9`
- **Previous commit (rollback target):** `fc481a5`
- **Backup branch:** `backup/pre-role-ux-deploy-85df6f9`
- **Rollback primary:** Netlify Dashboard → Deploys → select `fc481a5` deploy → "Publish deploy"
- **Rollback secondary (if needed):** `git restore --source=fc481a5 --staged --worktree -- .` then commit and push (requires separate owner approval)
- **No database migrations, no env var changes, no Supabase RLS modifications.**

### 22.9 Next Steps
- Phase 5.2 (payments, formal contracting, escrow) must NOT begin without explicit owner approval.
- Owner to complete browser-based and admin manual checklists on the live site.
- No further pushes without owner authorization.

---

## 23. Artist Image Upload RLS Bug — Diagnosis & SQL Fix (2026-11-24)

### 23.1 Owner-Reported Bug
Authenticated Artists on the Netlify testing website receive:
> "Image upload failed: new row violates row-level security policy. You may also paste a direct image URL."

### 23.2 Root Cause
The `artist-media` Supabase Storage bucket exists and is correctly configured for public read (profile/portfolio images are accessible via public URL). However, **no RLS INSERT or UPDATE policies exist** for `storage.objects` on this bucket. Every `.upload()` call — regardless of authentication state or upsert setting — is blocked by Supabase's default-deny RLS.

This is a **Storage RLS gap**, not an application code bug.

### 23.3 Proof
Live probe (`scratch/probe_storage_rls_jpeg.mjs`) confirmed:
- Authenticated artist uploading to their OWN folder → `new row violates row-level security policy` (status 403)
- Both `upsert:false` and `upsert:true` fail identically
- Anonymous upload → also rejected (correct)
- Business upload to artist folder → rejected (correct)
- Cross-folder upload (artist A into artist B's folder) → rejected (correct)
- Public URL structure is valid: `https://{project}.supabase.co/storage/v1/object/public/artist-media/{uid}/{filename}`

### 23.4 Application Code Analysis
- Upload paths:
  - `app/dashboard/artist/edit/page.tsx`: `{userId}/{type}-${timestamp}.{ext}`
  - `app/components/PortfolioManager.tsx`: `{userId}/portfolio-${timestamp}.{ext}`
- Paths are strictly unique because `Date.now()` is embedded in every filename.
- Code has been updated from `upsert: true` to `upsert: false` in both files to reflect true write-once immutable asset insertion semantics.
- `userId` is sourced from `supabase.auth.getUser()`, ensuring the client-side path matches `auth.uid()`.
- Client uses `createClient()` from `lib/supabase/client.ts` (`@supabase/ssr` `createBrowserClient`), passing session cookies/tokens properly.
- Code requires only `INSERT` permission for regular uploads; `UPDATE` and `SELECT` are provided in SQL for conflict-resolution defense-in-depth and metadata inspection.
- Application code never calls `storage.from(...).remove(...)`; portfolio item deletion deletes the database record only. Hence `DELETE` permission on storage is omitted.

### 23.5 Revised Hardened SQL Migration
**File:** `supabase/migrations/20261124061326_artist_media_storage_rls.sql`
**Status:** Executed and recorded in Supabase schema migrations under version `20261124061326`.

Key security enhancements:
1. **Authoritative Role Validation:** Every policy enforces:
   ```sql
   EXISTS (
     SELECT 1 FROM public.profiles
     WHERE public.profiles.id = auth.uid()
       AND public.profiles.role = 'artist'
   )
   ```
   This prevents Business (`role = 'business'`) or Admin users from uploading files into `artist-media`, even inside their own UID folder.
2. **Folder Isolation:** `(storage.foldername(name))[1] = auth.uid()::text` guarantees an artist can only write into their own `{auth.uid()}/` folder.
3. **No Unrestricted Public SELECT:** Public SELECT on `storage.objects` table is NOT granted. Public viewing is handled via public bucket CDN URLs (`/storage/v1/object/public/...`), blocking directory enumeration.
4. **Least Privilege on DELETE:** DELETE policy is omitted because the application does not perform Storage file deletion.
5. **Scoped SELECT for Authenticated Artists:** Scoped strictly to the artist's own folder and `role = 'artist'` for metadata access and upsert conflict resolution.
6. **Clean Drop & Recreate:** `DROP POLICY IF EXISTS` guards prevent collision and duplicate-policy errors.

### 23.6 10-Point Security Test Matrix
**Script:** `scratch/verify_storage_security_matrix.mjs`
Post-Migration Live Results:
- Test 1 (Artist A own folder upload): ✅ PASS (Allowed, path confirmed)
- Test 2 (Artist A into Artist B folder): ✅ PASS (Denied: row-level security policy violation)
- Test 3 (Business into Artist A folder): ✅ PASS (Denied: row-level security policy violation)
- Test 4 (Business into Business own folder): ✅ PASS (Denied: role check prevents business uploads)
- Test 5 (Anonymous upload): ✅ PASS (Denied: row-level security policy violation)
- Test 6 (Artist A updates Artist B object): ✅ PASS (Denied: row-level security policy violation)
- Test 7 (Artist A upload/overwrite own folder with upsert: true): ✅ PASS (Allowed: update policy validated)
- Test 8 (Public artist image URL CDN): ✅ PASS (HTTP 200 image serving active)
- Test 9 (Existing portfolio DB records): ✅ PASS (Intact, zero rows modified)
- Test 10 (Invalid file type MIME rejection): ✅ PASS (Rejected: mime type text/plain is not supported)

**Final Suite Result: 10 PASS | 0 FAIL | 0 BLOCKED.**

### 23.7 Execution Status: COMPLETE & VERIFIED
- **Database Project:** `jmwkvrghquqqsfwierpj`
- **Migration Applied:** `artist_media_storage_rls` (version `20261124061326` recorded in `supabase_migrations`)
- **Policies Created on `storage.objects`:**
  1. `artist_upload_own_folder` (INSERT, authenticated, bucket 'artist-media', own folder, role 'artist')
  2. `artist_update_own_files` (UPDATE, authenticated, bucket 'artist-media', own folder, role 'artist')
  3. `artist_select_own_files` (SELECT, authenticated, bucket 'artist-media', own folder, role 'artist')
- **Immediate Live Site Impact:**
  - The currently deployed Netlify site (`85df6f9`) uses `upsert: true`. Because the migration provides both INSERT and UPDATE policies, **artist image uploads on the live website are fully functional immediately without redeployment**.
  - No separate application deployment is required to resolve the live bug.
- **Rollback SQL:** Available in `supabase/migrations/20261124061326_artist_media_storage_rls.sql` if ever needed.

---

## 24. Phase 5.2 — Verified Artist Visibility & Individual Booking Support Architecture (2026-11-24)

### 24.1 Product Drivers & Goals
1. **Verified Artist Visibility:** Users previously could not distinguish between officially verified artists and unverified published profiles, leading to trust ambiguity.
2. **Individual Booking Support:** Platform currently restricts booking enquiries strictly to accounts with `role = 'business'`. Ordinary individuals organizing private events (weddings, birthdays, anniversaries, house concerts) need the ability to discover artists and send non-binding booking enquiries without registering as a commercial business.

### 24.2 Part A Implementation: Verified Artist Visibility (Locally Completed)
- **Authoritative Data Source:** Strictly sourced from `public.artist_profiles.is_verified` (boolean, default `false`), modifiable only via owner-guarded admin RPC `admin_moderate_artist_profile(p_artist_id, 'verify_artist' | 'unverify_artist')`.
- **Card Badges (`app/components/ArtistCard.tsx`):**
  - Genuine Verified Artist: Prominent emerald badge (`bg-emerald-50 text-emerald-800 border-emerald-300`) with checkmark icon, accessible text, and tooltip explaining platform identity verification.
  - Unverified Published Artist: Distinct neutral zinc badge (`bg-zinc-100 text-zinc-700 border-zinc-200`) with dot icon and tooltip indicating unverified community profile status.
  - Sample Profile: Amber badge (`bg-amber-50 text-amber-800 border-amber-200`) explicitly labeling demo cards.
- **Demo Data Hardening (`lib/data/demoArtists.ts`):** All demo profiles (`demo-1`, `demo-2`, `demo-3`, `demo-6`) that formerly had `is_verified: true` are updated to `is_verified: false` so demo cards never falsely appear verified.
- **Artist Profile Detail Page (`app/artists/[slug]/page.tsx`):**
  - Hero image badge overlay and stage name heading badge.
  - Verification scope advisory notice stating platform verification confirms identity and profile criteria but does not guarantee performance quality, safety, or suitability.
- **Directory Filtering (`lib/data/artists.ts`, `app/artists/page.tsx`, `app/components/DirectoryFilters.tsx`):**
  - Query parameter `verifiedOnly=true` supported.
  - Top action pill button "Verified Only" with active toggle state.
  - Filter modal option for "All Artists" vs "Verified Only".
  - Preserved in URL pagination and search reset.
- **Artist Workspace (`app/dashboard/artist/page.tsx`, `app/dashboard/artist/edit/page.tsx`):**
  - Displays emerald "Verified Artist" or neutral "Not Verified" badge so artists are fully informed of their public marketplace visibility.

### 24.3 Part B: Individual Booking Support Architecture Plan
- **Role Model Extension:** Add `individual` to `public.profiles.role` check constraint (`role IN ('artist', 'business', 'individual', 'admin')`).
- **Registration Flow:** Provide `/signup?role=individual` with clean form (Name, Email, Phone, City). Handled by `handle_new_user()` security definer trigger.
- **Client Workspace:** Provide `/dashboard/client` showing sent enquiries, status badges, clarification messaging, and cancellation/withdrawal.
- **Data Model:** Add `client_id UUID REFERENCES public.profiles(id)` and `requester_type TEXT NOT NULL CHECK (requester_type IN ('business', 'individual'))` to `public.booking_enquiries`, retaining `business_id` for 100% backward compatibility.
- **RPC & RLS:** Extend `submit_booking_enquiry` and related RPCs to accept `role = 'individual'`, enforcing the identical 5-enquiries-per-hour rate limit.
- **Strict Non-Binding Guardrails:** No payments, no escrow, no binding contracts, no automated booking. Everything remains an exploratory expression of interest.

---

## 25. Phase 5.2A — Verified Artist Feature Live Netlify Release (2026-11-24)

### 25.1 Authorized Scope & Deployment Metadata
- **Owner Authorization:** Granted on 2026-11-24 for Phase 5.2A (Verified Artist Visibility & Directory Filtering).
- **Target Remote Branch:** `origin/master` (Target repo: `github.com/Business1301/the-artist-network.git`).
- **Live Target Website:** `https://artist-net-v1.netlify.app`.
- **Pre-Push Remote Baseline:** `85df6f9`.
- **Deployed Commit:** `771b1bb` (encompassing `4836cbb` UI feature and `771b1bb` migration filename reconciliation).
- **Push Method:** Fast-forward only (`85df6f9..771b1bb`), 0 merge commits, no force-push.
- **Supabase Database Project:** `jmwkvrghquqqsfwierpj`.
- **Database Status:** ZERO SQL executed during release. Remote database state strictly preserved.

### 25.2 Pre-Deployment Quality Gates (All Passed)
- `npx tsc --noEmit`: 0 errors.
- `npm run lint`: 0 errors.
- `npm run build`: 22/22 routes rendered cleanly.
- `npm audit --omit=dev`: 0 vulnerabilities.
- Focused acceptance suite (`scratch/test_verified_artist_acceptance.mjs`): 8/8 PASS.
- Live Storage upload & CDN retrieval suite (`scratch/verify_e2e_upload.mjs`): PASS.

### 25.3 Migration Ledger Reconciliation
- Reconciled Storage RLS migration filename to `supabase/migrations/20261124061326_artist_media_storage_rls.sql` matching the exact remote ledger version `20261124061326` recorded in `supabase_migrations.schema_migrations`.
- Confirmed Netlify build does not run Supabase CLI migrations (`netlify.toml` executes `npm run build` only).

### 25.4 Live Post-Deployment Verification (HTTP 200 OK)
Verified on `https://artist-net-v1.netlify.app`:
1. `/` (Homepage): HTTP 200 OK ✅
2. `/artists` (Directory): HTTP 200 OK; renders "Verified Only" toggle button and "Not Verified" badges on real unverified published artists ✅
3. `/artists?verifiedOnly=true`: HTTP 200 OK; renders graceful empty state matching 0 verified artists in live database ✅
4. `/artists/[slug]`: HTTP 200 OK; renders verification badge on hero overlay, stage name heading, and legal verification scope advisory notice ✅
5. `/login` & `/signup`: HTTP 200 OK; role-aware authentication entry points fully operational ✅
6. Supabase RLS on `booking_enquiries`: Strict isolation intact (anonymous read blocked: `permission denied for table booking_enquiries`) ✅
7. Supabase Storage: Public CDN image serving active ✅

### 25.5 Phase 5.2B Safety Hold
Individual Booking database migration and UI implementation remain strictly on hold for platform owner review.
- No Individual account roles created.
- Legacy Business booking compatibility trigger prepared in specification.
- Additive versioned RPC (`submit_booking_enquiry_v2`) prepared in specification.
- Recovery freeze mode and `ON DELETE RESTRICT` data retention safeguards prepared.

---

## 26. Phase 5.2A — Admin Artist Verification Management (2026-11-24)

### 26.1 Motivation & Root Cause
Phase 5.2A deployed public Verified Artist badges, but the admin interface lacked obvious controls to verify or unverify artists. Root causes:
1. **Admin dashboard KPI card** for Published Artists linked to `/artists` (the public directory) rather than the admin applications view, and the Verified Badges card had no actionable link at all.
2. **Applications table** had no dedicated "Verification Status" column — verification was indicated only by a tiny `✓` icon inside the artist name cell.
3. **Verify/Unverify buttons** were buried at the bottom of a secondary slide-over detail drawer, invisible unless the admin already opened an individual artist's review panel.
4. **No direct row-level actions** for published artists: a single `Review →` button per row was the only entry point to any action.
5. **No sub-filter** to isolate "Unverified Published Artists" or "Verified Artists" without scrolling through all profiles.

### 26.2 Changes Implemented

#### `app/actions/admin.ts` (Server Actions)
- Added `revalidatePath("/artists/[slug]", "page")` and `revalidatePath("/")` to **all six** admin moderation actions: `approveArtistApplication`, `rejectArtistApplication`, `verifyArtistApplication`, `unverifyArtistApplication`, `suspendArtistProfile`, `reinstateArtistProfile`.
- Ensures that any moderation decision (approve, verify, suspend, etc.) immediately invalidates the artist's public profile page and the homepage, in addition to `/admin`, `/admin/applications`, `/admin/audit-logs`, and `/artists`.

#### `app/admin/page.tsx` (Admin Dashboard Overview)
- **Header**: Added prominent `🛡️ Manage Verification` button linking directly to `/admin/applications?status=published&verified=false` (shows only unverified published artists).
- **Published Artists KPI card**: Updated footer link from `/artists` (public directory) to `/admin/applications?status=published` with label "Manage published →". Retained "Live directory ↗" as a secondary link.
- **Verified Badges KPI card**: Added actionable footer link "Review unverified →" pointing to `/admin/applications?status=published&verified=false`. Changed percentage label from verbose string to compact "X% verified" format.

#### `app/admin/applications/page.tsx` (Applications Route)
- Updated `searchParams` type to `Promise<{ review?: string; status?: string; verified?: string }>`.
- Passes `initialStatusFilter` and `initialVerifiedFilter` props to `ApplicationsManager`, enabling URL-driven deep-linking from the Admin Dashboard KPI cards.

#### `app/components/ApplicationsManager.tsx` (Core Admin UI — Complete Rewrite)
Full rewrite of the 705-line component, now 757 lines, with:

1. **URL-driven state initialization**: `initialStatusFilter` and `initialVerifiedFilter` props set the initial tab and sub-filter from URL `searchParams` (e.g. `?status=published&verified=false` pre-selects "Published > Unverified").

2. **Verification Sub-filter Pills**: When viewing "Published" or "All" artists, three pill buttons appear below the status tabs:
   - "All Published (N)" — shows all published regardless of verification
   - "🛡️ Needs Review (N)" — shows only unverified published artists
   - "✓ Verified Only (N)" — shows only verified published artists

3. **New "Verification Status" table column**: Each row now shows a clear `✓ Verified` emerald/purple badge or `● Not Verified` neutral badge, alongside the existing Profile Status column.

4. **Direct row-level actions for published artists**: The single `Review →` button is replaced with three inline actions:
   - `Live ↗` — opens the artist's public profile in a new tab
   - `🛡️ Verify` or `Unverify` — opens the appropriate confirmation modal
   - `Review →` — opens the existing detailed drawer for full portfolio inspection

5. **Verify Artist Confirmation Modal** (required before granting verification):
   - Shows artist summary card with public profile link
   - Displays the "Verification Scope Advisory Notice" (matches Phase 5.2A wording)
   - Requires three administrator affirmation checkboxes (all required):
     - Stage identity and profile ownership confirmed
     - Portfolio media and social links inspected
     - Profile complies with community guidelines
   - "Confirm & Grant Verified Badge" button is disabled until all three are checked

6. **Revoke Verification Confirmation Modal**: Clear single-step confirmation explaining the artist remains published (not removed) but loses the Verified badge.

7. **Global dismissible notification banner**: Replaces the inline modal-only notice; success/error messages now appear at the top of the manager and can be dismissed.

8. **Existing features fully preserved**: Suspend, Reinstate, Approve, Reject, detail drawer, portfolio review, audit log references, and all existing handler logic unchanged.

### 26.3 Authorization & Security Analysis

| Check | Result |
|---|---|
| `requireAdmin()` calls `auth.getUser()` + `public.profiles` DB query | ✅ PASS |
| `verifyArtistApplication` calls `requireAdmin()` before any DB access | ✅ PASS |
| `unverifyArtistApplication` calls `requireAdmin()` before any DB access | ✅ PASS |
| Both actions route through `admin_moderate_artist_profile` RPC only | ✅ PASS |
| No `SERVICE_ROLE_KEY` in any client-exposed file | ✅ PASS |
| Verify/Unverify UI gated to `profile_status === "published"` only | ✅ PASS |
| Anonymous RPC calls `admin_moderate_artist_profile` → PostgreSQL `42501` | ✅ PASS |
| Anonymous direct `UPDATE is_verified` on `artist_profiles` → RLS silent block (value unchanged) | ✅ PASS |
| `admin_audit_logs` inaccessible to anonymous users | ✅ PASS |
| UUID format validation on `artistId` before DB query | ✅ PASS |
| `admin.ts` has `"use server"` directive | ✅ PASS |
| All 3 confirmation checklist items required before verify submission | ✅ PASS |
| Separate confirmation dialog for unverification | ✅ PASS |
| Authenticated Artist/Business role DENY | 🔶 BLOCKED (no test credentials in env; enforced via `requireAdmin()` server guard) |
| Authenticated Individual DENY | 🔶 BLOCKED (Phase 5.2B role not yet implemented) |

### 26.4 Cache Revalidation Coverage
All six admin moderation server actions now revalidate:
- `/admin` — Overview page KPI metrics
- `/admin/applications` — Application list
- `/admin/audit-logs` — Audit trail
- `/artists` — Public directory listing
- `/artists/[slug]` (page segment) — Individual public profile pages
- `/` — Homepage (FeaturedArtists, hero counters)

### 26.5 Test Results
- **Security test suite** (`scratch/test_admin_verification_ux.mjs`): **48 PASS, 0 FAIL, 3 BLOCKED** (blocked = no test credentials; authorization enforced by static code analysis).
- **Verified artist acceptance suite** (`scratch/test_verified_artist_acceptance.mjs`): **8/8 PASS**.
- `npx tsc --noEmit`: **0 errors**.
- `npm run lint`: **0 errors, 49 pre-existing warnings** (all in pre-existing `<img>` and scratch file unused vars — none in modified files).
- `npm run build`: **22/22 routes — all clean**.
- `npm audit --omit=dev`: **0 vulnerabilities**.

### 26.6 Deployment Status
- **Local commit**: `feat(admin): improve artist verification management and cache refresh`
- **Origin/master pushed:** `771b1bb..c4dcb38` fast-forward — 2026-11-24T08:16:46 UTC
- **GitHub remote HEAD:** `c4dcb38`
- **Netlify auto-deploy:** Triggered automatically; all 7 HTTP routes returned 200 OK post-deployment
- **Live website:** https://artist-net-v1.netlify.app
- **NO SQL executed, no database schema changes, no live artist records modified.**
- **Admin verification controls accessible only to authenticated admin sessions (SSR auth guard confirmed: unauthenticated visitors receive login redirect).**

---

## 27. Phase 5.2B — Individual Booking Accounts & Enquiries (Local Implementation)

### 27.1 Overview
Implemented local architecture, components, and UI to allow ordinary individuals to create accounts and send structured non-binding booking enquiries to published artists without registering as businesses or venues.

Four platform roles are now fully supported:
- `artist` (`/dashboard/artist`)
- `business` (`/dashboard/restaurant`)
- `individual` (`/dashboard/client`)
- `admin` (`/admin`)

### 27.2 Implemented Architectural Components & Database Compatibility Corrections
1. **Database Migration File Prepared (Review-Only):**
   - File: `supabase/migrations/20261125000000_individual_booking.sql`
   - **Task 1: Requester Integrity Enforcement**: Enforced column-level `NOT NULL` on `requester_id` and `requester_type`. Updated `booking_enquiries_requester_check` constraint with explicit `requester_id IS NOT NULL AND requester_type IS NOT NULL` to eliminate PostgreSQL UNKNOWN evaluation bypass. Ensured backfill executes before NOT NULL and CHECK constraints are attached. Added explicit NULL guard in `populate_legacy_requester()` trigger function.
   - **Task 2: Shared concurrency protection**: Unified advisory lock key namespace to `'tan_enq_biz:' || v_requester_id::text` between v1 and v2, preventing lock hash collision/fragmentation between concurrent submissions.
   - **Task 3: Preserved Duplicate Prevention**: Verified and preserved the strict duplicate check across same requester, target artist, and event date in `submit_booking_enquiry_v2`, preventing different `event_type` values from bypassing the duplicate rule.
   - **Task 4: Guest count persistence & robust validation**: Added `guest_count INTEGER CHECK (guest_count IS NULL OR (guest_count > 0 AND guest_count <= 100000))` column and `p_guest_count` parameter. Hardened Zod schema with 17 edge cases (handles missing, null, empty, valid numeric strings, trims, rejects zero/negatives, decimals, > 100,000, and non-numerics). Traced and persisted end-to-end.
   - **Task 5: Foreign key cascade analysis & forward recovery**: Analyzed foreign key dependency chain (`ON DELETE CASCADE` on requester/artist/business profiles vs audit events). Documented deliberate data-retention options (soft-delete vs archival vs hard delete). Replaced destructive column drops with safe non-destructive forward recovery procedure.
   - **Task 6: Standardized withdrawal**: Updated `withdraw_booking_enquiry_v2` and exported `canWithdrawStatus` helper permitting withdrawal from both open states and non-binding `'interested'` state, blocking only if `'declined'` or already `'withdrawn'`.
   - **Task 7: Security hardening**: Enforced `SECURITY DEFINER SET search_path = ''` on `handle_new_user()` auth trigger and all versioned RPCs. Explicitly verified caller role against `public.profiles.role` (fail-closed, never trust metadata). Revoked execute from PUBLIC and anon.
2. **Server-Side Auth Guard:**
   - File: `lib/auth/client.ts` (`requireClient()`) verifies user session and queries `public.profiles.role === 'individual'`.
   - `lib/auth/redirect.ts`: maps `individual` to `/dashboard/client`.
   - Cross-role guards updated in `requireBusiness()`, `requireArtist()`, and `requireAdmin()`.
3. **Client Dashboard:**
   - Files: `app/dashboard/client/layout.tsx` (server guard) and `app/dashboard/client/page.tsx` (client view).
   - Features: Sent enquiry list, guest count display, status metrics, clarification reply dialog, withdrawal confirmation via `canWithdrawStatus`, and prominent non-binding legal notices.
4. **Shared Booking Enquiry Form:**
   - File: `app/components/BookingEnquirySection.tsx` updated with optional `numberOfGuests` input, custom messages, and direct links for both Individual and Business users.
5. **Artist Inbox Integration:**
   - File: `app/components/ArtistEnquiriesInbox.tsx` displays distinct badges (`👤 Individual Client` vs `🏢 Business / Venue`) and guest count chip (`👥 {guest_count} Guests`) for incoming enquiries.
6. **Business Enquiries Panel:**
   - File: `app/components/BusinessEnquiriesPanel.tsx` updated with `canWithdrawStatus` and guest count display.
7. **Role-Aware Navigation:**
   - `Navbar.tsx` and `Footer.tsx` updated with `👤 My Enquiries` link, custom styling, and mobile drawer support.

### 27.3 Verification & Quality Gates
- `npx tsc --noEmit`: 0 errors.
- `npm run lint`: 0 errors (0 new warnings; 78 pre-existing warnings in `<img>` and legacy scratch scripts).
- `npm run build`: 23/23 routes clean (Exit 0).
- `npm audit --omit=dev`: 0 vulnerabilities.
- Automated Test Suite (`scratch/test_phase_52b_individual.mjs`): **76 PASSED, 0 FAILED**.
- Local Git Commits: `45c292e`, `1b3ec32`, `50ff99c`, `8d5d210`, `19ee393`.

---

## 28. Phase 5.2B Isolated Staging Execution & Integration Verification

### 28.1 Staging Environment & Security Controls
- **Staging Project Ref:** `iqlbftywtueoozmfjjgy` (Name: `tan-staging-phase52b`)
- **Staging Host:** `db.iqlbftywtueoozmfjjgy.supabase.co:5432`
- **Protected Production Project:** `jmwkvrghquqqsfwierpj` — **ZERO writes, ZERO migrations, ZERO data modified (strictly protected by hardcoded safety shields)**.
- **Credential Storage:** Isolated in `.env.staging.local` (verified Git-ignored).

### 28.2 SQL Corrections Applied & Empirically Verified
- **Issue:** PostgreSQL does not provide a schema-qualified `pg_catalog.coalesce()` function; `COALESCE` is a core SQL syntax special form.
- **Empirical Test:** Live execution on staging returned `function pg_catalog.coalesce(text, unknown) does not exist`.
- **Correction:** Replaced schema-qualified `pg_catalog.coalesce(...)` with standard bare `COALESCE(...)` in `supabase/migrations/20261125000000_individual_booking.sql` (lines 57–59). Other schema-qualified functions (`btrim`, `now`, `hashtext`, `char_length`, `split_part`, `pg_advisory_xact_lock`) were empirically confirmed valid.

### 28.3 Incremental Baseline Migration Sequence (All 10 Applied & Verified)
1. `M1: 20261031_init_auth_schema.sql` — `profiles`, `business_profiles`, auth triggers, base RLS.
2. `M2: 20261101_artist_profiles_and_portfolio.sql` — `artist_profiles`, `portfolio_items`, slug generator, protection triggers.
3. `M3: 20261101_admin_system.sql` — `is_admin()`, `admin_audit_logs`, `admin_moderate_artist_profile()`.
4. `M4: 20261112_artist_calendar.sql` — `artist_calendar_events`, calendar RPCs.
5. `M5: 20261112_artist_technical_requirements.sql` — `technical_requirements` column.
6. `M6: 20261112_prevent_past_calendar_events.sql` — Past event booking prevention.
7. `M7: 20261112_self_publish.sql` — Self-publish rules, suspension check, publication trigger.
8. `M8: 20261117_booking_enquiries.sql` — Phase 5.1 Business booking schema & RPCs.
9. `M9: 20261124061326_artist_media_storage_rls.sql` — Storage RLS for `artist-media` bucket.
10. `M10: 20261125000000_individual_booking.sql` — Phase 5.2B Individual Booking migration.

### 28.4 Phase 5.1 Business Baseline Smoke Test
- Verified legacy 7-argument `submit_booking_enquiry` RPC execution with synthetic business & published artist accounts.
- Confirmed enquiry row persistence in `public.booking_enquiries`.
- Confirmed immutable audit entry in `public.booking_enquiry_events` (`action: 'submitted', actor_role: 'business'`).
- Confirmed unauthenticated anonymous requests are blocked with error `42501` (`permission denied for table booking_enquiries`).

### 28.5 Phase 5.2B Database Integration Tests (16 of 16 PASSED)
All 16 scenarios executed with real JWT-authenticated synthetic accounts on staging:
1. **T1 — Legacy Business RPC Compatibility:** `submit_booking_enquiry` (7 args) populates `requester_id = business_id` and `requester_type = 'business'`. [PASS]
2. **T2 — Concurrency Lock Collision Prevention:** Concurrent submissions serialize on user advisory lock; duplicate open date rejected. [PASS]
3. **T3 — Advisory Lock Key Namespace Compatibility:** `submit_booking_enquiry` (v1) vs `submit_booking_enquiry_v2` (v2) concurrent submissions on identical dates serialize without deadlock and reject the duplicate. [PASS]
4. **T4 — v2 Business Submission:** `submit_booking_enquiry_v2` populates matching `business_id` and `requester_id`, `requester_type = 'business'`, and persists `guest_count = 50`. [PASS]
5. **T5 — v2 Individual Submission:** `submit_booking_enquiry_v2` populates `business_id IS NULL`, `requester_id = auth.uid()`, and `requester_type = 'individual'`. [PASS]
6. **T6 — Guest Count Persistence:** Persists integer `500` accurately in `public.booking_enquiries.guest_count`. [PASS]
7. **T7 — Guest Count Validation Boundaries:** RPC parameter validation rejects non-positive (`0`) guest counts with error `23514`. [PASS]
8. **T8 — Business Requester Integrity Constraint:** Direct insert with mismatched `business_id != requester_id` strictly rejected by `booking_enquiries_requester_check`. [PASS]
9. **T9 — Individual Requester Integrity Constraint:** UPDATE attempting to set non-NULL `business_id` on individual enquiry strictly rejected by `booking_enquiries_requester_check`. [PASS]
10. **T10 — Idempotent Historical Backfill:** All historical enquiries have 0 NULL `requester_id` rows; legacy enquiry correctly backfilled. [PASS]
11. **T11 — Withdrawal from 'interested' State:** Permitted via `withdraw_booking_enquiry_v2` from non-binding terminal state. [PASS]
12. **T12 — Withdrawal Rejection When Already Declined:** Strictly blocked with error `23514` ("already declined by the artist"). [PASS]
13. **T13 — Withdrawal Idempotence on Withdrawn Status:** Repeated withdrawal call is a safe, idempotent no-op. [PASS]
14. **T14 — Account Deletion Cascade (Business):** Deleting business user cascades to remove associated enquiries cleanly. [PASS]
15. **T15 — Account Deletion Cascade (Individual):** Deleting individual user cascades to remove associated enquiries cleanly. [PASS]
16. **T16 — Cross-Tenant RLS Isolation:** Individual user cannot select Business enquiries; Business user cannot select Individual enquiries. [PASS]

### 28.6 Teardown & Quality Gates
- **Synthetic Account Cleanup:** All synthetic test users deleted via admin API; remaining test enquiries in staging: `0`.
- `npx tsc --noEmit`: 0 errors.
- `npm run lint`: 0 errors.
- `npm run build`: 23/23 routes compiled cleanly.
- **Git Commit:** `19ee393` (`fix(phase-5.2b): replace invalid pg_catalog.coalesce with bare COALESCE and verify staging migrations`).
- **Production Gate:** Strictly stopped for owner review — NO production push, NO deployment.

---

## 29. Phase 5.2B — Controlled Production Database Release & Live Launch (2026-11-25)

### 29.1 Backup & Restoration Verification Gate (Option A)
- **Target Production Project:** `jmwkvrghquqqsfwierpj` (`db.jmwkvrghquqqsfwierpj.supabase.co:5432`, PostgreSQL 17.11)
- **Logical Backup:** Created custom-format (`-Fc`, `--compress=9`) backup across `public`, `auth`, `storage`, and `supabase_migrations` using `pg_dump` (17.2).
- **Authenticated Encryption & Key Separation:** Encrypted archive with `AES-256-GCM` at `C:\Users\mohit\.tan_secure_backups\tan_prod_backup_20261124184235.dump.enc` (SHA-256 `da9007797c30c14ed378d42d7cfe90fc905a528ed5d05f3cf330cb036cd86dca`) with isolated 256-bit key in `C:\Users\mohit\.tan_vault_keys\tan_prod_backup_20261124184235.key`. Unencrypted raw dump cryptographically overwritten and deleted after verification.
- **Isolated Restoration Test:** Restored into a disposable local PostgreSQL 17.2 cluster (`127.0.0.1:54322`), verifying 42 enquiries, 119 events, 13 profiles, 13 `auth.users`, foreign-key integrity, 4 legacy RPCs, and 1 ledger row; temporary cluster destroyed immediately after assertions passed.

### 29.2 Migration Normalization & Production SQL Execution
- **Local Migration History Normalized (Committed in `a1952b7`):** Relocated `supabase/migrations/20261112_artist_calendar_rollback.sql` to `supabase/archive/` and normalized the 8 historical migration filenames to unique 14-digit timestamps (`20261031000000` through `20261117000000`).
- **Production Runner:** Executed `node scratch/run_production_release.mjs` (Exit 0, migration applied in 371ms inside `BEGIN ... COMMIT`).
- **Ledger Reconciliation & Recording:** Reconciled the 8 historical migrations (`ON CONFLICT (version) DO NOTHING`), preserved `20261124061326` (`artist_media_storage_rls`, `created_by=mohitrawat6232@gmail.com`), and registered `20261125000000` (`individual_booking`) as row 10 of 11 in `supabase_migrations.schema_migrations`.

### 29.3 Post-Migration Verification Summary
- **Data Preservation:** Pre/post SHA-256 fingerprints of all 42 enquiries and 119 audit events matched 100% (`withdrawn: 22`, `interested: 12`, `declined: 5`, `submitted: 2`, `seen: 1`). Zero orphan foreign keys.
- **Historical Backfill:** All 42 Business enquiries populated with `requester_id = business_id`, `requester_type = 'business'`, `guest_count IS NULL`, and 0 NULL requester values.
- **Schema & Constraints Active:** `business_id` nullable; `requester_id` and `requester_type` `NOT NULL`; `booking_enquiries_requester_check`, `booking_enquiries_requester_type_check`, `booking_enquiries_guest_count_check`, `profiles_role_check` (includes `'individual'`), and `booking_enquiry_events_actor_role_check` (includes `'individual'`) active.
- **Triggers & Indexes Active:** `on_auth_user_created` (`auth.users`) and `trg_populate_legacy_requester` (`booking_enquiries`) enabled; 4 new requester/partial-quota indexes created.
- **RPCs & RLS Security:** All 4 legacy Phase 5.1 RPCs and all 3 new Phase 5.2B v2 RPCs verified `SECURITY DEFINER`, `search_path = ""`, executable only by `authenticated`, `postgres`, and `service_role`. RLS enabled on `booking_enquiries` (4 SELECT policies) and `booking_enquiry_events` (2 SELECT policies).

### 29.4 Booking Table Privilege Hardening (`20261125120000`) & Production Release
- **Security Hardening Migration:** Applied `supabase/migrations/20261125120000_revoke_booking_extra_privileges.sql` to production via `scratch/run_production_grant_hardening.mjs`.
- **Verified Client Privileges:** Revoked unnecessary `TRUNCATE`, `TRIGGER`, and `REFERENCES` privileges so `PUBLIC` and `anon` hold 0 grants and `authenticated` holds strictly `SELECT` on `public.booking_enquiries` and `public.booking_enquiry_events`.
- **Final Ledger:** Registered `20261125120000` (`revoke_booking_extra_privileges`) as row **11 of 11** in `supabase_migrations.schema_migrations`.
- **Deployed Commit (`origin/master`):** `a1952b7893bd8764dcd6763437d6e048781e48c5` (`a1952b7`) pushed fast-forward (`c4dcb38..a1952b7`).

### 29.5 Phase 5.2B Status: LIVE (Post-Launch Acceptance Summary)
- **Live Website:** `https://artist-net-v1.netlify.app` confirmed publishing Netlify Deploy ID `6b05e3adda7c31142569f2c3` (`commit_ref: a1952b7893bd8764dcd6763437d6e048781e48c5`, `state: ready`, `published_at: 2026-11-24T19:24:06.494Z`).
- **Live Routes & Dashboards Verified (Read-Only):** All 18 public routes (`HTTP 200`), Individual signup/booking/guest-count UI markers in compiled client JS, Business (`/dashboard/restaurant`) and Artist (`/dashboard/artist`, `/edit`, `/calendar`) SSR dashboards via authorized existing test accounts, anonymous table block (`42501`), and `42` enquiries / `119` events confirmed intact.
- **Flagged Test/Demo Published Artists (Owner Review Pending):** `Published Test Singer` (`published-test-singer`, verified), `test mohit` (`test-mohit`, verified), and `Test` (`test`, unverified) remain published on `/artists` (alongside `DJ Rohit Mix`).
- **Outstanding / Incomplete Checks:**
  1. Real authenticated Individual E2E acceptance test in production remains **outstanding** (`0` `'individual'` users exist in production; synthetic creation prohibited; previously passed on staging `iqlbftywtueoozmfjjgy`).
  2. Interactive Chrome DevTools DOM/click check not run (`DevToolsActivePort` unavailable on host).
  3. Netlify runtime function logs and Supabase Dashboard Logs Explorer not accessible via CLI (`supabase_mcp` unsigned, `auth.audit_log_entries` table holds `0` rows).

---

## 30. Urgent Artist Session, URL Token, Cache & Role Hardening Fix (2026-11-27)

### 30.1 Incident Investigation & Staging Reproduction (`iqlbftywtueoozmfjjgy`)
- **Paused Phase 6A** to investigate reported cross-session Artist authentication when opening a copied Artist link in a separate/incognito session.
- **Browser & HTTP Reproduction Results (Local Production Build targeting Staging):**
  - Fresh incognito (with all prior incognito windows closed, both CDP `Target.createBrowserContext` and `msedge.exe --inprivate`), separate browser profile, different browser (`chrome.exe`), Business user, Individual user, and raw HTTP anonymous requests did **not** inherit an Artist cookie session from `/dashboard/artist`, `/dashboard/artist/edit`, `/dashboard/artist/calendar`, `/artists/[slug]`, or `/` (`cookies=[]`, zero leaked private enquiries or unpublished drafts).
  - Opening links inside another tab of the **same** browser profile (or an incognito window when prior incognito windows remain open) shares the browser profile's cookie jar by standard browser behavior.
- **Concrete Vulnerabilities & Hardening Gaps Uncovered:**
  1. **Unstripped Bearer Tokens in URLs / Missing Auth Callback Route:** `signUpAction` and `resetPasswordAction` omitted callback redirects, the app lacked `/auth/callback` and `/auth/reset-password`, `createBrowserClient` defaulted to `detectSessionInUrl: true`, Supabase recovery/implicit links redirected to `/#access_token=...&refresh_token=...` without clearing the URL fragment in `@supabase/ssr` PKCE mode, and `ShareArtistButton` copied raw `window.location.href` (including query strings/hash fragments).
  2. **CDN/Proxy Caching Header & Protected PPR Shell Gaps:** `lib/supabase/proxy.ts` did not attach anti-caching headers or block unauthenticated `/dashboard/*` and `/admin/*` requests at the proxy boundary, allowing anonymous HTML GETs to receive HTTP `200` postponed PPR shells (`Loading artist workspace...`) and `RSC: 1` `307` redirects to carry `cache-control: no-cache` without `private`, `no-store`, `CDN-Cache-Control`, `Netlify-CDN-Cache-Control`, or `Vary: Cookie`.
  3. **Missing Role Verification in Artist Server Actions:** `app/actions/artist.ts` verified `supabase.auth.getUser()` without checking `public.profiles.role === 'artist'` (`app/actions/calendar.ts`, `enquiries.ts`, and `admin.ts` already enforced `public.profiles.role`). Direct Staging PostgREST `INSERT` as a synthetic Business user onto `artist_profiles` showed DB RLS `Artists can insert their own profile` relies on `auth.uid() = id` without `profiles.role = 'artist'`.
  4. **Incomplete Logout Cookie Teardown & Client State:** `signOutAction()` could return success without expiring `sb-*` cookies if remote revoke failed, `Navbar` / `AdminNavbar` performed soft `router.push()` rather than full cache-clearing navigation, and `Navbar` / `LoginClient` / `SignUpClient` persisted full `CurrentUser` JSON (including `email` and `id`) in `localStorage` (`tan_auth_user`).

### 30.2 Security Fixes Implemented (Pending Owner Production Approval)
- `lib/supabase/proxy.ts`: Enforces `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`, `CDN-Cache-Control: no-store`, `Netlify-CDN-Cache-Control: no-store`, `Pragma: no-cache`, and `Vary: Cookie`; redirects unauthenticated or invalid-cookie `/dashboard/*`, `/admin/*`, and `/auth/reset-password` requests (`GET`/`HEAD`) immediately with `HTTP 307 -> /login?redirectTo=...`; strips URL credential query parameters (`access_token`, `refresh_token`, `provider_token`, `provider_refresh_token`); and routes Site-URL fallback `?code=` / `?token_hash=` params cleanly to `/auth/callback`.
- `next.config.ts`: Adds explicit `no-store`, `CDN-Cache-Control`, `Netlify-CDN-Cache-Control`, `Pragma`, and `Vary: Cookie` headers for `/dashboard/:path*`, `/admin/:path*`, `/auth/:path*`, `/login`, and `/signup`.
- `lib/supabase/client.ts`: Configures `auth: { detectSessionInUrl: false }` so browser JS never auto-consumes credentials from shareable URLs.
- `lib/auth/origin.ts` & `lib/auth/redirect.ts`: Pinned canonical site origin (`https://artist-net-v1.netlify.app` on Netlify/prod, loopback only locally) and control-character/same-origin checks so `Host`, `X-Forwarded-Host`, `Origin`, `Referer`, and URL parameters cannot control redirects.
- `app/auth/callback/route.ts` & `app/auth/reset-password/*`: Dedicated server-side PKCE/OTP verification handler returning single-use `303` redirects without URL tokens (`redirectType === 'recovery'` / `type === 'recovery'` -> `/auth/reset-password`), enforcing `public.profiles.role` routing and protected recovery password updates.
- `app/auth/actions.ts`: Pinned exact `${siteUrl}/auth/callback` (query-less) `emailRedirectTo` / `redirectTo` URLs in `signUpAction` / `resetPasswordAction` and guaranteed local deletion of all `sb-*` / `-auth-token` cookies inside `signOutAction`.
- `app/actions/artist.ts`: Enforces `requireArtistActionSession()` (`public.profiles.role === 'artist'`) across all 7 private/mutation artist actions and `isOwnerPreview` checks.
- `app/components/ShareArtistButton.tsx`, `app/components/AuthUrlSanitizer.tsx`, `app/layout.tsx`: Copies canonical `${origin}${pathname}` only and strips accidental token query/hash params on mount without authenticating.
- `app/components/Navbar.tsx`, `app/components/AdminNavbar.tsx`, `app/login/LoginClient.tsx`, `app/signup/SignUpClient.tsx`, `app/privacy/page.tsx`: Removes `tan_auth_user` `localStorage` PII persistence, purges stale storage, and uses `window.location.replace` / `window.location.assign` cleanly on auth state transitions.

### 30.3 Staging Verification & Status (Pending Production Auth Config Gate)
- `scratch/test_security_regression_task4.mjs` (12/12 PASS): Verified Artist access, unauthenticated `307` redirects, fresh incognito isolation, Chrome isolation, Business & Individual Server Action role denials, cross-Artist isolation, clean share URL + token stripping, `private, no-store` / `CDN-Cache-Control` / `Netlify-CDN-Cache-Control` / `Vary: Cookie` headers, complete cookie purge on logout, single-use `/auth/callback` signup/recovery + replay denial + hash token neutralization, and spoofed `Host` / `X-Forwarded-Host` / `Origin` / `Referer` / `next=//evil.com` resistance + PKCE reset cookie emission.
- `scratch/test_recovery_and_signup_e2e.mjs` (PASS): Proved installed `@supabase/ssr` + `@supabase/auth-js` `exchangeCodeForSession(code)` runtime return contains `redirectType: 'recovery'`; executed full browser PKCE password recovery flow against Staging `auth.flow_state` (`s256`, `recovery`) -> `/auth/callback?code=...` -> `/auth/reset-password` -> UI password update -> old password failure / new password login -> recovery code replay rejection; verified `type=signup` OTP email confirmation flow + replay rejection (`mailer_autoconfirm=false` on Staging; production GoTrue `/auth/v1/settings` reports `mailer_autoconfirm=true`).
- `scratch/test_auth_flows_deferred_email_staging.mjs` (15/15 PASS) & `scratch/run_staging_security_tests.mjs` (12/12 PASS) & `scratch/test_application_flows_staging.mjs` (10/10 PASS): Confirmed full deferred-email compatibility (UI form validation, GoTrue signup fallback confirmation `/?token_hash=&type=signup`, 4-role login/wrong-password check, logout cleanup, same-browser PKCE recovery `/?code=` fallback, cross-browser PKCE fail-closed guard, fragment stripping) and zero residual synthetic fixtures on Staging (`iqlbftywtueoozmfjjgy`).
- **Known Deferred-Email Limitation:** Password recovery initiated in one browser works end-to-end when the email link is opened in that same browser (via PKCE `/auth/callback` or root `/?code=` fallback), but **cannot complete in a different browser or device** (`AuthPKCECodeVerifierMissingError` fails closed safely to `/login?unauthorized=true&reason=invalid_or_expired_link`) until the deferred email-link template work (`token_hash`) is completed later.
- **Production Status:** **STOPPED at Pre-Deployment Gate (#1/#2 & Condition #6)** — Email templates and Confirm Email remain untouched per owner decision; awaiting owner confirmation from Supabase Dashboard (`jmwkvrghquqqsfwierpj` -> Authentication -> URL Configuration) that `Site URL` is `https://artist-net-v1.netlify.app` and `https://artist-net-v1.netlify.app/auth/callback` is allowlisted (plus Netlify CLI login or Dashboard deploy verification readiness) before committing, pushing `master`, or deploying to Netlify.

---

## 31. Phase 6B Audit, Architecture Plan & Development Gate (2026-11-28 — Planning Only)

### 31.1 Part F Read-Only Audit ("Post a Gig" & Opportunities)
- **Business Dashboard (`app/dashboard/restaurant/page.tsx`):** Inspected `+ Post Gig Requirement` (`showRequirementModal`, `requirementSuccess`, `{/* Requirement Posting Modal (Demo) */}`) — confirmed 100% client-side UI mockup using uncontrolled `<input>` `defaultValue` strings and toggling a 5-second local banner (`"✓ Live requirement posted to talent directory! (UI Demonstration)"`) with zero DB writes or Server Actions. `lineup` (`mockLineup`) and `shortlist` (`mockSavedArtists`) are also static placeholders; only the `enquiries` tab (`getBusinessEnquiriesAction`, `BusinessEnquiriesPanel`) is DB-backed (`public.booking_enquiries`).
- **Opportunities Page (`app/opportunities/page.tsx`, `app/components/OpportunitiesClient.tsx`):** Confirmed static `sampleOpportunities` array (6 demo entries) with non-functional demo buttons.
- **Staging Schema Check (`iqlbftywtueoozmfjjgy`):** Verified only 8 `public` tables exist (`admin_audit_logs`, `artist_calendar_events`, `artist_profiles`, `booking_enquiries`, `booking_enquiry_events`, `business_profiles`, `portfolio_items`, `profiles`) and 1 storage bucket (`artist-media`). Zero legacy gig records exist anywhere in the schema.

### 31.2 Final Approved Phase 6B Architecture (v3 Plan — Gate-Locked Pending Security Release)
- **Plan Artifact:** `PHASE_6B_IMPLEMENTATION_PLAN.md` (v3 — Design Approved), incorporating all 8 initial corrections plus the 3 final security sign-off requirements:
  1. **Immediate-Publish Business Gigs (Artist-Only):** Businesses post directly (`status = 'open'`, zero Admin pre-approval); Admin retains post-publication moderation. 5-layer isolation restricts Business Gigs strictly to DB `public.profiles.role = 'artist'` (anonymous visitors see `"Please log in as an Artist to see business gigs."`; `business` and `individual` non-owners blocked with zero metadata/SSR/CDN leaks).
  2. **Strict Public Performance Projection (`public_partner_performances`):** Zero `anon` or third-party `SELECT` access on `public.venue_performances` (private `venue_notes`, `artist_response_note`, `cancellation_reason`, `linked_*_id` stay participant + Admin only). Public `/partners/[slug]` `"Upcoming Performances"` reads exclusively from `public.public_partner_performances` containing public-only columns synced by trigger after explicit Artist confirmation.
  3. **Non-Circular RLS DAG:** Zero mutual `EXISTS` cycles between `business_gigs` and `business_gig_applications`; closed-gig applicant views use narrow `SECURITY DEFINER` RPCs (`SET search_path = ''`).
  4. **3-State Verification Separation & Neutral Category Default:** Independent states for `Registered Business`, `Verified Business` (Admin-only, optional for posting gigs), and `Official Partnered Business` (requires Verification + Admin `is_partner` + Business `partner_opt_in`). `business_profiles.business_category` defaults neutrally to `'general_business'` rather than `'restaurant'`.
  5. **Artist Browsing vs Application Eligibility:** All authenticated `role = 'artist'` users may browse Business Gigs (even unverified or draft); applying requires an existing `artist_profiles.profile_status = 'published'` profile with clear profile-completion explanation & `/dashboard/artist/edit` CTA.
  6. **Least-Privilege Database Grants (Staging Audited):** Verified `business_profiles` currently holds default `anon`/`authenticated` `DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE` privileges on Staging. Phase 6B migrations will explicitly run `REVOKE ALL ON TABLE ... FROM PUBLIC, anon, authenticated;` before granting strictly `SELECT` to `authenticated` across `business_profiles` and all Phase 6B tables (`SELECT` to `anon, authenticated` only on `partner_directory_profiles` & `public_partner_performances`), routing mutations through `SECURITY DEFINER` RPCs and verifying zero `TRUNCATE`/`TRIGGER`/`REFERENCES`/write privileges in `information_schema.table_privileges`.
  7. **Suspended Business Isolation:** `account_status = 'suspended'` immediately hides all the Business's gigs from Artist discovery, clears `/partners` & `public_partner_performances`, blocks gig creation/edits/applications/proposals/reviews (`42501`), preserves all existing applications & audit history, and prevents reinstated accounts from surfacing prior Admin-removed gigs.
  8. **Account Deletion, `ON DELETE RESTRICT` & Privacy Retention Policy:** Operational Phase 6B tables (`business_gigs`, `business_gig_applications`, `business_verification_applications`, `venue_performances`) enforce `ON DELETE RESTRICT` alongside unlinked snapshot IDs in `admin_business_audit_logs` — preventing silent cascading erasure. Hard account deletion remains disabled pending a separately approved retention workflow, with verification-document & personal-data retention rules documented in the v3 plan for `app/privacy/page.tsx` alignment during Phase 6B implementation.
- **Release Gate Blocker (Historical Pre-Work Note):** Previously held pending Production Security Release; **superseded on 2026-11-28** by owner authorization (`# THE ARTIST NETWORK — START PHASE 6B DEVELOPMENT NOW`) to isolate the security patch on a dedicated local branch first and develop Phase 6B Milestone 6B-1 locally + prepare Staging SQL scripts without touching production.

### 31.3 Git Isolation & Phase 6B-1 Local Implementation (2026-11-28)
- **Git Branch Isolation:**
  - `master`: production baseline at `a1952b7` prior to the combined Security + Phase 6B-1 fast-forward release.
  - `fix/artist-session-security`: local checkpoint commit `a2c47f2` preserving all 19 Urgent Artist Session Security Patch files + `AI_CONTEXT.md`.
  - `feat/phase-6b`: active Phase 6B-1 branch created from `a2c47f2`.
- **SQL Migrations & Verification Scripts:**
  1. `supabase/migrations/20261201000000_phase6b1_business_gigs_schema.sql` — additive governance columns on `public.business_profiles` (neutral `business_category DEFAULT 'general_business'`), idempotent legacy business profile backfill, `generate_business_slug()`, `enforce_business_profile_protection()`, `public.business_gigs`, `public.business_gig_applications` with `ON DELETE RESTRICT` operational FKs & `UNIQUE (gig_id, artist_id)`, plus immediate fail-closed `ENABLE ROW LEVEL SECURITY` and `REVOKE ALL` on both new tables.
  2. `supabase/migrations/20261201000100_phase6b1_business_gigs_rls_and_rpcs.sql` — `REVOKE ALL ON TABLE ... FROM PUBLIC, anon, authenticated; GRANT SELECT TO authenticated;` across `business_profiles`, `business_gigs`, and `business_gig_applications`; drops client `INSERT`/`UPDATE` policies on `business_profiles`; acyclic `current_user_role()` & Artist-scoped `is_active_business_account(UUID)` helpers; `_validate_business_gig_inputs(...)` DRY validator; Business & Artist `SECURITY DEFINER` RPCs (`create_business_gig`, `update_business_gig`, `set_business_gig_status` with reopen open-cap enforcement, `get_business_posted_gigs`, `get_artist_business_gigs`, `get_artist_business_gig_detail`, `submit_gig_application`, `withdraw_gig_application`, `get_artist_gig_applications`, `review_gig_application`, `get_business_gig_applicants`).
  3. Read-only precheck & postcheck suites: `supabase/staging_scripts/6b-1/` and `supabase/production_scripts/6b-1/` (`01_production_precheck_readonly.sql`, `04_production_postcheck_verify_readonly.sql`).
- **Local Feature Implementation (Milestone 6B-1):**
  - **Shared Types, Validation & Cache/Crawler Defense:** `lib/gigs/types.ts`, `lib/gigs/schemas.ts`, `lib/gigs/useNowMs.ts`, `app/actions/businessGigs.ts`, `app/robots.ts` (disallow `/opportunities/business-gigs`, `/dashboard/`, `/admin/`, `/auth/`), `next.config.ts` (`noStoreHeaders` extended to `/opportunities` & `/opportunities/:path*`).
  - **Business Dashboard (`/dashboard/restaurant`, `/dashboard/restaurant/gigs/[id]`):** Replaced demo modal (`showRequirementModal`, `requirementSuccess`) with DB-backed `GigFormModal.tsx`, `BusinessGigsManager.tsx`, `GigApplicantsPanel.tsx`, and `BusinessGigDetailClient.tsx`. Immediate live publication without Admin pre-approval; full Create/Edit/Close/Reopen/Withdraw and Applicant Shortlist/Reject workflows.
  - **Artist-Only Opportunities & Applications (`/opportunities`, `/opportunities/business-gigs`, `/opportunities/business-gigs/[id]`, `/dashboard/artist`):** Updated `app/opportunities/page.tsx` and `OpportunitiesClient.tsx` with `Business Gigs` tab, added dedicated `noindex` routes, `ArtistBusinessGigsBoard.tsx`, `GigApplicationModal.tsx`, `ArtistGigDetailClient.tsx`, and `ArtistGigApplicationsPanel.tsx` in the Artist Dashboard `Gig Applications` tab. Non-authenticated visitors strictly see `"Please log in as an Artist to see business gigs."`; Business/Individual accounts see Artist-only restriction without any private gig fetch or leak.

### 31.4 Direct Production SQL Verification & Release Gate (2026-11-28)
- **Owner Release Decision (`# THE ARTIST NETWORK — PROCEED WITH DIRECT PRODUCTION RELEASE`):**
  - Prioritized direct Production rollout of the Urgent Artist Session Security Patch (`a2c47f2`) combined with Phase 6B-1 (`feat/phase-6b`), skipping Staging SQL/E2E integration and skipping a new database backup (existing encrypted pre-5.2B backup dates from `2026-11-25 00:13:02`; elevated recovery risk acknowledged by owner).
  - Production Supabase `Site URL` (`https://artist-net-v1.netlify.app`) and `/auth/callback` allowlist confirmed by owner; email templates, Confirm Email setting, and Phase 6A remain untouched. Phase `6B-2` / `6B-3` remain paused.
- **Disposable Local PostgreSQL Verification (`pg17`):**
  - Clean-room replay of all 11 baseline migrations + both Phase 6B-1 migrations + idempotency re-run + `T01..T12` RLS/RPC/suspension/`ON DELETE RESTRICT`/legacy `booking_enquiries` checks: **12 / 12 PASS**.
- **Verified Production Database Execution (`jmwkvrghquqqsfwierpj`):**
  - Owner executed precheck (`01_production_precheck_readonly.sql`), schema & RLS/RPC SQL (`20261201000000`, `20261201000100`), and postcheck (`04_production_postcheck_verify_readonly.sql`) cleanly:
    - `supabase_migrations.schema_migrations`: **13 rows** total, including `20261201000000` (`phase6b1_business_gigs_schema`) and `20261201000100` (`phase6b1_business_gigs_rls_and_rpcs`).
    - `RLS_ON` verified on `business_profiles`, `business_gigs`, and `business_gig_applications`.
    - Client table grants strictly `SELECT` for `(authenticated)` only on all 3 tables (zero `PUBLIC` or `anon` grants); `8` RLS `SELECT` policies verified (`2` `business_profiles`, `3` `business_gigs`, `3` `business_gig_applications`).
    - All `17` Phase 6B-1 functions verified `owner=postgres`, `secdef=true`, `search_path=""`; `anon=false` across all `17`, internal triggers/helpers (`_validate_business_gig_inputs`, `enforce_business_profile_protection`, `generate_business_slug`, `set_phase6b_updated_at`) `auth=false`, and `13` public RPCs/helpers `auth=true`.
    - `ON DELETE RESTRICT` confirmed on `business_gig_applications_artist_id_fkey`, `business_gig_applications_gig_id_fkey`, and `business_gigs_business_id_fkey` (`SET NULL` on `business_gigs_moderated_by_fkey`).
    - Backfill & preservation confirmed: `missing_business_profiles = 0`, `null_or_blank_business_slugs = 0`; existing data preserved (`profiles_total = 16`, `artist_profiles = 5`, `business_profiles = 5`, `booking_enquiries = 43`, `booking_enquiry_events = 120`).
- **Pre-Release Local Quality Gate (`feat/phase-6b`):** Ready for final verification (`verify_phase6b1_local.cjs`, `npx tsc --noEmit`, `npm run lint`, `npm run build`), fast-forward push of `a2c47f2` + Phase `6B-1` to `origin/master`, Netlify deployment check, and non-destructive Production smoke tests.

---

## 32. Website-Wide Performance Optimizations & Feature Isolation (2026-11-29)

### 32.1 Independent Release Branches (Zero Cross-Contamination)
- **`master` (`68a14e0`):** Untouched production baseline (`https://artist-net-v1.netlify.app`).
- **`perf/website-performance` (Priority Release — Performance-Only):** Branched directly from `68a14e0`. Contains zero Artist-Only Business Directory UI/actions (`opportunities/businesses`, `businessDirectory.ts`, `BusinessProfileSettingsModal`) and zero dependency on SQL migration `20261201120000`.
- **`feat/business-directory` (Separate Feature Branch):** Preserves the Artist-Only Business Directory + Business Profile settings + SQL migration `20261201120000` independently from `68a14e0`.
- **`backup/combined-perf-bizdir`:** Local preservation snapshot of the combined pre-split workspace.

### 32.2 Performance, Caching & Security Architecture (`perf/website-performance`)
- **Zero-Wait Navigation & Progressive Streaming:**
  - `next.config.ts`: Enables `cacheComponents: true` and `partialPrefetching: true`; configures `images.remotePatterns` strictly to `https://**.supabase.co/storage/v1/object/public/**`.
  - `app/components/NavigationFeedback.tsx` & `app/layout.tsx`: Provides immediate top progress bar (`TanTopProgressBar`) on internal navigation clicks alongside route-level loading skeletons (`app/components/RouteSkeletons.tsx` + `loading.tsx` across `/artists`, `/artists/[slug]`, `/categories`, `/opportunities`, `/opportunities/business-gigs`, `/opportunities/business-gigs/[id]`, `/dashboard/*`, `/admin`, `/login`, `/signup`).
  - `app/components/AuthShellWrappers.tsx`: Moves session-dependent `AuthNavbar` / `AuthFooter` inside `<Suspense>` so public shells stream immediately.
- **Per-Request `React.cache()` Auth Deduplication & Prefetch Optimization:**
  - `lib/supabase/authCache.ts`, `lib/auth/artist.ts`, `lib/auth/business.ts`, `lib/auth/client.ts`, `lib/auth/admin.ts`, `lib/auth/actionSession.ts`: Deduplicates `supabase.auth.getUser()` and `public.profiles` queries strictly per-request via `React.cache` (never cached across requests; `hasSupabaseAuthCookie()` avoids remote auth calls for unauthenticated visitors while fail-closed guards still verify `auth.getUser()` + `public.profiles.role`).
  - `lib/supabase/proxy.ts`: Skips redundant Supabase session calls for anonymous router prefetches (`Next-Router-Prefetch: 1`) on non-protected public routes while preserving fail-closed `307` redirects, `Vary: Cookie`, and `private, no-cache, no-store, max-age=0, must-revalidate` + `CDN-Cache-Control: no-store` + `Netlify-CDN-Cache-Control: no-store` on sensitive routes.
- **Public Artist Catalog Caching & Read-Your-Writes Freshness:**
  - `lib/supabase/public.ts` & `lib/data/artists.ts`: Cookie-less `createPublicAnonClient()` + `"use cache"` with `cacheTag("public-artists")` and bounded `cacheLife` (`stale: 30, revalidate: 60, expire: 3600` on artist catalog and artist showcase; `stale: 300, revalidate: 300, expire: 3600` on categories/cities) querying only `profile_status = 'published'`.
  - `lib/revalidate/publicCache.ts`, `app/actions/artist.ts`, `app/actions/admin.ts`: `revalidatePublicArtistCatalog(slug)` calls `updateTag("public-artists")` plus `revalidatePath` on `/`, `/artists`, `/artists/[slug]` across all artist self-edit/publish/unpublish/portfolio mutations and admin moderation actions.
- **Netlify CDN Header Consistency (`lib/supabase/proxy.ts`):**
  - `getStaticPublicNetlifyVary()` emits canonical comma/equals/pipe Netlify syntax (`query=__nextDataReq|_rsc, header=x-nextjs-data|x-next-debug-logging|next-router-prefetch|next-router-segment-prefetch|next-router-state-tree|next-url|rsc|accept-encoding, cookie=__prerender_bypass|__next_preview_data|sb-<ref>-auth-token|...-code-verifier`) identically across both anonymous durable-cached responses and authenticated `private, no-store` responses on `/categories`, `/privacy`, `/terms`, `/disclaimer`, `/community-guidelines`, `/contact`.
- **Server-Preloaded Dashboards, Safe Images & Optimistic UI Rollback:**
  - Parallelized server preloads on `/dashboard/artist`, `/dashboard/restaurant`, `/dashboard/client`, `/dashboard/artist/edit`, `/dashboard/artist/calendar`, `/opportunities`, and `/opportunities/business-gigs`.
  - `app/components/SafeOptimizedImage.tsx`: Optimizes Supabase public storage images via `next/image` with automatic fallback on load error.
  - `app/components/artist/ArtistGigApplicationsPanel.tsx`, `app/components/business/GigApplicantsPanel.tsx`, `app/components/business/BusinessGigsManager.tsx`: `try / catch / finally` optimistic UI rollback on both `{ success: false }` and thrown network errors with double-click lock guards.

---

## 33. Integrated Artist-Only Business Directory (`integ/business-directory`, 2026-11-29)

- **Branch & Integration:** Cherry-picked `feat/business-directory` (`d5a2743`) onto the live performance baseline (`47f91e7` on `master`) in a separate local integration branch `integ/business-directory` without altering `master`, `feat/business-directory`, `perf/website-performance`, or `backup/combined-perf-bizdir`.
- **Preserved Performance Baseline (`47f91e7`):**
  - Kept `AuthShellWrappers`, `RouteSkeletons`, `SafeOptimizedImage`, `lib/auth/actionSession.ts`, server-side `Promise.all` preloads, `Cache-Control: private, no-store` isolation, and all public/CDN caching rules intact across `/opportunities`, `/opportunities/businesses`, `/opportunities/businesses/[slug]`, `/dashboard/artist`, and `/dashboard/restaurant`.
- **Business Directory Capabilities Integrated:**
  - Artist-only Business Directory (`/opportunities/businesses` + `/opportunities?tab=businesses`) with search by business name and filters for category, city, and open gigs.
  - Zero-PII detail page (`/opportunities/businesses/[slug]`) surfacing verified badge strictly when `(is_verified AND verification_status = 'verified')` alongside open gigs if any, plus Businesses with zero posted gigs.
  - Business Dashboard (`/dashboard/restaurant`) `Profile & Visibility` management (`BusinessProfileSettingsModal` via `update_my_business_profile()`, preserving `enforce_business_profile_protection()` protected column guards) and consent banner for opt-in visibility (`artist_directory_visible BOOLEAN NOT NULL DEFAULT false`).
- **Database Migration & Manual Production Runbook:**
  - Migration file: `supabase/migrations/20261201120000_phase6b1_artist_business_directory.sql` (not yet executed against Production).
  - Added `supabase/production_scripts/6b-business-directory/03_production_directory_ledger_and_reload.sql` to record `20261201120000` in `supabase_migrations.schema_migrations` and issue `NOTIFY pgrst, 'reload schema'` after manual Owner execution in the Supabase SQL Editor.
  - Existing onboarded Businesses default to `artist_directory_visible = false` (hidden from directory until explicit opt-in, while active gigs remain visible via `get_artist_business_gigs`), pending Owner approval on whether to keep opt-in vs backfill existing verified Businesses.

---

## 34. Phase 6B-2: Our Partnered Business Status, Workflow & Badge (`feat/phase-6b2`, 2026-11-29)

- **Branch & Deployment Boundary:** Developed locally on `feat/phase-6b2` branched from `master` (`1871ab6`). Zero Production SQL executed, zero pushes, and Phase `6B-3` public `/partners` directory & `Upcoming Performances` intentionally preserved for the separate milestone.
- **3-Tier Trust Model & Strict Badge Rules:**
  - `Registered Business`: normal account (`is_verified = false`), no verification/partner badge.
  - `Verified Business`: strictly `is_verified = true AND verification_status = 'verified' AND account_status = 'active'` (`is_effective_verified_business`).
  - `Our Partnered Business`: strictly `Verified Business` + Admin `is_partner = true` + `partner_status = 'approved'` + Business `partner_opt_in = true` + `account_status = 'active'` (`is_effective_partner_business`). Partner badge is never auto-awarded on verification, and Verified + Partnered badges render independently with neutral non-guarantee recognition text (`PARTNERSHIP_DISCLAIMER`).
- **Database Migration & Security (`20261202000000_phase6b2_business_partnerships.sql`):**
  - Repairs `public.is_admin()` (replacing the reserved SQL keyword local variable `current_role` from `20261101120000_admin_system.sql` with `v_user_role`) so Owner Admin policies & RPCs consistently recognize `public.profiles.role = 'admin'`.
  - Extends `public.business_profiles` with `partner_status`, `partner_requested_at`, `partner_request_note`, `partner_opt_in_at`, `partner_public_directory_opt_in` (separate Phase 6B-3 public opt-in), `partner_public_directory_opt_in_at`, `partner_decision_reason`, `partner_revoked_at`, `partner_reviewed_by`, `partner_reviewed_at`.
  - Adds immutable Owner-only `public.admin_business_audit_logs` (`REVOKE ALL` / `authenticated SELECT` + `public.is_admin()`).
  - Hardens `enforce_business_profile_protection()` to block non-admin modification of verification, partnership approval/revocation, suspension, and direct `partner_status` tampering (allowing only `request_business_partnership` transition to `'requested'`).
  - Enforces `"Visible to Artists"` (`artist_directory_visible`) privacy across Business Gigs discovery and direct `business_gigs` Artist SELECT RLS (`is_artist_visible_business_account`), plus corrective hardening (`20261202000100_phase6b2_hidden_business_gig_privacy.sql`) ensuring `artist_directory_visible = false` completely omits hidden-Business gigs from open Artist discovery (`get_artist_business_gigs`), blocks un-applied `get_artist_business_gig_detail` / `submit_gig_application`, and preserves existing application and booking records while masking identifying `gig_title`, `description`, `requirements`, `venue_location`, `business_name`, and `business_slug` until visibility is re-enabled.
  - Adds `request_business_partnership()`, `set_business_partnership_visibility()`, `admin_get_businesses_for_moderation()`, and `admin_moderate_business()` (verify/unverify, suspend/reinstate, approve/reject/revoke partnership with mandatory audit reasons and auto-revocation of active partnership if verification is removed or account is suspended).
- **Business Verification Application Workflow & Private Storage (`20261202000000_phase6b2_business_partnerships.sql`):**
  - Adds `public.business_verification_applications` (`ON DELETE RESTRICT`, partial unique index preventing duplicate concurrent `'pending'`/`'under_review'` applications, Owner + Admin `SELECT` RLS only) and expands `business_profiles.verification_status` CHECK to include `'under_review'`.
  - Creates private Supabase Storage bucket `'business-verification-docs'` (`public = false`, `5242880` bytes limit, `PDF`/`JPEG`/`PNG`/`WEBP`) with strict `storage.objects` RLS (`biz_verif_insert_own_folder` requiring active Business account & `${auth.uid()}/...` path; `biz_verif_select_own_or_admin` allowing only owning Business or `public.is_admin()` — never Artists/anon/individuals and zero delete access).
  - Hardens `enforce_business_profile_protection()` so non-admin callers can transition `verification_status` only through `submit_business_verification` (`'unverified' | 'rejected' | 'revoked' -> 'pending'`, `tan.verif_rpc = 'submit'`).
  - Adds Business RPCs `submit_business_verification(...)`, `get_my_business_verification_applications()`, `set_my_artist_directory_visibility(BOOLEAN)` (one-click `Visible to Artists` ON/OFF toggle), plus Admin RPC `admin_get_business_verification_applications()` and verification review/rejection transitions (`review_business_verification`, `reject_business_verification`) in `admin_moderate_business()` with immutable `admin_business_audit_logs` tracking.
- **Application UI & Actions:**
  - Business Dashboard (`/dashboard/restaurant`): Header trust badges (`BusinessTrustBadges`), explicit **one-click `Visible to Artists` ON/OFF** toggle switch (`setArtistDirectoryVisibilityAction`), dedicated **Business Verification** tab (`BusinessVerificationPanel`) supporting document uploads (`<= 5 MB`), 60-second signed document previews, status tracking (`Not Submitted`, `Pending`, `Under Review`, `Verified`, `Rejected`, `Revoked`), rejection reasons & resubmission, plus **Trust & Partnership** tab (`BusinessPartnershipPanel`).
  - Owner Admin Portal (`/admin/businesses`, `/admin`, `/admin/audit-logs`, `AdminNavbar`): Owner-only `AdminBusinessesManager` (`app/actions/adminBusiness.ts`) with **Verification Queue**, secure 60-second signed document access (`adminGetVerificationDocSignedUrlAction`, zero `service_role` key), Mark Under Review / Approve / Reject (mandatory reason) / Revoke controls, Partnership queue, and embedded **Audit History** tab (`AdminBusinessAuditViewer`) synced with `/admin/audit-logs`.
  - Artist Discovery & Gig Cards (`ArtistBusinessDirectoryBoard`, `/opportunities/businesses/[slug]`, `ArtistBusinessGigsBoard`, `ArtistGigDetailClient`, `ArtistGigApplicationsPanel`, `BusinessGigsManager`, `BusinessGigDetailClient`): Unified `Verified Business` + distinct premium metallic `Our Partnered Business` badges and zero-leak hidden profile handling.
- **Manual Production SQL Scripts (Not Executed):**
  - `supabase/production_scripts/6b2-business-partnerships/01_production_6b2_precheck_readonly.sql`
  - `supabase/migrations/20261202000000_phase6b2_business_partnerships.sql`
  - `supabase/production_scripts/6b2-business-partnerships/02_production_6b2_ledger_and_reload.sql`
  - `supabase/production_scripts/6b2-business-partnerships/03_production_6b2_postcheck_verify_readonly.sql`

---

## 35. Phase 6B-2.1 — Verified Artist Access Control (Local Feature Branch `feat/phase-6b2.1`)

- **Core Enforcement Rule (5 Conditions Required):**
  1. Authenticated user (`auth.uid() IS NOT NULL`)
  2. `public.profiles.role = 'artist'`
  3. `public.artist_profiles.is_verified = true`
  4. `public.artist_profiles.profile_status = 'published'`
  5. Account is not suspended or rejected (`profile_status NOT IN ('suspended', 'rejected')`)
- **Database Security Layer (`20261202000200_phase6b2_1_verified_artist_access.sql`):**
  - Added single authoritative helpers `public.is_verified_published_artist()` (executable by `authenticated`) and internal `public._assert_verified_published_artist(TEXT)` (revoked from `PUBLIC, anon, authenticated`).
  - Updated `public.is_active_business_account(UUID)` and `public.is_artist_visible_business_account(UUID)` plus direct RLS `SELECT` policies on `public.business_gigs` and `public.business_gig_applications`.
  - Updated all 8 Artist discovery, gig, and application RPCs (`get_artist_business_directory`, `get_artist_business_profile`, `get_artist_business_directory_gigs`, `get_artist_business_gigs`, `get_artist_business_gig_detail`, `get_artist_gig_applications`, `submit_gig_application`, `withdraw_gig_application`), adding a row-level `FOR SHARE` check inside `submit_gig_application` to guard against concurrent revocation races and preserving all Phase 6B-2 privacy masking, badges, and historical rows.
- **Application, Server Actions & UI (`feat/phase-6b2.1`):**
  - Added `getVerifiedArtistEligibility()` in `lib/supabase/authCache.ts`, `requireVerifiedArtistActionSession()` in `lib/auth/actionSession.ts`, and `revalidateArtistAccessRoutes()` in `lib/revalidate/publicCache.ts` (invoked on admin moderation and artist publish/unpublish/save).
  - Updated all Business Directory / Gig server actions (`app/actions/businessDirectory.ts`, `app/actions/businessGigs.ts`) and SSR pages (`/opportunities`, `/opportunities/businesses`, `/opportunities/businesses/[slug]`, `/opportunities/business-gigs`, `/opportunities/business-gigs/[id]`, `/dashboard/artist`) to fail closed BEFORE fetching directory/gig/application payloads for unverified, draft, pending_review, rejected, suspended, or profileless accounts.
  - Added `app/components/artist/ArtistVerificationRequiredCard.tsx` showing `"Artist Verification Required"` with current verification status badge and links to `/dashboard/artist/edit` and `/dashboard/artist#verification-status`.
  - Updated `app/components/Navbar.tsx` (`ActiveAwareNavLink` wrapped in `<Suspense>` for `cacheComponents: true` compatibility across dynamic `[slug]`/`[id]` shells) and `app/components/AdminNavbar.tsx` to add a visible `"Home"` (`href="/"`) link as the first primary navigation item across desktop and mobile menus with homepage active-state highlighting while preserving the clickable logo and all existing items.
  - Preserved public `/artists`, public `/artists/[slug]`, Booking Enquiries, Artist Dashboard portfolio/calendar tools, and stored historical `business_gig_applications` rows without mutation.
- **Verified Artist Verification Workflow Audit Note:**
  - Read-only codebase audit confirmed no self-service Artist verification request workflow currently exists (`artist_profiles` are published by Artists via `EditProfileClient` and verified by Owner Admin via `/admin/applications` `ApplicationsManager` -> `admin_moderate_artist_profile(..., 'verify' | 'unverify')`). UI avoids rendering a dead request-verification action and documents this gap for follow-up prioritization.
- **Manual Production SQL Scripts (Not Executed on Production):**
  1. `supabase/production_scripts/6b2-1-verified-artist-access/01_production_6b2_1_precheck_readonly.sql`
  2. `supabase/migrations/20261202000200_phase6b2_1_verified_artist_access.sql`
  3. `supabase/production_scripts/6b2-1-verified-artist-access/02_production_6b2_1_ledger_and_reload.sql`
  4. `supabase/production_scripts/6b2-1-verified-artist-access/03_production_6b2_1_postcheck_verify_readonly.sql`

---

## 36. Phase 6B-2.2 — Vercel Production Stabilization (`feat/phase-6b2.2`)

- **Fix 1 — Restore Public Artist Directory on Vercel ([config.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/config.ts), [public.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/public.ts), [server.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/server.ts), [client.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/client.ts)):**
  - Extracted shared `getPublicSupabaseConfig()` validating `NEXT_PUBLIC_SUPABASE_URL` and falling back cleanly from `NEXT_PUBLIC_SUPABASE_ANON_KEY` to `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` across all server, `"use cache"` public, and browser Supabase clients.
  - Restores `/`, `/artists`, category/city lookup, and `/artists/[slug]` when Vercel provides `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` while preserving cookie-less RLS public-only catalog access.
- **Fix 2 — Canonical Vercel Auth Origin & Open-Redirect Hardening ([origin.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/auth/origin.ts), [redirect.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/auth/redirect.ts), [app/signup/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/signup/page.tsx), [SignUpClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/signup/SignUpClient.tsx), [app/contact/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/contact/page.tsx)):**
  - Switched `PRODUCTION_CANONICAL_ORIGIN` to `"https://the-artist-network.vercel.app"` and enforced an explicit trusted-origin allowlist (`https://the-artist-network.vercel.app`, legacy `https://artist-net-v1.netlify.app`, and non-cloud local loopback only).
  - Never trusts arbitrary `Host` or `X-Forwarded-Host` headers; routes `/auth/callback`, `proxy.ts` protected redirects, signup confirmation, and password reset back to Vercel (while preserving safe Netlify compatibility when running under `NETLIFY=true`).
  - Hardened `/signup` `redirectTo` query handling with `getSafeRedirectPath()` on both server and client.
- **Fix 3 — Deterministic IST Date Formatting / React `#418` Fix ([dateFormat.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/utils/dateFormat.ts), [lib/enquiries/types.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/enquiries/types.ts), [BusinessEnquiriesPanel.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/BusinessEnquiriesPanel.tsx), [ArtistEnquiriesInbox.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/ArtistEnquiriesInbox.tsx), [BusinessPartnershipPanel.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/business/BusinessPartnershipPanel.tsx), [BusinessVerificationPanel.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/business/BusinessVerificationPanel.tsx), [AuditLogViewer.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/AuditLogViewer.tsx), [ApplicationsManager.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/ApplicationsManager.tsx), [app/admin/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/admin/page.tsx)):**
  - Replaced host-timezone-sensitive `.toLocaleDateString` / `.toLocaleString` calls and fixed `getTimezoneOffset()` bug in `isPastEventDate()` / `getMinimumEventDateIST()` with deterministic `+05:30` IST helpers so Vercel UTC SSR and client browsers produce identical text without React `#418` hydration errors.
- **UI Polish — Responsive Navbar Redesign & Artist Profile Bio Heading ([Navbar.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/Navbar.tsx), [app/artists/[slug]/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/artists/%5Bslug%5D/page.tsx)):**
  - Redesigned global `Navbar` spacing, hierarchy, and responsive breakpoints: explicit `gap-6 xl:gap-8` clearance between *The Artist Network* stacked brand logo and `Home`, refined single-line nav pills (`Home` first with subtle active indicator on `/`), inline display of all 6 primary destinations on wide desktop (`xl+`, `>=1280px`), clean `More` accessible dropdown (`Escape`/outside-click dismissible) for `For Venues & Clients` and `How It Works` on compact laptops (`lg`, `1024px–1279px`), single-line `whitespace-nowrap` action buttons (`Sign In`, `Join as Business`, `Join as Artist`, and logged-in role dashboard/`Log Out`), and hamburger/drawer hidden cleanly on desktop (`lg:hidden`, zero desktop hamburger from `1024px` upward).
  - Added clear `<h2 id="artist-bio-heading" className="text-2xl font-black text-gray-900 tracking-tight mb-4">Bio</h2>` section heading and matching bordered card above `profile.bio` on public `/artists/[slug]` pages, preserving saved `whitespace-pre-line` bio copy verbatim and hiding the entire section when `profile.bio?.trim()` is empty.

---

## 37. Artist Onboarding, Media Uploads & Session Continuity Fix (`fix/artist-onboarding-session-cache`)

- **Phase 1 — Artist Onboarding, Category Dropdown & Media Upload Reliability:**
  - **Category Dropdown & Legacy Category Preservation ([EditProfileClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/artist/edit/EditProfileClient.tsx)):** Added explicit empty placeholder `<option value="">Select your primary category...</option>` (fixing browser visual mismatch where `"Singers & Vocalists"` displayed while React `category` state held `""`) plus preserved saved legacy categories (such as `"singers"`) via conditional `<option value={category}>{category} (Saved category)</option>`.
  - **Nested `<form>` Removal & First-Time Draft / Publish Flow ([EditProfileClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/artist/edit/EditProfileClient.tsx), [PortfolioManager.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/PortfolioManager.tsx)):** Extracted `<PortfolioManager />` cleanly outside `<form id="artist-profile-form">` (binding sticky Save Draft / Save Changes button via HTML `form="artist-profile-form"`), added `noValidate` with explicit draft vs publish field validation + smooth focus/scroll on invalid fields, prevented browser `required` constraints on optional draft fields from blocking `Save Draft`, and updated `publishProfile()` / `unpublishProfile()` in [app/actions/artist.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/actions/artist.ts) to return canonical `profile` rows so first-time publishers immediately transition out of draft UI without reloading.
  - **Reliable Media Uploads & Scope-Isolated Photo Persistence ([artistMediaUpload.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/utils/artistMediaUpload.ts), [app/actions/artist.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/actions/artist.ts)):**
    - Centralized client upload validation (≤5 MB size check, magic-byte inspection + MIME/extension fallback for JPG/PNG/WebP, `e.target.value = ""` reset, active client session check via `supabase.auth.getUser()`, 25s upload timeout guard, instant `blob:` preview, progress percentage/stage UI, and SHA-256 content-hashed/deterministic in-folder storage paths `${userId}/profile.<ext>`, `${userId}/cover.<ext>`, and `${userId}/portfolio-<hash>.<ext>` using `upsert: true` compatible with `artist-media` least-privilege `INSERT`/`UPDATE` RLS with zero orphaned file bloat).
    - Added scoped `updateArtistProfileMedia()` server action updating strictly `profile_image_url` or `cover_image_url` on existing profiles without overwriting unsaved text/array edits, while guiding brand-new profiles (`needsProfileDraft: true`) to save their initial required fields cleanly.
    - Hardened `addPortfolioItem`, `deletePortfolioItem`, and `reorderPortfolioItems` to guard missing initial profile rows cleanly, block duplicate image portfolio rows (ignoring `?v=` cache-bust queries), enforce suspension checks uniformly, resolve `artist_profiles.slug`, and call both `revalidatePublicArtistCatalog(slug)` and `revalidateArtistAccessRoutes()`.
- **Phase 2 — Navigation Session Continuity, Timeout Distinction & Targeted Cache Revalidation:**
  - **Shared Auth Cookie Predicate ([authCookie.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/authCookie.ts), [proxy.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/proxy.ts), [authCache.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/authCache.ts)):** Deduplicated `isSupabaseAuthCookieName` while explicitly excluding PKCE verifier cookies (`*-code-verifier`), preventing transient auth-flow cookies from impersonating active sessions.
  - **Timeout vs Signed-Out Distinction ([authCache.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/authCache.ts), [app/auth/actions.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/auth/actions.ts), [LoginClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/login/LoginClient.tsx)):** Added `getVerifiedAuthUserWithStatus`, `getVerifiedUserProfileWithStatus`, and `getCurrentUserWithStatus` (`"authenticated" | "unauthenticated" | "timeout"`) so UI renders an honest timeout retry prompt when remote Auth verification stalls, while strictly keeping `getVerifiedAuthUser`, `getVerifiedUserProfile`, and `requireRoleSessionOrRedirect` **100% fail-closed**.
  - **Root UI Continuity Mirror Without Client Auth Trust ([sessionContext.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/auth/sessionContext.tsx), [app/layout.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/layout.tsx)):** Mounted `AuthSessionProvider` (display-only continuity mirror + `onAuthStateChange` + cross-tab `BroadcastChannel("tan-auth-sync")`, never authorization), eliminating logged-out/auto-login flashes when Suspense skeletons ([RouteSkeletons.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/RouteSkeletons.tsx)) or fallback boundaries mount during navigation across `/`, `/categories`, `/artists`, `/artists/[slug]`, `/opportunities*`, `/contact`, `/privacy`, `/terms`, `/disclaimer`, `/community-guidelines`, and `/admin` ([AuthShellWrappers.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/AuthShellWrappers.tsx), [Navbar.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/Navbar.tsx), [Footer.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/Footer.tsx), [RoleActionLink.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/RoleActionLink.tsx), [Hero.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/Hero.tsx), [ForBusinesses.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/ForBusinesses.tsx), [DashboardShowcase.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/DashboardShowcase.tsx), [AdminNavbar.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/AdminNavbar.tsx)). Preserved Next.js `cacheComponents: true` & `partialPrefetching: true`.
  - **Client Prop Resync & Account-Switch Isolation:** Synchronized refreshed server props across [ArtistDashboardClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The Artist Network/app/dashboard/artist/ArtistDashboardClient.tsx), [EditProfileClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The Artist Network/app/dashboard/artist/edit/EditProfileClient.tsx), [RestaurantDashboardClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The Artist Network/app/dashboard/restaurant/RestaurantDashboardClient.tsx), [ClientDashboardClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The Artist Network/app/dashboard/client/ClientDashboardClient.tsx), [ArtistBusinessDirectoryBoard.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The Artist Network/app/components/business/ArtistBusinessDirectoryBoard.tsx), [ArtistBusinessGigsBoard.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The Artist Network/app/components/gigs/ArtistBusinessGigsBoard.tsx), and [ArtistGigDetailClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The Artist Network/app/components/gigs/ArtistGigDetailClient.tsx), and keyed dashboard root components by verified user ID.

---

## 38. Phase 1 Performance Hotfix (`perf/phase1-hotfix`)

- **Vercel Region Alignment ([vercel.json](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/vercel.json)):**
  - Read-only DNS check confirmed Production Supabase (`db.jmwkvrghquqqsfwierpj.supabase.co` -> `2a05:d018:...`, AWS `eu-west-1` Dublin, Ireland), whereas unconfigured Vercel Production functions defaulted to `iad1` (Washington DC, `~261–275 ms` REST RTT + `bom1::iad1` edge routing).
  - Added single Hobby region pinning `"regions": ["dub1"]` in `vercel.json` to colocate Next.js compute in Dublin alongside Supabase `eu-west-1` upon deployment.
- **Next.js 16 `Date.now()` / Prerender Compliance ([authCache.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/authCache.ts), [WeekView.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/calendar/WeekView.tsx)):**
  - Added `await connection()` before `createClient()` / `getUserWithTimeoutStatus()` inside `getVerifiedAuthUserWithStatus()` when an auth cookie is present, eliminating `Next.js encountered the unstable value Date.now() while prerendering` errors across all routes under `cacheComponents: true`.
  - Updated `WeekView.tsx` to read the hydration-safe `useNowMs()` client hook instead of invoking `new Date().toISOString()` during JSX render.
- **Non-Blocking Public Navigation, Proxy Optimization & Zero-Flash Hydration ([proxy.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/proxy.ts), [sessionContext.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/auth/sessionContext.tsx), [AuthShellWrappers.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/AuthShellWrappers.tsx), [Navbar.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/Navbar.tsx)):**
  - Skipped redundant remote `supabase.auth.getUser()` calls inside `proxy.ts` for non-protected `GET`/`HEAD` routes while preserving `applyPrivateNoStoreHeaders()` (REG-09) whenever auth cookies exist and keeping full remote `getUser()` enforcement on `/dashboard*`, `/admin*`, `/auth/reset-password`, and all Server Action `POST`s.
  - Added `PublicNavbar` reading only local auth cookie presence (`hasSupabaseAuthCookie()`, `~0.05 ms`, 0 network calls), passing `initialUser={null}` (`"unauthenticated"`) to guests cleanly on SSR and `initialUser={undefined}` (`"loading"`) when a Supabase cookie is present.
  - Updated `Navbar.tsx` `isAuthLoading` to show the neutral `"Verifying session"` state while `initialAuthStatus === "loading"` or `fallbackMode` holds `"unknown"` status (zero `"Sign In"` guest flash on cold load or soft navigation) and updated `sessionContext.tsx` to assign `userRef.current` synchronously inside `syncFromServer` / `markSignedOut` / `SIGNED_OUT` handlers, preventing duplicate client `POST` refreshes on cold boot.
- **Public SSR Auth Decoupling ([app/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/page.tsx), [app/artists/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/artists/page.tsx), [app/artists/[slug]/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/artists/%5Bslug%5D/page.tsx), [app/categories/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/categories/page.tsx), [app/contact/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/contact/page.tsx), [app/privacy/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/privacy/page.tsx), [app/terms/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/terms/page.tsx), [app/disclaimer/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/disclaimer/page.tsx), [app/community-guidelines/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/community-guidelines/page.tsx)):**
  - Switched Homepage (`Hero`, `DashboardShowcase`, `ForBusinesses`, `Footer` with `fallbackMode` + cookie-gated `HomeAuthCTA`), `/artists` (`PublicDirectoryCTA` decoupled from `DirectoryContent`), `/artists/[slug]` (`getPublicArtistBySlug` fast `"use cache"` path streamed immediately with isolated `<Suspense>` for `ArtistPricingCallout` and `ArtistBookingSection`), and public informational pages to `PublicNavbar` + `<Footer fallbackMode />`.
  - Preserved `/opportunities*` `AuthNavbar` + `AuthFooter` + strict `getVerifiedArtistEligibility()` fail-closed gating, preserved `"use cache"` catalog caching + SEO metadata, and verified zero regressions across all security, onboarding, upload, hydration, UI, and PostgreSQL 17 suites.

---

## 39. Business Login & Dashboard Performance Hotfix (`perf/business-login-hotfix`)

- **Phase A — Login Transition, Post-Login Action Deduplication & Prefetch Cleanup ([sessionContext.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/auth/sessionContext.tsx), [LoginClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/login/LoginClient.tsx), [Navbar.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/Navbar.tsx), [Footer.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/Footer.tsx), [app/dashboard/restaurant/layout.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/restaurant/layout.tsx)):**
  - Removed the `useEffect(() => { userRef.current = user; }, [user])` clobber effect in `AuthSessionProvider` (`lib/auth/sessionContext.tsx`), tracked `statusRef` alongside `pendingBrowserAuthUserIdRef`, and deferred initial-hydration `SIGNED_IN` / `TOKEN_REFRESHED` reconciliation while `statusRef.current === "unknown"` until authoritative SSR `Navbar` calls `syncFromServer(...)` (immediately reconciling if SSR returns `"unauthenticated"` or a mismatched user, while skipping redundant `getCurrentUserWithStatus()` Server Action `POST` + `router.refresh()` when SSR already authenticated the exact same user).
  - Removed premature `sessionCtx?.markSignedOut()` before redirecting out of `/login` (`app/login/LoginClient.tsx`) and retained `window.location.assign(res.redirectTo)` after benchmarking Next.js `router.replace()`, which confirmed client-side transitions triggered double `/dashboard/restaurant?_rsc=` re-renders and `/login?_rsc=` revalidation churn under Next.js 16 `cacheComponents: true` + `partialPrefetching: true`.
  - Added `prefetch={false}` to unauthenticated portal preview links on `/login`, dashboard links in `Navbar.tsx`, and authenticated role links in `Footer.tsx`, eliminating redundant unauthenticated `307` dashboard prefetches.
  - Preserved direct `await requireBusiness()` enforcement in `app/dashboard/restaurant/layout.tsx` (in addition to `page.tsx`, `gigs/[id]/page.tsx`, and Server Actions) so unauthenticated and non-business users fail closed at the layout boundary while delivering verified `initialUser` to `Navbar` and `Footer` synchronously.
- **Phase B — Enquiries-First Business Dashboard & Deduplicated Secondary Tabs ([app/dashboard/restaurant/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/restaurant/page.tsx), [RestaurantDashboardClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/restaurant/RestaurantDashboardClient.tsx)):**
  - Prioritized critical SSR load in `RestaurantDashboardLoader` to execute only `requireBusiness("/dashboard/restaurant")`, `getBusinessEnquiriesAction({ status: "all", limit: 50 })`, and `getMyBusinessProfileAction()`, removing `getBusinessPostedGigsAction()` and `getMyBusinessVerificationApplicationsAction()` from initial sign-in landing latency while preserving header badges, Verification status badge, Trust & Partnership panel data, and `Visible to Artists` ON/OFF controls immediately.
  - Implemented deduplicated on-demand loading (`gigsLoadedRef` / `gigsInFlightRef`, `verificationLoadedRef` / `verificationInFlightRef`) routed through a single `handleSelectTab()` handler across all tab buttons, header CTA buttons, and KPI cards so rapid or repeated tab switches issue zero duplicate requests (`0` re-switch `POST`s), while post-mutation refreshes (`loadPostedGigs`, `refreshVerificationAndProfile`, `refreshMyProfile`) force authoritative server reloads cleanly.
  - Preserved `BusinessGigsManager` loading placeholder (`isLoading || (!hasLoadedGigs && !gigsError)`), added a lightweight verification loading/retry card so `BusinessVerificationPanel` mounts only after `applications` finishes loading (preserving initial form state hydration), updated the unloaded `Live Gigs` KPI card cleanly (`Manage / Open Gigs →`), and preserved `key={verifiedBusiness.id}` cross-account isolation and all Phase 6B RLS protections.

---

## 40. Production Reliability Audit & Resilience Fixes (`fix/production-reliability-audit`)

- **Issue 1 Investigation — Refresh-Token Logs (`AuthApiError: Refresh token is not valid`, `400 validation_failed`):**
  - **Classification:** Expected Security-Test Traffic + Secondary Confirmed Transient-Network Cookie Preservation Bug.
  - **Correlation & Mechanism:** Timestamp (`2026-12-17 ~14:56 UTC`) and routes (`/dashboard/restaurant`, `/dashboard/artist`, `/admin`) match the live forged/expired cookie security check (`refresh_token: "bad-refresh"`). Supabase `@supabase/auth-js` internal `_emitInitialSession` (`GoTrueClient.js:3694`) logs `'validation_failed'` via `console.error`, whereas `lib/supabase/proxy.ts` correctly rejected requests (`307 -> /login`) and cleared cookies.
  - **Fix ([authError.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/authError.ts), [proxy.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/proxy.ts), [authCache.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/authCache.ts)):** Added shared `isTransientAuthError()` and `withPromiseTimeout()`. Valid sessions encountering transient network/5xx errors before timeout are no longer wiped by `clearSupabaseAuthCookies()` in `proxy.ts`, while `authCache.ts` preserves `"timeout"` classification (`&authTimeout=true` instead of misleading `?unauthorized=true`) and still fails closed (`redirect` to `/login`, 0 protected data leakage) and still clears cookies on all real invalid/revoked/4xx tokens.
- **Issue 2 Investigation — Intermittent 15s Business Login Latency & Timeout Hardening:**
  - **Classification:** Transient Upstream/Network Stall + Confirmed Unbounded Client/Action Timeout Gaps.
  - **Evidence:** In live Run 3 (`15,073 ms`), both `POST /login` (`7,590 ms`, zero `proxy.ts` Auth call) and `GET /dashboard/restaurant` TTFB (`7,208 ms`) stalled while PostgREST dashboard queries streamed in `54 ms`. Preserved `proxy.ts` + `requireBusiness()` fail-closed architecture, zero post-login dashboard `POST`s, and `window.location.assign()`.
  - **Fix ([authCache.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/authCache.ts), [app/auth/actions.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist Network/app/auth/actions.ts), [LoginClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/login/LoginClient.tsx)):** Added bounded timeouts (`AUTH_PROFILE_TIMEOUT_MS = 5000` in `authCache.ts`, single `SERVER_SIGN_IN_BUDGET_MS = 12000` budget across `signInWithPassword` `<=9s` and `profiles` `<=4.5s` in `signInAction`, `15s` + `try/catch/finally` + single-flight/late-settlement revocation & cross-account verification guard in `LoginClient.tsx`) so network drops never hang `"Authenticating..."`, trigger duplicate navigation, leave phantom sessions, or switch accounts on out-of-order late responses.
- **Issue 3 Investigation — Business Verification Tab Timeout, Error Visibility & In-Place Retry:**
  - **Classification:** 4s Test Polling Cutoff + Confirmed Client Hang / Silent Refresh Error Defects.
  - **Fix ([app/dashboard/restaurant/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/restaurant/page.tsx), [RestaurantDashboardClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/restaurant/RestaurantDashboardClient.tsx), [BusinessVerificationPanel.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/business/BusinessVerificationPanel.tsx)):** Bounded `fetchVerificationApps`, `fetchPostedGigs`, and `refreshMyProfile` with `DASHBOARD_ACTION_TIMEOUT_MS = 10000` and monotonic request-ID superseding (`verificationReqIdRef`, `gigsReqIdRef`, `profileReqIdRef`) so stalled requests transition cleanly to Retry UI without marking tabs loaded and Retry never blocks on an abandoned promise; propagated `loadError`/`onRetryLoad` and `profileError`/`onRetryProfile` into `BusinessVerificationPanel`; added missing `catch` blocks on `handleOpenSignedDoc` and `handleSubmit`.

---

## 41. Phase 7 UI-Only Independent Release — Compact Artist Requirements Card (`feat/ui-compact-artist-requirements`)

- **Scope (Zero Database / SQL Changes):**
  - Redesigned `"Artist Terms And Condition"` in [app/artists/[slug]/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/artists/%5Bslug%5D/page.tsx) into a compact single-card layout (Option A): `border-purple-100/90` white card with compact padding (`px-4 py-3.5 sm:px-5 sm:py-4`), removed horizontal `divide-y` row dividers, compact `ul.space-y-1.5 sm:space-y-2`, and small purple bullet dots (`w-1.5 h-1.5 rounded-full bg-purple-600`).
  - Preserved all existing requirement copy and defaults verbatim without modifying stored records, SQL schemas, auth, RLS, or performance behavior.

---

## 42. Phase 7 — Artist Gallery Upgrade & Public Local Events (`dev/phase7-local-events-vercel` Merged to Public `master`)

- **Phase 1 — Compact Artist Requirements Card ([app/artists/[slug]/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/artists/%5Bslug%5D/page.tsx)):**
  - Redesigned `"Artist Terms And Condition"` into a compact single-card layout (Option A): `border-purple-100/90` white card with `px-4 py-3.5 sm:px-5 sm:py-4`, removed `divide-y` horizontal row dividers, compact `<ul>` rows with `space-y-1.5 sm:space-y-2` and small purple bullets (`w-1.5 h-1.5 rounded-full bg-purple-600`), preserving every existing requirement and legal text verbatim.
- **Phase 2 — Google Drive + YouTube Portfolio Gallery ([mediaUrls.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/utils/mediaUrls.ts), [GoogleDriveVideoEmbed.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/GoogleDriveVideoEmbed.tsx), [PortfolioManager.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/PortfolioManager.tsx), [app/actions/artist.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/actions/artist.ts), [app/artists/[slug]/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/artists/%5Bslug%5D/page.tsx), [ArtistDashboardClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/artist/ArtistDashboardClient.tsx), [ApplicationsManager.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/ApplicationsManager.tsx), [20261224000000_phase7_portfolio_gdrive.sql](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/supabase/migrations/20261224000000_phase7_portfolio_gdrive.sql)):**
  - Extended `portfolio_items.media_type` schema CHECK constraint to allow `'gdrive'` alongside `'image'`, `'youtube'`, `'audio'`, and `'link'` cleanly without modifying existing rows.
  - Built strict URL parsers `parseGoogleDriveVideoUrl`, `getSafeGoogleDriveUrls`, `parseYouTubeVideoUrl`, `getSafeYouTubeEmbedSrc`, and `validateSafeExternalUrl` (`lib/utils/mediaUrls.ts`) rejecting arbitrary iframe hosts, `javascript:`/`data:` schemes, Drive folders, and private access OAuth prompts.
  - Added `'gdrive'` option and `"Anyone with the link" (Viewer)` sharing guidance plus live preview and item edit support (`updatePortfolioItem`) inside `PortfolioManager.tsx`.
  - Updated public Gallery rendering on `/artists/[slug]` to display YouTube and Google Drive 16:9 embeds side-by-side (`grid-cols-1 sm:grid-cols-2`), rendering inline preview when permitted plus an accessible `"Open in Google Drive ↗"` fallback on unavailable/error/timeout states and in card footers.
- **Phases 3–5 — Public Local Events, Shared Event Associations & Venues Schema/UI:**
  - **Database Migration & Security Hardening Status (Production Execution vs Ledger/Hardening):**
    - `20261224000000_phase7_portfolio_gdrive.sql`, `20261224000100_phase7_local_events_schema.sql`, and `20261224000200_phase7_local_events_rls_and_rpcs.sql` were manually applied by the owner on Production (`jmwkvrghquqqsfwierpj`) prior to ledger recording (`supabase_migrations.schema_migrations` still ends at `20261202000200`), while Staging (`iqlbftywtueoozmfjjgy`) does not have Phase 7 migrations yet.
    - Read-only security audit identified 3 findings in initial `20261224000200` (public RPCs `get_public_local_events` / `get_public_local_event_by_slug` returning `billing_note`; direct `SELECT` grants on raw `local_events` / `local_event_artists` exposing moderation metadata and pending venue/organizer IDs; `anon` RLS policies invoking helpers without `anon` `EXECUTE` privileges).
    - Corrected [20261224000200_phase7_local_events_rls_and_rpcs.sql](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/supabase/migrations/20261224000200_phase7_local_events_rls_and_rpcs.sql), removed public `billing_note` display from [types.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/events/types.ts) & [app/local-events/[slug]/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/local-events/%5Bslug%5D/page.tsx), and added additive corrective migration [20261229000000_phase7_local_events_security_hardening.sql](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/supabase/migrations/20261229000000_phase7_local_events_security_hardening.sql) (revoking direct `local_events` / `local_event_artists` `SELECT` from `PUBLIC, anon, authenticated`, restricting table RLS to `Admins only`, revoking `EXECUTE` on internal `_is_*` helpers from `PUBLIC, anon, authenticated`, and omitting `billing_note` from public RPC payloads). Pending owner approval for Production execution & ledger recording.
  - **Shared Event Modules & Public Pages:**
    - Types & deterministic IST/TZ formatting (`lib/events/types.ts`), Zod schemas (`lib/events/schemas.ts`), poster upload helper (`uploadEventPosterImage` in `lib/utils/artistMediaUpload.ts`), cache invalidation (`revalidatePublicLocalEvents` in `lib/revalidate/publicCache.ts`), cached RPC fetchers (`lib/data/localEvents.ts`).
    - Public routes: `/local-events` ([app/local-events/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/local-events/page.tsx)), `/local-events/[slug]` ([app/local-events/[slug]/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/local-events/%5Bslug%5D/page.tsx)), safe event-facing venue page `/local-events/venues/[slug]` ([app/local-events/venues/[slug]/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/local-events/venues/%5Bslug%5D/page.tsx)) decoupled from Business Directory `/opportunities/businesses/[slug]`, plus `"Upcoming Performances"` section on `/artists/[slug]`.
    - Added `"Local Events"` (`/local-events`) to desktop/mobile navigation ([Navbar.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/Navbar.tsx)) and [Footer.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/Footer.tsx).
  - **Artist, Business & Admin Dashboards:**
    - Artist `"My Live Events"` tab ([ArtistLiveEventsPanel.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/artist/ArtistLiveEventsPanel.tsx), lazy-loaded) and Business `"Manage Live Events"` tab ([BusinessLiveEventsPanel.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/business/BusinessLiveEventsPanel.tsx), lazy-loaded alongside `gig` & `verification` without adding initial login latency) sharing [LocalEventFormModal.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/events/LocalEventFormModal.tsx) and server actions ([app/actions/localEvents.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/actions/localEvents.ts)). Shared event confirmation prevents unconfirmed Artist/Venue claims while maintaining one canonical `local_events` record.
    - Owner Admin moderation page `/admin/events` ([app/admin/events/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/admin/events/page.tsx), [AdminLocalEventsManager.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/admin/AdminLocalEventsManager.tsx), [adminEvents.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/actions/adminEvents.ts)) + nav link in [AdminNavbar.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/AdminNavbar.tsx) and [app/admin/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/admin/page.tsx).
    - [lib/auth/origin.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/auth/origin.ts) allows Vercel Preview auth callbacks via project-scoped `resolveTrustedVercelPreviewOrigin()` while keeping Vercel Production pinned to `https://the-artist-network.vercel.app`.

---

## 43. Complete Platform Performance Optimization (Public `master` -> Vercel Dev `jmwkvrghquqqsfwierpj`)

- **Request Deduplication & SSR Waterfall Elimination:**
  - Wrapped public Local Events fetchers (`getPublicLocalEvents`, `getPublicLocalEventFilters`, `getPublicLocalEventBySlug`, `getPublicEventVenueBySlug`, `getArtistUpcomingPublicEvents`) in [lib/data/localEvents.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/data/localEvents.ts) with `React.cache` (normalized primitive arguments) so `generateMetadata` and page loaders share one RPC result per request without weakening `connection()` time checks.
  - Eliminated the post-`Promise.all` sequential gig applications waterfall in [app/dashboard/artist/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/artist/page.tsx), moving verified-only `getArtistGigApplicationsAction()` loading to bounded single-flight tab click in [ArtistDashboardClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/artist/ArtistDashboardClient.tsx) (preserving DB verification gating cleanly).
  - Parallelized `requireArtist` and `getArtistCalendarEventsAction` in [app/dashboard/artist/calendar/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/artist/calendar/page.tsx) and removed redundant `getArtistEligibilityAction()` in [app/opportunities/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/opportunities/page.tsx).
- **Wasted `_rsc` Prefetch Suppression:**
  - Added `prefetch={false}` across secondary auth, dashboard, and legal/static-anchor links in [Navbar.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/Navbar.tsx), [Footer.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/Footer.tsx), [RoleActionLink.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/RoleActionLink.tsx), [ArtistCTA.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/ArtistCTA.tsx), [BookingEnquirySection.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/BookingEnquirySection.tsx), and [BookingEnquiryModal.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/BookingEnquiryModal.tsx) while keeping full prefetching on primary marketplace discovery routes (`/artists`, `/local-events`, `/opportunities`).
- **Route Bundle Code-Splitting:**
  - Extracted the booking enquiry dialog + Zod/form bundle out of [BookingEnquirySection.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/BookingEnquirySection.tsx) into dynamically imported [BookingEnquiryModal.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/BookingEnquiryModal.tsx) loaded strictly when opened (`isOpen`).
  - Converted non-initial tab/editor modules to `next/dynamic(..., { ssr: false })` across [ArtistDashboardClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/artist/ArtistDashboardClient.tsx) (`ArtistEnquiriesInbox`, `ArtistGigApplicationsPanel`, `ArtistLiveEventsPanel`, `GoogleDriveVideoEmbed`), [EditProfileClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/artist/edit/EditProfileClient.tsx) (`PortfolioManager`), and [RestaurantDashboardClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/restaurant/RestaurantDashboardClient.tsx) (`BusinessGigsManager`, `BusinessPartnershipPanel`, `BusinessVerificationPanel`, `BusinessLiveEventsPanel`).
- **Admin Portal Streaming & Overview Query Pruning:**
  - Refined [app/admin/loading.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/admin/loading.tsx) to match `AdminOverviewPage`'s inner layout grid without double `pt-24`/`<main>` spacing so `/admin` and sub-routes stream without layout shift behind `requireAdmin()`.
  - Added minimal-column [getSuspendedArtistSummaries](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/actions/admin.ts) (5 summary fields, limit 5) and [getAdminBusinessOverviewCountsAction](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/actions/adminBusiness.ts) (status columns only, matching `is_effective_verified_business`) for [app/admin/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/admin/page.tsx).

---

## 44. Authenticated Flow, Verification Tab, Local Events & Security Verification Refinement (Public `master`)

- **Edge Proxy Auth Deduplication ([lib/supabase/authCookie.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/authCookie.ts), [lib/supabase/proxy.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/proxy.ts)):**
  - Added read-only `hasFreshSupabaseAccessTokenCookie(cookies, 60)` expiry hint so [lib/supabase/proxy.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/proxy.ts) skips redundant `supabase.auth.getUser()` network RTTs on Server Action `POST`s (`isServerActionPost`, where actions execute `getVerifiedUserProfile()` and natively set cookies) and on protected `GET`s whose access token `exp` has `>60s` remaining — forwarding straight to authoritative `requireAdmin`/`requireArtist`/`requireBusiness`/`requireClient` (`supabase.auth.getUser()` + `public.profiles` DB check). Missing, corrupt, or expiring (`<=60s`) tokens continue running synchronous refresh + cookie cleanup in [lib/supabase/proxy.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/supabase/proxy.ts).
- **Dashboard Waterfalls, Preloading & Prefetch Cleanup ([app/dashboard/artist/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/artist/page.tsx), [ArtistDashboardClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/artist/ArtistDashboardClient.tsx), [RestaurantDashboardClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/restaurant/RestaurantDashboardClient.tsx), [ClientDashboardClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/client/ClientDashboardClient.tsx), [LoginClient.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/login/LoginClient.tsx), [AdminNavbar.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/components/AdminNavbar.tsx)):**
  - Removed duplicate `getVerifiedArtistEligibility()` DB call from [app/dashboard/artist/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/dashboard/artist/page.tsx) (derived directly from the fetched verified Artist profile row).
  - Added hover/focus/click chunk preloading (`preloadTabChunk`) across Business and Artist secondary tabs so Verification / Posted Gigs / Live Events / Partnership / Enquiries / Gig Applications chunks download in parallel with Server Actions rather than sequentially after data resolution; added spinner loading state on Verification tab and removed redundant post-toggle `refreshMyProfile()` round trip on `"Visible to Artists"` toggle.
  - Added `prefetch={false}` on secondary dashboard, `/signup`, logo, and cross-surface links (`LoginClient`, `ArtistDashboardClient`, `ClientDashboardClient`, `RestaurantDashboardClient`, `AdminNavbar`, `Navbar` & `Footer` logo links) to stop competing `_rsc` bursts during login landings.
- **Local Events Metadata & Cache Stability ([lib/data/localEvents.ts](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/lib/data/localEvents.ts), [app/local-events/[slug]/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/local-events/%5Bslug%5D/page.tsx), [app/local-events/venues/[slug]/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/local-events/venues/%5Bslug%5D/page.tsx), [app/artists/[slug]/page.tsx](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/app/artists/%5Bslug%5D/page.tsx)):**
  - Extended `"use cache"` `cacheLife` across `lib/data/localEvents.ts` from `{ stale: 30, revalidate: 60, expire: 3600 }` to `{ stale: 300, revalidate: 300, expire: 3600 }` (backed by immediate `updateTag("public-events")` invalidation on writes) and removed unnecessary `await connection()` from `generateMetadata` on `[slug]` detail pages while retaining `<Suspense>`-scoped `await connection()` inside page content.
- **Security Suite Update ([scratch/security_checks.mjs](file:///c:/Users/mohit/OneDrive/Desktop/The%20Artist%20Network/scratch/security_checks.mjs)):**
  - Updated assertions `S1a`–`S18` to validate `authCache.ts` (`getUser()` + `public.profiles`), `publicCache.ts` (`revalidateAdminAndCatalog`), `proxy.ts` fail-closed expiry-hint invariants, verified Artist gating, and executable code scanning (`0` `service_role` / `user_metadata` role trust in `app/` and `lib/`).



