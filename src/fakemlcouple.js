import fs from 'node:fs'
import path from 'node:path'
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas'
import { getAssetPath, normalizeAvatar } from './common.js'

const MEDIA_DIR = getAssetPath('canvas', 'fakemlcouple')
const PREVIEW_PATH = path.join(MEDIA_DIR, 'preview_menu.png')
const TEMPLATE_GOLD_PATH = path.join(MEDIA_DIR, 'template.jpg')
const CLEAN_STARS_PATH = path.join(MEDIA_DIR, 'template_clean_stars.png')
const TEMPLATE_CLASSIC_PATH = path.join(MEDIA_DIR, 'template_classic.png')
const SHARED_FONT_DIR = getAssetPath('font')
const FALLBACK_FONT_DIR = getAssetPath('font')

const HD_SCALE = 2
const NATIVE_W = 736
const NATIVE_H = 1308
const OUT_W = NATIVE_W * HD_SCALE // 1472
const OUT_H = NATIVE_H * HD_SCALE // 2616

export const FAKE_ML_COUPLE_TEMPLATES = {
  '1': {
    id: '1',
    title: 'Mythical Immortal Gold',
    subtitle: '2 Avatar + 2 Nama + 2 Bintang',
    needsStars: true,
    file: fs.existsSync(CLEAN_STARS_PATH) ? CLEAN_STARS_PATH : TEMPLATE_GOLD_PATH,
    style: 'gold',
    slots: [
      {
        avatar: { x: 132, y: 338, w: 156, h: 156, r: 14 },
        frameOuter: { x: 128, y: 334, w: 164, h: 164 },
        frameInner: { x: 135.8, y: 341.8, w: 148.4, h: 148.4, r: 13.5 },
        flagBadge: { cx: 141.5, cy: 354.5, r: 23.8 },
        bubbleTip: [[286, 337], [294, 337], [294, 419], [286, 419], [286, 395], [260, 383], [286, 366]],
        name: { cx: 221, cy: 528.5, maxW: 164 },
        star: { x: 241, y: 782.5, maxW: 72 }
      },
      {
        avatar: { x: 453, y: 338, w: 156, h: 156, r: 14 },
        frameOuter: { x: 449, y: 334, w: 164, h: 164 },
        frameInner: { x: 456.8, y: 341.8, w: 148.4, h: 148.4, r: 13.5 },
        flagBadge: { cx: 467.5, cy: 354.5, r: 23.8 },
        bubbleTip: [[596.8, 338], [615, 338], [615, 418], [596.8, 418], [596.8, 392.5], [576.5, 383], [596.8, 367.5]],
        name: { cx: 542, cy: 528.5, maxW: 164 },
        star: { x: 556, y: 782.5, maxW: 72 }
      }
    ]
  },
  '2': {
    id: '2',
    title: 'Classic Mythical Immortal',
    subtitle: 'Hanya 2 Avatar + 2 Nama',
    needsStars: false,
    file: TEMPLATE_CLASSIC_PATH,
    style: 'classic',
    slots: [
      {
        avatar: { x: 129, y: 323, w: 162, h: 162, r: 12 },
        frameOuter: { x: 122, y: 316, w: 176, h: 176 },
        frameInner: { x: 132.5, y: 326.5, w: 155.5, h: 155.5, r: 10 },
        flagBadge: { cx: 131, cy: 333, r: 24.5 },
        name: { cx: 210, cy: 521, maxW: 196 }
      },
      {
        avatar: { x: 448, y: 323, w: 162, h: 162, r: 12 },
        frameOuter: { x: 441, y: 316, w: 176, h: 176 },
        frameInner: { x: 451.5, y: 326.5, w: 155.5, h: 155.5, r: 10 },
        flagBadge: { cx: 449.5, cy: 333, r: 24.5 },
        name: { cx: 529, cy: 521, maxW: 196 }
      }
    ]
  }
}

const SYSTEM_CJK_CANDIDATES = [
  '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
  '/usr/share/fonts/truetype/noto/NotoSansKR-Regular.ttf',
  '/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf'
]

let fontRegistered = false
let FONT_STACK = 'sans-serif'
let CLASSIC_FONT_STACK = 'sans-serif'
let STAR_FONT_STACK = 'sans-serif'
let UI_FONT_STACK = 'sans-serif'
const templateCache = new Map()
let previewBufferCache = null

function ensureFonts() {
  if (fontRegistered) return { nameStack: FONT_STACK, classicStack: CLASSIC_FONT_STACK, starStack: STAR_FONT_STACK, uiStack: UI_FONT_STACK }

  let cjkFamily = ''
  for (const f of SYSTEM_CJK_CANDIDATES) {
    if (fs.existsSync(f)) {
      try {
        GlobalFonts.registerFromPath(f, 'MLBB Lobby Fallback')
        cjkFamily = '"MLBB Lobby Fallback"'
        break
      } catch {}
    }
  }

  // Gold lobby font (Light weight authentic)
  const goldFamilies = []
  const primaryCandidates = [
    { file: path.join(SHARED_FONT_DIR, 'NotoSans-Light.ttf'), name: 'MLBB Lobby Noto Light' },
    { file: path.join(SHARED_FONT_DIR, 'NotoSans-Regular.ttf'), name: 'MLBB Lobby Noto Reg' },
    { file: path.join(FALLBACK_FONT_DIR, 'SF-Pro-Text-Regular.otf'), name: 'MLBB Lobby SF' },
    { file: path.join(FALLBACK_FONT_DIR, 'Poppins-Regular.ttf'), name: 'MLBB Lobby Poppins' }
  ]
  for (const c of primaryCandidates) {
    if (fs.existsSync(c.file)) {
      try {
        GlobalFonts.registerFromPath(c.file, c.name)
        goldFamilies.push(`"${c.name}"`)
        break
      } catch {}
    }
  }
  if (cjkFamily) goldFamilies.push(cjkFamily)
  goldFamilies.push('sans-serif')
  FONT_STACK = goldFamilies.join(', ')

  // Classic lobby font (Regular weight crisp white matching shereny.. / ppayew :o)
  const classicFamilies = []
  const classicCandidates = [
    { file: path.join(SHARED_FONT_DIR, 'NotoSans-Regular.ttf'), name: 'MLBB Classic Noto Reg' },
    { file: path.join(SHARED_FONT_DIR, 'NotoSans-Medium.ttf'), name: 'MLBB Classic Noto Med' }
  ]
  for (const c of classicCandidates) {
    if (fs.existsSync(c.file)) {
      try {
        GlobalFonts.registerFromPath(c.file, c.name)
        classicFamilies.push(`"${c.name}"`)
        break
      } catch {}
    }
  }
  if (cjkFamily) classicFamilies.push(cjkFamily)
  classicFamilies.push('sans-serif')
  CLASSIC_FONT_STACK = classicFamilies.join(', ')

  // Star count font (Medium weight)
  const starCandidates = [
    { file: path.join(SHARED_FONT_DIR, 'NotoSans-Medium.ttf'), name: 'MLBB Star Noto Med' },
    { file: path.join(SHARED_FONT_DIR, 'NotoSans-Regular.ttf'), name: 'MLBB Star Noto Reg' },
    { file: path.join(FALLBACK_FONT_DIR, 'Poppins-Medium.ttf'), name: 'MLBB Star Poppins' }
  ]
  for (const c of starCandidates) {
    if (fs.existsSync(c.file)) {
      try {
        GlobalFonts.registerFromPath(c.file, c.name)
        STAR_FONT_STACK = `"${c.name}", sans-serif`
        break
      } catch {}
    }
  }

  // UI preview menu font
  const uiCandidates = [
    { file: path.join(SHARED_FONT_DIR, 'Poppins-Bold.ttf'), name: 'MLBB UI Pop Bold' },
    { file: path.join(SHARED_FONT_DIR, 'Poppins-Medium.ttf'), name: 'MLBB UI Pop Med' }
  ]
  let uiOk = false
  for (const c of uiCandidates) {
    if (fs.existsSync(c.file)) {
      try { GlobalFonts.registerFromPath(c.file, c.name); uiOk = true } catch {}
    }
  }
  UI_FONT_STACK = uiOk ? '"MLBB UI Pop Bold", "MLBB UI Pop Med", sans-serif' : 'sans-serif'

  fontRegistered = true
  return { nameStack: FONT_STACK, classicStack: CLASSIC_FONT_STACK, starStack: STAR_FONT_STACK, uiStack: UI_FONT_STACK }
}

async function getTemplateImage(id) {
  const tpl = FAKE_ML_COUPLE_TEMPLATES[String(id)]
  if (!tpl) throw new Error(`Template tidak valid. Pilih nomor 1-${Object.keys(FAKE_ML_COUPLE_TEMPLATES).length}.`)
  if (templateCache.has(id)) return templateCache.get(id)
  if (!fs.existsSync(tpl.file)) throw new Error(`Template tidak ditemukan: ${tpl.file}`)
  const img = await loadImage(tpl.file)
  templateCache.set(id, img)
  return img
}

function roundedRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r)
    ctx.closePath()
    return
  }
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function drawCoverImage(ctx, img, dx, dy, dw, dh) {
  const imgRatio = img.width / img.height
  const boxRatio = dw / dh
  let sx = 0, sy = 0, sw = img.width, sh = img.height
  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio
    sx = (img.width - sw) * 0.5
  } else {
    sh = img.width / boxRatio
    sy = (img.height - sh) * 0.32
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)
}

function drawAvatarSlot(ctx, templateImg, avatarImg, slot) {
  const { avatar, frameOuter, frameInner, flagBadge, bubbleTip } = slot

  // 1. Replacement avatar clipped slightly oversized behind metallic border
  ctx.save()
  roundedRectPath(ctx, avatar.x, avatar.y, avatar.w, avatar.h, avatar.r)
  ctx.clip()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  drawCoverImage(ctx, avatarImg, avatar.x, avatar.y, avatar.w, avatar.h)

  const vig = ctx.createLinearGradient(0, avatar.y, 0, avatar.y + avatar.h)
  vig.addColorStop(0, 'rgba(0, 0, 0, 0.14)')
  vig.addColorStop(0.18, 'rgba(0, 0, 0, 0)')
  vig.addColorStop(0.84, 'rgba(0, 0, 0, 0)')
  vig.addColorStop(1, 'rgba(0, 0, 0, 0.22)')
  ctx.fillStyle = vig
  ctx.fillRect(avatar.x, avatar.y, avatar.w, avatar.h)
  ctx.restore()

  // 2. Restore original metallic rounded frame ring (evenodd cutout)
  ctx.save()
  ctx.beginPath()
  ctx.rect(frameOuter.x, frameOuter.y, frameOuter.w, frameOuter.h)
  const { x, y, w, h, r } = frameInner
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r)
  } else {
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  }
  ctx.clip('evenodd')
  ctx.drawImage(templateImg, 0, 0)
  ctx.restore()

  // 3. Restore original top-left circular flag badge on top of avatar + frame
  ctx.save()
  ctx.beginPath()
  ctx.arc(flagBadge.cx, flagBadge.cy, flagBadge.r, 0, Math.PI * 2)
  ctx.closePath()
  ctx.clip()
  ctx.drawImage(templateImg, 0, 0)
  ctx.restore()

  // 4. Restore optional speech bubble pointer (Template 1 Gold Lobby only)
  if (Array.isArray(bubbleTip) && bubbleTip.length >= 3) {
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(bubbleTip[0][0], bubbleTip[0][1])
    for (let i = 1; i < bubbleTip.length; i++) {
      ctx.lineTo(bubbleTip[i][0], bubbleTip[i][1])
    }
    ctx.closePath()
    ctx.clip()
    ctx.drawImage(templateImg, 0, 0)
    ctx.restore()
  }
}

function drawGoldLobbyName(ctx, rawName, slot, fontStack) {
  const name = String(rawName || '').trim()
  if (!name) return

  let fontSize = 21.5
  const minSize = 11.5
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  while (fontSize > minSize) {
    ctx.font = `300 ${fontSize}px ${fontStack}`
    if (ctx.measureText(name).width <= slot.maxW) break
    fontSize -= 0.5
  }

  let displayText = name
  ctx.font = `300 ${fontSize}px ${fontStack}`
  if (ctx.measureText(displayText).width > slot.maxW) {
    while (displayText.length > 1 && ctx.measureText(displayText + '…').width > slot.maxW) {
      displayText = displayText.slice(0, -1)
    }
    displayText = displayText.trim() + '…'
  }

  ctx.save()
  ctx.globalAlpha = 0.94
  ctx.shadowColor = 'rgba(0, 0, 0, 0.52)'
  ctx.shadowBlur = 1.8
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 0.7

  const grad = ctx.createLinearGradient(0, slot.cy - fontSize * 0.5, 0, slot.cy + fontSize * 0.5)
  grad.addColorStop(0, '#F5ECD8')
  grad.addColorStop(1, '#E0D4B9')
  ctx.fillStyle = grad
  ctx.fillText(displayText, slot.cx, slot.cy)
  ctx.restore()
}

function drawClassicLobbyName(ctx, rawName, slot, fontStack) {
  const name = String(rawName || '').trim()
  if (!name) return

  // Authentic MLBB Classic lobby nameplate typography matched 1:1 from real in-game screenshot
  // (shereny.. / ppayew :o): NotoSans-Regular, slight horizontal condense, crisp #F1F8FB, zero hard stroke
  const scaleX = 0.94
  let fontSize = 34
  const minSize = 16
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  while (fontSize > minSize) {
    ctx.font = `400 ${fontSize}px ${fontStack}`
    if (ctx.measureText(name).width * scaleX <= slot.maxW) break
    fontSize -= 0.5
  }

  let displayText = name
  ctx.font = `400 ${fontSize}px ${fontStack}`
  if (ctx.measureText(displayText).width * scaleX > slot.maxW) {
    while (displayText.length > 1 && ctx.measureText(displayText + '…').width * scaleX > slot.maxW) {
      displayText = displayText.slice(0, -1)
    }
    displayText = displayText.trim() + '…'
  }

  ctx.save()
  ctx.translate(slot.cx, slot.cy)
  ctx.scale(scaleX, 1)
  ctx.globalAlpha = 0.98
  ctx.shadowColor = 'rgba(10, 18, 28, 0.42)'
  ctx.shadowBlur = 1.6
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 0.85
  ctx.fillStyle = '#F1F8FB'
  ctx.fillText(displayText, 0, 0)
  ctx.restore()
}

function drawStarCount(ctx, starValue, slot, fontStack) {
  const numStr = String(starValue || '').replace(/\D/g, '').trim()
  if (!numStr) return

  let fontSize = 27.5
  const minSize = 16
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'

  while (fontSize > minSize) {
    ctx.font = `500 ${fontSize}px ${fontStack}`
    if (ctx.measureText(numStr).width <= slot.maxW) break
    fontSize -= 0.5
  }

  ctx.save()
  ctx.globalAlpha = 0.94
  ctx.shadowColor = 'rgba(42, 26, 6, 0.52)'
  ctx.shadowBlur = 1.6
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 0.8

  const grad = ctx.createLinearGradient(0, slot.y - fontSize * 0.45, 0, slot.y + fontSize * 0.45)
  grad.addColorStop(0, '#FBF3D9')
  grad.addColorStop(0.55, '#F0DFB0')
  grad.addColorStop(1, '#DCC38A')
  ctx.fillStyle = grad
  ctx.fillText(numStr, slot.x, slot.y)
  ctx.restore()
}

export async function renderFakeMlCouple(name1, name2, avatarBuf1, avatarBuf2, star1, star2, templateId = '1') {
  const id = String(templateId || '1')
  const tpl = FAKE_ML_COUPLE_TEMPLATES[id]
  if (!tpl) throw new Error(`Template tidak valid. Pilih nomor 1-${Object.keys(FAKE_ML_COUPLE_TEMPLATES).length}.`)

  const { nameStack, classicStack, starStack } = ensureFonts()
  const [template, avatar1, avatar2] = await Promise.all([
    getTemplateImage(id),
    loadImage(avatarBuf1),
    loadImage(avatarBuf2)
  ])

  const c1 = createCanvas(template.width, template.height)
  const ctx1 = c1.getContext('2d')
  ctx1.drawImage(template, 0, 0)

  drawAvatarSlot(ctx1, template, avatar1, tpl.slots[0])
  drawAvatarSlot(ctx1, template, avatar2, tpl.slots[1])

  if (tpl.style === 'classic') {
    drawClassicLobbyName(ctx1, name1, tpl.slots[0].name, classicStack)
    drawClassicLobbyName(ctx1, name2, tpl.slots[1].name, classicStack)
  } else {
    drawGoldLobbyName(ctx1, name1, tpl.slots[0].name, nameStack)
    drawGoldLobbyName(ctx1, name2, tpl.slots[1].name, nameStack)
    drawStarCount(ctx1, star1, tpl.slots[0].star, starStack)
    drawStarCount(ctx1, star2, tpl.slots[1].star, starStack)
  }

  const outW = template.width * HD_SCALE
  const outH = template.height * HD_SCALE
  const hd = createCanvas(outW, outH)
  const hctx = hd.getContext('2d')
  hctx.imageSmoothingEnabled = true
  hctx.imageSmoothingQuality = 'high'
  hctx.drawImage(c1, 0, 0, outW, outH)

  hctx.save()
  hctx.filter = 'contrast(1.03) saturate(1.04)'
  hctx.drawImage(hd, 0, 0)
  hctx.restore()

  return hd.toBuffer('image/png')
}

export async function renderFakeMlCoupleApi(opts = {}) {
  const {
    id = '1',
    name1 = 'Player 1',
    name2 = 'Player 2',
    avatar1,
    avatar2,
    star1 = '100',
    star2 = '50'
  } = opts
  const buf1 = await normalizeAvatar(avatar1)
  const buf2 = await normalizeAvatar(avatar2)
  if (!buf1 || !buf2) throw new Error('Wajib menyediakan 2 gambar avatar (avatar1 & avatar2).')
  return renderFakeMlCouple(name1, name2, buf1, buf2, star1, star2, String(id))
}

export async function buildFakeMlCouplePreviewBuffer() {
  if (fs.existsSync(PREVIEW_PATH)) {
    if (previewBufferCache) return previewBufferCache
    previewBufferCache = fs.readFileSync(PREVIEW_PATH)
    return previewBufferCache
  }

  const { uiStack } = ensureFonts()
  const ids = Object.keys(FAKE_ML_COUPLE_TEMPLATES)
  const W = 1240, H = 980
  const canvas = createCanvas(W, H)
  const ctx = canvas.getContext('2d')

  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#0f172a')
  bg.addColorStop(1, '#111827')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  ctx.textAlign = 'center'
  ctx.fillStyle = '#FFD166'
  ctx.font = `700 40px ${uiStack}`
  ctx.fillText('FAKE ML COUPLE LOBBY', W / 2, 68)
  ctx.fillStyle = '#CBD5E1'
  ctx.font = `500 22px ${uiStack}`
  ctx.fillText('Pilih nomor 1-2  (reply 2 foto avatar berurutan)', W / 2, 106)

  const padX = 56, gap = 44, cardW = (W - padX * 2 - gap) / 2, topY = 140, cardH = 746
  const rr = (x, y, w, h, r) => {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  }

  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]
    const tpl = FAKE_ML_COUPLE_TEMPLATES[id]
    const im = await getTemplateImage(id)
    const x = padX + i * (cardW + gap)

    rr(x, topY, cardW, cardH, 22)
    ctx.fillStyle = '#1e293b'
    ctx.fill()
    ctx.lineWidth = 2.5
    ctx.strokeStyle = i === 0 ? '#F59E0B' : '#38BDF8'
    ctx.stroke()

    const ix = x + 16, iy = topY + 16, iw = cardW - 32, ih = 602
    ctx.save()
    rr(ix, iy, iw, ih, 16)
    ctx.clip()
    const ir = im.width / im.height, br = iw / ih
    let dw, dh, dx, dy
    if (ir > br) { dh = ih; dw = dh * ir; dx = ix - (dw - iw) / 2; dy = iy }
    else { dw = iw; dh = dw / ir; dx = ix; dy = iy - (dh - ih) / 2 }
    ctx.drawImage(im, dx, dy, dw, dh)
    ctx.restore()

    // Number pill badge
    rr(ix + 12, iy + 12, 48, 42, 12)
    ctx.fillStyle = i === 0 ? '#F59E0B' : '#38BDF8'
    ctx.fill()
    ctx.fillStyle = '#0f172a'
    ctx.font = `700 24px ${uiStack}`
    ctx.textAlign = 'center'
    ctx.fillText(id, ix + 36, iy + 41)

    // Title & exact parameter hint
    ctx.textAlign = 'center'
    ctx.fillStyle = '#F8FAFC'
    ctx.font = `700 25px ${uiStack}`
    ctx.fillText(`${id}. ${tpl.title}`, x + cardW / 2, topY + 656)

    ctx.fillStyle = i === 0 ? '#FDE68A' : '#BAE6FD'
    ctx.font = `600 18px ${uiStack}`
    ctx.fillText(tpl.subtitle, x + cardW / 2, topY + 688)

    ctx.fillStyle = '#94A3B8'
    ctx.font = `500 15px ${uiStack}`
    const ex = tpl.needsStars
      ? '.fakemlcouple 1 nama1 | 892 | nama2 | 672'
      : '.fakemlcouple 2 nama1 | nama2'
    ctx.fillText(ex, x + cardW / 2, topY + 719)
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = '#FBBF24'
  ctx.font = `600 19px ${uiStack}`
  ctx.fillText('#1 butuh 2 Avatar + 2 Nama + 2 Bintang   |   #2 hanya butuh 2 Avatar + 2 Nama', W / 2, H - 44)

  const buf = canvas.toBuffer('image/png')
  previewBufferCache = buf
  return buf
}
