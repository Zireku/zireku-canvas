<h1 align="center">zireku-canvas</h1>

<p align="center">
  Engine pembuat gambar WhatsApp iOS, MLBB, QRIS, dan mockup sosial media untuk Node.js.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Version-1.6.0-FFD166?style=for-the-badge" alt="Version" />
  <img src="https://img.shields.io/badge/Modules-15-48D896?style=for-the-badge" alt="Modules" />
  <img src="https://img.shields.io/badge/Lyric_Styles-15-A855F7?style=for-the-badge" alt="Lyric Styles" />
  <img src="https://img.shields.io/badge/Node.js-18+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Canvas-@napi--rs/canvas-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="Canvas" />
  <img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="License" />
</p>

### Overview

`zireku-canvas` adalah engine grafis berbasis Node.js (Skia / `@napi-rs/canvas`) untuk generate gambar WhatsApp iOS, QRIS, testimoni, dan aset MLBB langsung dari repository. Cocok dipakai di bot WhatsApp agar folder `media/` tetap ringan.

Daftar lengkap modul dan dokumentasi integrasi dipisah agar halaman ini tetap ringkas:
- **[Lihat tabel.md (15 modul, 2 template `fakemlcouple`, 90 template `mlbbss`, 30 template `mlbbcouple`)](tabel.md)**
- **[Panduan Lengkap Modul Lyric Generator (`src/lirik/` — 15 gaya video 30/60 FPS)](docs/lirik-generator.md)**
- **[Panduan Teknis Gabung 2 Avatar (Baileys & Canvas)](docs/panduan-gabung-2-avatar.md)**

### Instalasi

```bash
# Install via GitHub
npm install github:Zireku/zireku-canvas

# Update ke versi terbaru
npm install github:Zireku/zireku-canvas#main
```

Tambahan font emoji iOS (opsional):
```bash
npm run setup-emoji
```

### Contoh Pemakaian

```js
import zirekuCanvas from 'zireku-canvas'

// 1. WhatsApp iOS Chat (IQC)
const iqcBuf = await zirekuCanvas.renderIQC({
  text: 'Halo dari zireku-canvas!',
  time: '12.30'
})

// 2. MLBB Fake Couple Lobby (#1 Gold pakai bintang, #2 Classic cukup 2 avatar + 2 nama)
const lobbyBuf = await zirekuCanvas.renderFakeMlCoupleApi({
  id: 2,
  name1: Rangga,
  avatar1: avatarBuffer1,
  name2: Shizuku,
  avatar2: avatarBuffer2
})
const lobbyPreview = await zirekuCanvas.buildFakeMlCouplePreviewBuffer()

// 3. MLBB In-Game Screenshot (1-50 Duo, 51-90 Solo cukup 1 nama)
const { buffer: ssBuf } = await zirekuCanvas.renderMlbbSs('1', 'Rangga', 'Shizuku')
const ssPreview = await zirekuCanvas.buildMlbbSsPreviewBuffer()
const ssBoard2Preview = await zirekuCanvas.buildMlbbSsBoard2PreviewBuffer()
const { buffer: soloBuf } = await zirekuCanvas.renderMlbbSs('51', 'Rangga')
const ssBoard3Preview = await zirekuCanvas.buildMlbbSsBoard3PreviewBuffer()

// 4. MLBB Portrait Couple Loading Screen (nomor 1-30)
const { buffer: cpBuf } = await zirekuCanvas.renderMlbbCouple('1', 'Rangga', 'Shizuku')
const cpPreview = await zirekuCanvas.buildMlbbCouplePreviewBuffer()

// 5. Lyric Generator Video (15 gaya 30/60 FPS — folder terpisah src/lirik/ & media/lirik/)
import { renderLyricsVideo, renderLirikSadVideo, getLirikBgPath } from 'zireku-canvas/lirik'
const lirikRes = await renderLyricsVideo({
  input: 'about you the 1975 0:45-1:15',
  style: 'gfxanime6',
  bgPath: getLirikBgPath('gfxanime6'),
  watermark: '@zireku',
  returnBuffer: true
})
const sadRes = await renderLirikSadVideo({
  query: 'glimpse of us joji 0:40-1:10',
  credit: '@zireku',
  returnBuffer: true
})
```

### Standalone REST API

```bash
npm start
# Berjalan di http://localhost:3000 (atau process.env.PORT)
```

Endpoint MLBB (semua metode `POST`):
- `POST /api/fakemlcouple` : `{ id, name1, name2, avatar1, avatar2, star1?, star2? }` (`id=2` tanpa bintang)
- `POST /api/fakemlcouple/preview` : PNG katalog 2 template lobby
- `POST /api/mlbbss` : `{ id, name1, name2 }`
- `POST /api/mlbbss/preview` : mengembalikan PNG katalog Board 1 (nomor 1-20)
- `POST /api/mlbbss/board2` : mengembalikan PNG katalog Board 2 (nomor 21-50, duo)
- `POST /api/mlbbss/board3` : mengembalikan PNG katalog Board 3 (nomor 51-90, solo)
- `POST /api/mlbbcouple` : `{ id, name1, name2 }`
- `POST /api/mlbbcouple/preview` : mengembalikan PNG katalog 30 template

Endpoint Lyric Generator (dokumentasi lengkap di **[docs/lirik-generator.md](docs/lirik-generator.md)**):
- `GET /api/lirik/styles` : daftar lengkap 15 gaya video lirik beserta resolusi & FPS
- `POST /api/lirik/render` : `{ input, style?, watermark?, blur?, bgBase64?, bgUrl? }` → mengembalikan `video/mp4`
- `POST /api/lirik/sad` : `{ query, credit?, startSec?, durationSec?, photoBase64?, photoUrl? }` → mengembalikan `video/mp4` 4:3

Endpoint lain (`/api/iqc`, `/api/iqs`, `/api/iqontact`, `/api/fakech`, `/api/fakegc`, `/api/fakettvt`, `/api/clubquotes`, `/api/bikinqris`, `/api/bikinstokakun`, `/api/bikintesti`, `/api/setupgaming`) juga tersedia, cek lengkapnya di **[tabel.md](tabel.md)**.

### Lisensi

MIT © Zireku
