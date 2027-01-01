# Deployment Runbook

Panduan deploy undangan pernikahan (Astro SSR + Cloudflare Workers + Turso + ImageKit).

## Arsitektur produksi

- **Hosting:** Cloudflare Workers dengan static assets (adapter `@astrojs/cloudflare`). Hasil build ada di `dist/`: `_worker.js/` sebagai entry Worker, sisanya aset statis yang disajikan langsung dari CDN.
- **CI/CD:** Cloudflare Workers Builds yang terhubung ke repository GitHub. Setiap push ke `main` otomatis build dan deploy.
- **Database:** Turso (libSQL) lewat driver HTTP `@libsql/client/web`, aman untuk runtime Workers.
- **Media upload CMS:** ImageKit (upload langsung dari browser memakai signature dari server, hapus file lewat API server).
- **Aset statis:** foto, ornamen, dan BGM ada di `public/` dan ikut ter-deploy ke aset Workers.
- **Repository:** `git@github.com:aditasyhari/wedding-invitation-cms.git`, branch utama `main`.

Konfigurasi Workers ada di `wrangler.toml`:

- `main = "./dist/_worker.js/index.js"`
- `assets` dengan `directory = "./dist"` dan `binding = "ASSETS"`
- `compatibility_flags = ["nodejs_compat"]`
- `keep_vars = true` agar variabel dan secret runtime dari dashboard tetap dipertahankan setiap deploy

`public/.assetsignore` mengecualikan `_worker.js`, `_routes.json`, dan `_redirects` agar file internal Worker tidak ikut terunggah sebagai aset statis.

## 1. Persiapan sekali saja

### a. Kredensial runtime

Siapkan 8 variabel berikut:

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

Penting membedakan dua tempat pengaturan variabel di Cloudflare:

- **Build variables and secrets** (layar Deploy / Settings > Build): hanya tersedia saat build, deploy, dan preview di CI. Dipakai untuk hal seperti `NODE_VERSION`. Bukan untuk kredensial aplikasi.
- **Runtime variables and secrets** (Worker > Settings > Variables and Secrets): inilah yang dibaca aplikasi saat melayani request (`Astro.locals.runtime.env`). Semua 8 kredensial aplikasi harus diisi di sini, bukan di build variables.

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

## 2. Deploy utama: Cloudflare Workers Builds + GitHub (disarankan)

1. Di dashboard Cloudflare, buka **Workers & Pages**, pilih **Create**, lalu **Import a repository** (Connect to Git).
2. Hubungkan akun GitHub dan pilih repository `aditasyhari/wedding-invitation-cms`.
3. Isi pengaturan project:
   - **Project name / Worker name:** `wedding-invitation` (harus sama dengan `name` di `wrangler.toml`; jika berbeda, ubah salah satunya).
   - **Production branch:** `main`.
   - **Build command:** `npm run build` (menjalankan `astro check && astro build`, jadi error tipe membatalkan deploy).
   - **Deploy command:** `npx wrangler deploy`.
   - **Root directory:** `/`.
4. Pada bagian **API token** di layar Deploy:
   - Pilih **Create new token** (opsi bawaan). Cloudflare otomatis membuat token internal untuk Workers Builds mem-deploy Worker Anda.
   - **API token name:** isi bebas, misalnya `wedding-invitation-builds`.
   - Ini bukan variabel aplikasi dan tidak perlu disimpan di repo.
5. Pada bagian **Variable name / Variable value** di layar yang sama (build variables):
   - Tambahkan `NODE_VERSION` dengan nilai `22` agar build memakai Node 22 seperti lokal.
   - Jangan masukkan 8 kredensial aplikasi di sini karena bagian ini hanya untuk proses build, bukan runtime.
6. Klik **Deploy**. Tunggu build dan deploy selesai. Worker akan tersedia di `https://wedding-invitation.<subdomain>.workers.dev`.
7. Buka **Worker > Settings > Variables and Secrets**, lalu tambahkan 8 variabel runtime dari tabel di atas. Pilih tipe **Secret** untuk `TURSO_AUTH_TOKEN`, `IMAGEKIT_PRIVATE_KEY`, `ADMIN_PASSWORD`, `SESSION_SECRET`, dan sebaiknya `TURSO_DATABASE_URL` serta `ADMIN_EMAIL`. Simpan, lalu deploy ulang (push commit baru atau retry deployment) agar variabel diterapkan.
8. (Opsional) Tambahkan domain kustom di **Settings > Domains & Routes**, misalnya `undangan.domainanda.com`. Jika zona domain ada di Cloudflare, DNS dan HTTPS diatur otomatis.

### Preview builds

Matikan preview builds atau jangan beri kredensial produksi ke preview. Preview memakai database Turso live yang sama, sehingga perubahan dari preview bisa masuk ke data asli (ucapan, seed, upload). Jika ingin preview aktif, sediakan database Turso dan ImageKit terpisah untuk preview.

### Alur rilis berikutnya

1. Ubah kode atau konten di lokal.
2. Jalankan `npx astro check` dan `npm run build` sampai bersih.
3. `git add`, `git commit`, lalu `git push origin main`.
4. Workers Builds otomatis build dan deploy. Pantau log di dashboard Worker > Deployments.

## 3. Alternatif: deploy lewat CLI Wrangler

```powershell
npx wrangler login
npm run build
npx wrangler deploy
```

Untuk variabel runtime lewat CLI:

```powershell
npx wrangler secret put TURSO_DATABASE_URL
npx wrangler secret put TURSO_AUTH_TOKEN
npx wrangler secret put IMAGEKIT_PUBLIC_KEY
npx wrangler secret put IMAGEKIT_PRIVATE_KEY
npx wrangler secret put IMAGEKIT_URL_ENDPOINT
npx wrangler secret put ADMIN_EMAIL
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put SESSION_SECRET
```

`wrangler.toml` sudah memakai `keep_vars = true`, sehingga variabel yang diatur lewat dashboard tidak terhapus saat deploy CLI.

## 4. Verifikasi setelah deploy

1. Buka `https://<domain>/` di ponsel dan desktop:
   - cover dan hero tampil, tombol musik berfungsi,
   - kartu mempelai memakai foto portrait terbaru,
   - acara tampil 3 sesi termasuk Ngunduh Mantu,
   - countdown, peta, tambah ke kalender, galeri 17 foto, love story 3 bab tampil,
   - panel ucapan bisa digulir dan dock ikon bekerja,
   - tidak ada error di console browser.
2. Buka `/admin/login`, login dengan kredensial produksi, lalu cek halaman dashboard, galeri, love story, tamu, ucapan, dan pengaturan. Hindari menyimpan data uji ke database live.
3. Cek health API tanpa menulis data, misalnya `POST /api/rsvp` dengan body bukan JSON dan tanpa header Origin harus ditolak (415 atau 403), bukan tersimpan.
4. Cek aset statis (foto, audio BGM, ornamen) mengembalikan status 200 dan di-cache CDN.
5. Untuk log runtime: `npx wrangler tail` atau menu **Logs** di dashboard Worker.

## 5. Rollback dan pemeliharaan

- **Rollback kode:** dashboard Worker > **Deployments**, pilih deployment stabil sebelumnya, lalu **Rollback**. Rollback tidak mengubah database maupun file ImageKit.
- **Backup database sebelum perubahan skema:** `turso db dump <nama-db> > backup.sql`.
- **Migrasi skema bersifat maju:** tambahkan kolom atau tabel baru, hindari menghapus kolom secara langsung. Simpan file migrasi baru di `drizzle/` dan commit.
- **Rotasi kredensial:** ubah nilai di **Variables and Secrets**, lalu deploy ulang.
- **Catatan runtime:** React 19 dideploy memakai `react-dom/server.edge` (alias di `astro.config.mjs`) karena build browser-nya membutuhkan `MessageChannel` yang tidak tersedia di Workers. Jangan hapus alias tersebut.

## 6. Hardening yang disarankan setelah live

- Aktifkan Cloudflare WAF Rate Limiting untuk `POST /api/rsvp` (misalnya 10 request per menit per IP) dan `POST /api/admin/login` (misalnya 5 request per menit per IP). API saat ini hanya mengandalkan honeypot, dedupe payload, dan pemeriksaan origin, belum ada rate limit per IP.
- Pertimbangkan Cloudflare Turnstile di form RSVP jika mulai ada spam.
- Tambahkan security header ( `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` ) lewat konfigurasi `_headers` bila diperlukan.
- Jangan pernah commit `.env` atau `.dev.vars`, dan jangan menempelkan isi kredensial ke issue, chat, atau log.
