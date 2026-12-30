import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const require = createRequire(import.meta.url)

const PKG_ROOT = path.resolve(__dirname, '../..')
const LIRIK_MEDIA_DIR = process.env.ZIREKU_LIRIK_MEDIA_DIR
  ? path.resolve(process.env.ZIREKU_LIRIK_MEDIA_DIR)
  : path.join(PKG_ROOT, 'media/lirik')
const LIRIK_FONTS_DIR = path.join(LIRIK_MEDIA_DIR, 'fonts')
const PKG_FONT_DIR = path.join(PKG_ROOT, 'media/font')

const {
  ensureUniversalFonts,
  withUniversalFallback,
  splitGraphemes,
  sanitizeLyricText
} = require('./universal-fonts.cjs')
ensureUniversalFonts()

const LIRIKSAD_FONT_STACK = withUniversalFallback('"LirikSad", "TeX Gyre Heros", "Liberation Sans", sans-serif')

// ================= SETTING (1:1 parity with original liriksad) =================
const W = 768
const H = 576
const FPS = 30
const TEXT_X = 0.675
const TEXT_Y = 0.505
const FONT_SIZE = 17
const LINE_H = 23
const TRACK_FROM = 0
const TRACK_TO = 1.9
const DEFAULT_SAD_BG = path.join(LIRIK_MEDIA_DIR, 'liriksad-default-bg.jpg')
const TEMP_DIR = path.join(os.tmpdir(), 'zireku_liriksad')
const INSTRUMENTAL_TITLE_RE = /\b(instrumental|karaoke|off[\s-]*vocal|minus[\s-]*one|no[\s-]*vocal|backing\s*track|type\s*beat|piano\s*(?:cover|version|ver)|music\s*box|bgm)\b/i

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
const toSec = (s) => String(s).split(':').reduce((a, v) => a * 60 + Number(v), 0)

function registerSadFont() {
  const candidates = [
    path.join(LIRIK_FONTS_DIR, 'liriksad-bolditalic.otf'),
    path.join(PKG_FONT_DIR, 'liriksad-bolditalic.otf'),
    path.resolve(process.cwd(), 'media/font/liriksad-bolditalic.otf')
  ]
  for (const fp of candidates) {
    if (fs.existsSync(fp)) {
      try { GlobalFonts.registerFromPath(fp, 'LirikSad') } catch {}
      break
    }
  }
}

async function gradeBackground(photoBuf) {
  const base = await sharp(photoBuf).rotate()
    .resize(W, H, { fit: 'cover', position: 'attention' })
    .removeAlpha().toColourspace('srgb').raw().toBuffer()
  const warm = Buffer.alloc(W * H * 4)
  const cold = Buffer.alloc(W * H * 4)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3
      const o = (y * W + x) * 4
      const r = base[i], g = base[i + 1], b = base[i + 2]
      const l = 0.299 * r + 0.587 * g + 0.114 * b
      const n = l / 255
      const d = Math.hypot((x / W - 0.45) / 0.68, (y / H - 0.36) / 0.66)
      const vig = 1 - clamp((d - 0.2) * 1.0, 0, 0.82)
      const curve = Math.pow(n, 1.45) * 0.56 * vig
      const shadow = 1 - clamp(n * 1.5)
      const chroma = [r - l, g - l, b - l]
      const warmth = [0.96, 0.93, 1.06]
      const lift = [11, 14, 27]
      for (let c = 0; c < 3; c++) {
        const col = curve * 255 * warmth[c] + chroma[c] * 0.34 * vig
        warm[o + c] = clamp(col + lift[c] * (0.35 + 0.65 * shadow), 0, 255)
        cold[o + c] = clamp(l * [0.42, 0.47, 0.62][c] * (0.4 + 0.6 * vig) + [9, 12, 24][c], 0, 255)
      }
      warm[o + 3] = cold[o + 3] = 255
    }
  }
  const finish = async (raw) => {
    const img = sharp(raw, { raw: { width: W, height: H, channels: 4 } })
    const bloom = await img.clone().linear([0.9, 0.95, 1.15, 1], [-55, -58, -55, 0]).blur(12).png().toBuffer()
    return img.composite([{ input: bloom, blend: 'screen' }]).blur(0.6).png().toBuffer()
  }
  return Promise.all([finish(warm), finish(cold)].map(async (p) => loadImage(await p)))
}

export function parseLrc(lrc) {
  const out = []
  for (const row of String(lrc || '').split('\n')) {
    const tags = [...row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)]
    const text = sanitizeLyricText(row.replace(/\[[^\]]*\]/g, ''))
    for (const tag of tags) out.push({ time: Number(tag[1]) * 60 + Number(tag[2]), text })
  }
  return out.sort((a, b) => a.time - b.time)
}

export function buildPhrases(lines, total) {
  const out = []
  lines.forEach((line, i) => {
    if (!line.text) return
    const next = lines[i + 1]?.time ?? Math.min(total, line.time + 5)
    const span = Math.min(next - line.time, 7)
    const cleanText = sanitizeLyricText(line.text)
    const rawWords = cleanText.toLowerCase().split(/\s+/).filter(Boolean)
    const hasCjk = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(cleanText)
    let words = rawWords
    if (hasCjk && rawWords.length === 1) {
      const g = splitGraphemes(rawWords[0])
      if (g.length > 8) {
        const chunks = []
        for (let ci = 0; ci < g.length; ci += 4) chunks.push(g.slice(ci, ci + 4).join(''))
        words = chunks
      }
    }
    const count = Math.ceil(words.length / 6)
    const size = Math.ceil(words.length / count)
    for (let k = 0; k < count; k++) {
      const part = words.slice(k * size, (k + 1) * size)
      if (!part.length) continue
      const cut = part.length > 3 ? Math.ceil(part.length / 2) : part.length
      out.push({
        start: line.time + span * (k / count),
        end: line.time + span * ((k + 1) / count),
        rows: [part.slice(0, cut).join(' '), part.slice(cut).join(' ')].filter(Boolean)
      })
    }
  })
  return out
}

export async function resolveSadAudioAndLyrics(query) {
  const play = require('./engine.cjs')._play
  const { found, result, selectedLyrics, isUrl } = await play.resolveSource(query)
  let usedFound = found
  let usedResult = result
  let usedSelected = selectedLyrics
  let buf
  try {
    buf = await play.downloadBuffer(usedResult.downloadUrl)
  } catch (e) {
    if (isUrl) throw e
    const fb = await play.buildTextFallbacks(query)()
    usedFound = found || fb.fallbackFound
    usedResult = fb.result
    usedSelected = null
    buf = await play.downloadBuffer(usedResult.downloadUrl)
  }

  const info = play.describeTrack(usedFound, usedResult)
  const userWantsInst = INSTRUMENTAL_TITLE_RE.test(String(query || ''))
  if (!userWantsInst && INSTRUMENTAL_TITLE_RE.test(`${info.title || ''} ${info.channel || ''}`)) {
    throw new Error(`Audio yang ditemukan ("${info.title}") adalah versi instrumental/karaoke tanpa vokal. Coba tambahkan nama penyanyi/versi vokalnya.`)
  }

  const { lyrics: resolved, audioSec } = await play.resolveLyrics({
    found: usedFound,
    result: usedResult,
    useFound: info.useFound,
    audioBuffer: buf,
    selectedLyrics: usedSelected
  })

  if (!resolved?.synced) {
    throw new Error(
      `Lagu "${info.title}" (${info.channel || 'Unknown'}) tidak memiliki lirik sinkron yang cocok dengan audionya (kemungkinan musik instrumental / tidak ada vokal / durasi berbeda). Coba sertakan nama penyanyi atau judul versi vokalnya.`
    )
  }

  const parsed = parseLrc(resolved.synced).filter((l) => l.text)
  if (parsed.length < 2) {
    throw new Error(`Lirik sinkron untuk "${info.title}" terlalu sedikit / tidak valid.`)
  }

  const title = info.title || query
  const artist = (info.channel && info.channel !== '-') ? info.channel : (usedFound?.artist || '-')
  return { buf, info, audioSec: audioSec || info.officialSec || null, lines: parsed, title, artist, source: resolved.source || 'synced' }
}

function drawWord(ctx, word, x, y, track) {
  if (/[\u0590-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(word)) {
    ctx.fillText(word, x, y)
    return x + ctx.measureText(word).width + track
  }
  for (const ch of splitGraphemes(word)) {
    ctx.fillText(ch, x, y)
    x += ctx.measureText(ch).width + track
  }
  return x
}

function drawPhrase(ctx, phrase, t) {
  const age = t - phrase.start
  const out = clamp((phrase.end - t) / 0.45)
  if (out <= 0 || age < 0) return
  const grow = 1 - Math.pow(1 - clamp(age / 3.5), 2)
  const track = TRACK_FROM + (TRACK_TO - TRACK_FROM) * grow
  const rows = phrase.rows.map((r) => r.split(' '))
  const count = rows.flat().length
  const step = Math.min(0.42, ((phrase.end - phrase.start) * 0.55) / count)
  const x0 = W * TEXT_X
  const top = H * TEXT_Y - ((rows.length - 1) * LINE_H) / 2
  ctx.save()
  ctx.font = `italic bold ${FONT_SIZE}px ${LIRIKSAD_FONT_STACK}`
  const widest = Math.max(1, ...phrase.rows.map((r) => ctx.measureText(r).width + splitGraphemes(r).length * TRACK_TO))
  const fit = Math.min(1, (W - x0 - 18) / widest)
  ctx.translate(x0, top - (1 - out) * 4)
  ctx.scale(fit, fit)
  let n = 0
  rows.forEach((words, row) => {
    let x = 0
    for (const word of words) {
      const p = clamp((age - n++ * step) / 0.38)
      const ease = 1 - Math.pow(1 - p, 3)
      const y = row * LINE_H + (1 - ease) * 7
      let end = x
      ctx.globalAlpha = ease * out
      ctx.fillStyle = '#e9ebfa'
      for (const [blur, color] of [[18 + (1 - ease) * 10, 'rgba(120,140,255,0.85)'], [6, 'rgba(205,212,255,0.75)']]) {
        ctx.shadowBlur = blur
        ctx.shadowColor = color
        end = drawWord(ctx, word, x, y, track)
      }
      x = end + ctx.measureText(' ').width + track
    }
  })
  ctx.restore()
}

export async function renderLirikSad({ photoBuf, audioPath, phrases, startSec, durationSec, credit = '', outPath }) {
  registerSadFont()
  const resolvedPhotoBuf = photoBuf || fs.readFileSync(DEFAULT_SAD_BG)
  const [warm, cold] = await gradeBackground(resolvedPhotoBuf)
  const ff = spawn('ffmpeg', [
    '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', 'pipe:0',
    '-ss', startSec.toFixed(2), '-t', durationSec.toFixed(2), '-i', audioPath,
    '-map', '0:v', '-map', '1:a',
    '-af', `afade=t=in:d=0.5,afade=t=out:st=${Math.max(0, durationSec - 1).toFixed(2)}:d=1`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-shortest', outPath
  ], { stdio: ['pipe', 'ignore', 'pipe'] })
  let err = ''
  ff.stderr.on('data', (d) => { err = (err + d).slice(-1000) })
  ff.stdin.on('error', () => {})
  const done = new Promise((resolve, reject) => {
    ff.on('error', reject)
    ff.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`ffmpeg ${c}: ${err.slice(-300)}`))))
  })

  const grains = [0, 1, 2, 3].map(() => {
    const g = createCanvas(W, H)
    const img = g.getContext('2d').createImageData(W, H)
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.random() < 0.5 ? 0 : 255
      img.data[i + 3] = Math.random() * 14
    }
    g.getContext('2d').putImageData(img, 0, 0)
    return g
  })
  const canvas = createCanvas(W, H)
  const ctx = canvas.getContext('2d')
  for (let f = 0; f < Math.round(durationSec * FPS) && ff.stdin.writable; f++) {
    const t = f / FPS
    const zoom = 1.01 + 0.045 * (t / durationSec)
    const dw = W * zoom
    const dh = H * zoom
    const dx = (W - dw) / 2 + Math.sin(t * 0.5) * 2
    const dy = (H - dh) / 2 + Math.cos(t * 0.4) * 1.5
    ctx.drawImage(warm, dx, dy, dw, dh)
    const intro = 1 - clamp((t - 0.35) / 0.9)
    if (intro > 0) {
      ctx.globalAlpha = intro
      ctx.drawImage(cold, dx, dy, dw, dh)
      ctx.globalAlpha = 1
    }
    ctx.drawImage(grains[(f >> 1) % 4], 0, 0)
    const now = startSec + t
    const phrase = phrases.findLast((p) => now >= p.start && now < p.end)
    if (phrase) drawPhrase(ctx, phrase, now)
    if (credit) {
      ctx.font = `italic 11px ${LIRIKSAD_FONT_STACK}`
      ctx.fillStyle = 'rgba(255,255,255,0.45)'
      ctx.fillText(credit, W - ctx.measureText(credit).width - 14, H - 14)
    }
    if (!ff.stdin.write(Buffer.from(canvas.data()))) {
      await Promise.race([new Promise((r) => ff.stdin.once('drain', r)), done])
    }
  }
  ff.stdin.end()
  await done
}

export async function renderLirikSadVideo({
  query = '',
  input = '',
  startSec = null,
  durationSec = null,
  credit = '',
  photoBuf = null,
  photoPath = '',
  outPath = '',
  returnBuffer = false
} = {}) {
  let raw = String(query || input || '').trim()
  let parsedCredit = String(credit || '').trim()
  if (!parsedCredit && raw.includes('|')) {
    const idx = raw.lastIndexOf('|')
    parsedCredit = raw.slice(idx + 1).trim()
    raw = raw.slice(0, idx).trim()
  }
  let from = Number.isFinite(Number(startSec)) && startSec !== null ? Number(startSec) : null
  let length = Number.isFinite(Number(durationSec)) && durationSec !== null ? Number(durationSec) : null

  const range = raw.match(/\s+(\d+(?::\d{2})?)\s*-\s*(\d+(?::\d{2})?)$/)
  if (range) {
    raw = raw.slice(0, range.index).trim()
    if (from === null) from = toSec(range[1])
    if (length === null) length = toSec(range[2]) - from
  }
  if (!raw) throw new Error('Masukkan judul lagu atau link YouTube.')
  if (length === null) length = 30
  if (length < 5 || length > 60) throw new Error('Durasi klip harus 5–60 detik.')

  const id = randomUUID().slice(0, 8)
  fs.mkdirSync(TEMP_DIR, { recursive: true })
  const audioPath = path.join(TEMP_DIR, `a_${id}.mp3`)
  const finalOutPath = outPath ? path.resolve(outPath) : path.join(TEMP_DIR, `v_${id}.mp4`)

  try {
    let resolvedPhoto = photoBuf
    if (!resolvedPhoto && photoPath && fs.existsSync(photoPath)) {
      resolvedPhoto = fs.readFileSync(photoPath)
    }
    if (!resolvedPhoto) {
      resolvedPhoto = fs.readFileSync(DEFAULT_SAD_BG)
    }

    const { buf, info, audioSec, lines, title, artist, source } = await resolveSadAudioAndLyrics(raw)
    fs.writeFileSync(audioPath, buf)

    const anchor = lines[2]?.time ?? lines[0]?.time ?? 0
    const totalDur = audioSec || info.officialSec
    const maxStart = totalDur ? Math.max(0, totalDur - length) : Number.POSITIVE_INFINITY
    const resolvedStart = from ?? Math.min(maxStart, Math.max(0, anchor - 1.5))
    const phrases = buildPhrases(lines, resolvedStart + length)

    await renderLirikSad({
      photoBuf: resolvedPhoto,
      audioPath,
      phrases,
      startSec: resolvedStart,
      durationSec: length,
      credit: parsedCredit,
      outPath: finalOutPath
    })

    const stat = fs.statSync(finalOutPath)
    const result = {
      ok: true,
      outPath: finalOutPath,
      title,
      artist,
      style: 'sad',
      startSec: resolvedStart,
      durationSec: length,
      lyricsSource: source,
      sizeBytes: stat.size
    }
    if (returnBuffer) {
      result.buffer = fs.readFileSync(finalOutPath)
      if (!outPath) fs.rmSync(finalOutPath, { force: true })
    }
    return result
  } catch (err) {
    if (!outPath) fs.rmSync(finalOutPath, { force: true })
    throw err
  } finally {
    fs.rmSync(audioPath, { force: true })
  }
}

export { DEFAULT_SAD_BG }
export default {
  parseLrc,
  buildPhrases,
  resolveSadAudioAndLyrics,
  renderLirikSad,
  renderLirikSadVideo,
  DEFAULT_SAD_BG
}
