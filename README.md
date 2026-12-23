<p align="center">
  <img src="docs/assets/social-preview.jpg" alt="zireku-canvas banner" width="100%" />
</p>

<h1 align="center">zireku-canvas</h1>

<p align="center">
  <b>High-performance WhatsApp iOS, MLBB & aesthetic graphic generator engine.</b><br>
  Built with hardware-accelerated Skia rendering for Node.js.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Version-1.2.0-FFD166?style=for-the-badge" alt="Version" />
  <img src="https://img.shields.io/badge/Modules-14-48D896?style=for-the-badge" alt="Modules" />
  <img src="https://img.shields.io/badge/Node.js-18+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Canvas-@napi--rs/canvas-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="Canvas" />
  <img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="License" />
</p>

### Overview

`zireku-canvas` adalah engine grafis berbasis Node.js untuk menghasilkan gambar berkualitas tinggi (WhatsApp iOS mockups, QRIS, testimoni, hingga **MLBB Canvas Studio 2× HD**) langsung dari repository tanpa memenuhi folder `media/` proyek bot Anda.

> **Daftar Lengkap Fitur & Katalog Template (terpisah agar README ringkas):**  
> 👉 **[Buka tabel.md — 14 Modul Canvas, 20 Template `mlbbss`, & 30 Template `mlbbcouple`](tabel.md)**

---

### Instalasi

```bash
# Via GitHub Dependency
npm install github:Zireku/zireku-canvas

# Update ke commit terbaru
npm install github:Zireku/zireku-canvas#main
```

Font emoji iOS (opsional):
```bash
npm run setup-emoji
```

---

### Contoh Penggunaan (Node.js Module)

```js
import zirekuCanvas from 'zireku-canvas'

// 1. WhatsApp iOS Chat (IQC)
const iqcBuf = await zirekuCanvas.renderIQC({
  text: 'Halo dari zireku-canvas!',
  time: '12.30'
})

// 2. MLBB Fake Couple Lobby (2 avatar custom + bintang berbeda)
const lobbyBuf = await zirekuCanvas.renderFakeMlCoupleApi({
  name1: 'zireku.com',
  star1: '892',
  avatar1: avatarBuffer1,
  name2: 'keyaa',
  star2: '672',
  avatar2: avatarBuffer2
})

// 3. MLBB In-Game Screenshot (1–20)
const { buffer: ssBuf } = await zirekuCanvas.renderMlbbSs('1', 'Rangga', 'Shizuku')
const ssPreview = await zirekuCanvas.buildMlbbSsPreviewBuffer()

// 4. MLBB Portrait Couple Loading Screen (1–30)
const { buffer: cpBuf } = await zirekuCanvas.renderMlbbCouple('1', 'Rangga', 'Shizuku')
const cpPreview = await zirekuCanvas.buildMlbbCouplePreviewBuffer()
```

---

### Standalone REST API

```bash
npm start
# Berjalan di http://localhost:3000 (atau process.env.PORT)
```

Endpoint MLBB baru (semua `POST`):
- `POST /api/fakemlcouple` — `{ name1, star1, avatar1, name2, star2, avatar2 }`
- `POST /api/mlbbss` — `{ id, name1, name2 }`
- `POST /api/mlbbss/preview` — PNG katalog 20 template
- `POST /api/mlbbcouple` — `{ id, name1, name2 }`
- `POST /api/mlbbcouple/preview` — PNG katalog 30 template

Daftar lengkap semua 14 modul, endpoint, & preview ada di **[tabel.md](tabel.md)**.

---

### Lisensi

MIT © Zireku
