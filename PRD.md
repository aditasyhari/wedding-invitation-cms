# PRD: Digital Wedding Invitation & CMS ("Modern Javanese Royal")

## 1. Project Setup & Asset Migration
- **Root Folder:** `wedding-invitation` (DO NOT rename or create a nested root folder; initialize Astro inside this existing directory).
- **Asset Migration (Execute First):** Move the 11 existing `.webp` files from the root directory into `public/assets/`:
  - `batik-floral-cream-tile.webp` -> `public/assets/patterns/batik-floral-cream-tile.webp`
  - `arch-frame-gold.webp`, `candelabra-gold-glow.webp`, `divider-floral-gold.webp`, `gunungan-gold-line.webp`, `hydrangea-cluster-blue.webp`, `hydrangea-petal-single.webp`, `leaf-sage-branch.webp`, `parasol-standing-white.webp`, `parasol-topdown-white.webp`, `wax-seal-gold.webp` -> `public/assets/ornaments/`
  - Create `public/assets/audio/` (optional placeholder/folder for `bgm-royal-instrumental.mp3`).

## 2. Tech Stack & Cloudflare Edge Rules
- **Framework:** Astro (SSR mode with `@astrojs/cloudflare` adapter, `output: 'server'`).
- **UI & Styling:** React (`@astrojs/react`) for interactive islands & CMS `/admin`, Tailwind CSS.
- **Animation:** GSAP (`ScrollTrigger`) + Lenis (`Smooth Scroll`).
- **Database:** Turso (libSQL) via `@libsql/client/web` + Drizzle ORM (`drizzle-orm/libsql`).
  - **CRITICAL:** Use `@libsql/client/web` ONLY (Edge HTTP client). Never use `better-sqlite3` or native Node file drivers.
- **Media Storage (CMS Uploads):** ImageKit.io with server-side auth signature (`Web Crypto API` HMAC-SHA1) and URL transformations (`?tr=w-1200,f-auto,q-80`).
- **Deployment Target:** Cloudflare Pages with Custom Domain.

## 3. Target Folder Structure
- `public/assets/{ornaments,patterns,audio}/`
- `src/db/{client.ts,schema.ts,seed.ts}`
- `src/lib/{auth.ts,imagekit.ts,motion.ts}`
- `src/components/invitation/{GateCover.astro,HeroParallax.astro,CoupleProfile.astro,LoveStoryTimeline.astro,EventDetails.astro,GallerySection.astro,RsvpWishes.tsx,MusicPlayer.tsx}`
- `src/components/admin/{AdminDashboard.tsx,ImageUploader.tsx,LoveStoryEditor.tsx,GuestManager.tsx,RsvpTable.tsx}`
- `src/layouts/BaseLayout.astro`
- `src/pages/{index.astro,admin/index.astro,admin/login.astro}`
- `src/pages/api/{rsvp.ts,admin/login.ts,admin/logout.ts,admin/settings.ts,admin/love-story.ts,admin/gallery.ts,admin/guests.ts,admin/rsvp.ts,admin/imagekit-auth.ts}`

## 4. Visual Design System ("Modern Javanese Royal")
- **Colors:**
  - Background Primary: `#F9F6F0` (Warm Cream)
  - Dark Highlight Section: `#162032` (Deep Midnight Navy)
  - Primary Text & Headings: `#1B263B` (Midnight Navy)
  - Accent / Buttons: `#4A77A8` (Hydrangea Blue)
  - Luxury Gold Lines & Borders: `#C5A059` (Soft Gold)
- **Typography (Google Fonts):**
  - Display / Couple Names: `Cormorant Garamond`
  - Script Accents ("The Wedding Of"): `Alex Brush`
  - Body / Event Details / UI: `Plus Jakarta Sans`
- **Layout:** Mobile-first (`390px–430px` centered royal card layout on desktop or responsive full-bleed).

## 5. Invitation Sections, Asset Mapping & Full-Motion Parallax
1. **Opening Gate Cover (`GateCover.astro`):**
   - Fullscreen `#162032` split curtain (left & right panels) with subtle `batik-floral-cream-tile.webp` watermark and `#C5A059` border.
   - Centerpiece: `gunungan-gold-line.webp` + couple initials + personalized guest name from `?to=Guest+Name` query param.
   - Interactive button: `wax-seal-gold.webp` ("Buka Undangan") with gentle pulse animation.
   - Motion: Click splits left/right panels, scales & fades gunungan, zooms out hero photo (`1.08 -> 1.0`), and auto-plays `MusicPlayer.tsx`.
2. **Hero Parallax (`HeroParallax.astro`):**
   - 3-layer GSAP ScrollTrigger parallax:
     - Back (`0.2x`): CSS radial warm spotlight glow + `batik-floral-cream-tile.webp`.
     - Mid (`1.0x`): Main prewedding photo framed with `arch-frame-gold.webp`.
     - Front (`1.3x`): `hydrangea-cluster-blue.webp`, `parasol-standing-white.webp`, floating `hydrangea-petal-single.webp`, and swaying `leaf-sage-branch.webp`.
3. **Couple Profile (`CoupleProfile.astro`):**
   - Section header with `divider-floral-gold.webp` (`scaleX` reveal animation).
   - Bride & Groom names, parent names, and framed portraits.
4. **Love Story Timeline (`LoveStoryTimeline.astro`):**
   - Dark `#162032` section with curved SVG top/bottom transition dividers.
   - Vertical `#C5A059` SVG path drawn dynamically on scroll (`stroke-dashoffset`).
   - Story chapters from Turso `love_story`, alternating left/right staggered fade-up with counter-parallax photos and `candelabra-gold-glow.webp` side accents.
5. **Event Details & Countdown (`EventDetails.astro`):**
   - Akad & Resepsi cards, live countdown timer, Google Maps link, and Add-to-Calendar button.
   - `parasol-topdown-white.webp` behind cards with slow continuous rotation (`45s` linear infinite) + scroll parallax.
6. **Gallery & Digital Envelope (`GallerySection.astro`):**
   - Prewedding gallery from Turso `galleries` (ImageKit `?tr=w-1000,f-auto,q-80`).
   - Bank account / QRIS copy-to-clipboard modal.
7. **RSVP & Wishes (`RsvpWishes.tsx`):**
   - Form submitting to `/api/rsvp` (guest_name, attendance, guest_count, message) + live wishes feed from Turso + hidden honeypot field.
8. **Performance & Accessibility:**
   - Animate GPU-composited properties only (`transform`, `opacity`). Respect `prefers-reduced-motion: reduce`.

## 6. Database Schema (Turso + Drizzle ORM in `src/db/schema.ts`)
1. `invitation_settings`: `id`, `bride_name`, `bride_parents`, `groom_name`, `groom_parents`, `akad_date`, `akad_time`, `akad_location`, `akad_maps_url`, `resepsi_date`, `resepsi_time`, `resepsi_location`, `resepsi_maps_url`, `hero_photo_url`, `hero_photo_file_id`, `og_image_url`, `bank_name`, `bank_account`, `bank_holder`, `bgm_url`, `whatsapp_template`, `updated_at`.
2. `love_story`: `id`, `sort_order`, `title`, `date_label`, `description`, `photo_url`, `imagekit_file_id`, `created_at`.
3. `galleries`: `id`, `sort_order`, `caption`, `category` (`cover` | `portrait` | `landscape`), `photo_url`, `imagekit_file_id`, `created_at`.
4. `invited_guests`: `id`, `name`, `slug`, `category` (`Keluarga` | `Teman` | `VIP`), `phone`, `is_sent` (boolean), `created_at`.
5. `rsvp_messages`: `id`, `guest_name`, `attendance` (`hadir` | `tidak_hadir` | `ragu`), `guest_count`, `message`, `created_at`.

## 7. Admin CMS (`/admin`) & Authentication
- **Auth (Email + Password):**
  - `/admin/login` renders Email + Password form, POSTs to `/api/admin/login`, verifies against `ADMIN_EMAIL` and `ADMIN_PASSWORD` env vars, and sets an `HttpOnly`, `Secure`, `SameSite=Lax` HMAC-SHA256 signed cookie (`SESSION_SECRET`) using Web Crypto API.
  - Protect `/admin` and all `/api/admin/*` routes server-side.
- **CMS Tabs:**
  1. **Settings:** Edit couple info, Akad/Resepsi, Maps, Bank details, & WhatsApp invitation message template.
  2. **Love Story:** CRUD + reorder chapters with ImageKit photo upload.
  3. **Gallery:** Upload/delete prewedding photos via ImageKit (`/api/admin/imagekit-auth` + server-side delete via `imagekit_file_id`).
  4. **Guest List (`GuestManager.tsx`):** Add single or bulk guest names, category, optional WhatsApp number; auto-generate personal link (`/?to=<EncodedName>`); 1-click "Copy Message + Link"; 1-click "Send via WhatsApp" (`https://wa.me/...`); toggle `is_sent` status; delete guest.
  5. **RSVP & Wishes:** View attendance summary counts, delete spam messages, export CSV.

## 8. Environment Variables
- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`
- `IMAGEKIT_PUBLIC_KEY`
- `IMAGEKIT_PRIVATE_KEY`
- `IMAGEKIT_URL_ENDPOINT`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `SESSION_SECRET`