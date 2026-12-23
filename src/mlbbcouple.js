import fs from 'node:fs'
import path from 'node:path'
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas'
import { getAssetPath } from './common.js'

const MEDIA_DIR = getAssetPath('canvas', 'mlbbcouple')
const PREVIEW_PATH = path.join(MEDIA_DIR, 'preview_menu.png')
const FONT_DIR = getAssetPath('font')

const HD_SCALE = 2

// Default authentic MLBB loading screen nameplate colors (matching original #1)
const LEFT_STYLE = { topColor: '#48D896', botColor: '#35BA7B', strokeColor: 'rgba(4, 16, 10, 0.85)', strokeW: 0.9 }
const RIGHT_STYLE = { topColor: '#ECEFF2', botColor: '#D9DDE2', strokeColor: 'rgba(8, 10, 14, 0.84)', strokeW: 0.9 }
const GOLD_BANNER_STYLE = { topColor: '#FFF2BF', botColor: '#E4C16B', strokeColor: 'rgba(30, 18, 4, 0.88)', strokeW: 0.95 }

// 30 spotless portrait couple loading-screen templates (#1 original + #2–#27) with authentic MLBB Regular typography.
// Player nicknames render at native 1x resolution directly beside the pink rose icon,
// then the entire frame is upscaled together to crisp 2x HD lossless PNG.
const TEMPLATES = {
   '1': {
      id: '1', title: 'Lancelot X Angela', subtitle: 'Kishin Densetsu',
      file: path.join(MEDIA_DIR, 'template.jpg'),
      slots: [
         { x: 195, y: 772.5, maxW: 138, ...LEFT_STYLE },
         { x: 436, y: 772.5, maxW: 138, ...RIGHT_STYLE }
      ]
   },
   '2': {
      id: '2', title: 'Angela X Floryn', subtitle: 'Sanrio Characters',
      file: path.join(MEDIA_DIR, 'tpl_2.jpg'),
      slots: [
         { x: 195, y: 818, maxW: 129, ...LEFT_STYLE },
         { x: 405, y: 818, maxW: 151, ...RIGHT_STYLE }
      ]
   },
   '3': {
      id: '3', title: 'Ling X Angela', subtitle: 'Collector Couple',
      file: path.join(MEDIA_DIR, 'tpl_3.jpg'),
      slots: [
         { x: 168, y: 795, maxW: 149, ...LEFT_STYLE },
         { x: 442, y: 796, maxW: 148, ...RIGHT_STYLE }
      ]
   },
   '4': {
      id: '4', title: 'Gusion X Aurora', subtitle: 'KOF Couple',
      file: path.join(MEDIA_DIR, 'tpl_4.jpg'),
      slots: [
         { x: 169, y: 795, maxW: 146, ...LEFT_STYLE },
         { x: 443, y: 795, maxW: 148, ...RIGHT_STYLE }
      ]
   },
   '5': {
      id: '5', title: 'Ling X Angela 2', subtitle: 'Collector X Sanrio',
      file: path.join(MEDIA_DIR, 'tpl_5.jpg'),
      slots: [
         { x: 189, y: 798, maxW: 138, ...LEFT_STYLE },
         { x: 453, y: 798, maxW: 144, ...RIGHT_STYLE }
      ]
   },
   '6': {
      id: '6', title: 'Angela X Ling', subtitle: 'Sanrio X Neobeast',
      file: path.join(MEDIA_DIR, 'tpl_6.jpg'),
      slots: [
         { x: 161, y: 833, maxW: 160, ...LEFT_STYLE },
         { x: 473, y: 834, maxW: 160, ...RIGHT_STYLE }
      ]
   },
   '7': {
      id: '7', title: 'Lylia X Suyou', subtitle: 'Neobeast X Naruto',
      file: path.join(MEDIA_DIR, 'tpl_7.jpg'),
      slots: [
         { x: 162, y: 831, maxW: 160, ...LEFT_STYLE },
         { x: 475, y: 833, maxW: 160, ...RIGHT_STYLE }
      ]
   },
   '8': {
      id: '8', title: 'Floryn X Granger', subtitle: 'Seasons X Collector',
      file: path.join(MEDIA_DIR, 'tpl_8.jpg'),
      slots: [
         { x: 124, y: 795, maxW: 166, ...LEFT_STYLE },
         { x: 402, y: 794, maxW: 166, ...RIGHT_STYLE }
      ]
   },
   '9': {
      id: '9', title: 'Floryn X Ling', subtitle: 'Collector Couple',
      file: path.join(MEDIA_DIR, 'tpl_9.jpg'),
      slots: [
         { x: 167, y: 807, maxW: 148, ...LEFT_STYLE },
         { x: 446, y: 805, maxW: 151, ...RIGHT_STYLE }
      ]
   },
   '10': {
      id: '10', title: 'Floryn X Granger 2', subtitle: 'Collector X Legend',
      file: path.join(MEDIA_DIR, 'tpl_10.jpg'),
      slots: [
         { x: 124, y: 737, maxW: 168, ...LEFT_STYLE },
         { x: 466, y: 737, maxW: 160, ...RIGHT_STYLE }
      ]
   },
   '11': {
      id: '11', title: 'Angela X Fredrinn', subtitle: 'Sanrio X Neobeast',
      file: path.join(MEDIA_DIR, 'tpl_11.jpg'),
      slots: [
         { x: 168, y: 817, maxW: 150, ...GOLD_BANNER_STYLE },
         { x: 409, y: 816, maxW: 169, ...RIGHT_STYLE }
      ]
   },
   '12': {
      id: '12', title: 'Julian X Melissa', subtitle: 'Jujutsu Kaisen',
      file: path.join(MEDIA_DIR, 'tpl_12.jpg'),
      slots: [
         { x: 167, y: 816, maxW: 148, ...GOLD_BANNER_STYLE },
         { x: 454, y: 817, maxW: 147, ...RIGHT_STYLE }
      ]
   },
   '13': {
      id: '13', title: 'Kagura X Hayabusa', subtitle: 'Starlight Couple',
      file: path.join(MEDIA_DIR, 'tpl_13.jpg'),
      slots: [
         { x: 147, y: 743, maxW: 156, ...LEFT_STYLE },
         { x: 418, y: 743, maxW: 157, ...RIGHT_STYLE }
      ]
   },
   '14': {
      id: '14', title: 'Kagura X Hayabusa 2', subtitle: 'Starlight X 11.11',
      file: path.join(MEDIA_DIR, 'tpl_14.jpg'),
      slots: [
         { x: 161, y: 832, maxW: 158, ...LEFT_STYLE },
         { x: 497, y: 835, maxW: 128, ...GOLD_BANNER_STYLE }
      ]
   },
   '15': {
      id: '15', title: 'Ling X Kagura', subtitle: 'Collector X Legend',
      file: path.join(MEDIA_DIR, 'tpl_15.jpg'),
      slots: [
         { x: 125, y: 797, maxW: 166, ...LEFT_STYLE },
         { x: 402, y: 798, maxW: 166, ...RIGHT_STYLE }
      ]
   },
   '16': {
      id: '16', title: 'Aurora X Nolan', subtitle: 'Collector X Nexus Sea',
      file: path.join(MEDIA_DIR, 'tpl_16.jpg'),
      slots: [
         { x: 172, y: 832, maxW: 148, ...LEFT_STYLE },
         { x: 454, y: 832, maxW: 148, ...RIGHT_STYLE }
      ]
   },
   '17': {
      id: '17', title: 'Ling X Angela 3', subtitle: 'Collector (Blur BG)',
      file: path.join(MEDIA_DIR, 'tpl_17.jpg'),
      slots: [
         { x: 134, y: 772, maxW: 166, ...LEFT_STYLE },
         { x: 415, y: 771, maxW: 166, ...RIGHT_STYLE }
      ]
   },
   '18': {
      id: '18', title: 'Kagura X Hayabusa 3', subtitle: 'Exorcists Couple',
      file: path.join(MEDIA_DIR, 'tpl_18.jpg'),
      slots: [
         { x: 168, y: 804, maxW: 148, ...LEFT_STYLE },
         { x: 444, y: 803, maxW: 149, ...RIGHT_STYLE }
      ]
   },
   '19': {
      id: '19', title: 'Angela X Lancelot', subtitle: 'Kishin (Blur BG)',
      file: path.join(MEDIA_DIR, 'tpl_19.jpg'),
      slots: [
         { x: 174, y: 783, maxW: 142, ...LEFT_STYLE },
         { x: 437, y: 782, maxW: 142, ...RIGHT_STYLE }
      ]
   },
   '20': {
      id: '20', title: 'Floryn X Xavier', subtitle: 'Seasons X Collector',
      file: path.join(MEDIA_DIR, 'tpl_20.jpg'),
      slots: [
         { x: 174, y: 784, maxW: 146, ...LEFT_STYLE },
         { x: 437, y: 785, maxW: 146, ...RIGHT_STYLE }
      ]
   },
   '21': {
      id: '21', title: 'Angela X Yi Sun-shin', subtitle: 'Collector Couple',
      file: path.join(MEDIA_DIR, 'tpl_21.jpg'),
      slots: [
         { x: 174, y: 783, maxW: 146, ...LEFT_STYLE },
         { x: 437, y: 785, maxW: 146, ...RIGHT_STYLE }
      ]
   },
   '22': {
      id: '22', title: 'Xavier X Vexana', subtitle: 'Collector Couple',
      file: path.join(MEDIA_DIR, 'tpl_22.jpg'),
      slots: [
         { x: 184, y: 877, maxW: 132, ...LEFT_STYLE },
         { x: 440, y: 877, maxW: 136, ...RIGHT_STYLE }
      ]
   },
   '23': {
      id: '23', title: 'Suyou X Zhuxin', subtitle: 'Naruto X 9th Pace',
      file: path.join(MEDIA_DIR, 'tpl_23.jpg'),
      slots: [
         { x: 174, y: 784, maxW: 146, ...LEFT_STYLE },
         { x: 437, y: 784, maxW: 146, ...RIGHT_STYLE }
      ]
   },
   '24': {
      id: '24', title: 'Floryn X Suyou', subtitle: 'Sanrio X Naruto',
      file: path.join(MEDIA_DIR, 'tpl_24.jpg'),
      slots: [
         { x: 184, y: 805, maxW: 146, ...LEFT_STYLE },
         { x: 463, y: 805, maxW: 146, ...RIGHT_STYLE }
      ]
   },
   '25': {
      id: '25', title: 'Gusion X Lunox', subtitle: '11.11 X Legend',
      file: path.join(MEDIA_DIR, 'tpl_25.jpg'),
      slots: [
         { x: 109, y: 805, maxW: 196, ...LEFT_STYLE },
         { x: 401, y: 804, maxW: 196, ...RIGHT_STYLE }
      ]
   },
   '26': {
      id: '26', title: 'Angela X Ling', subtitle: 'Kishin X Collector',
      file: path.join(MEDIA_DIR, 'tpl_26.jpg'),
      slots: [
         { x: 162, y: 822, maxW: 168, ...LEFT_STYLE },
         { x: 419, y: 822, maxW: 168, ...RIGHT_STYLE }
      ]
   },
   '27': {
      id: '27', title: 'Angela X Aamon', subtitle: 'Kishin X Collector',
      file: path.join(MEDIA_DIR, 'tpl_27.jpg'),
      slots: [
         { x: 162, y: 822, maxW: 168, ...LEFT_STYLE },
         { x: 419, y: 822, maxW: 168, ...RIGHT_STYLE }
      ]
   },
   '28': {
      id: '28', title: 'Floryn X Yi Sun-shin', subtitle: 'Collector Couple',
      file: path.join(MEDIA_DIR, 'tpl_28.jpg'),
      slots: [
         { x: 147, y: 795, maxW: 180, ...LEFT_STYLE },
         { x: 436, y: 791, maxW: 156, ...RIGHT_STYLE }
      ]
   },
   '29': {
      id: '29', title: 'Suyou X Zhuxin 2', subtitle: 'Naruto X 9th Pace',
      file: path.join(MEDIA_DIR, 'tpl_29.jpg'),
      slots: [
         { x: 176, y: 823, maxW: 170, ...LEFT_STYLE },
         { x: 419, y: 822, maxW: 170, ...RIGHT_STYLE }
      ]
   },
   '30': {
      id: '30', title: 'Granger X Kagura', subtitle: 'Collector X Exorcists',
      file: path.join(MEDIA_DIR, 'tpl_30.jpg'),
      slots: [
         { x: 193, y: 824, maxW: 132, ...GOLD_BANNER_STYLE },
         { x: 382, y: 824, maxW: 205, ...RIGHT_STYLE }
      ]
   }
}

const TEMPLATE_IDS = Object.keys(TEMPLATES)
const BUNDLED_NOTO_MED = path.join(FONT_DIR, 'NotoSans-Medium.ttf')
const BUNDLED_NOTO_REG = path.join(FONT_DIR, 'NotoSans-Regular.ttf')
const SYSTEM_CJK_CANDIDATES = [
   '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
   '/usr/share/fonts/truetype/noto/NotoSansKR-Regular.ttf',
   '/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf'
]

let fontRegistered = false
let FONT_STACK = 'sans-serif'
const templateCache = new Map()
let previewBufferCache = null
let previewMtimeMs = 0

function ensureFonts() {
   if (fontRegistered) return FONT_STACK
   const families = []
   const candidates = [
      { file: BUNDLED_NOTO_REG, name: 'MLBB Noto Regular' },
      { file: BUNDLED_NOTO_MED, name: 'MLBB Noto Medium' },
      { file: path.join(FONT_DIR, 'SF-Pro-Text-Regular.otf'), name: 'MLBB SF Regular' },
      { file: path.join(FONT_DIR, 'Poppins-Medium.ttf'), name: 'MLBB Poppins Medium' }
   ]
   for (const c of candidates) {
      if (fs.existsSync(c.file)) {
         try {
            GlobalFonts.registerFromPath(c.file, c.name)
            families.push(`"${c.name}"`)
            break
         } catch {}
      }
   }
   for (const f of SYSTEM_CJK_CANDIDATES) {
      if (fs.existsSync(f)) {
         try {
            GlobalFonts.registerFromPath(f, 'MLBB Fallback')
            families.push('"MLBB Fallback"')
            break
         } catch {}
      }
   }
   families.push('sans-serif')
   FONT_STACK = families.join(', ')
   fontRegistered = true
   return FONT_STACK
}

async function getTemplateImage(id) {
   const tpl = TEMPLATES[id]
   if (!tpl) throw new Error(`Template tidak valid. Pilih nomor 1–${TEMPLATE_IDS.length}.`)
   if (templateCache.has(id)) return templateCache.get(id)
   if (!fs.existsSync(tpl.file)) throw new Error(`Template tidak ditemukan: ${tpl.file}`)
   const img = await loadImage(tpl.file)
   templateCache.set(id, img)
   return img
}

function drawAuthenticMlbbName(ctx, rawName, slot, fontStack, imgWidth = 736) {
   const name = String(rawName || '').trim()
   if (!name) return

   const scale = imgWidth / 736
   let fontSize = 20 * scale
   const minSize = 11 * scale
   ctx.textAlign = 'left'
   ctx.textBaseline = 'middle'
   while (fontSize > minSize) {
      ctx.font = `400 ${fontSize}px ${fontStack}`
      if (ctx.measureText(name).width <= slot.maxW) break
      fontSize -= 0.5
   }

   let displayText = name
   ctx.font = `400 ${fontSize}px ${fontStack}`
   if (ctx.measureText(displayText).width > slot.maxW) {
      while (displayText.length > 1 && ctx.measureText(displayText + '…').width > slot.maxW) {
         displayText = displayText.slice(0, -1)
      }
      displayText = displayText.trim() + '…'
   }

   ctx.save()
   ctx.globalAlpha = 0.98
   ctx.lineJoin = 'round'
   ctx.miterLimit = 2
   ctx.lineWidth = slot.strokeW * scale
   ctx.strokeStyle = slot.strokeColor
   ctx.shadowColor = 'rgba(0, 0, 0, 0.70)'
   ctx.shadowBlur = 1.9 * scale
   ctx.shadowOffsetX = 0
   ctx.shadowOffsetY = 0.85 * scale
   ctx.strokeText(displayText, slot.x, slot.y)

   ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
   ctx.shadowBlur = 0.8 * scale
   ctx.shadowOffsetY = 0.5 * scale
   const grad = ctx.createLinearGradient(0, slot.y - fontSize * 0.45, 0, slot.y + fontSize * 0.45)
   grad.addColorStop(0, slot.topColor)
   grad.addColorStop(1, slot.botColor)
   ctx.fillStyle = grad
   ctx.fillText(displayText, slot.x, slot.y)
   ctx.restore()
}

export async function renderMlbbCouple(choiceId, name1, name2) {
   // Backwards compatibility if called as renderMlbbCouple(name1, name2)
   if (name2 === undefined) {
      name2 = name1
      name1 = choiceId
      choiceId = '1'
   }
   const tpl = TEMPLATES[String(choiceId)]
   if (!tpl) throw new Error(`Pilihan tidak valid. Gunakan angka 1–${TEMPLATE_IDS.length}.`)
   const fontStack = ensureFonts()
   const raw = await getTemplateImage(String(choiceId))

   const c1 = createCanvas(raw.width, raw.height)
   const ctx1 = c1.getContext('2d')
   ctx1.drawImage(raw, 0, 0)
   drawAuthenticMlbbName(ctx1, name1, tpl.slots[0], fontStack, raw.width)
   drawAuthenticMlbbName(ctx1, name2, tpl.slots[1], fontStack, raw.width)

   const outW = raw.width * HD_SCALE
   const outH = raw.height * HD_SCALE
   const hd = createCanvas(outW, outH)
   const hctx = hd.getContext('2d')
   hctx.imageSmoothingEnabled = true
   hctx.imageSmoothingQuality = 'high'
   hctx.drawImage(c1, 0, 0, outW, outH)

   hctx.save()
   hctx.filter = 'contrast(1.04) saturate(1.04)'
   hctx.drawImage(hd, 0, 0)
   hctx.restore()

   return { buffer: hd.toBuffer('image/png'), width: outW, height: outH, template: tpl }
}

export async function buildPreviewMenuBuffer() {
   if (fs.existsSync(PREVIEW_PATH)) {
      const mtime = fs.statSync(PREVIEW_PATH).mtimeMs
      if (previewBufferCache && previewMtimeMs === mtime) return previewBufferCache
      previewBufferCache = fs.readFileSync(PREVIEW_PATH)
      previewMtimeMs = mtime
      return previewBufferCache
   }

   const fontStack = ensureFonts()
   const cols = 6
   const rows = Math.ceil(TEMPLATE_IDS.length / cols)
   const W = 1600
   const padX = 36
   const gapX = 18
   const gapY = 20
   const headerH = 110
   const footerH = 60
   const cardW = Math.floor((W - padX * 2 - gapX * (cols - 1)) / cols)
   const imgH = 262
   const cardH = imgH + 68
   const H = headerH + rows * cardH + (rows - 1) * gapY + footerH

   const canvas = createCanvas(W, H)
   const ctx = canvas.getContext('2d')

   const bg = ctx.createLinearGradient(0, 0, W, H)
   bg.addColorStop(0, '#0C1222')
   bg.addColorStop(0.5, '#131D36')
   bg.addColorStop(1, '#090F1D')
   ctx.fillStyle = bg
   ctx.fillRect(0, 0, W, H)

   const gold = ctx.createLinearGradient(0, 0, W, 0)
   gold.addColorStop(0, 'rgba(245, 208, 108, 0)')
   gold.addColorStop(0.5, 'rgba(245, 208, 108, 0.85)')
   gold.addColorStop(1, 'rgba(245, 208, 108, 0)')
   ctx.fillStyle = gold
   ctx.fillRect(0, 0, W, 4)

   ctx.textAlign = 'center'
   ctx.textBaseline = 'middle'
   ctx.fillStyle = '#F7D983'
   ctx.font = `700 36px ${fontStack}`
   ctx.fillText('MLBB COUPLE LOADING SCREEN', W / 2, 46)
   ctx.fillStyle = '#C7D2E5'
   ctx.font = `400 18px ${fontStack}`
   ctx.fillText(`Pilih nomor 1–${TEMPLATE_IDS.length}  •  Cukup input 2 nama saja`, W / 2, 82)

   for (let i = 0; i < TEMPLATE_IDS.length; i++) {
      const id = TEMPLATE_IDS[i]
      const tpl = TEMPLATES[id]
      const img = await getTemplateImage(id)
      const col = i % cols
      const row = Math.floor(i / cols)
      const x = padX + col * (cardW + gapX)
      const y = headerH + row * (cardH + gapY)

      ctx.save()
      ctx.fillStyle = '#16213B'
      ctx.strokeStyle = 'rgba(245, 208, 108, 0.48)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(x, y, cardW, cardH, 15)
      ctx.fill()
      ctx.stroke()

      // Crop centered squarely around the twin loading-screen cards
      ctx.beginPath()
      ctx.roundRect(x + 8, y + 8, cardW - 16, imgH, 10)
      ctx.clip()
      const sx = 20
      const sy = Math.round(img.height * 0.25)
      const sw = img.width - 40
      const sh = Math.min(img.height - sy, Math.round(sw * (imgH / (cardW - 16))))
      ctx.drawImage(img, sx, sy, sw, sh, x + 8, y + 8, cardW - 16, imgH)
      ctx.restore()

      ctx.save()
      ctx.fillStyle = '#F5C451'
      ctx.beginPath()
      ctx.roundRect(x + 15, y + 15, id.length > 1 ? 44 : 36, 32, 8)
      ctx.fill()
      ctx.fillStyle = '#0D1321'
      ctx.font = `700 19px ${fontStack}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(id, x + 15 + (id.length > 1 ? 22 : 18), y + 31)
      ctx.restore()

      ctx.textAlign = 'center'
      ctx.fillStyle = '#FFFFFF'
      ctx.font = `700 17px ${fontStack}`
      ctx.fillText(`${id}. ${tpl.title}`, x + cardW / 2, y + imgH + 28)
      ctx.fillStyle = '#9DB0CF'
      ctx.font = `400 13px ${fontStack}`
      ctx.fillText(tpl.subtitle, x + cardW / 2, y + imgH + 50)
   }

   ctx.textAlign = 'center'
   ctx.fillStyle = '#F5D06C'
   ctx.font = `500 19px ${fontStack}`
   ctx.fillText('Contoh:  .mlbbcouple 1 nama | nama', W / 2, H - 30)

   const buf = canvas.toBuffer('image/png')
   try {
      fs.writeFileSync(PREVIEW_PATH, buf)
      previewMtimeMs = fs.statSync(PREVIEW_PATH).mtimeMs
   } catch {}
   previewBufferCache = buf
   return buf
}


export const MLBB_COUPLE_TEMPLATES = TEMPLATES
export const buildMlbbCouplePreviewBuffer = buildPreviewMenuBuffer

export async function renderMlbbCoupleApi(opts = {}) {
  const { id = '1', name1 = 'Player 1', name2 = 'Player 2' } = opts
  return renderMlbbCouple(String(id), name1, name2)
}
