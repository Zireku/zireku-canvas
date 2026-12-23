import fs from 'node:fs'
import path from 'node:path'
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas'
import { getAssetPath } from './common.js'

const MEDIA_DIR = getAssetPath('canvas', 'mlbbss')
const PREVIEW_PATH = path.join(MEDIA_DIR, 'preview_menu.png')
const FONT_DIR = getAssetPath('font')

const HD_SCALE = 2

// Exact pixel-measured HP bar midpoints (cx) & bottom-baseline y (~4px above top black border)
const TEMPLATES = {
   '1': {
      id: '1',
      title: 'Angela X Floryn',
      subtitle: 'Collector Couple',
      file: path.join(MEDIA_DIR, '1_angela_floryn.jpg'),
      slots: [
         { x: 194, y: 510, align: 'center', maxW: 220, fontSize: 22.5, minSize: 12 },
         { x: 526, y: 504, align: 'center', maxW: 220, fontSize: 22.5, minSize: 12 }
      ]
   },
   '2': {
      id: '2',
      title: 'Kagura X Fanny',
      subtitle: 'Legend Couple',
      file: path.join(MEDIA_DIR, '2_kagura_fanny.jpg'),
      slots: [
         { x: 253, y: 486, align: 'center', maxW: 214, fontSize: 22.5, minSize: 12 },
         { x: 550, y: 477, align: 'center', maxW: 214, fontSize: 22.5, minSize: 12 }
      ]
   },
   '3': {
      id: '3',
      title: 'Kagura X Lunox',
      subtitle: 'Legend Couple',
      file: path.join(MEDIA_DIR, '3_kagura_lunox.jpg'),
      slots: [
         { x: 239, y: 487, align: 'center', maxW: 214, fontSize: 22.5, minSize: 12 },
         { x: 566, y: 496, align: 'center', maxW: 214, fontSize: 22.5, minSize: 12 }
      ]
   },
   '4': {
      id: '4',
      title: 'Floryn X Ling',
      subtitle: 'Collector & Peacock',
      file: path.join(MEDIA_DIR, 'tpl_4.jpg'),
      slots: [
         { x: 248, y: 475, align: 'center', maxW: 205, fontSize: 22.5, minSize: 12 },
         { x: 535, y: 486, align: 'center', maxW: 216, fontSize: 22.5, minSize: 12 }
      ]
   },
   '5': {
      id: '5',
      title: 'Floryn X Ling 2',
      subtitle: 'River Couple',
      file: path.join(MEDIA_DIR, 'tpl_5.jpg'),
      slots: [
         { x: 209, y: 465, align: 'center', maxW: 216, fontSize: 22.5, minSize: 12 },
         { x: 510, y: 488, align: 'center', maxW: 218, fontSize: 22.5, minSize: 12 }
      ]
   },
   '6': {
      id: '6',
      title: 'Floryn X Kagura',
      subtitle: 'Emote Couple',
      file: path.join(MEDIA_DIR, 'tpl_6.jpg'),
      slots: [
         { x: 258, y: 476, align: 'center', maxW: 212, fontSize: 22.5, minSize: 12 },
         { x: 466, y: 533, align: 'center', maxW: 212, fontSize: 22.5, minSize: 12 }
      ]
   },
   '7': {
      id: '7',
      title: 'Ling X Angela',
      subtitle: 'Cinnamoroll Emote',
      file: path.join(MEDIA_DIR, 'tpl_7.jpg'),
      slots: [
         { x: 216, y: 496, align: 'center', maxW: 214, fontSize: 22.5, minSize: 12 },
         { x: 530, y: 495, align: 'center', maxW: 214, fontSize: 22.5, minSize: 12 }
      ]
   },
   '8': {
      id: '8',
      title: 'Arlott X Kagura',
      subtitle: 'Love Emote',
      file: path.join(MEDIA_DIR, 'tpl_8.jpg'),
      slots: [
         { x: 215, y: 591, align: 'center', maxW: 214, fontSize: 22.5, minSize: 12 },
         { x: 528, y: 504, align: 'center', maxW: 214, fontSize: 22.5, minSize: 12 }
      ]
   },
   '9': {
      id: '9',
      title: 'Benedetta X Ling',
      subtitle: 'Action Slash',
      file: path.join(MEDIA_DIR, 'tpl_9.jpg'),
      slots: [
         { x: 214, y: 487, align: 'center', maxW: 214, fontSize: 22.5, minSize: 12 },
         { x: 558, y: 483, align: 'center', maxW: 214, fontSize: 22.5, minSize: 12 }
      ]
   },
   '10': {
      id: '10',
      title: 'Ling X Fanny',
      subtitle: 'Legend Max 15',
      file: path.join(MEDIA_DIR, 'tpl_10.jpg'),
      slots: [
         { x: 223, y: 489, align: 'center', maxW: 210, fontSize: 22.5, minSize: 12 },
         { x: 561, y: 484, align: 'center', maxW: 212, fontSize: 22.5, minSize: 12 }
      ]
   },
   '11': {
      id: '11',
      title: 'Kagura X Hayabusa',
      subtitle: 'Action Slash',
      file: path.join(MEDIA_DIR, 'tpl_11.jpg'),
      slots: [
         { x: 234, y: 505, align: 'center', maxW: 212, fontSize: 22.5, minSize: 12 },
         { x: 571, y: 486, align: 'center', maxW: 212, fontSize: 22.5, minSize: 12 }
      ]
   },
   '12': {
      id: '12',
      title: 'Hayabusa X Kagura',
      subtitle: 'River Heart Emote',
      file: path.join(MEDIA_DIR, 'tpl_12.jpg'),
      slots: [
         { x: 205, y: 485, align: 'center', maxW: 220, fontSize: 22.5, minSize: 12 },
         { x: 563, y: 491, align: 'center', maxW: 220, fontSize: 22.5, minSize: 12 }
      ]
   },
   '13': {
      id: '13',
      title: 'Kagura X Ling',
      subtitle: 'Heart & Cloud',
      file: path.join(MEDIA_DIR, 'tpl_13.jpg'),
      slots: [
         { x: 272, y: 495, align: 'center', maxW: 216, fontSize: 22.5, minSize: 12 },
         { x: 477, y: 487, align: 'center', maxW: 218, fontSize: 22.5, minSize: 12 }
      ]
   },
   '14': {
      id: '14',
      title: 'Floryn X Gusion',
      subtitle: 'Collector X KOF',
      file: path.join(MEDIA_DIR, 'tpl_14.jpg'),
      slots: [
         { x: 245, y: 504, align: 'center', maxW: 220, fontSize: 22.5, minSize: 12 },
         { x: 537, y: 506, align: 'center', maxW: 220, fontSize: 22.5, minSize: 12 }
      ]
   },
   '15': {
      id: '15',
      title: 'Floryn X Angela',
      subtitle: 'Sanrio Heart',
      file: path.join(MEDIA_DIR, 'tpl_15.jpg'),
      slots: [
         { x: 239, y: 480, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 524, y: 484, align: 'center', maxW: 204, fontSize: 22.0, minSize: 12 }
      ]
   },
   '16': {
      id: '16', title: 'Kagura X Floryn', subtitle: 'Exorcists X Collector',
      file: path.join(MEDIA_DIR, 'tpl_16.jpg'),
      slots: [
         { x: 224, y: 503, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 532, y: 519, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '17': {
      id: '17', title: 'Hayabusa X Kagura 2', subtitle: 'Exorcists Couple',
      file: path.join(MEDIA_DIR, 'tpl_17.jpg'),
      slots: [
         { x: 225, y: 505, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 567, y: 505, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '18': {
      id: '18', title: 'Yi Sun-shin X Floryn', subtitle: 'Collector Couple',
      file: path.join(MEDIA_DIR, 'tpl_18.jpg'),
      slots: [
         { x: 233, y: 534, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 552, y: 517, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '19': {
      id: '19', title: 'Floryn X Ling 3', subtitle: 'Heart & Angry Emote',
      file: path.join(MEDIA_DIR, 'tpl_19.jpg'),
      slots: [
         { x: 217, y: 497, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 557, y: 478, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '20': {
      id: '20', title: 'Ling X Benedetta', subtitle: 'Serene Plume & Purple',
      file: path.join(MEDIA_DIR, 'tpl_20.jpg'),
      slots: [
         { x: 229, y: 495, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 568, y: 486, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   }
}

const TEMPLATE_IDS = Object.keys(TEMPLATES)
const BUNDLED_NOTO_REG = path.join(FONT_DIR, 'NotoSans-Regular.ttf')
const BUNDLED_NOTO_MED = path.join(FONT_DIR, 'NotoSans-Medium.ttf')
const SYSTEM_CJK_CANDIDATES = [
   '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
   '/usr/share/fonts/truetype/noto/NotoSansKR-Regular.ttf',
   '/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf'
]

let fontRegistered = false
let FONT_STACK = 'sans-serif'
let UI_FONT_STACK = 'sans-serif'
const templateCache = new Map()
let previewBufferCache = null

function ensureFonts() {
   if (fontRegistered) return { nameFont: UI_FONT_STACK, uiFont: UI_FONT_STACK }
   const regFamilies = []
   const uiFamilies = []

   if (fs.existsSync(BUNDLED_NOTO_REG)) {
      try {
         GlobalFonts.registerFromPath(BUNDLED_NOTO_REG, 'MLBB SS Noto Regular')
         regFamilies.push('"MLBB SS Noto Regular"')
      } catch {}
   }
   if (fs.existsSync(BUNDLED_NOTO_MED)) {
      try {
         GlobalFonts.registerFromPath(BUNDLED_NOTO_MED, 'MLBB SS Noto Medium')
         uiFamilies.push('"MLBB SS Noto Medium"')
         if (!regFamilies.length) regFamilies.push('"MLBB SS Noto Medium"')
      } catch {}
   }
   if (!regFamilies.length && fs.existsSync(path.join(FONT_DIR, 'SF-Pro-Text-Regular.otf'))) {
      try {
         GlobalFonts.registerFromPath(path.join(FONT_DIR, 'SF-Pro-Text-Regular.otf'), 'MLBB SS SF Regular')
         regFamilies.push('"MLBB SS SF Regular"')
      } catch {}
   }
   for (const f of SYSTEM_CJK_CANDIDATES) {
      if (fs.existsSync(f)) {
         try {
            GlobalFonts.registerFromPath(f, 'MLBB SS Fallback')
            regFamilies.push('"MLBB SS Fallback"')
            uiFamilies.push('"MLBB SS Fallback"')
            break
         } catch {}
      }
   }
   regFamilies.push('sans-serif')
   uiFamilies.push(...regFamilies)
   FONT_STACK = regFamilies.join(', ')
   UI_FONT_STACK = [...new Set(uiFamilies)].join(', ')
   fontRegistered = true
   return { nameFont: UI_FONT_STACK, uiFont: UI_FONT_STACK }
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

// Sample background region behind nameplate so shadow & rim adapt organically
// instead of looking like a pasted white sticker.
function sampleLocalBackdrop(ctx, cx, bottomY, width, height) {
   try {
      const sx = Math.max(0, Math.round(cx - width / 2))
      const sy = Math.max(0, Math.round(bottomY - height))
      const sw = Math.max(1, Math.min(ctx.canvas.width - sx, Math.round(width)))
      const sh = Math.max(1, Math.min(ctx.canvas.height - sy, Math.round(height)))
      const data = ctx.getImageData(sx, sy, sw, sh).data
      let rSum = 0, gSum = 0, bSum = 0, lumSum = 0, n = 0
      for (let i = 0; i < data.length; i += 16) {
         const r = data[i], g = data[i + 1], b = data[i + 2]
         rSum += r; gSum += g; bSum += b
         lumSum += 0.299 * r + 0.587 * g + 0.114 * b
         n++
      }
      if (!n) return { r: 10, g: 14, b: 18, lum: 60 }
      return { r: rSum / n, g: gSum / n, b: bSum / n, lum: lumSum / n }
   } catch {
      return { r: 10, g: 14, b: 18, lum: 60 }
   }
}

function drawInGameName(ctx, rawName, slot, fontStack) {
   const name = String(rawName || '').trim()
   if (!name) return

   let fontSize = slot.fontSize || 22.5
   const minSize = slot.minSize || 12
   const align = slot.align || 'center'
   ctx.textAlign = align
   ctx.textBaseline = 'bottom'

   const scaleX = 0.98
   while (fontSize > minSize) {
      ctx.font = `500 ${fontSize}px ${fontStack}`
      if (ctx.measureText(name).width * scaleX <= slot.maxW) break
      fontSize -= 0.5
   }

   let displayText = name
   ctx.font = `500 ${fontSize}px ${fontStack}`
   if (ctx.measureText(displayText).width * scaleX > slot.maxW) {
      while (displayText.length > 1 && ctx.measureText(displayText + '…').width * scaleX > slot.maxW) {
         displayText = displayText.slice(0, -1)
      }
      displayText = displayText.trim() + '…'
   }

   const textW = Math.max(40, ctx.measureText(displayText).width * scaleX)
   const bg = sampleLocalBackdrop(ctx, slot.x, slot.y, textW + 12, fontSize + 6)
   // Darken local hue for natural ambient rim/shadow that melts into grass, water, or glow
   const rimR = Math.round(bg.r * 0.16)
   const rimG = Math.round(bg.g * 0.16)
   const rimB = Math.round(bg.b * 0.16)
   const brightBg = bg.lum > 125
   const rimAlpha = brightBg ? 0.80 : 0.62
   const shadowAlpha = brightBg ? 0.88 : 0.72
   const rimW = brightBg ? 1.65 : 1.25

   ctx.save()
   ctx.translate(slot.x, slot.y)
   ctx.scale(scaleX, 1)

   // Pass 1: Soft ambient shadow matching local background luminance/color
   ctx.globalAlpha = 0.96
   ctx.shadowColor = `rgba(${rimR}, ${rimG}, ${rimB}, ${shadowAlpha})`
   ctx.shadowBlur = brightBg ? 3.2 : 2.5
   ctx.shadowOffsetX = 0
   ctx.shadowOffsetY = 1.0
   ctx.fillStyle = `rgba(${rimR}, ${rimG}, ${rimB}, 0.55)`
   ctx.fillText(displayText, 0, 0)

   // Pass 2: Thin tinted rim blending into surrounding scene (never harsh black sticker border)
   ctx.shadowColor = 'transparent'
   ctx.shadowBlur = 0
   ctx.shadowOffsetY = 0
   ctx.lineJoin = 'round'
   ctx.miterLimit = 2
   ctx.lineWidth = rimW
   ctx.strokeStyle = `rgba(${rimR}, ${rimG}, ${rimB}, ${rimAlpha})`
   ctx.strokeText(displayText, 0, 0)

   // Pass 3: Slightly warm-tinted off-white MLBB HUD fill (picks up ~5% ambient scene tone)
   const tintR = Math.round(255 * 0.96 + bg.r * 0.04)
   const tintG = Math.round(255 * 0.96 + bg.g * 0.04)
   const tintB = Math.round(255 * 0.96 + bg.b * 0.04)
   const botR = Math.max(220, tintR - 14)
   const botG = Math.max(222, tintG - 13)
   const botB = Math.max(226, tintB - 11)
   const grad = ctx.createLinearGradient(0, -fontSize, 0, 0)
   grad.addColorStop(0, `rgba(${tintR}, ${tintG}, ${tintB}, 0.96)`)
   grad.addColorStop(1, `rgba(${botR}, ${botG}, ${botB}, 0.94)`)
   ctx.fillStyle = grad
   ctx.fillText(displayText, 0, 0)
   ctx.restore()
}

export async function renderMlbbSs(choiceId, name1, name2) {
   const tpl = TEMPLATES[choiceId]
   if (!tpl) throw new Error(`Pilihan tidak valid. Gunakan angka 1–${TEMPLATE_IDS.length}.`)
   const { nameFont } = ensureFonts()
   const raw = await getTemplateImage(choiceId)

   // Composite at native 1x resolution so anti-aliasing & optical grain blend seamlessly
   const c1 = createCanvas(raw.width, raw.height)
   const ctx1 = c1.getContext('2d')
   ctx1.drawImage(raw, 0, 0)
   drawInGameName(ctx1, name1, tpl.slots[0], nameFont)
   drawInGameName(ctx1, name2, tpl.slots[1], nameFont)

   // Upscale full composited frame together to crisp 2x HD lossless PNG
   const outW = raw.width * HD_SCALE
   const outH = raw.height * HD_SCALE
   const hd = createCanvas(outW, outH)
   const hctx = hd.getContext('2d')
   hctx.imageSmoothingEnabled = true
   hctx.imageSmoothingQuality = 'high'
   hctx.drawImage(c1, 0, 0, outW, outH)

   hctx.save()
   hctx.filter = 'contrast(1.03) saturate(1.04)'
   hctx.drawImage(hd, 0, 0)
   hctx.restore()

   return { buffer: hd.toBuffer('image/png'), width: outW, height: outH, template: tpl }
}

export async function buildPreviewMenuBuffer() {
   if (previewBufferCache) return previewBufferCache
   if (fs.existsSync(PREVIEW_PATH)) {
      previewBufferCache = fs.readFileSync(PREVIEW_PATH)
      return previewBufferCache
   }

   const { uiFont } = ensureFonts()
   const cols = 5
   const rows = Math.ceil(TEMPLATE_IDS.length / cols)
   const W = 1600
   const padX = 40
   const gapX = 20
   const gapY = 22
   const headerH = 112
   const footerH = 62
   const cardW = Math.floor((W - padX * 2 - gapX * (cols - 1)) / cols)
   const imgH = 264
   const cardH = imgH + 74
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
   ctx.font = `700 36px ${uiFont}`
   ctx.fillText('MLBB IN-GAME SCREENSHOT', W / 2, 46)
   ctx.fillStyle = '#C7D2E5'
   ctx.font = `400 18px ${uiFont}`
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
      ctx.roundRect(x, y, cardW, cardH, 16)
      ctx.fill()
      ctx.stroke()

      ctx.beginPath()
      ctx.roundRect(x + 8, y + 8, cardW - 16, imgH, 10)
      ctx.clip()
      const sx = 0
      const sy = Math.max(0, Math.min(img.height - 620, 180))
      const sw = img.width
      const sh = Math.min(img.height - sy, Math.round(sw * (imgH / (cardW - 16))))
      ctx.drawImage(img, sx, sy, sw, sh, x + 8, y + 8, cardW - 16, imgH)
      ctx.restore()

      ctx.save()
      ctx.fillStyle = '#F5C451'
      ctx.beginPath()
      ctx.roundRect(x + 16, y + 16, id.length > 1 ? 46 : 38, 34, 8)
      ctx.fill()
      ctx.fillStyle = '#0D1321'
      ctx.font = `700 20px ${uiFont}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(id, x + 16 + (id.length > 1 ? 23 : 19), y + 33)
      ctx.restore()

      ctx.textAlign = 'center'
      ctx.fillStyle = '#FFFFFF'
      ctx.font = `700 18px ${uiFont}`
      ctx.fillText(`${id}. ${tpl.title}`, x + cardW / 2, y + imgH + 30)
      ctx.fillStyle = '#9DB0CF'
      ctx.font = `400 13.5px ${uiFont}`
      ctx.fillText(tpl.subtitle, x + cardW / 2, y + imgH + 54)
   }

   ctx.textAlign = 'center'
   ctx.fillStyle = '#F5D06C'
   ctx.font = `500 19px ${uiFont}`
   ctx.fillText('Contoh:  .mlbbss 1 nama | nama', W / 2, H - 30)

   const buf = canvas.toBuffer('image/png')
   try { fs.writeFileSync(PREVIEW_PATH, buf) } catch {}
   previewBufferCache = buf
   return buf
}


export const MLBB_SS_TEMPLATES = TEMPLATES
export const buildMlbbSsPreviewBuffer = buildPreviewMenuBuffer

export async function renderMlbbSsApi(opts = {}) {
  const { id = '1', name1 = 'Player 1', name2 = 'Player 2' } = opts
  return renderMlbbSs(String(id), name1, name2)
}
