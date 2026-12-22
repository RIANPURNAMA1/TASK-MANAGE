# Workbase MCP

Menghubungkan Claude Code ke Mendunia Workbase. Butuh Node.js 20+ dan token dari
**Pengaturan akun → Token API**.

## Build

```powershell
npm run build -w @nexus/mcp
```

Hasilnya satu file, `packages/mcp/dist/workbase-mcp.mjs`, yang bisa disalin ke laptop lain.

## Pasang di Claude Code

Ganti `<token>` dan path file:

```powershell
claude mcp add workbase --scope user --env WORKBASE_URL=https://workbase.mendunia.id --env WORKBASE_TOKEN=<token> -- node C:\path\workbase-mcp.mjs
```

Token tersimpan sebagai teks biasa di konfigurasi Claude Code. Mulai dengan token **Hanya baca**;
bila token bocor, cabut di halaman yang sama.

## Tool

Baca: `list_projects`, `list_my_tasks`, `get_board`, `get_card`.
Tulis (perlu token Baca & tulis): `create_card`, `update_card`, `move_card`, `add_checklist_item`,
`set_checklist_item`, `add_comment`.

Tidak ada tool hapus atau arsip. Perubahan bisa memicu notifikasi, termasuk ke grup WhatsApp proyek.
