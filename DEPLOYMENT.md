# Deployment Runbook

Panduan deploy undangan pernikahan (Astro SSR + Cloudflare Pages + Turso + ImageKit).

## Arsitektur produksi

- **Hosting:** Cloudflare Pages (fungsi SSR dari adapter `@astrojs/cloudflare`, output `dist/` berisi `_worker.js`, `_routes.json`, dan aset statis).
- **Database:** Turso (libSQL) lewat driver HTTP `@libsql/client/web`, aman untuk runtime Workers.
- **Media upload CMS:** ImageKit (upload langsung dari browser memakai signature dari server, hapus file lewat API server).
- **Aset statis:** foto, ornamen, dan BGM ada di `public/` dan ikut ter-deploy ke CDN Cloudflare.
- **Repository:** `git@github.com:aditasyhari/wedding-invitation-cms.git`, branch utama `main`.

## 1. Persiapan sekali saja

### a. Kredensial environment

Siapkan 8 variabel berikut untuk environment **Production** di Cloudflare Pages:

| Variabel | Sifat | Catatan |
| --- | --- | --- |
| `TURSO_DATABASE_URL` | rahasia | `libsql://...` dari Turso |
| `TURSO_AUTH_TOKEN` | rahasia | token database Turso |
| `IMAGEKIT_PUBLIC_KEY` | publik | public key ImageKit |
| `IMAGEKIT_PRIVATE_KEY` | rahasia | private key ImageKit |
| `IMAGEKIT_URL_ENDPOINT` | publik | `https://ik.imagekit.io/<id>` |
| `ADMIN_EMAIL` | rahasia | email login admin produksi |
| `ADMIN_PASSWORD` | rahasia | password admin produksi, minimal 16 karakter unik |
| `SESSION_SECRET` | rahasia | string acak minimal 32 karakter untuk menandatangani cookie admin |

Penting:

- File `.env` lokal saat ini masih memakai nilai contoh untuk `ADMIN_EMAIL`, `ADMIN_PASSWORD`, dan `SESSION_SECRET`. Jangan pakai nilai itu di produksi. Buat kredensial kuat di dashboard Cloudflare dan perbarui `.env` lokal bila perlu.
- Buat `SESSION_SECRET` acak, contoh: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
- Mengganti `SESSION_SECRET` akan membuat semua sesi admin yang aktif logout.
- File `.env`, `.dev.vars`, `.wrangler`, `dist`, dan `node_modules` sudah masuk `.gitignore`, jadi tidak ikut ter-push.

### b. Database Turso

Database live saat ini sudah berisi skema (migrasi `0000` sampai `0002`), 17 foto galeri, 3 bab love story, dan pengaturan undangan. Tidak perlu langkah tambahan untuk database yang sudah ada.

Jika nanti membuat database baru dari nol:

1. Buat database di Turso, lalu salin URL dan buat token akses.
2. Terapkan migrasi SQL berurutan dari folder `drizzle/`:
   - `0000_hesitant_doctor_spectrum.sql`
   - `0001_neat_switch.sql`
   - `0002_noisy_iceman.sql`
   
   Contoh: `turso db shell <nama-db> < drizzle/0000_hesitant_doctor_spectrum.sql`, lalu file berikutnya.
3. Data awal (settings, love story, galeri, ucapan) akan otomatis diisi oleh `ensureSeeded()` saat request pertama.

### c. ImageKit

Tidak ada perubahan wajib. Pastikan `IMAGEKIT_URL_ENDPOINT` sama dengan URL endpoint ImageKit yang dipakai. Upload gambar dari browser akan memakai domain produksi secara otomatis.

## 2. Deploy utama: Cloudflare Pages + GitHub (disarankan)

Cara ini membuat setiap `git push origin main` otomatis ter-deploy, dan mendukung preview per branch/PR.

1. Buka dashboard Cloudflare, masuk ke **Workers & Pages**, pilih **Create**, lalu **Pages**, lalu **Connect to Git**.
2. Hubungkan akun GitHub dan pilih repository `aditasyhari/wedding-invitation-cms`.
3. Isi pengaturan project:
   - **Project name:** `wedding-invitation` (menentukan alamat `<project>.pages.dev`, boleh diganti).
   - **Production branch:** `main`.
   - **Framework preset:** Astro.
   - **Build command:** `npm run build` (menjalankan `astro check && astro build`, jadi error tipe akan membatalkan deploy).
   - **Build output directory:** `dist`.
   - **Root directory:** `/`.
4. Tambahkan environment variable build `NODE_VERSION=22` (sesuai Node lokal).
5. Di **Settings > Variables and Secrets**, tambahkan 8 variabel dari tabel di atas untuk environment **Production**. Tandai sebagai **Secret** untuk `TURSO_AUTH_TOKEN`, `IMAGEKIT_PRIVATE_KEY`, `ADMIN_PASSWORD`, `SESSION_SECRET`, dan sebaiknya `TURSO_DATABASE_URL` serta `ADMIN_EMAIL`.
6. Pastikan konfigurasi Functions sudah memakai `compatibility_date = 2025-04-01` dan flag `nodejs_compat`. Nilai ini sudah ada di `wrangler.toml` (`pages_build_output_dir = "./dist"`), sehingga biasanya terbaca otomatis saat build. Jika dashboard tidak membacanya, isi manual di **Settings > Functions**.
7. Klik **Save and Deploy** dan tunggu build selesai.
8. (Opsional) Tambahkan domain kustom di **Settings > Custom domains**, lalu arahkan DNS ke `<project>.pages.dev`. HTTPS aktif otomatis.

### Environment Preview

Jangan memberi kredensial Turso, ImageKit, atau admin produksi ke environment **Preview**. Preview deployment memakai database live yang sama, sehingga perubahan dari preview bisa masuk ke data asli (ucapan, seed, upload). Biarkan Preview tanpa variabel (halaman undangan akan memakai data fallback statis) atau sediakan database Turso dan ImageKit terpisah untuk preview.

### Alur rilis berikutnya

1. Ubah kode atau konten di lokal.
2. Jalankan `npx astro check` dan `npm run build` sampai bersih.
3. `git add`, `git commit`, lalu `git push origin main`.
4. Cloudflare Pages otomatis build dan deploy. Pantau log build di dashboard.

## 3. Alternatif: deploy lewat CLI Wrangler

Gunakan jika tidak ingin menghubungkan GitHub ke dashboard Cloudflare.

```powershell
npx wrangler login
npm run build
npx wrangler pages project create wedding-invitation --production-branch main
npx wrangler pages secret put TURSO_DATABASE_URL --project-name wedding-invitation
# ulangi untuk 7 variabel lainnya
npx wrangler pages deploy dist --project-name wedding-invitation --branch main
```

Untuk otomatisasi lewat GitHub Actions, buat workflow yang menjalankan `npm ci`, `npm run build`, lalu `cloudflare/wrangler-action` dengan `pages deploy dist`. Workflow ini membutuhkan repository secrets `CLOUDFLARE_API_TOKEN` dan `CLOUDFLARE_ACCOUNT_ID`. Hubungkan GitHub langsung ke Cloudflare Pages lebih sederhana karena tidak perlu menyimpan token Cloudflare di GitHub.

## 4. Verifikasi setelah deploy

1. Buka `https://<domain>/` di ponsel dan desktop:
   - cover dan hero tampil, tombol musik berfungsi,
   - kartu mempelai memakai foto portrait terbaru,
   - acara tampil 3 sesi termasuk Ngunduh Mantu,
   - countdown, peta, tambah ke kalender, galeri 17 foto, love story 3 bab tampil,
   - panel ucapan bisa digulir dan dock ikon bekerja,
   - tidak ada error di console browser.
2. Buka `/admin/login`, login dengan kredensial produksi, lalu cek halaman dashboard, galeri, love story, tamu, ucapan, dan pengaturan. Hindari menyimpan data uji ke database live.
3. Cek health API tanpa menulis data, misalnya `POST /api/rsvp` dengan body bukan JSON harus mengembalikan `415`.
4. Cek aset statis (foto, audio BGM, ornamen) mengembalikan status 200 dan di-cache CDN.
5. Jika perlu log runtime: `npx wrangler pages deployment tail --project-name wedding-invitation`.

## 5. Rollback dan pemeliharaan

- **Rollback kode:** dashboard Cloudflare Pages, menu **Deployments**, pilih deployment stabil sebelumnya, lalu **Rollback**. Rollback tidak mengubah database maupun file ImageKit.
- **Backup database sebelum perubahan skema:** `turso db dump <nama-db> > backup.sql`.
- **Migrasi skema bersifat maju:** tambahkan kolom atau tabel baru, hindari menghapus kolom secara langsung. Simpan file migrasi baru di `drizzle/` dan commit.
- **Rotasi kredensial:** ubah nilai di **Variables and Secrets**, lalu deploy ulang (perubahan environment variable baru berlaku setelah deployment baru).

## 6. Hardening yang disarankan setelah live

- Aktifkan Cloudflare WAF Rate Limiting untuk `POST /api/rsvp` (misalnya 10 request per menit per IP) dan `POST /api/admin/login` (misalnya 5 request per menit per IP). API saat ini hanya mengandalkan honeypot dan dedupe payload, belum ada rate limit per IP.
- Pertimbangkan Cloudflare Turnstile di form RSVP jika mulai ada spam.
- Tambahkan file `public/_headers` untuk security header ( `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` atau `frame-ancestors`, `Permissions-Policy` ) bila diinginkan.
- Jangan pernah commit `.env` atau `.dev.vars`, dan jangan menempelkan isi kredensial ke issue, chat, atau log.
