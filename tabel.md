# Tabel Daftar Fitur & Katalog Template (zireku-canvas)

Kembali ke [README.md](README.md).

---

## 1. Daftar Modul Canvas & Video (15 Modul)

| Modul | Fungsi API | Deskripsi & Fitur Utama | Format Output | Hasil Render |
| :--- | :--- | :--- | :--- | :---: |
| **Fake Contact iOS (IQontact)** | `renderIQontact(options)` | Tampilan Info Kontak WhatsApp iOS lengkap: foto profil bulat, nama kontak auto-shrink, nomor telepon terformat, jam dinamis, dan tombol aksi suara/video/cari. | PNG (1080x2338) | [![Lihat Hasil](https://img.shields.io/badge/Preview-Lihat_Hasil-0969DA?style=flat-square)](docs/previews/preview-iqontact.jpg) |
| **Fake Chat iOS (IQC)** | `renderIQC(options)` | WhatsApp iOS incoming message bubble interaktif, dynamic bubble sizing/hugging, natural dark wallpaper, auto font scaling, collision-free timestamp. | PNG (1080x2338) | [![Lihat Hasil](https://img.shields.io/badge/Preview-Lihat_Hasil-0969DA?style=flat-square)](docs/previews/preview-iqc.jpg) |
| **Fake Quote Status iOS (IQS)** | `renderIQS(options)` | Quote chat balasan status WhatsApp iOS, dual-text (*quote* & *message*), dynamic downward expansion, timestamp presisi. | PNG (591x1280) | [![Lihat Hasil](https://img.shields.io/badge/Preview-Lihat_Hasil-0969DA?style=flat-square)](docs/previews/preview-iqs.jpg) |
| **Club Quotes Mockup** | `renderClubQuotes(options)` | Mockup papan kutipan club/lounge estetik dengan 2 pilihan background (Billboard Neon & Entrance Bar). | JPEG (1080x1350) | [![Lihat Hasil](https://img.shields.io/badge/Preview-Lihat_Hasil-0969DA?style=flat-square)](docs/previews/preview-clubquotes.jpg) |
| **Fake Channel iOS** | `renderFakeCH(options)` | Tampilan info WhatsApp Channel lengkap dengan foto profil bulat, jumlah pengikut terformat, dan kartu deskripsi adaptif. | PNG (591x1280) | [![Lihat Hasil](https://img.shields.io/badge/Preview-Lihat_Hasil-0969DA?style=flat-square)](docs/previews/preview-fakech.jpg) |
| **Fake Group iOS** | `renderFakeGC(options)` | Tampilan info WhatsApp Group dengan dukungan judul multiline, deskripsi dinamis, dan downward push. | PNG (591x1280) | [![Lihat Hasil](https://img.shields.io/badge/Preview-Lihat_Hasil-0969DA?style=flat-square)](docs/previews/preview-fakegc.jpg) |
| **Fake TikTok Video** | `renderFakeTTVT(options)` | Mockup UI TikTok realistis: avatar plus button, icon sidebar, like/comment/share counter, dan audio credit. | PNG (720x1600) | [![Lihat Hasil](https://img.shields.io/badge/Preview-Lihat_Hasil-0969DA?style=flat-square)](docs/previews/preview-fakettvt.jpg) |
| **QRIS Generator** | `renderBikinQRIS(options)` | Generator kartu pembayaran QRIS estetik dengan 5 pilihan template (Dark Modern, Anime Monokrom, Pink Notepad, March 7th, Compact WhatsApp). | PNG (1080x1350 / 736x736) | [![Lihat Hasil](https://img.shields.io/badge/Preview-Lihat_Hasil-0969DA?style=flat-square)](docs/previews/preview-bikinqris.jpg) |
| **Stok Akun 16:9** | `renderBikinStokAkun(options)` | Showcase akun game/sosmed 16:9, judul store 3D extrusion, kontak WA/IG, dan pill harga terformat otomatis. | JPEG (896x1200) | [![Lihat Hasil](https://img.shields.io/badge/Preview-Lihat_Hasil-0969DA?style=flat-square)](docs/previews/preview-bikinstokakun.jpg) |
| **Testimoni Transaksi** | `renderBikinTesti(options)` | Mockup 2 layar smartphone (Dark Tech & Clean Dual Phone) untuk memajang bukti transfer dan chat pelanggan. | PNG (1080x1350) | [![Lihat Hasil](https://img.shields.io/badge/Preview-Lihat_Hasil-0969DA?style=flat-square)](docs/previews/preview-bikintesti.jpg) |
| **Setup Gaming 3D** |
| **MLBB Fake Couple Lobby** | `renderFakeMlCouple(...)` / `renderFakeMlCoupleApi(opts)` / `buildFakeMlCouplePreviewBuffer()` | Kartu lobby couple Mythical Immortal (**2 template**: #1 Gold pakai bintang, #2 Classic cukup 2 avatar + 2 nama) (`POST /api/fakemlcouple`). | PNG (1472x2616, 2x HD) | [![Preview](https://img.shields.io/badge/Preview-2_Template-F59E0B?style=flat-square)](docs/previews/preview-fakemlcouple-menu.png) | Kartu lobby couple *Mythical Immortal* dengan 2 foto avatar custom, 2 nama, dan 2 angka bintang berbeda (`POST /api/fakemlcouple`). | PNG (1472×2616, 2× HD) | [![Preview](https://img.shields.io/badge/Preview-Lihat_Hasil-F59E0B?style=flat-square)](docs/previews/preview-fakemlcouple.jpg) |
| **MLBB In-Game Screenshot** | `renderMlbbSs(id, name1, name2)` / `buildMlbbSsPreviewBuffer()` | Screenshot in-game Mobile Legends (**90 template**: Board 1 = `1-20` Duo, Board 2 = `21-50` Duo, Board 3 = `51-90` Solo 1 nama). Nama presisi di tengah bar HP, warna & bayangan mengikuti map (`POST /api/mlbbss`). | PNG (2× HD) | [![Board 1](https://img.shields.io/badge/Board_1-1--20-38BDF8?style=flat-square)](docs/previews/preview-mlbbss.png) [![Board 2](https://img.shields.io/badge/Board_2-21--50-FFD166?style=flat-square)](docs/previews/preview-mlbbss-board2.png) [![Board 3](https://img.shields.io/badge/Board_3_Solo-51--90-48D896?style=flat-square)](docs/previews/preview-mlbbss-board3.png) |
| **MLBB Portrait Couple Loading** | `renderMlbbCouple(id, name1, name2)` / `buildMlbbCouplePreviewBuffer()` | Kartu loading screen couple portrait (**30 template**). Font Regular, warna emerald/putih/emas, jarak bunga, & outline tipis 1:1 game asli MLBB (`POST /api/mlbbcouple`). | PNG (2× HD) | [![Preview](https://img.shields.io/badge/Preview-30_Template-48D896?style=flat-square)](docs/previews/preview-mlbbcouple.png) |
| **Lyric Generator (`src/lirik/`)** | `renderLyricsVideo(opts)` / `renderLirikSadVideo(opts)` / `LIRIK_STYLES` | Engine video lirik tersinkronisasi audio + LRC/TTML (**15 gaya**: `code`, `spotify`, `focus`, `anime`, `gfxanime`–`gfxanime6`, `neon`, `polaroid`, `foto`, `foto2`, `sad`) di folder terpisah `src/lirik/` & `media/lirik/` (`POST /api/lirik/render`, `POST /api/lirik/sad`). | MP4 (30/60 FPS) | [![Docs](https://img.shields.io/badge/Docs-Integrasi_Lirik-A855F7?style=flat-square)](docs/lirik-generator.md) |

---

## 1b. Katalog MLBB Fake Couple Lobby: `fakemlcouple` (2 Template)

Preview penuh: [`docs/previews/preview-fakemlcouple-menu.png`](docs/previews/preview-fakemlcouple-menu.png)

| ID | Nama Template | Parameter Wajib |
| :---: | :--- | :--- |
| `1` | **Mythical Immortal Gold** | 2 Avatar + 2 Nama + 2 Bintang berbeda |
| `2` | **Classic Mythical Immortal** | Hanya 2 Avatar + 2 Nama |

---

## 2. Katalog MLBB In-Game Screenshot: `mlbbss` (90 Template)

- **Board 1 (1-20 Duo):** [`docs/previews/preview-mlbbss.png`](docs/previews/preview-mlbbss.png)
- **Board 2 (21-50 Duo):** [`docs/previews/preview-mlbbss-board2.png`](docs/previews/preview-mlbbss-board2.png)
- **Board 3 (51-90 Solo, 1 nama):** [`docs/previews/preview-mlbbss-board3.png`](docs/previews/preview-mlbbss-board3.png)

### Board 1 (1-20)

| ID | Hero Couple | Tema / Keterangan |
| :---: | :--- | :--- |
| `1` | **Angela X Floryn** | Collector Couple |
| `2` | **Kagura X Fanny** | Legend Couple |
| `3` | **Kagura X Lunox** | Legend Couple |
| `4` | **Floryn X Ling** | Collector & Peacock |
| `5` | **Floryn X Ling 2** | River Couple |
| `6` | **Floryn X Kagura** | Emote Couple |
| `7` | **Ling X Angela** | Cinnamoroll Emote |
| `8` | **Arlott X Kagura** | Love Emote |
| `9` | **Benedetta X Ling** | Action Slash |
| `10` | **Ling X Fanny** | Legend Max 15 |
| `11` | **Kagura X Hayabusa** | Action Slash |
| `12` | **Hayabusa X Kagura** | River Heart Emote |
| `13` | **Kagura X Ling** | Heart & Cloud |
| `14` | **Floryn X Gusion** | Collector X KOF |
| `15` | **Floryn X Angela** | Sanrio Heart |
| `16` | **Kagura X Floryn** | Exorcists X Collector |
| `17` | **Hayabusa X Kagura 2** | Exorcists Couple |
| `18` | **Yi Sun-shin X Floryn** | Collector Couple |
| `19` | **Floryn X Ling 3** | Heart & Angry Emote |
| `20` | **Ling X Benedetta** | Serene Plume & Purple |

### Board 2 (21-50: Random Duo)

| ID | Hero Couple | Tema / Keterangan |
| :---: | :--- | :--- |
| `21` | **Ling X Suyou** | Horn Emote |
| `22` | **Suyou X Ling** | Clash Mid |
| `23` | **Suyou X Benedetta** | Wlee Emote |
| `24` | **Gusion X Benedetta** | Wlee & Horn |
| `25` | **Yin X Ling** | Iori & Gojo |
| `26` | **Fanny X Angela** | Double Heart |
| `27` | **Kagura X Gusion** | Blossom & Laugh |
| `28` | **Itachi X Kakashi** | Naruto Clash |
| `29` | **Gojo X Megumi** | EVOS Emote |
| `30` | **Kakashi X Granger** | Geek Fam Emote |
| `31` | **Ling X Floryn** | Angela & Melon |
| `32` | **Hayabusa X Minato** | Naruto Dash |
| `33` | **Granger X Lunox** | Pro Emote Clash |
| `34` | **Rafaela X Argus** | Winged Clash |
| `35` | **Kagura X Suyou** | Heart & Love |
| `36` | **Gojo X Yin** | Liquid Emote |
| `37` | **Lancelot X Yin** | Horn Emotes |
| `38` | **Yin X Yi Sun-shin** | Cry & Wlee |
| `39` | **Chou X Yu Zhong** | KOF & Dragon |
| `40` | **Yu Zhong X Nolan** | Dragon & Void |
| `41` | **Benedetta X Fanny** | Horn & Laugh |
| `42` | **Angela X Kagura** | Love Emotes |
| `43` | **Hayabusa X Fanny** | Slash Clash |
| `44` | **Fanny X Lancelot** | Blade Clash |
| `45` | **Suyou X Julian** | Sleep & Horn |
| `46` | **Granger X Fanny** | Iori Emote |
| `47` | **Lancelot X Fanny** | Gojo & Sheeesh |
| `48` | **Hayabusa X Granger** | Gojo & Guile |
| `49` | **Ling X Floryn 2** | Sorry UwU |
| `50` | **Kimmy X Lunox** | Aurora Emote |

### Board 3 (51-90: Solo, cukup 1 nama)

| ID | Hero / Skin | Tema / Keterangan |
| :---: | :--- | :--- |
| `51` | **Suyou Sasuke** | Solo Purple Slash |
| `52` | **Novaria Starlight** | Solo Crystal Burst |
| `53` | **Ling Serene Plume** | Solo River Slash |
| `54` | **Ling Yu Zhong Emote** | Solo Mid Slash |
| `55` | **Kagura Duck Umbrella** | Solo Rain River |
| `56` | **Angela Sanrio** | Solo Hello Kitty |
| `57` | **Angela Sanrio 2** | Solo River Walk |
| `58` | **Lunox Cosmic** | Solo Dark Portal |
| `59` | **Fanny Chicken Recall** | Solo Egg Circle |
| `60` | **Layla Laugh Recall** | Solo Chicken Recall |
| `61` | **Cici Dog Emote** | Solo Chicken Recall |
| `62` | **Floryn Shiba Emote** | Solo Chicken Recall |
| `63` | **Kagura Exorcist Recall** | Solo River Chicken |
| `64` | **Kagura Golden Fire** | Solo Ultimate Swirl |
| `65` | **Alice Bye Emote** | Solo River Spell |
| `66` | **Angela Heart Recall** | Solo Chicken Recall |
| `67` | **Change Melon Emote** | Solo Mid Lane |
| `68` | **Lunox Blue Recall** | Solo Chicken Recall |
| `69` | **Fanny Heart Recall** | Solo Chicken Recall |
| `70` | **Fanny Cable Clash** | Solo Blade Dash |
| `71` | **Gusion Fire Ice** | Solo Dual Slash |
| `72` | **Granger Pixel** | Solo Cyber Skill |
| `73` | **Julian Red Burst** | Solo Mid Lane |
| `74` | **Floryn Sakura** | Solo Spring Walk |
| `75` | **Hayabusa Shura** | Solo Shadow Ult |
| `76` | **Saber Orange Mech** | Solo Laser Dash |
| `77` | **Suyou Sasuke Fire** | Solo Dragon Flame |
| `78` | **Sakura Smash** | Solo Ground Crack |
| `79` | **Kagura Heart Emote** | Solo River Ult |
| `80` | **Kagura Exorcist Shield** | Solo Fire Circle |
| `81` | **Zhuxin Phoenix** | Solo Flame Wing |
| `82` | **Odette Chicken JP** | Solo Recall River |
| `83` | **Kalea Water Wave** | Solo Splash Dash |
| `84` | **Floryn Chicken Recall** | Solo Egg Circle |
| `85` | **Granger Blue Beam** | Solo Energy Shot |
| `86` | **Killua Lightning** | Solo Blue Aura |
| `87` | **Arlott Flower Spear** | Solo 5 Petals |
| `88` | **Benedetta Violet** | Solo Purple Slash |
| `89` | **Novaria Crystal 2** | Solo Starlight Burst |
| `90` | **Hayabusa Red Cape** | Solo Shadow Blade |

---

## 3. Katalog MLBB Portrait Loading Screen: `mlbbcouple` (30 Template)

Preview penuh: [`docs/previews/preview-mlbbcouple.png`](docs/previews/preview-mlbbcouple.png)

| ID | Hero Couple | Tema / Keterangan |
| :---: | :--- | :--- |
| `1` | **Lancelot X Angela** | Kishin Densetsu |
| `2` | **Angela X Floryn** | Sanrio Characters |
| `3` | **Ling X Angela** | Collector Couple |
| `4` | **Gusion X Aurora** | KOF Couple |
| `5` | **Ling X Angela 2** | Collector X Sanrio |
| `6` | **Angela X Ling** | Sanrio X Neobeast |
| `7` | **Lylia X Suyou** | Neobeast X Naruto |
| `8` | **Floryn X Granger** | Seasons X Collector |
| `9` | **Floryn X Ling** | Collector Couple |
| `10` | **Floryn X Granger 2** | Collector X Legend |
| `11` | **Angela X Fredrinn** | Sanrio X Neobeast |
| `12` | **Julian X Melissa** | Jujutsu Kaisen |
| `13` | **Kagura X Hayabusa** | Starlight Couple |
| `14` | **Kagura X Hayabusa 2** | Starlight X 11.11 |
| `15` | **Ling X Kagura** | Collector X Legend |
| `16` | **Aurora X Nolan** | Collector X Nexus Sea |
| `17` | **Ling X Angela 3** | Collector (Blur BG) |
| `18` | **Kagura X Hayabusa 3** | Exorcists Couple |
| `19` | **Angela X Lancelot** | Kishin (Blur BG) |
| `20` | **Floryn X Xavier** | Seasons X Collector |
| `21` | **Angela X Yi Sun-shin** | Collector Couple |
| `22` | **Xavier X Vexana** | Collector Couple |
| `23` | **Suyou X Zhuxin** | Naruto X 9th Pace |
| `24` | **Floryn X Suyou** | Sanrio X Naruto |
| `25` | **Gusion X Lunox** | 11.11 X Legend |
| `26` | **Angela X Ling** | Kishin X Collector |
| `27` | **Angela X Aamon** | Kishin X Collector |
| `28` | **Floryn X Yi Sun-shin** | Collector Couple |
| `29` | **Suyou X Zhuxin 2** | Naruto X 9th Pace |
| `30` | **Granger X Kagura** | Collector X Exorcists |

---

## 4. Ringkasan MLBB Canvas Studio (Total 52 Fitur / Template)

<p align="center">
  <img src="docs/previews/preview-mlbb-bundle.png" alt="MLBB Canvas Studio Bundle" width="100%" />
</p>
