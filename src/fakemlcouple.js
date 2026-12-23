import fs from "node:fs"
import path from "node:path"
import { createCanvas, loadImage, GlobalFonts } from "@napi-rs/canvas"
import { getAssetPath, normalizeAvatar } from "./common.js"

const MEDIA_DIR = getAssetPath("canvas", "fakemlcouple")
const TEMPLATE_PATH = path.join(MEDIA_DIR, "template.jpg")
const CLEAN_STARS_PATH = path.join(MEDIA_DIR, "template_clean_stars.png")
const SHARED_FONT_DIR = getAssetPath("font")
const FALLBACK_FONT_DIR = getAssetPath("font")

const HD_SCALE = 2
const NATIVE_W = 736
const NATIVE_H = 1308
const OUT_W = NATIVE_W * HD_SCALE // 1472
const OUT_H = NATIVE_H * HD_SCALE // 2616

const UPLOAD_TTL = 5 * 60 * 1000
const CONSECUTIVE_GAP_MS = 90 * 1000

// Exact pixel-measured slots on the 736x1308 Mythical Immortal Couple Lobby template
const SLOTS = [
   {
      // Left banner (Couple 1)
      avatar: { x: 132, y: 338, w: 156, h: 156, r: 14 },
      frameOuter: { x: 128, y: 334, w: 164, h: 164 },
      frameInner: { x: 135.8, y: 341.8, w: 148.4, h: 148.4, r: 13.5 },
      flagBadge: { cx: 141.5, cy: 354.5, r: 23.8 },
      // Seamless blue speech-bubble box + triangle tip polygon (left edge at x=286)
      bubbleTip: [[286, 337], [294, 337], [294, 419], [286, 419], [286, 395], [260, 383], [286, 366]],
      name: { cx: 221, cy: 528.5, maxW: 164 },
      star: { x: 241, y: 782.5, maxW: 72 }
   },
   {
      // Right banner (Couple 2)
      avatar: { x: 453, y: 338, w: 156, h: 156, r: 14 },
      frameOuter: { x: 449, y: 334, w: 164, h: 164 },
      frameInner: { x: 456.8, y: 341.8, w: 148.4, h: 148.4, r: 13.5 },
      flagBadge: { cx: 467.5, cy: 354.5, r: 23.8 },
      // Seamless blue speech-bubble box + triangle tip polygon (left edge at x=596.8, zero white bleed)
      bubbleTip: [[596.8, 338], [615, 338], [615, 418], [596.8, 418], [596.8, 392.5], [576.5, 383], [596.8, 367.5]],
      name: { cx: 542, cy: 528.5, maxW: 164 },
      star: { x: 556, y: 782.5, maxW: 72 }
   }
]

const SYSTEM_CJK_CANDIDATES = [
   '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
   '/usr/share/fonts/truetype/noto/NotoSansKR-Regular.ttf',
   '/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf'
]

let fontRegistered = false
let FONT_STACK = 'sans-serif'
let STAR_FONT_STACK = 'sans-serif'
let cachedTemplate = null

function ensureFonts() {
   if (fontRegistered) return { nameStack: FONT_STACK, starStack: STAR_FONT_STACK }
   const families = []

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
            families.push(`"${c.name}"`)
            break
         } catch {}
      }
   }

   for (const f of SYSTEM_CJK_CANDIDATES) {
      if (fs.existsSync(f)) {
         try {
            GlobalFonts.registerFromPath(f, 'MLBB Lobby Fallback')
            families.push('"MLBB Lobby Fallback"')
            break
         } catch {}
      }
   }

   families.push('sans-serif')
   FONT_STACK = families.join(', ')

   // Register Medium weight separately for crisp golden star numbers matching "X"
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

   fontRegistered = true
   return { nameStack: FONT_STACK, starStack: STAR_FONT_STACK }
}

async function getTemplate() {
   if (cachedTemplate) return cachedTemplate
   const target = fs.existsSync(CLEAN_STARS_PATH) ? CLEAN_STARS_PATH : TEMPLATE_PATH
   if (!fs.existsSync(target)) {
      throw new Error(`Template tidak ditemukan: ${target}`)
   }
   cachedTemplate = await loadImage(target)
   return cachedTemplate
}

// ---------- Multi-image reply collector (mirrors plugins/convert/jjcapcut.js) ----------
const hashBuffer = buf => crypto.createHash('md5').update(buf).digest('hex')

const extractAssociation = msg => {
   if (!msg) return null
   const container = msg.message || msg.msg || msg
   return (
      container.messageContextInfo?.messageAssociation ??
      container.contextInfo?.messageAssociation ??
      msg.contextInfo?.messageAssociation ??
      msg.messageAssociation ??
      container.imageMessage?.contextInfo?.messageAssociation ??
      container.videoMessage?.contextInfo?.messageAssociation ??
      null
   )
}

const isAlbumRoot = msg => {
   if (!msg) return false
   return (
      msg.mtype === 'albumMessage' ||
      Boolean(msg.message?.albumMessage || msg.msg?.albumMessage || msg.albumMessage) ||
      msg.expectedImageCount !== undefined
   )
}

const getImageType = msg => {
   if (!msg) return null
   const container = msg.message || msg.msg || msg
   const unwrapped =
      container.viewOnceMessageV2?.message ||
      container.viewOnceMessageV2Extension?.message ||
      container.viewOnceMessage?.message ||
      container.ephemeralMessage?.message ||
      container
   if (unwrapped?.imageMessage) return 'image'
   if (msg.mtype === 'imageMessage') return 'image'
   const mime = (msg.msg || msg)?.mimetype || msg?.mediaType || ''
   if (/^image\//i.test(mime)) return 'image'
   return null
}

const getMsgTimestampMs = msg => {
   const raw = Number(msg?.messageTimestamp ?? msg?.key?.timestamp ?? 0)
   if (!Number.isFinite(raw) || raw <= 0) return 0
   return raw > 1e12 ? raw : raw * 1000
}

const getMsgSender = msg =>
   msg?.sender || msg?.key?.participant || msg?.participant || msg?.key?.remoteJid || ''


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
      // Bias slightly upward so portrait heads/faces stay framed cleanly
      sy = (img.height - sh) * 0.32
   }
   ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)
}

function drawAvatarSlot(ctx, templateImg, avatarImg, slot) {
   const { avatar, frameOuter, frameInner, flagBadge, bubbleTip } = slot

   // 1. Draw replacement avatar slightly oversized so it tucks cleanly behind the metallic frame
   ctx.save()
   roundedRectPath(ctx, avatar.x, avatar.y, avatar.w, avatar.h, avatar.r)
   ctx.clip()
   ctx.imageSmoothingEnabled = true
   ctx.imageSmoothingQuality = 'high'
   drawCoverImage(ctx, avatarImg, avatar.x, avatar.y, avatar.w, avatar.h)

   // Subtle inner bevel vignette so avatar sits naturally inside the metallic lobby frame
   const vig = ctx.createLinearGradient(0, avatar.y, 0, avatar.y + avatar.h)
   vig.addColorStop(0, 'rgba(0, 0, 0, 0.14)')
   vig.addColorStop(0.18, 'rgba(0, 0, 0, 0)')
   vig.addColorStop(0.84, 'rgba(0, 0, 0, 0)')
   vig.addColorStop(1, 'rgba(0, 0, 0, 0.22)')
   ctx.fillStyle = vig
   ctx.fillRect(avatar.x, avatar.y, avatar.w, avatar.h)
   ctx.restore()

   // 2. Restore the exact original tan-gold rounded frame ring (true circular evenodd cutout)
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

   // 3. Restore original top-left circular flag badge (full unclipped ring) on top of avatar + frame
   ctx.save()
   ctx.beginPath()
   ctx.arc(flagBadge.cx, flagBadge.cy, flagBadge.r, 0, Math.PI * 2)
   ctx.closePath()
   ctx.clip()
   ctx.drawImage(templateImg, 0, 0)
   ctx.restore()

   // 4. Restore original right-side speech-bubble arrow pointer overlapping avatar + frame
   ctx.save()
   ctx.beginPath()
   bubbleTip.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)))
   ctx.closePath()
   ctx.clip()
   ctx.drawImage(templateImg, 0, 0)
   ctx.restore()
}

function drawLobbyName(ctx, rawName, slot, fontStack) {
   const name = String(rawName || '').trim()
   if (!name) return

   // Authentic thin MLBB lobby nameplate style (matching reference "Neya's boyfriend!" / "NeyaaChuu")
   // No thick outline — slim Noto Sans Light 300 with crisp white fill and subtle soft drop shadow.
   const sx = 0.96
   const maxScaledW = slot.maxW / sx
   let fontSize = 24.5 // ~49px at 2x HD
   const minSize = 13.5
   ctx.textAlign = 'center'
   ctx.textBaseline = 'middle'
   while (fontSize > minSize) {
      ctx.font = `300 ${fontSize}px ${fontStack}`
      if (ctx.measureText(name).width <= maxScaledW) break
      fontSize -= 0.5
   }

   let displayText = name
   ctx.font = `300 ${fontSize}px ${fontStack}`
   if (ctx.measureText(displayText).width > maxScaledW) {
      while (displayText.length > 1 && ctx.measureText(displayText + '…').width > maxScaledW) {
         displayText = displayText.slice(0, -1)
      }
      displayText = displayText.trim() + '…'
   }

   ctx.save()
   ctx.translate(slot.cx, slot.cy)
   ctx.scale(sx, 1)
   ctx.globalAlpha = 0.98
   ctx.shadowColor = 'rgba(0, 0, 0, 0.58)'
   ctx.shadowBlur = 1.8
   ctx.shadowOffsetX = 0
   ctx.shadowOffsetY = 0.8
   ctx.fillStyle = '#F7F8FA'
   ctx.fillText(displayText, 0, 0)
   ctx.restore()
}

function drawStarCount(ctx, starValue, slot, fontStack) {
   const label = String(starValue || '').trim()
   if (!label) return

   // Match authentic golden MLBB star digits next to "★ X" (height ~26px native 1x)
   let fontSize = 35
   const minSize = 18
   ctx.textAlign = 'left'
   ctx.textBaseline = 'middle'
   while (fontSize > minSize) {
      ctx.font = `500 ${fontSize}px ${fontStack}`
      if (ctx.measureText(label).width <= slot.maxW) break
      fontSize -= 0.5
   }

   ctx.font = `500 ${fontSize}px ${fontStack}`
   ctx.save()
   ctx.globalAlpha = 0.98
   ctx.shadowColor = 'rgba(42, 24, 2, 0.42)'
   ctx.shadowBlur = 1.6
   ctx.shadowOffsetX = 0
   ctx.shadowOffsetY = 0.7

   const grad = ctx.createLinearGradient(0, slot.y - fontSize * 0.38, 0, slot.y + fontSize * 0.38)
   grad.addColorStop(0, '#FFF8A8')
   grad.addColorStop(1, '#F1DB80')
   ctx.fillStyle = grad
   ctx.fillText(label, slot.x, slot.y)
   ctx.restore()
}

export async function renderFakeMlCouple(name1, name2, avatarBuf1, avatarBuf2, star1, star2) {
   const { nameStack, starStack } = ensureFonts()
   const template = await getTemplate()
   const [avatar1, avatar2] = await Promise.all([
      loadImage(avatarBuf1),
      loadImage(avatarBuf2)
   ])

   // 1. Composite at native 1x resolution so text, stars, borders, badges & avatars share optical cohesion
   const c1 = createCanvas(template.width, template.height)
   const ctx1 = c1.getContext('2d')
   ctx1.drawImage(template, 0, 0)

   drawAvatarSlot(ctx1, template, avatar1, SLOTS[0])
   drawAvatarSlot(ctx1, template, avatar2, SLOTS[1])
   drawLobbyName(ctx1, name1, SLOTS[0].name, nameStack)
   drawLobbyName(ctx1, name2, SLOTS[1].name, nameStack)
   drawStarCount(ctx1, star1, SLOTS[0].star, starStack)
   drawStarCount(ctx1, star2, SLOTS[1].star, starStack)

   // 2. Upscale the ENTIRE frame together to crisp 2x HD (1472x2616)
   const hd = createCanvas(OUT_W, OUT_H)
   const hctx = hd.getContext('2d')
   hctx.imageSmoothingEnabled = true
   hctx.imageSmoothingQuality = 'high'
   hctx.drawImage(c1, 0, 0, OUT_W, OUT_H)

   hctx.save()
   hctx.filter = 'contrast(1.04) saturate(1.04)'
   hctx.drawImage(hd, 0, 0)
   hctx.restore()

   return hd.toBuffer('image/png')
}


export async function renderFakeMlCoupleApi(opts = {}) {
  const { name1 = "Player 1", name2 = "Player 2", avatar1, avatar2, star1 = "100", star2 = "50" } = opts
  const buf1 = await normalizeAvatar(avatar1)
  const buf2 = await normalizeAvatar(avatar2)
  if (!buf1 || !buf2) throw new Error("Wajib menyediakan 2 gambar avatar (avatar1 & avatar2).")
  return renderFakeMlCouple(name1, name2, buf1, buf2, star1, star2)
}
