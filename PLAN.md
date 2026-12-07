# PLAN — Windows File Manager (Electron + React + TypeScript)

> Dokumen ini adalah instruksi untuk coding agent. Kerjakan per fase, berurutan. Setiap fase harus lolos **Acceptance Criteria** + `npm run typecheck` + `npm run lint` sebelum lanjut ke fase berikutnya.

## 1. Tujuan Produk

File manager khusus Windows yang menggantikan pengalaman Windows Explorer untuk kebutuhan harian pemilik, dengan fokus pada:

1. **Cepat pindah ke folder yang sering dibuka** — sidebar otomatis (frecency) + folder yang di-pin + tabs.
2. **Melihat ukuran folder** untuk membersihkan storage — ukuran folder dihitung otomatis, live, dan ikut ter-update ketika isi folder berubah.
3. **Hidden files selalu tampil** (tanpa toggle).
4. **File extension selalu tampil** (tanpa toggle).

Bukan tujuan: cross-platform (macOS/Linux). Integrasi opsional Win+E per-user (tanpa admin) tersedia di Settings.

## 2. Keputusan yang Sudah Ditetapkan

| Topik                  | Keputusan                                                                                                                                                                                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Platform               | Windows 10/11 x64 saja                                                                                                                                                                                                                                     |
| Stack                  | Scaffold yang sudah ada: Electron 45 + Electron Forge 8 + Vite + TypeScript. Tambahkan **React** untuk renderer                                                                                                                                            |
| Folder "sering dibuka" | Gabungan: **otomatis dari riwayat (frecency)** + **pin manual**                                                                                                                                                                                            |
| Cara switch folder     | **Sidebar** (Pinned, Frequent, Drives) + **Tabs** seperti browser                                                                                                                                                                                          |
| Tabs                   | Bisa banyak tab; **dipulihkan** saat aplikasi dibuka lagi                                                                                                                                                                                                  |
| Ukuran folder          | Dihitung **otomatis saat folder dibuka**, angka **naik live** selama scan, lalu **auto-update** saat ada file ditambah/dihapus/diubah                                                                                                                      |
| Visualisasi storage    | **Kolom Size + sort berdasarkan ukuran** (MVP). Tambahan opsional nanti                                                                                                                                                                                    |
| Hidden files           | Selalu tampil file **Hidden**. File **protected OS** (atribut Hidden **dan** System sekaligus, mis. `pagefile.sys`, `$Recycle.Bin`, `System Volume Information`) **disembunyikan** — sama seperti default Explorer "Hide protected operating system files" |
| Extension              | Selalu tampil penuh (`report.final.pdf`)                                                                                                                                                                                                                   |
| Operasi file           | Lengkap: open, open with, copy, cut, paste, rename, delete (ke Recycle Bin), permanent delete (Shift+Del), new folder, new file, drag & drop (dalam app dan dari/ke app lain), zip/unzip, properties                                                       |
| Context menu           | **Menu custom** milik aplikasi + item **"Show more options"** yang membuka context menu Windows asli                                                                                                                                                       |
| View                   | **Details/List view** + **Grid view** dengan icon/thumbnail                                                                                                                                                                                                |
| Preview                | Preview pane untuk **gambar** saja                                                                                                                                                                                                                         |
| Tema                   | **Light mode**, background `#FFFFFF`                                                                                                                                                                                                                       |
| Bahasa UI              | English (asumsi — ganti jika pemilik minta Bahasa Indonesia)                                                                                                                                                                                               |
| Default file manager   | Opsional per-user untuk shortcut Win+E (tanpa admin) lewat Settings                                                                                                                                                                                        |

## 3. Arsitektur

```
┌──────────────────────────── Renderer (React, sandboxed) ───────────────────────────┐
│  TabBar · Sidebar · AddressBar/Breadcrumb · FileList(Details|Grid) · PreviewPane   │
│  State: zustand store per-tab                                                      │
└───────────────▲───────────────────────────────────────────────────────────────────┘
                │ typed IPC via contextBridge (window.api)
┌───────────────┴──────────── Preload (contextBridge) ──────────────────────────────┐
└───────────────▲───────────────────────────────────────────────────────────────────┘
┌───────────────┴──────────── Main process ─────────────────────────────────────────┐
│  fs service (list dir, ops) · shell service (open, trash, properties, context menu)│
│  history/frecency + pins + session store (JSON di userData)                        │
│  watcher service (fs.watch recursive)                                              │
└───────────────▲───────────────────────────────────────────────────────────────────┘
                │ MessagePort
┌───────────────┴──── utilityProcess: size-scanner (+ zip worker) ──────────────────┐
│  Walk direktori via Win32 FindFirstFileExW (koffi), cache ukuran, kirim progres     │
└────────────────────────────────────────────────────────────────────────────────────┘
```

### Prinsip

- **Keamanan Electron**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. Renderer hanya akses lewat `window.api` yang didefinisikan di preload. Semua channel IPC punya tipe di `src/shared/ipc.ts`. Validasi path di main (harus absolute, normalisasi dengan `path.resolve`).
- **Jangan blok main process**: scan ukuran & zip jalan di `utilityProcess`. Listing direktori pakai API async.
- **Virtualisasi list**: folder bisa berisi 100k+ item → gunakan `@tanstack/react-virtual` untuk Details dan Grid.

### Dependency yang ditambahkan

- `react`, `react-dom`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`
- `zustand` (state), `@tanstack/react-virtual` (virtual list)
- `koffi` (FFI ke Win32 — prebuilt, tidak perlu compile C++) untuk: atribut file, enumerasi cepat, `ShellExecuteExW` (Properties)
- `yazl` + `yauzl` (zip/unzip, streaming) — atau alternatif setara
- `vitest` (unit test)
- Native helper untuk "Show more options" (lihat Fase 7)

### Struktur folder target

```
src/
  main/            # main process
    index.ts
    ipc/            # handler per domain
    services/       # fs, shell, history, session, watcher, win32 (koffi bindings)
  preload/
    index.ts
  scanner/          # utilityProcess entry: size scanner, zip worker
  shared/           # tipe & kontrak IPC dipakai main/preload/renderer
  renderer/
    main.tsx
    App.tsx
    components/     # TabBar, Sidebar, AddressBar, FileList, GridView, PreviewPane, ContextMenu, dialogs
    store/
    styles/
```

Sesuaikan `forge.config.mts` (entry baru + entry utilityProcess) dan `index.html`. Hapus maker `deb` dan `rpm` (Windows saja); pertahankan Squirrel + ZIP.

## 4. Desain Detail Fitur

### 4.1 Listing direktori & atribut

- Node `fs.readdir` **tidak** menyembunyikan hidden files, tapi juga tidak memberi atribut Windows. Gunakan `FindFirstFileExW`/`FindNextFileW` via koffi (`FindExInfoBasic`, `FIND_FIRST_EX_LARGE_FETCH`) agar dalam **satu pass** dapat: nama, atribut, ukuran, waktu modifikasi/pembuatan.
- Filter: buang entry yang punya `FILE_ATTRIBUTE_HIDDEN (0x2)` **dan** `FILE_ATTRIBUTE_SYSTEM (0x4)` sekaligus. Entry yang hanya Hidden **tetap tampil**, dengan styling sedikit redup (opacity ~0.6) agar mudah dikenali.
- Tandai reparse point (`FILE_ATTRIBUTE_REPARSE_POINT 0x400`) — junction/symlink — dengan ikon panah kecil.
- Folder yang tidak bisa diakses (Access Denied) tampil dengan ikon gembok; jangan crash.
- Nama selalu tampil dengan extension. Kolom **Type** menampilkan extension/“File folder”.

### 4.2 Navigasi

- Address bar: breadcrumb yang bisa diklik; klik area kosong → mode input teks (bisa paste path, termasuk `%USERPROFILE%`, `shell:` tidak perlu). Autocomplete dari riwayat frecency + subfolder.
- Back / Forward / Up per tab (riwayat per tab). Shortcut: `Alt+←`, `Alt+→`, `Alt+↑`, `Backspace` = up.
- Halaman "This PC": daftar drive dengan bar kapasitas terpakai/sisa.

### 4.3 Frecency & Pin (sidebar)

- Catat kunjungan ketika user membuka folder (navigasi eksplisit, bukan saat melewati breadcrumb secara cepat — abaikan kunjungan < 1,5 detik).
- Skor frecency (mirip Firefox/zoxide): `score = Σ bobot(waktu kunjungan)`, dengan bobot: ≤4 jam ×4, ≤1 hari ×2, ≤1 minggu ×1, lebih lama ×0.25. Simpan max 100 kunjungan terakhir per folder + total count. Buang folder yang sudah tidak ada saat ditampilkan.
- Sidebar section:
  1. **Pinned** — urutan bisa di-drag; pin/unpin via klik kanan atau drag folder ke sidebar.
  2. **Frequent** — top 10 frecency (exclude yang sudah di-pin), ada aksi "Remove from list".
  3. **Drives** — semua drive + bar kapasitas.
- Penyimpanan: `userData/history.json`, `userData/pins.json` (tulis atomik: tulis ke temp lalu rename).

### 4.4 Tabs

- `Ctrl+T` tab baru (buka folder terakhir/Home), `Ctrl+W` tutup, `Ctrl+Tab`/`Ctrl+Shift+Tab` pindah, middle-click folder = buka di tab baru, drag tab untuk reorder.
- Session (daftar tab, path aktif, view mode, sort per tab, ukuran window) disimpan ke `userData/session.json` saat berubah (debounce) dan saat keluar; dipulihkan saat start. Path yang sudah tidak ada → fallback ke parent terdekat yang ada.

### 4.5 Ukuran folder (fitur inti)

**Perilaku yang diharapkan pengguna:** buka folder → kolom Size untuk setiap subfolder langsung mulai terisi dan angkanya naik secara live → setelah selesai, angka final tampil → jika ada file ditambah/dihapus di dalamnya, angka ikut berubah otomatis.

Implementasi:

- **Scanner** di `utilityProcess`, komunikasi via `MessagePort`.
- Request: `scan(rootPath)` untuk setiap subfolder dari folder yang sedang ditampilkan (dan folder itu sendiri → total di status bar). Prioritaskan tab aktif; batalkan scan folder yang sudah tidak ditampilkan di tab mana pun.
- Walk iteratif (bukan rekursif dalam-stack) dengan `FindFirstFileExW`. **Jangan mengikuti reparse point** (hindari loop & hitung ganda, mis. `Application Data` junction). Lewati folder Access Denied tapi catat jumlahnya (tampilkan ikon peringatan "sebagian folder tidak bisa dibaca").
- Ukuran yang dihitung: **logical size** (jumlah ukuran file). Juga hitung file count & folder count.
- Progres dikirim **throttled** setiap ~150 ms: `{ path, bytesSoFar, filesSoFar, done }`. UI menampilkan angka berjalan + spinner kecil sampai `done`.
- **Cache** ukuran dalam bentuk tree di memori scanner (`path → {size, files, dirs, scannedAt}`), sehingga membuka subfolder yang sudah ter-scan tampil instan. Persist cache ke `userData/size-cache.json` (atau SQLite jika besar) agar start berikutnya langsung ada angka lama (tandai "stale" lalu re-scan di background).
- **Auto-update**: main process memasang `fs.watch(path, { recursive: true })` (didukung di Windows) pada folder yang sedang ditampilkan di tab mana pun. Event perubahan → debounce 500 ms → tentukan subfolder anak yang terdampak → re-scan hanya subtree terdampak (pakai delta, update cache, propagasi ke ancestor). Lepas watcher saat folder tidak lagi ditampilkan. Untuk root drive (mis. `C:\`) volume event bisa sangat banyak — batasi dengan debounce lebih lama (2 s) dan coalescing.
- Sort by Size: saat scan masih berjalan, list tetap ter-sort live tapi **seleksi & fokus keyboard harus stabil** (berdasarkan path, bukan index). Folder yang belum selesai di-scan diurutkan berdasarkan angka sementara.
- Format: `1.2 GB`, `845 MB`, `12.3 KB` (basis 1024, label KB/MB/GB seperti Explorer). Tooltip menampilkan byte persis + jumlah file/folder.
- Status bar: `N items · M selected (size) · Folder total: X`.

### 4.6 Tampilan

- **Details view** (default): kolom Name (ikon + nama lengkap dengan extension), Size, Type, Date modified, Date created (bisa disembunyikan). Kolom bisa di-resize & sort (klik header). Default sort: folder di atas, lalu nama.
- **Grid view**: tile dengan ikon besar; untuk gambar tampil thumbnail. Pilihan ukuran icon (Medium/Large).
- Ikon: `app.getFileIcon(path, { size })`, cache per extension (kecuali `.exe`, `.ico`, `.lnk` yang di-cache per path).
- Thumbnail: `nativeImage.createThumbnailFromPath(path, size)` (pakai cache thumbnail Windows), cache di memori (LRU), lazy load hanya untuk item yang terlihat.
- Toggle view: `Ctrl+1` Details, `Ctrl+2` Grid. Mode disimpan per tab.
- Tema light: background `#FFFFFF`, teks `#1F1F1F`, border/divider `#E5E5E5`, hover `#F3F3F3`, selection `#CCE4F7` (mirip Windows 11). Font: `Segoe UI Variable`, fallback `Segoe UI`. Gunakan CSS variables agar mudah diubah.

### 4.7 Preview pane (gambar)

- Toggle dengan `Alt+P`. Panel kanan, resizable.
- Untuk `.jpg .jpeg .png .gif .webp .bmp .ico .svg`: tampilkan gambar (fit), dimensi, ukuran file. Akses file lewat custom protocol `fm-file://` yang didaftarkan di main (`protocol.handle`) — **jangan** matikan `webSecurity`.
- File lain: tampilkan ikon besar + metadata (nama, ukuran, tanggal).

### 4.8 Operasi file

| Aksi                            | Implementasi                                                                                                                                                                                                                        | Shortcut               |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| Open                            | `shell.openPath` (folder → navigasi di app)                                                                                                                                                                                         | `Enter` / double-click |
| Open with…                      | `rundll32.exe shell32.dll,OpenAs_RunDLL <path>`                                                                                                                                                                                     | —                      |
| Copy / Cut / Paste              | Clipboard internal app + sinkron dengan clipboard Windows (format `CF_HDROP` / `FileNameW` agar bisa paste ke Explorer & sebaliknya). Copy/move via `fs.cp`/`fs.rename` (fallback copy+delete antar drive) di worker dengan progres | `Ctrl+C/X/V`           |
| Konflik nama                    | Dialog: Replace / Skip / Keep both (`name (2).ext`) + "Apply to all"                                                                                                                                                                | —                      |
| Rename                          | Inline edit; seleksi awal hanya nama **tanpa** extension                                                                                                                                                                            | `F2`                   |
| Delete                          | `shell.trashItem` (Recycle Bin)                                                                                                                                                                                                     | `Del`                  |
| Permanent delete                | Konfirmasi dialog lalu `fs.rm`                                                                                                                                                                                                      | `Shift+Del`            |
| New folder / New text file      | Buat lalu langsung masuk mode rename                                                                                                                                                                                                | `Ctrl+Shift+N`         |
| Zip                             | Pilih item → "Compress to ZIP" (worker, progres)                                                                                                                                                                                    | —                      |
| Unzip                           | "Extract here" / "Extract to <name>\"                                                                                                                                                                                               | —                      |
| Properties                      | `ShellExecuteExW` verb `properties` + `SEE_MASK_INVOKEIDLIST` via koffi (dialog Properties asli Windows)                                                                                                                            | `Alt+Enter`            |
| Copy path                       | Salin full path                                                                                                                                                                                                                     | `Ctrl+Shift+C`         |
| Open in Terminal                | Buka Windows Terminal/PowerShell di folder ini                                                                                                                                                                                      | —                      |
| Select all / multi-select       | Ctrl+klik, Shift+klik, rubber-band selection                                                                                                                                                                                        | `Ctrl+A`               |
| Search in folder (filter cepat) | Ketik untuk filter nama di folder saat ini (bukan search rekursif)                                                                                                                                                                  | `Ctrl+F`               |
| Refresh                         | Re-list + re-scan                                                                                                                                                                                                                   | `F5`                   |

- Operasi panjang (copy/move/zip/unzip/delete permanen banyak file) tampil di **panel progres** (bisa cancel).
- **Undo** sederhana untuk rename & move (opsional, Fase 8).

### 4.9 Drag & drop

- Dalam app: drag item ke folder di list, ke sidebar (pinned/drive), atau ke tab → move (default dalam drive yang sama) / copy (beda drive, atau tahan `Ctrl`). Tooltip "Move to X" / "Copy to X".
- Dari app ke aplikasi lain (Explorer, browser, Discord, dll.): `webContents.startDrag({ files, icon })`.
- Dari aplikasi lain ke app: HTML5 drop; ambil path dengan `webUtils.getPathForFile(file)` di preload (`File.path` sudah dihapus di Electron modern).

### 4.10 Context menu

- Menu **custom** (komponen React, styling seperti Windows 11): Open, Open in new tab, Open with…, Cut, Copy, Paste, Rename, Delete, Compress to ZIP / Extract, Pin to sidebar, Copy path, Open in Terminal, Properties, separator, **Show more options**.
- Klik kanan di area kosong: View, Sort by, New folder, New text file, Paste, Refresh, Open in Terminal, Properties (folder saat ini), Show more options.
- **Show more options** → membuka context menu shell Windows asli (`IContextMenu`) untuk item terpilih di posisi kursor, sehingga item dari 7-Zip, VS Code, dll. muncul. Lihat Fase 7 untuk implementasi.

## 5. Fase Pengerjaan

### Fase 0 — Fondasi

- Tambah React, konfigurasi Vite plugin React, restrukturisasi `src/` sesuai struktur target, aktifkan sandbox/contextIsolation, kontrak IPC bertipe, setup vitest, hapus maker deb/rpm.
- **AC**: `npm start` membuka window putih dengan layout kosong (TabBar, Sidebar, area konten, status bar). Typecheck & lint lolos.

### Fase 1 — Browsing dasar

- Binding koffi `FindFirstFileExW`, listing direktori dengan filter atribut (4.1), Details view virtualized, ikon, navigasi (4.2), halaman This PC, sort kolom, status bar.
- **AC**: Bisa menavigasi `C:\Users\<user>`; folder `AppData` (hidden) **tampil** redup; `C:\pagefile.sys` & `C:\System Volume Information` **tidak tampil**; semua extension tampil; folder 50k file tetap scroll lancar (60fps); Access Denied tidak crash.

### Fase 2 — Ukuran folder

- Scanner utilityProcess, progres live, cache, persist, watcher auto-update, sort by size (4.5).
- **AC**: Buka `C:\Users\<user>` → kolom Size subfolder naik live dan selesai; buka lagi → instan dari cache; copy file 1 GB ke subfolder → angka subfolder & total bertambah otomatis dalam ≤3 s tanpa refresh manual; hapus file → angka berkurang; tidak ada hitung ganda dari junction; UI tetap responsif selama scan `C:\`.

### Fase 3 — Tabs, frecency, pins, session

- 4.3 + 4.4.
- **AC**: Folder yang sering dibuka muncul di "Frequent" sesuai urutan frecency; pin/unpin & reorder bekerja; tutup dan buka aplikasi → semua tab & posisi kembali; folder yang dihapus tidak muncul di sidebar.

### Fase 4 — Operasi file

- 4.8 (kecuali zip) + panel progres + dialog konflik + sinkron clipboard Windows.
- **AC**: Copy di app → paste di Explorer berhasil, dan sebaliknya; rename F2 hanya menyeleksi nama tanpa extension; Delete masuk Recycle Bin; Properties membuka dialog asli Windows; move antar drive bekerja dengan progres & bisa di-cancel.

### Fase 5 — Grid view, thumbnail, preview

- 4.6 (grid) + 4.7.
- **AC**: Folder berisi 2.000 foto di grid view scroll lancar dengan thumbnail lazy-load; preview pane menampilkan gambar terpilih; view mode tersimpan per tab.

### Fase 6 — Drag & drop + Zip

- 4.9 + zip/unzip.
- **AC**: Drag file dari app ke Explorer/browser berhasil; drag dari Explorer ke app meng-copy/move file; Compress & Extract bekerja dengan progres.

### Fase 7 — Context menu

- Menu custom lengkap (4.10).
- "Show more options": implementasikan helper native yang memanggil `SHParseDisplayName` → `IShellFolder::GetUIObjectOf` → `IContextMenu::QueryContextMenu` → `TrackPopupMenuEx` → `InvokeCommand`. Pilihan implementasi (pilih yang paling stabil):
  1. Node-API addon C++ kecil (`node-addon-api`, di-rebuild via Forge `rebuildConfig`), dipanggil dari main dengan HWND window (`win.getNativeWindowHandle()`), **atau**
  2. Helper `.exe` kecil (C#/.NET atau C++) yang dibundel di `extraResource`, menerima path + koordinat via argumen.
- **AC**: "Show more options" menampilkan menu shell asli berisi item pihak ketiga (mis. 7-Zip/VS Code jika terpasang) dan aksinya berjalan.

### Fase 8 — Polish & packaging

- Shortcut keyboard lengkap, ikon aplikasi, single-instance lock, error toast yang ramah, undo rename/move (opsional), performa (profiling folder besar), `npm run make` menghasilkan installer Squirrel.
- **AC**: Installer terpasang & berjalan di Windows bersih; semua AC fase sebelumnya masih lolos.

## 6. Testing

- **Unit (vitest)**: algoritma frecency, agregasi & propagasi ukuran di cache, filter atribut, format ukuran, resolusi konflik nama (`name (2).ext`), parsing path di address bar.
- **Integration**: scanner terhadap fixture direktori sementara (buat file/folder/junction di `os.tmpdir()`), termasuk update via watcher.
- **Manual checklist**: jalankan semua Acceptance Criteria per fase di Windows 11.

## 7. Ide Lanjutan (bukan MVP, jangan dikerjakan kecuali diminta)

- Bar persentase per baris (proporsi terhadap folder induk), treemap, ringkasan per tipe file, "size on disk".
- Quick switcher `Ctrl+P` (fuzzy search folder dari riwayat), shortcut `Ctrl+Alt+1..9` ke folder pinned.
- Dual pane, preview teks/PDF/video, dark mode, search rekursif.
