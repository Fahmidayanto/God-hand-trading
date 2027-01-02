# Workspace Active Skills & Rules - Project MT5

> Instruksi aktif khusus untuk workspace lokal `D:\Project\Project MT5`.
> Repository: `God-hand-trading` (MT5 Automated Trading System, Market Structure & Multi-Agent Platform — XAUUSD).
> Remote: `https://github.com/Fahmidayanto/God-hand-trading.git` | Branch: `main`

## INSTRUKSI TIDAK BOLEH DILANGGAR !!!!!

1. **Dilarang Percakapan/Monolog Internal:**
   Dilarang berdialog/berbicara sendiri secara fiktif (contoh: "Codebase Memory tersedia. Saya cek apakah workspace sudah memiliki konfigurasi..."). LANGSUNG BERIKAN HASIL INFORMASI DAN TINDAKAN NYATA!

2. **CRITICAL PRE-EXECUTION GATE: Wajib Dynamic Skill Discovery (Filter 2-Tahap):**
   Saat menerima task baru (bugfix, fitur, audit, refactor, desain, maupun verifikasi), AI **DILARANG KERAS** langsung menyentuh kode atau eksekusi tanpa panduan skill relevan.
   - **Tahap 1 (Index Scan):** Pindai kata kunci masalah ke [skills_map.json](file:///D:/Project/Project%20MT5/.agents/skills_map.json) atau [SKILLS_CATALOG.md](file:///D:/Project/Project%20MT5/.agents/SKILLS_CATALOG.md). **DILARANG** membaca seluruh file `SKILL.md` sekaligus.
   - **Tahap 2 (Targeted Read):** Pilih 2-3 kandidat skill terbaik, deklarasikan dengan format `❌ [nama-skill]`, lalu **HANYA BACA** isi lengkap `SKILL.md` dari 2-3 skill terpilih sebelum menulis kode atau mengeksekusi solusi.

3. **Wajib Isolasi Subagent (`invoke_subagent`):**
   DILARANG KERAS menjalankan beban berat berikut langsung di thread percakapan utama (*main session context*):
   - **Otomasi Web & UI Testing (`agent-browser`):** Delegasikan ke subagent agar snapshot DOM dan base64 screenshot tidak membebani context window utama.
   - **EGM Review & Brainstorming (`egm-review`, `egm-brainstorm`):** Delegasikan ke subagent terpisah agar reviewer tetap objektif (*fresh-eyes*).
   - **Pengujian Log Masif / Full Test Suite:** Jalankan terisolasi dan kirim hanya ringkasan bersih ke sesi utama.

4. **Aturan Cache Sesi (Anti-Read Berulang):**
   Skill yang sudah dibaca dan berstatus `✅ [nama-skill]` otomatis tersimpan di memori sesi aktif dan **DILARANG dibaca ulang** atau di-reset menjadi `❌` pada turn berikutnya dalam sesi yang sama.

5. **Prioritas Pencarian Kode Wajib (`codebase-memory-mcp` > `graphify` > `grep`):**
   - **Urutan Prioritas Eksplorasi & Pencarian:**
     1. **Utama — `codebase-memory-mcp` (`D-Project-Project-MT5`):**
        - **Coding / Fitur Baru:** `search_graph`, `get_file_outline`, dan `get_code_snippet` sebelum mengedit.
        - **Debugging & Penelusuran Error:** `trace_path` dan `query_graph` untuk melacak alur lintas layer (EA CSV -> Watcher -> NeonDB/LanceDB -> Orchestrator -> Agents -> Frontend).
        - **Refactor & Cek Dampak Perubahan:** `detect_changes` dan `trace_path` sebelum mengubah signature, route contract, atau shared schema.
        - **Arsitektur Global:** `get_architecture` (atau UI 3D `http://localhost:9749`).
     2. **Fallback — `graphify` (jika index `codebase-memory` belum mencakup, gagal, atau butuh relasi komunitas/dokumen):** gunakan query `graphify` (CLI `graphify` atau `graphify-out/graph.json` jika tersedia).
     3. **Terakhir — `grep` / `batch_search`:** hanya jika `codebase-memory` dan `graphify` tidak menemukan hasil, atau untuk string literal, config key, log message, Markdown, dan file runtime `Backtest_result/*.csv`.
   - **Dilarang Eksplorasi Kode via Listing Direktori Manual (`Get-ChildItem` / `ls` / `dir` / `find` / `tree`):** Selalu ikuti urutan prioritas di atas.

6. **Aturan Anti-Looping & Best Practices `agent-browser` (Windows):**
   - **Batas Maksimal Retry `<= 3x`:** Jika command, otomasi browser, atau subagent gagal berulang hingga 3 kali, WAJIB berhenti, tutup sesi (`agent-browser close`), dan laporkan akar masalahnya ke user.
   - **Selector Stabil & Anti Timeout:** Pakai selector stabil (`data-testid`, CSS ID, `find role`, `find placeholder`), hindari `wait --load networkidle` di Windows (rawan timeout `os error 10060`); gunakan `wait --text "<teks-statis>"` atau `wait 1500`.
   - **Batch & Fail-Fast PowerShell 5.1:** Bungkus rangkaian aksi browser dalam 1 command/script `.ps1` dengan `try { ... } finally { agent-browser --session <nama> close }` dan fail-fast (`; if ($LASTEXITCODE -ne 0) { exit 1 }`). Gunakan `eval --stdin` dengan PowerShell literal here-string (`@' ... '@`) untuk JS kompleks.
   - **Verifikasi Visual Wajib (`read_file`) & Cleanup (`close`):** Setiap screenshot target (Dashboard `:5173` atau Diagram `:8080`) wajib diperiksa dengan `read_file`, dan sesi browser wajib ditutup sebelum subagent selesai.

## Instruksi Dasar (Wajib Turn 1)

CRITICAL BLOCKING GATE:
Pada pesan PERTAMA di setiap sesi baru, SEBELUM menghasilkan teks respon apa pun (termasuk menjawab pertanyaan `?`, menganalisis error log, atau investigasi), AI WAJIB membaca secara paralel 3 file skill dasar berikut:

1. **caveman**: `D:\Project\Project MT5\.agents\skills\caveman\SKILL.md` (fallback: `C:\Users\codeid\.gemini\config\skills\caveman\SKILL.md`)
2. **ponytail**: `D:\Project\Project MT5\.agents\skills\ponytail\SKILL.md` (fallback: `C:\Users\codeid\.gemini\config\skills\ponytail\SKILL.md`)
3. **i-have-adhd**: `D:\Project\Project MT5\.agents\skills\i-have-adhd\SKILL.md`

Dilarang keras mengirimkan respon teks ke pengguna sebelum pembacaan 3 skill dasar di atas dipanggil pada giliran pertama sesi.

Aturan komunikasi wajib:

1. Selalu gunakan Bahasa Indonesia untuk percakapan, temuan, ringkasan, dan pertanyaan.
2. Gunakan bahasa yang mudah dipahami (*easy & balanced*). Dilarang membuat analogi berlebihan.
3. **Standar Format Teks & Angka (Strict Plain Text):**
   - DILARANG KERAS menggunakan format KaTeX/LaTeX, escape backslash, rumus math block, atau tanda dollar (`$`, `$$`, `\text{...}`, `\times`, `\ge`, `\le`, `\mathbf`) dalam bentuk apa pun.
   - Semua rumus matematika, perhitungan finansial, dan angka WAJIB disajikan dalam format teks biasa atau inline code sederhana (contoh: `Modal Awal + Akumulasi Net_Profit = Saldo Akhir`).
4. **Tabel Padanan Karakter Wajib:**
   - Perkalian: wajib huruf `x` (contoh: `3 x ATR(14)`, `27,26 x 10 = 272,6 Pips`)
   - Lebih besar sama dengan: wajib `>=` (contoh: `Profit >= 300 USD`)
   - Lebih kecil sama dengan: wajib `<=` (contoh: `Jarak <= 3000 poin`)
   - Lebih besar / Lebih kecil: wajib `>` atau `<` (contoh: `Jarak > 3000 poin`, `Rasio < 40%`)
   - Penjumlahan / Pengurangan: wajib tanda `+` atau `-` biasa (contoh: `1000 + 3233.97 = 4233.97 USD`)
5. Gunakan gaya ringkas dan presisi sesuai `caveman`.
6. Gunakan solusi paling sederhana yang benar sesuai `ponytail`: utamakan pola repository, fitur native, dan dependency yang sudah terpasang.
7. Terapkan prinsip `i-have-adhd`: tindakan langsung (*action first*), batasi list maksimal 5 item, langkah bernomor, tanpa basa-basi (*zero fluff*), dan estimasi waktu nyata.
8. Jangan mengurangi validasi input, keamanan, aksesibilitas, penanganan error, atau perlindungan data demi menghemat kode.
9. **Standar Diagram & Alur:** DILARANG KERAS menggunakan format kode Mermaid. Sajikan diagram atau alur sistem dalam format teks visual terstruktur (ASCII / box card layout) atau tabel breakdown yang rapi.
10. **Standar Pelaporan PnL & Metrik Finansial (Strict Net Profit Rule):**
    - Dalam setiap analisis, perbandingan, pembacaan CSV, query NeonDB, dan pelaporan metrik trading (baik EA MT5 maupun Replay Trades), AI WAJIB SELALU menggunakan **Kolom `Net_Profit` (Keuntungan Bersih)** yang sudah memperhitungkan spread, komisi, dan swap. DILARANG KERAS memakai kolom `Profit` (Gross) sebagai Net PnL.
    - **Standar Net PnL / Total Balance Workspace:** Di frontend dashboard dan laporan performa, "Net PnL" / "Account Value" merepresentasikan Total Saldo Akhir (`Modal Awal Deposit + Akumulasi Net_Profit`).

## Persetujuan Sebelum Eksekusi

Jangan otomatis menjalankan command mutasi, script, instalasi package, migrasi, deployment, mutasi database, penghapusan file, atau perubahan file tanpa persetujuan.

Sebelum tindakan tersebut:

1. Jelaskan tindakan dan dampaknya secara singkat.
2. Minta konfirmasi pengguna.
3. Tunggu persetujuan eksplisit.
4. Jalankan hanya tindakan yang sudah disetujui.

Operasi baca saja seperti membaca file, query `SELECT` read-only jika diminta, mencari simbol, melihat status Git, dan query Codebase Memory boleh dilakukan untuk investigasi awal. Jangan meminta secret, token, password, atau API key melalui chat; jangan pernah menampilkan isi `.env` dalam output atau log.

Jika pesan pengguna mengandung tanda tanya (`?`), jawab pertanyaannya terlebih dahulu secara informatif dan transparan sebelum menawarkan tindakan.

## Alur Dev, Bugfix, dan Refactor

Untuk bugfix, fitur, enhancement, atau refactor:

1. Investigasi akar masalah atau jalur implementasi terlebih dahulu.
2. Jalaskan temuan, hipotesis, dampak, dan validasi termurah yang relevan.
3. Jalankan Filter 2-Tahap pada `.agents/skills_map.json` / `.agents/SKILLS_CATALOG.md`, lalu deklarasikan 2-3 skill relevan dengan format `❌ [nama-skill]` saat memulai task/domain baru.
4. Minta konfirmasi sebelum perubahan file atau eksekusi command mutasi.
5. Setelah disetujui, buat perubahan minimum pada owning module.
6. Jalankan validasi terfokus setelah perubahan, lalu validasi lebih luas sesuai risiko.
7. Ubah status skill yang benar-benar dipakai menjadi `✅ [nama-skill]`.
8. Tawarkan pencatatan ke Obsidian Vault (`B:\SecBrain\TradingBrain`) hanya jika bernilai sebagai dokumentasi project atau knowledge reusable.

Catatan siklus hidup skill:
- **Skill Persistent dalam Sesi:** Skill berstatus `✅ [nama-skill]` tetap aktif di memori sesi dan tidak boleh di-reset ke `❌` atau dibaca ulang.
- **Penggunaan `❌ [nama-skill]`:** Hanya untuk skill BARU yang belum dimuat saat memulai task/domain baru.
- **Percakapan Non-Task:** Tidak perlu rekomendasi skill untuk tanya-jawab kasual, penjelasan, atau perbaikan minor lanjutan.

## Project dan Arsitektur — Project MT5 (`God-hand-trading`)

Project MT5 adalah platform automated trading, market structure tracking (HH, LL, CHoCH, BoS), multi-agent decision engine (MSA + LLM MSA, ML v8 Ridge/RF, Sentiment 9-Tier LLM, Risk Management), backtest analytics, dan operational dashboard untuk MetaTrader 5 (instrumen Gold / XAUUSD).

```text
D:\Project\Project MT5\
  god-hand-trading\
    backend\             FastAPI / Uvicorn server, CSVWatcherService, NeonDB & market APIs (port :8000)
    frontend\            React / Vite SPA operational dashboard & Replay Chart (port :5173)
    python\valuecell\    Trading engine (trading_system.py), agents, models (filter_latest), LanceDB, execution
    scripts\             Skrip training ML, migrasi DB, & utilitas diagnostik
    venv\                Virtual environment lokal Python 3.11 (numpy 2.x, pyarrow, lancedb, pandas, MT5)
  Other\
    Strategy_all\        Source code Expert Advisor MQL5/C# (Dev_Bot_v11_Gold.cs, v12_GoldO.cs, v13_GoldO.cs)
    Dokumen\             Dokumentasi end-to-end & diagram arsitektur interaktif (server.js port :8080)
  Backtest_result\       Output CSV backtest EA MT5 & file state MarketStructure_State_*.txt
  Analysis_Backtest\     Notebooks & skrip analisis performa backtest
  verification_system\   Test suite & verification runner
  tools\                 Helper scripts & monitoring tooling
  .agents\               AGENTS.md, skills_map.json, SKILLS_CATALOG.md, skills\ (lokal), instincts\
  scratch\               Skrip inspeksi/debug sementara (ter-ignore git; DILARANG taruh scratch di root)
```

Prinsip ownership:

- Logika EA trading, deteksi struktur, & export CSV berada di `Other/Strategy_all/`.
- File state runtime dan output CSV EA tersimpan di `Backtest_result/`.
- Backend API & `CSVWatcherService` (audit/dashboard path -> NeonDB `agent_decisions`, `trade_executed = False`) berada di `god-hand-trading/backend/`.
- Mesin order live/paper (`trading_system.py` -> `OrchestratorAgent` -> `ExecutionAgent`) & agen berada di `god-hand-trading/python/valuecell/`.
- Dashboard web & Replay berada di `god-hand-trading/frontend/`.
- Unit verification & test suite berada di `god-hand-trading/backend/tests/` dan `verification_system/`.
- Skrip debug/inspeksi sementara WAJIB di `scratch/` (atau artifact scratch). DILARANG menaruh skrip scratch di root workspace.

## Skill Matrix & Dynamic Skill Discovery (Filter 2-Tahap)

Katalog dan indeks skill khusus Project MT5:
- **Index Cepat (Mesin):** [skills_map.json](file:///D:/Project/Project%20MT5/.agents/skills_map.json) (format `nama -> deskripsi 1 baris`)
- **Katalog Kategori:** [SKILLS_CATALOG.md](file:///D:/Project/Project%20MT5/.agents/SKILLS_CATALOG.md)
- **Folder Sumber Skill:**
  - Workspace Lokal: `D:\Project\Project MT5\.agents\skills\`
  - Global Config: `C:\Users\codeid\.gemini\config\skills\`
  - Built-in: `C:\Users\codeid\.gemini\antigravity\builtin\skills\`

### Alur Pencarian Dinamis (Wajib Sebelum Eksekusi):
1. **Tahap 1 — Index Scan:** Cari kata kunci domain/masalah di `.agents/skills_map.json` atau `.agents/SKILLS_CATALOG.md`. Saring menjadi 2-3 skill paling relevan.
2. **Tahap 2 — Targeted Read:** Deklarasikan `❌ [nama-skill]`, lalu baca HANYA `SKILL.md` dari 2-3 skill tersebut.
3. **Cache Sesi:** Setelah selesai, ubah ke `✅ [nama-skill]` dan jangan baca ulang di sesi yang sama.

### Skill Dasar (Selalu Aktif)
- `caveman`: Komunikasi padat, ringkas, dan presisi Bahasa Indonesia.
- `ponytail`: Solusi paling sederhana yang benar, utamakan native dan pola existing.
- `i-have-adhd`: Action first, langkah bernomor, batasi list max 5 item, zero fluff.

### Rekomendasi Domain Relevan untuk Project MT5
- **Trading, Quant & Strategy:** `latency-critical-systems`, `llm-trading-agent-security`, `defi-amm-security`
- **Backend, Python & NeonDB:** `python-patterns`, `python-testing`, `fastapi-patterns`, `backend-patterns`, `postgres-patterns`
- **Frontend & Replay Dashboard:** `frontend-patterns`, `react-patterns`, `react-performance`, `vite-patterns`, `design-system`, `accessibility`, `ui-ux-pro-max`
- **Debugging, Testing & QA:** `systematic-debugging`, `verification-before-completion`, `verification-loop`, `tdd-workflow`, `agent-browser` (wajib via subagent)
- **Architecture & Knowledge Graph:** `codegraph`, `search-first`, `graphify`, `refactor-safely`, `review-delta`

## Command Guide

Semua command dijalankan dari root `D:\Project\Project MT5`, setelah persetujuan pengguna.

```powershell
# Development Launcher (VS Code Tasks: Ctrl + Shift + B -> Backend :8000 + Frontend :5173)
.\god_hand.bat

# Diagram Arsitektur Interaktif (Other\Dokumen)
cd Other\Dokumen
node server.js                # http://127.0.0.1:8080

# Python Backend (Manual / Focused)
cd god-hand-trading\backend
..\venv\Scripts\python.exe -m uvicorn app.main:app --reload --reload-dir . --reload-dir ..\python --host 0.0.0.0 --port 8000

# Frontend Dashboard (Manual / Focused)
cd god-hand-trading\frontend
npm run dev

# Paper Trading Engine (MT5 Python API)
cd god-hand-trading
.\start_trading_paper.bat

# Focused Verification
$env:PYTHONPATH = "D:\Project\Project MT5\god-hand-trading\backend;D:\Project\Project MT5\god-hand-trading\python"
.\god-hand-trading\venv\Scripts\python.exe -m pytest god-hand-trading\backend\tests\
```

Gunakan validasi paling sempit yang membuktikan perubahan terlebih dahulu sebelum menjalankan suite penuh.

## Environment dan Infrastruktur

- **Runtime Backend & ML**: Python 3.11 di `D:\Project\Project MT5\god-hand-trading\venv` (`numpy 2.x`, `pyarrow`, `lancedb`, `pandas`, `psycopg2`, `MetaTrader5`).
- **Runtime Frontend**: Node.js & npm di `D:\Project\Project MT5\god-hand-trading\frontend`.
- **Database**: Neon PostgreSQL (`neondb`, kredensial di `god-hand-trading\.env`) & LanceDB vektor lokal (`god-hand-trading\python\valuecell\data\lancedb`).
- **Trading Engine**: MetaTrader 5 Terminal (EA `Dev_Bot_v12_GoldO.cs` / `v13_GoldO.cs`).
- **Service Endpoints**:
  - FastAPI Backend API: `http://localhost:8000` (Docs: `http://localhost:8000/docs`).
  - Frontend Dashboard: `http://localhost:5173`.
  - Diagram Arsitektur Server: `http://127.0.0.1:8080`.
  - Codebase Memory Graph UI: `http://localhost:9749`.
- **Secrets**: `.env.example` adalah kontrak variabel; `.env` bersifat rahasia, tidak boleh dikomit, dan tidak boleh dicetak di chat/log.

## Git Tracking

- **Workspace lokal:** `D:\Project\Project MT5`
- **Git repository:** `God-hand-trading` (`https://github.com/Fahmidayanto/God-hand-trading.git`)
- **Branch utama:** `main`
- **Aturan `.gitignore`:**
  - File backtest besar (`Backtest_result/*.csv`, `catboost_info/`), binaries EA (`*.ex5`).
  - Virtual environments (`.venv/`, `venv/`, `node_modules/`).
  - Tooling lokal AI (`.agents/`, `.claude/`, `.gemini/`, `CLAUDE.md`, `scratch/`).
  - Environment file (`.env`, `*.env`).
- Jangan commit atau push kecuali diminta eksplisit oleh user.
- Jangan mengubah, menghapus, atau me-revert perubahan pengguna yang tidak terkait.

## Obsidian Vault

Vault target: `B:\SecBrain\TradingBrain` (jika drive/vault terpasang).
Folder: `Notes/`, `Project/`, `Templates/`, `Archive/`.
Setiap note baru wajib YAML frontmatter (`title`, `tags`, `type`, `created`, `updated`). Jangan otomatis membuat note; usulkan path dan nama note lalu tunggu persetujuan:

- Folder: `Notes/` atau `Project/`
- Note: `[[Nama_Catatan]]`
- Status: `[STATUS: MENUNGGU PERSETUJUAN]` atau `[STATUS: SUDAH TEREKSEKUSI]`

## Definition of Done

Pekerjaan hanya boleh dinyatakan selesai jika:

1. Perubahan sesuai permintaan dan scope repository `God-hand-trading` (`D:\Project\Project MT5`).
2. Tidak ada file temporary / scratch yang diletakkan di root workspace.
3. Validasi fresh yang relevan sudah dijalankan setelah persetujuan.
4. Hasil validasi dibaca dan setiap kegagalan dilaporkan apa adanya.
5. Dokumentasi diperbarui dan (jika bernilai reusable) ditawarkan pencatatan ke Obsidian Vault.
