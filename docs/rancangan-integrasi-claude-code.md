# Rancangan: integrasi Workbase dengan Claude Code

Status: **tahap 1–3 sudah diimplementasikan (lihat `packages/mcp/README.md`), belum di-deploy**. Tahap 4 belum.

## 1. Tujuan

Dari Claude Code, pengguna bisa melihat dan mengerjakan tugasnya di Workbase, misalnya:

- "Tugas saya apa saja minggu ini?"
- "Buat kartu 'Perbaiki login' di To Do proyek ini."
- "Pindahkan kartu itu ke Done dan beri komentar ringkasan perubahannya."

Di luar versi awal: hapus data, kelola anggota/proyek, admin, chat, lampiran, dan persetujuan agent.

## 2. Arsitektur

```
Claude Code ──stdio──> packages/mcp (di laptop) ──HTTPS + token──> /api/v1 (workbase.mendunia.id)
```

Server MCP hanya penerjemah. Ia tidak menyentuh database. Semua izin, validasi, activity log,
dan update realtime tetap dikerjakan API yang sudah ada.

## 3. Token API pribadi

### Data

Tabel baru `ApiToken`, terpisah dari `Session` dan `UserToken`:

| Kolom | Isi |
|---|---|
| `id`, `userId` | pemilik; ikut terhapus bila user dihapus |
| `name` | label, mis. "Laptop kantor" |
| `tokenHash` | SHA-256 dari rahasia; token asli hanya ditampilkan sekali |
| `access` | `READ` atau `READ_WRITE` |
| `expiresAt` | default 90 hari, maksimal 1 tahun |
| `lastUsedAt`, `revokedAt`, `createdAt` | pemantauan dan pencabutan |

Format token: `wbp_<id>_<rahasia>`.

### Autentikasi

- Ditangani di `middleware/authenticate.ts`: bila bearer berawalan `wbp_`, cek tabel `ApiToken`;
  selain itu jalur JWT seperti sekarang.
- `resolveActor` tidak diubah, sehingga token tidak bisa dipakai untuk Socket.IO.
- Cek di setiap request: hash cocok, belum dicabut, belum kedaluwarsa, user aktif. Peran organisasi
  dibaca saat itu juga, jadi perubahan peran langsung berlaku.
- **Tolak secara default.** Token hanya boleh mengakses route yang didaftarkan di bagian 5.
  Route lain menjawab 403, termasuk `/admin`, `/me/password`, `/auth/sessions`, agents, dan route
  yang ditambahkan di masa depan.
- Token `READ` hanya boleh `GET`.

### Pengelolaan

- `GET/POST/DELETE /api/v1/me/api-tokens`, hanya bisa dipanggil dengan sesi login biasa.
  Token tidak bisa membuat token lain.
- Halaman di web, dekat daftar perangkat: buat, lihat terakhir dipakai, cabut.
- Semua token dicabut saat password diganti/direset, akun dinonaktifkan, atau user memilih keluar
  dari semua perangkat (titik yang sama dengan `revokeUserSessions`).
- Pembuatan dan pencabutan dicatat di `AuditLog`.
- Rate limit tambahan per token (usul: 60 request/menit), di atas limit per IP yang sudah ada.
- Header `Authorization` tidak boleh muncul di log `pino-http`; periksa dan redaksi.

## 4. Paket `packages/mcp`

- TypeScript, memakai SDK resmi MCP. Cek dokumentasi versi terbaru saat implementasi.
- Konfigurasi lewat env: `WORKBASE_URL`, `WORKBASE_TOKEN`.
- Skema input ditulis sendiri (SDK butuh zod 4); hanya tipe data yang diambil dari `@nexus/shared`.
- Di-build menjadi satu file JS supaya anggota tim tidak perlu meng-clone repo.

Pemasangan:

```powershell
claude mcp add workbase --env WORKBASE_URL=https://workbase.mendunia.id --env WORKBASE_TOKEN=<token> -- node C:\path\workbase-mcp.mjs
```

Catatan: token tersimpan sebagai teks biasa di konfigurasi Claude Code. Karena itu ada masa
berlaku, tingkat akses, dan tombol cabut.

## 5. Daftar tool dan route yang diizinkan

| Tool | Route (`/api/v1`) | Ubah data |
|---|---|---|
| `list_projects` | `GET /projects` | tidak |
| `list_my_tasks` | `GET /me/tasks` | tidak |
| `get_board` | `GET /projects/:id/board` | tidak |
| `get_card` | `GET /cards/:id`, `GET /cards/:id/comments` | tidak |
| `create_card` | `POST /projects/:id/cards` | ya |
| `update_card` (judul, deskripsi, prioritas, tanggal, selesai) | `PATCH /cards/:id` | ya |
| `move_card` | `POST /cards/:id/move` | ya |
| `add_checklist_item` | `POST /cards/:id/checklist` | ya |
| `set_checklist_item` | `PATCH /checklist/:id` | ya |
| `add_comment` | `POST /cards/:id/comments` | ya |

Detail perilaku:

- Tool menerima URL proyek (`…/projects/<id>`) selain ID.
- `get_board` mengembalikan ringkasan (list, judul, assignee, tenggat), bukan seluruh deskripsi,
  supaya hemat token.
- `move_card` menerima nama list tujuan; server MCP menghitung `prevId`/`nextId` (default: paling bawah).
- Deskripsi kartu tersimpan sebagai HTML. Dibaca sebagai teks biasa; saat menulis, teks di-escape
  lalu dibungkus paragraf, dan tetap disanitasi API.
- Mention di komentar tidak didukung di versi awal.

## 6. Keamanan

| Risiko | Penanganan |
|---|---|
| Teks di kartu/komentar menyuruh Claude melakukan sesuatu | Hasil tool ditandai sebagai data tak tepercaya; tidak ada tool hapus atau admin |
| Aksi tulis tak disengaja | Izinkan otomatis hanya tool baca di Claude Code; tool tulis tetap minta konfirmasi |
| Komentar/perubahan memicu notifikasi, termasuk ke grup WhatsApp proyek | Disebut di deskripsi tool; tim diberi tahu |
| Token bocor | Disimpan sebagai hash, kedaluwarsa, bisa dicabut, akses dibatasi ke daftar route |

Konfirmasi tool tulis bergantung pada pengaturan izin di laptop pengguna, bukan dijaga server.
Batas yang dijaga server hanya izin pemilik, tingkat akses token, dan daftar route.

## 7. Urutan pengerjaan

1. **API token:** schema + migrasi, middleware, route kelola, pencabutan, test (database nyata,
   organisasi uji terisolasi): route di luar daftar ditolak, `READ` tidak bisa menulis, token
   dicabut/kedaluwarsa/user nonaktif ditolak, proyek privat tetap tertutup.
2. **UI token** di web.
3. **`packages/mcp`** dan uji terhadap API lokal.
4. **Deploy:** `npm run db:deploy`, lalu uji dengan token `READ` di produksi sebelum `READ_WRITE`.

## 8. Nanti (bila dipakai banyak orang)

Pindahkan MCP ke dalam API sebagai server HTTP (`/mcp`) supaya pengguna tidak perlu memasang file
apa pun, dengan OAuth sebagai pengganti token tempel.

## 9. Keputusan yang perlu dikonfirmasi

| Pertanyaan | Usul |
|---|---|
| Siapa boleh membuat token? | Semua anggota, izinnya sama dengan akunnya |
| Masa berlaku default | 90 hari |
| Tool `add_comment` masuk versi awal? | Ya |
