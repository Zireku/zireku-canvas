<h1 align="center">zireku-canvas</h1>

<p align="center">
  Engine pembuat gambar WhatsApp iOS, MLBB, QRIS, dan mockup sosial media untuk Node.js.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Version-1.4.0-FFD166?style=for-the-badge" alt="Version" />
  <img src="https://img.shields.io/badge/Modules-14-48D896?style=for-the-badge" alt="Modules" />
  <img src="https://img.shields.io/badge/Node.js-18+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Canvas-@napi--rs/canvas-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="Canvas" />
  <img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="License" />
</p>

### Overview

`zireku-canvas` adalah engine grafis berbasis Node.js (Skia / `@napi-rs/canvas`) untuk generate gambar WhatsApp iOS, QRIS, testimoni, dan aset MLBB langsung dari repository. Cocok dipakai di bot WhatsApp agar folder `media/` tetap ringan.

Daftar lengkap 14 modul dan semua nomor template MLBB dipisah ke **[tabel.md](tabel.md)** supaya halaman ini tetap ringkas:
- **[Lihat tabel.md (14 modul, 2 template `fakemlcouple`, 50 template `mlbbss`, 30 template `mlbbcouple`)](tabel.md)**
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

// 3. MLBB In-Game Screenshot (nomor 1-50: Board 1 = 1-20, Board 2 = 21-50)
const { buffer: ssBuf } = await zirekuCanvas.renderMlbbSs('1', 'Rangga', 'Shizuku')
const ssPreview = await zirekuCanvas.buildMlbbSsPreviewBuffer()
const ssBoard2Preview = await zirekuCanvas.buildMlbbSsBoard2PreviewBuffer()

// 4. MLBB Portrait Couple Loading Screen (nomor 1-30)
const { buffer: cpBuf } = await zirekuCanvas.renderMlbbCouple('1', 'Rangga', 'Shizuku')
const cpPreview = await zirekuCanvas.buildMlbbCouplePreviewBuffer()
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
- `POST /api/mlbbss/board2` : mengembalikan PNG katalog Board 2 (nomor 21-50)
- `POST /api/mlbbcouple` : `{ id, name1, name2 }`
- `POST /api/mlbbcouple/preview` : mengembalikan PNG katalog 30 template

Endpoint lain (`/api/iqc`, `/api/iqs`, `/api/iqontact`, `/api/fakech`, `/api/fakegc`, `/api/fakettvt`, `/api/clubquotes`, `/api/bikinqris`, `/api/bikinstokakun`, `/api/bikintesti`, `/api/setupgaming`) juga tersedia, cek lengkapnya di **[tabel.md](tabel.md)**.

### Lisensi

MIT © Zireku
