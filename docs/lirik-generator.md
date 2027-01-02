# Panduan Integrasi Modul Lyric Generator (`zireku-canvas/lirik`)

Modul **Lyric Generator** pada `zireku-canvas` adalah engine pembuat video lirik tersinkronisasi otomatis (audio + lirik LRC/TTML + animasi 30/60 FPS) yang dipisahkan sepenuhnya di folder khusus **`src/lirik/`** dan **`media/lirik/`** agar tidak bercampur dengan modul gambar statis seperti `mlbbss`, `mlbbcouple`, atau `iqc`.

---

## 1. Struktur Folder Khusus Lyric Generator

```text
zireku-canvas/
├── src/
│   ├── lirik/                  # Engine & API khusus Lyric Generator (terpisah dari mlbbss dll)
│   │   ├── index.js            # Entry point ESM (renderLyricsVideo, renderLirikSadVideo, LIRIK_STYLES, dll)
│   │   ├── engine.cjs          # Core worker video & audio/lirik resolver (bisa dijalankan via child process)
│   │   ├── themes.cjs          # Semua tema animasi motion 30/60 FPS
│   │   ├── universal-fonts.cjs # Fallback font lintas bahasa (CJK, JP, KR, Arab, Thai, Emoji warna)
│   │   └── sad.js              # Renderer khusus gaya Lirik Sad 4:3 (grain, warm/cold grade, italic glow)
│   └── ...                     # Modul canvas statis (mlbbss.js, iqc.js, dll)
├── media/
│   ├── lirik/                  # Seluruh media latar, loop karakter MP4/GIF, & font khusus lirik
│   │   ├── fonts/              # Font khusus lirik (Montserrat, OpenSans, Poppins, NanumGothic, DMSerif, ihatcs, dll)
│   │   └── *.jpg / *.png / *.mp4 / *.gif
│   └── canvas/                 # Media khusus modul canvas statis (mlbbss, mlbbcouple, dll)
└── docs/
    └── lirik-generator.md      # Dokumentasi ini
```

---

## 2. Prasyarat Sistem

1. **Node.js >= 18**
2. **FFmpeg** terpasang dan tersedia di `PATH` sistem (`ffmpeg -version`).
   - Ubuntu / Debian:
     ```bash
     sudo apt update && sudo apt install -y ffmpeg
     ```
   - Disarankan juga memasang font sistem fallback (opsional untuk CJK/Emoji lengkap):
     ```bash
     sudo apt install -y fonts-noto-color-emoji fonts-wqy-zenhei fonts-dejavu-core
     ```

---

## 3. Instalasi

```bash
# Install dari GitHub
npm install github:Zireku/zireku-canvas

# Atau update ke commit terbaru di branch main
npm install github:Zireku/zireku-canvas#main
```

---

## 4. Daftar Lengkap 18 Gaya Video Lirik (`LIRIK_STYLES`)

| Style ID | Nama Gaya | Resolusi | FPS | Custom BG | Watermark | Keterangan |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `code` | **Code / IDE Motion** | 720×1280 | 30 | ❌ | ❌ | Gaya editor kode + syntax highlight + kursor aktif (dukung `blur: false`). |
| `spotify` | **Spotify Glass** | 720×1280 | 30 | ❌ | ❌ | Kartu Now-Playing Spotify transparan + cover album. |
| `focus` | **Focus Dark Search** | 720×1280 | 30 | ❌ | ❌ | Tema gelap ala pencarian lagu + garis cahaya berputar. |
| `anime` | **Anime AMV Edit** | 720×1280 | 30 | ❌ | ❌ | Edit AMV anime + kartu musik melayang + rintik hujan. |
| `gfxanime` | **GFX Anime 1** | 960×720 | 60 | ✅ | ✅ | Animasi karakter anime 60FPS + background default/kustom. |
| `gfxanime2` | **GFX Anime 2** | 960×720 | 60 | ✅ | ✅ | Animasi karakter anime sinematik 60FPS. |
| `gfxanime3` | **GFX Anime 3 (Cafe)** | 960×720 | 60 | ✅ | ✅ | Tema kafe anime dengan foreground meja + karakter 60FPS. |
| `gfxanime4` | **GFX Anime 4** | 960×720 | 60 | ❌ | ✅ | Loop karakter anime 60FPS dengan transisi halus. |
| `gfxanime5` | **GFX Anime 5 (Sunset)** | 960×720 | 60 | ✅ | ✅ | Tema senja anime 60FPS + background default/kustom. |
| `gfxanime6` | **GFX Anime 6 (City Night)** | 960×720 | 60 | ✅ | ✅ | Malam kota paralaks Live2D + sapuan cahaya ungu 60FPS. |
| `gfxanime7` | **GFX Anime 7 (Crush On You)** | 960×720 | 60 | ❌ | ✅ | Dua adegan: telepon malam → merah muda penuh hati saat reff, lirik miring per kata. |
| `gfxanime8` | **GFX Anime 8 (Moonlight Call)** | 960×720 | 60 | ❌ | ✅ | Telepon malam berbulan → merah muda saat reff, karakter dan lirik bertukar sisi. |
| `gfxanime9` | **GFX Anime 9 (Purple City)** | 960×720 | 60 | ❌ | ✅ | Kota malam ungu, kunang-kunang, lirik tulisan tangan huruf kecil. |
| `neon` | **Neon Glow** | 720×1280 | 30 | ❌ | ❌ | Tipografi neon bercahaya kontras tinggi di latar gelap. |
| `polaroid` | **Polaroid Aesthetic** | 720×1280 | 30 | ❌ | ❌ | Bingkai foto Polaroid aesthetic + cover lagu. |
| `foto` | **Night Selfie iPhone** | 720×1280 | 60 | ✅ | ✅ | Bingkai kamera malam iPhone (grid 3×3, 0.5x) + lirik ALL-CAPS. |
| `foto2` | **Editorial Italic Photo** | 720×1280 | 60 | ✅ | ✅ | Tema foto editorial romantis dengan tipografi serif italic. |
| `sad` | **Sad / Calm 4:3** | 768×576 | 30 | ✅ | ✅ | Video 4:3 gelap tenang, film grain, transisi dingin→hangat, teks italic glow. |

> **Durasi Klip:** Rentang waktu opsional ditulis di belakang judul lagu (contoh: `about you the 1975 0:45-1:15`), dengan durasi **5–60 detik**. Jika tanpa rentang waktu, engine otomatis memilih segmen lirik terbaik (~30 detik).

---

## 5. Cara Integrasi di Node.js (ESM / Bot WhatsApp)

### A. Render Video Lirik Cepat (Otomatis Worker Terpisah — Non-Blocking)

Secara default `worker: true` menjalankan proses render di child process terpisah sehingga bot WhatsApp / server API **tidak macet (freeze)** saat merender video 60 FPS.

```js
import { renderLyricsVideo, getLirikBgPath } from 'zireku-canvas/lirik'
// Atau via default export utama:
// import zirekuCanvas from 'zireku-canvas'

// 1. Render gaya standar (contoh: spotify, code, focus, anime, neon, polaroid)
const res = await renderLyricsVideo({
  input: 'about you the 1975 0:45-1:15',
  style: 'spotify',
  outputPath: './output-spotify.mp4'
})

console.log(res)
// {
//   ok: true,
//   outPath: '/abs/path/output-spotify.mp4',
//   title: 'About You',
//   artist: 'The 1975',
//   style: 'spotify',
//   startClock: '0:45',
//   endClock: '1:15',
//   durationSec: 30,
//   lyricsSource: 'LrcLib',
//   wordSynced: true,
//   sizeBytes: 3421902
// }
```

### B. Render Gaya dengan Background Kustom / Default & Watermark (`gfxanime*`, `foto`, `foto2`)

```js
import fs from 'node:fs'
import { renderLyricsVideo, getLirikBgPath } from 'zireku-canvas/lirik'

// Memakai background bawaan modul zireku-canvas (tidak perlu simpan media di project Anda!)
const resDefault = await renderLyricsVideo({
  input: 'bernaung feby putri 0:45-1:15',
  style: 'gfxanime6',
  bgPath: getLirikBgPath('gfxanime6'),
  watermark: '@namamu',
  returnBuffer: true // otomatis mengembalikan resDefault.buffer & hapus file sementara
})

// Atau memakai foto kustom milik user dalam bentuk Buffer
const userPhotoBuf = fs.readFileSync('./foto-user.jpg')
const resCustom = await renderLyricsVideo({
  input: 'bloodline ariana grande 0:35-1:00',
  style: 'foto',
  bgBuffer: userPhotoBuf,
  watermark: '@namamu',
  outputPath: './hasil-foto.mp4'
})
```

### B2. Gaya dengan Latar Video Bawaan (`gfxanime7`, `gfxanime8`, `gfxanime9`)

Latar dan karakter sudah dibundel sebagai klip di `media/lirik/`, jadi `bgPath` / `bgBuffer` tidak diperlukan. Cukup isi `style`:

```js
const res = await renderLyricsVideo({
  input: 'about you the 1975 0:45-1:15',
  style: 'gfxanime9', // atau 'gfxanime7' / 'gfxanime8'
  watermark: '@namamu', // opsional
  returnBuffer: true
})
```

| Style ID | Klip latar | Font |
| :--- | :--- | :--- |
| `gfxanime7` | `gfxanime7-night.mp4`, `gfxanime7-crush.mp4` | `Montserrat.ttf` |
| `gfxanime8` | `gfxanime8-night.mp4`, `gfxanime8-crush.mp4` | `Montserrat.ttf` |
| `gfxanime9` | `gfxanime9-city.mp4` | `ihatcs.ttf` |

Pada `gfxanime7` dan `gfxanime8`, adegan berganti otomatis di baris reff terdekat ke tengah klip. Diuji dengan FFmpeg 6.1 dan 7.0.

### C. Render Gaya Lirik Sad 4:3 (`renderLirikSadVideo`)

```js
import { renderLirikSadVideo } from 'zireku-canvas/lirik'

const sad = await renderLirikSadVideo({
  query: 'glimpse of us joji 0:40-1:10',
  credit: '@namamu',
  // photoBuf: bufferFotoUser, // opsional; jika kosong otomatis pakai background default di zireku-canvas
  returnBuffer: true
})

// sad.buffer -> Buffer MP4 siap kirim ke WhatsApp / Telegram / HTTP response
```

### D. Contoh Singkat Integrasi Bot WhatsApp (Baileys / Neoxr)

```js
import { renderLyricsVideo, getLirikBgPath } from 'zireku-canvas/lirik'

// Contoh di dalam handler command bot WhatsApp (.lirikgfxanime6 <judul> | <watermark>)
const [songQuery, watermark = ''] = text.split('|').map(s => s.trim())
const customPhotoBuf = isImage ? await quoted.download() : null

const result = await renderLyricsVideo({
  input: songQuery,
  style: 'gfxanime6',
  bgBuffer: customPhotoBuf || undefined,
  bgPath: customPhotoBuf ? '' : getLirikBgPath('gfxanime6'),
  watermark,
  returnBuffer: true
})

await sock.sendMessage(m.chat, {
  video: result.buffer,
  mimetype: 'video/mp4',
  caption: `*${result.title}* — ${result.artist} (${result.startClock}–${result.endClock})`
}, { quoted: m })
```

### E. Helper Font Universal (Anti-Kotak Emoji / CJK / Arab / Korea)

Modul ini juga mengekspor utilitas font lintas bahasa yang dapat dipakai ulang oleh plugin canvas lain (`musiccard`, dll.):

```js
import { universalFonts } from 'zireku-canvas/lirik'
// atau CommonJS:
// const universalFonts = require('zireku-canvas/lirik/universal-fonts')

universalFonts.ensureUniversalFonts()
const safeStack = universalFonts.withUniversalFallback('"Poppins", sans-serif')
const graphemes = universalFonts.splitGraphemes('Halo 🌸 世界 안녕')
```

---

## 6. Integrasi via Standalone REST API

Jalankan server REST API bawaan `zireku-canvas`:

```bash
PORT=3000 npm start
```

### 1) Lihat Daftar Semua Gaya — `GET /api/lirik/styles`

```bash
curl http://localhost:3000/api/lirik/styles
```

### 2) Render Video Lirik — `POST /api/lirik/render`

Mengembalikan biner **`video/mp4`** beserta metadata di header respons (`X-Lirik-Title`, `X-Lirik-Artist`, `X-Lirik-Style`, `X-Lirik-Duration`, `X-Lirik-Range`).

**Parameter JSON Body:**
| Field | Tipe | Wajib | Keterangan |
| :--- | :--- | :---: | :--- |
| `input` | `string` | ✅ | Judul lagu / link YouTube, opsional diakhiri `mulai-akhir` (contoh: `about you the 1975 0:45-1:15`). |
| `style` | `string` | ❌ | Salah satu dari 18 Style ID (default: `"code"`). |
| `watermark` | `string` | ❌ | Teks tanda/watermark opsional (untuk gaya `gfxanime*`, `foto`, `foto2`). |
| `blur` | `boolean` | ❌ | Efek blur pada gaya `code` (default: `true`). |
| `bgBase64` | `string` | ❌ | Gambar latar kustom dalam format Base64 / Data URL (opsional; otomatis pakai default jika kosong). |
| `bgUrl` | `string` | ❌ | URL gambar latar kustom HTTPS (opsional). |

**Contoh `curl`:**
```bash
curl -X POST http://localhost:3000/api/lirik/render \
  -H "Content-Type: application/json" \
  -d '{
    "input": "about you the 1975 0:45-1:15",
    "style": "gfxanime6",
    "watermark": "@zireku"
  }' \
  --output hasil-lirik.mp4
```

### 3) Render Lirik Sad 4:3 — `POST /api/lirik/sad`

**Parameter JSON Body:**
| Field | Tipe | Wajib | Keterangan |
| :--- | :--- | :---: | :--- |
| `query` | `string` | ✅ | Judul lagu + opsional rentang `0:40-1:10`. |
| `credit` | `string` | ❌ | Teks kredit pojok kanan bawah (opsional). |
| `startSec` | `number` | ❌ | Detik mulai manual (opsional). |
| `durationSec` | `number` | ❌ | Durasi klip `5–60` detik (default: `30`). |
| `photoBase64` | `string` | ❌ | Foto latar kustom Base64 / Data URL (opsional). |
| `photoUrl` | `string` | ❌ | URL foto latar kustom HTTPS (opsional). |

**Contoh `curl`:**
```bash
curl -X POST http://localhost:3000/api/lirik/sad \
  -H "Content-Type: application/json" \
  -d '{
    "query": "glimpse of us joji 0:40-1:10",
    "credit": "@zireku"
  }' \
  --output hasil-liriksad.mp4
```

---

## 7. Referensi Opsi Lengkap `renderLyricsVideo(options)`

| Opsi | Tipe | Default | Keterangan |
| :--- | :--- | :---: | :--- |
| `input` | `string` | *(wajib)* | Judul lagu / link YT, bisa diikuti rentang `mulai-akhir`. |
| `style` | `string` | `'code'` | ID gaya dari `LIRIK_STYLES`. |
| `blur` | `boolean` | `true` | Aktifkan motion blur (khusus `style: 'code'`). |
| `bgPath` | `string` | `''` | Path file gambar latar lokal (bisa memakai `getLirikBgPath(style)`). |
| `bgBuffer` | `Buffer` | `null` | Buffer gambar latar (otomatis disimpan sementara dan dihapus usai render). |
| `watermark` | `string` | `''` | Teks watermark opsional. |
| `outputPath` | `string` | *(tmp)* | Path file `.mp4` tujuan. |
| `returnBuffer` | `boolean` | `false` | Jika `true`, menyertakan `result.buffer` (dan hapus file sementara bila `outputPath` kosong). |
| `worker` | `boolean` | `true` | Jalankan di child process terpisah (direkomendasikan untuk produksi). |
| `timeoutMs` | `number` | `210000` | Batas waktu render maksimal (ms). |

---

## 8. Troubleshooting Singkat

- **`ffmpeg: command not found` / `ENOENT`:** Pastikan `ffmpeg` sudah terpasang di sistem (`apt install ffmpeg`) dan ada di `PATH`.
- **Lirik sinkron tidak ditemukan:** Sertakan nama penyanyi di belakang judul lagu agar pencarian audio & LRC lebih akurat (contoh: `about you the 1975` dibanding hanya `about you`).
- **Teks karakter Jepang/Korea/Arab/Emoji muncul kotak:** Pastikan paket font fallback Linux terpasang (`fonts-noto-color-emoji`, `fonts-wqy-zenhei`, `fonts-dejavu-core`); font Korea (`NanumGothic`) dan serif italic sudah dibundel otomatis di `media/lirik/fonts/`.
