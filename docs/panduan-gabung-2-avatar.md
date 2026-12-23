# Panduan Teknis: Mengumpulkan & Menggabungkan 2 Avatar

Kembali ke [README.md](../README.md) | Lihat katalog di [tabel.md](../tabel.md).

Dokumen ini menjelaskan cara kerja sistem di balik fitur 2 avatar seperti `fakemlcouple`, mulai dari menangkap 2 gambar di WhatsApp (Baileys) sampai menggabungkannya ke satu gambar HD dengan `@napi-rs/canvas`.

---

## Ringkasan Alur

```
Pesan WhatsApp (Album / 2 foto terpisah)
  -> 1. Kumpulkan 2 Buffer gambar unik (kiri & kanan)
  -> 2. Decode paralel template + avatar1 + avatar2
  -> 3. Clip & tempel avatar ke slot kiri dan kanan
  -> 4. Timpa ulang frame border, badge bendera, dan bubble tip dari template asli
  -> 5. Gambar nama pemain (+ bintang untuk template #1)
  -> 6. Upscale 2x HD (1472x2616 PNG)
```

Implementasi aslinya ada di:
- **Layer Canvas:** `src/fakemlcouple.js`
- **REST API:** `POST /api/fakemlcouple` di `src/server.js`
- **Layer Bot WA (Baileys):** plugin `fakemlcouple.js` di sisi bot

---

## Tahap 1: Menangkap 2 Foto dari WhatsApp (Baileys)

Di Baileys, satu event `messages.upsert` biasanya hanya membawa satu pesan gambar. Untuk mendapatkan tepat 2 foto yang urut (kiri dulu, lalu kanan), plugin menjalankan 4 jalur deteksi secara berurutan:

### 1. Album WhatsApp (`albumMessage` + `messageAssociation`)
Saat user mengirim 2 foto sekaligus sebagai album, tiap foto memiliki `parentMessageKey.id` yang menunjuk ke ID root album:

```js
const extractAssociation = msg => {
  const container = msg?.message || msg?.msg || msg
  return (
    container?.messageContextInfo?.messageAssociation ??
    container?.contextInfo?.messageAssociation ??
    msg?.contextInfo?.messageAssociation ??
    msg?.messageAssociation ??
    container?.imageMessage?.contextInfo?.messageAssociation ??
    null
  )
}
```

- Cek apakah `m.quoted` (pesan yang di-reply) atau `m` (pesan command) adalah root album (`mtype === 'albumMessage'`) atau punya `parentMessageKey.id`.
- Scan `msgStore` (maks. 150 pesan terakhir) dan kumpulkan semua `imageMessage` dengan `parentMessageKey.id` yang sama.
- Karena anggota album sering masuk tidak serentak, lakukan retry ringan (maks. 4 kali dengan jeda `600 ms` jika `expectedImageCount > 1`).
- Urutkan hasil secara kronologis berdasarkan `messageTimestamp`.

### 2. Antrean Sementara (Opsional)
Jika bot punya cache upload sementara per `chat:sender` (misalnya TTL 5 menit), cek dan ambil buffer dari sana lalu bersihkan.

### 3. Single Image dari `m.quoted` & `m`
Kalau pesan yang di-reply (`m.quoted`) dan/atau pesan command (`m`) sendiri berupa gambar, simpan sebagai kandidat.

### 4. Fallback 2 Foto Terpisah Berurutan (Non-Album)
Kalau bukan album dan gambar belum terkumpul:
- Scan mundur 40 pesan terakhir di `msgStore` untuk chat yang sama.
- Filter hanya pesan dari **pengirim yang sama**.
- Ambil hanya gambar dalam jendela waktu **90 detik** (`CONSECUTIVE_GAP_MS = 90000`) dari pesan anchor (`m.quoted || m`).
- Gunakan `unshift()` agar urut kronologis (foto pertama = kiri, foto kedua = kanan).
- Berhenti begitu ketemu pesan non-gambar setelah minimal 1 gambar terkumpul.

### Download Buffer & Deduplikasi
Karena struktur object pesan di berbagai versi/wrapper Baileys bisa berbeda, download dicoba berlapis:
1. `target.download()`
2. `client.downloadMediaMessage(target)`
3. `downloadContentFromMessage(imageMessage, 'image')`
4. `downloadMediaMessage(target, 'buffer')`

Setiap buffer yang berhasil diunduh di-hash dengan **MD5** agar foto yang sama tidak masuk dua kali, lalu dipotong `buffers.slice(0, 2)`. Jika hasil akhirnya kurang dari 2 foto unik, proses dihentikan dan user diminta mengirim 2 foto berbeda.

---

## Tahap 2: Menggabungkan 2 Avatar di Canvas (`@napi-rs/canvas`)

Setelah mendapatkan `avatarBuf1` (kiri) dan `avatarBuf2` (kanan), proses rendering dilakukan di `src/fakemlcouple.js`:

### 1. Load Paralel
```js
const [template, avatar1, avatar2] = await Promise.all([
  getTemplateImage(id),
  loadImage(avatarBuf1),
  loadImage(avatarBuf2)
])
```

### 2. Koordinat Slot (Resolusi Native 736x1308)

| Template | Slot Kiri (`avatar`) | Slot Kanan (`avatar`) |
| :--- | :--- | :--- |
| **#1 Gold** | `x: 132, y: 338, 156x156, r: 14` | `x: 453, y: 338, 156x156, r: 14` |
| **#2 Classic** | `x: 129, y: 323, 162x162, r: 12` | `x: 448, y: 323, 162x162, r: 12` |

Avatar sengaja digambar sedikit lebih besar dari lubang frame dalam (`frameInner`), lalu ditutup ulang oleh potongan border dari template asli supaya tidak ada celah bolong di pinggir.

### 3. Urutan Layer di `drawAvatarSlot()`
1. **Avatar + Cover Crop:** clip rounded-rect sesuai `slot.avatar`, gambar avatar dengan mode cover (tanpa gepeng), lalu beri vignette tipis atas dan bawah agar menyatu dengan nuansa lobby.
2. **Restore Frame Border (`clip('evenodd')`):** buat path kotak luar `frameOuter` dan lubang rounded-rect `frameInner`, clip dengan aturan `'evenodd'`, lalu gambar ulang `templateImg` agar bingkai metalik asli tampil di atas tepi avatar.
3. **Restore Badge Bendera:** clip lingkaran `flagBadge` di pojok kiri atas slot, lalu gambar ulang `templateImg`.
4. **Restore Bubble Tip (opsional, khusus template #1 Gold):** clip poligon `bubbleTip`, lalu gambar ulang `templateImg`.

Contoh inti fungsi `drawAvatarSlot()`:

```js
function drawAvatarSlot(ctx, templateImg, avatarImg, slot) {
  const { avatar, frameOuter, frameInner, flagBadge, bubbleTip } = slot

  // 1. Avatar di belakang border
  ctx.save()
  roundedRectPath(ctx, avatar.x, avatar.y, avatar.w, avatar.h, avatar.r)
  ctx.clip()
  drawCoverImage(ctx, avatarImg, avatar.x, avatar.y, avatar.w, avatar.h)
  ctx.restore()

  // 2. Pulihkan ring border asli (lubang tengah pakai evenodd)
  ctx.save()
  ctx.beginPath()
  ctx.rect(frameOuter.x, frameOuter.y, frameOuter.w, frameOuter.h)
  ctx.roundRect(frameInner.x, frameInner.y, frameInner.w, frameInner.h, frameInner.r)
  ctx.clip('evenodd')
  ctx.drawImage(templateImg, 0, 0)
  ctx.restore()

  // 3. Pulihkan badge bendera bulat di pojok kiri atas
  ctx.save()
  ctx.beginPath()
  ctx.arc(flagBadge.cx, flagBadge.cy, flagBadge.r, 0, Math.PI * 2)
  ctx.closePath()
  ctx.clip()
  ctx.drawImage(templateImg, 0, 0)
  ctx.restore()

  // 4. Pulihkan ekor bubble (khusus template #1)
  if (Array.isArray(bubbleTip) && bubbleTip.length >= 3) {
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(bubbleTip[0][0], bubbleTip[0][1])
    for (let i = 1; i < bubbleTip.length; i++) ctx.lineTo(bubbleTip[i][0], bubbleTip[i][1])
    ctx.closePath()
    ctx.clip()
    ctx.drawImage(templateImg, 0, 0)
    ctx.restore()
  }
}
```

### 4. Teks & Upscale 2x HD
- Setelah kedua slot avatar selesai, gambar nama pemain (serta angka bintang pada template `#1 Gold`).
- Upscale hasil `736x1308` ke `1472x2616` dengan `imageSmoothingQuality = 'high'` dan sedikit `contrast(1.03) saturate(1.04)`, lalu ekspor ke PNG (`hd.toBuffer('image/png')`).

---

## Pemakaian Langsung via `zireku-canvas`

### Module Node.js
```js
import zirekuCanvas from 'zireku-canvas'

const pngBuffer = await zirekuCanvas.renderFakeMlCoupleApi({
  id: 2,              // 1 = Gold (pakai bintang), 2 = Classic (tanpa bintang)
  name1: 'Rangga',
  avatar1: bufKiri,   // Buffer, base64, data URL, atau URL gambar
  name2: 'Shizuku',
  avatar2: bufKanan
})
```

### REST API
```http
POST /api/fakemlcouple
Content-Type: application/json

{
  "id": 1,
  "name1": "Rangga",
  "star1": "569",
  "avatar1": "https://example.com/kiri.jpg",
  "name2": "Shizuku",
  "star2": "236",
  "avatar2": "https://example.com/kanan.jpg"
}
```

---

## Masalah Umum (Troubleshooting)

- **Cuma terdeteksi 1 foto saat kirim album:** foto kedua mungkin telat masuk ke `msgStore`. Naikkan jumlah retry atau jeda di `resolveAlbumMembers()`.
- **Foto ketukar (kanan jadi kiri):** pastikan daftar anggota album dan foto berurutan sudah di-sort naik berdasarkan `messageTimestamp`.
- **Foto dianggap sama padahal user kirim 2 kali:** deduplikasi MD5 menolak 2 buffer identik. Pastikan user mengirim 2 foto berbeda.
- **Avatar menutupi border atau bendera:** cek urutan layer di `drawAvatarSlot()`. Frame (`evenodd`) dan `flagBadge` wajib digambar ulang **setelah** avatar selesai di-draw.
- **Tepi avatar masih ada garis bolong:** pastikan ukuran kotak `avatar` sedikit lebih besar daripada `frameInner`.
