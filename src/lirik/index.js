import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import {
  parseLrc,
  buildPhrases,
  resolveSadAudioAndLyrics,
  renderLirikSad,
  renderLirikSadVideo,
  DEFAULT_SAD_BG
} from './sad.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const require = createRequire(import.meta.url)
const execFileAsync = promisify(execFile)

export const LIRIK_ENGINE_PATH = path.resolve(__dirname, 'engine.cjs')
export const LIRIK_THEMES_PATH = path.resolve(__dirname, 'themes.cjs')
export const LIRIK_UNIVERSAL_FONTS_PATH = path.resolve(__dirname, 'universal-fonts.cjs')
export const LIRIK_MEDIA_DIR = process.env.ZIREKU_LIRIK_MEDIA_DIR
  ? path.resolve(process.env.ZIREKU_LIRIK_MEDIA_DIR)
  : path.resolve(__dirname, '../../media/lirik')
export const LIRIK_FONTS_DIR = path.join(LIRIK_MEDIA_DIR, 'fonts')

export const universalFonts = require('./universal-fonts.cjs')
export const lirikEngine = require('./engine.cjs')

export const LIRIK_STYLES = [
  {
    id: 'code',
    command: 'lirikmotion',
    name: 'Code / IDE Motion',
    resolution: '720x1280',
    fps: 30,
    customBg: false,
    watermark: false,
    blurFlag: true,
    defaultBg: null,
    description: 'Video lirik bergaya editor kode dengan syntax highlight, kursor aktif, dan animasi ketikan halus.'
  },
  {
    id: 'spotify',
    command: 'lirikspotify',
    name: 'Spotify Glass',
    resolution: '720x1280',
    fps: 30,
    customBg: false,
    watermark: false,
    blurFlag: false,
    defaultBg: null,
    description: 'Video lirik aesthetic bergaya Spotify Glass Now-Playing lengkap dengan cover album.'
  },
  {
    id: 'focus',
    command: 'lirikfocus',
    name: 'Focus Dark Search',
    resolution: '720x1280',
    fps: 30,
    customBg: false,
    watermark: false,
    blurFlag: false,
    defaultBg: null,
    description: 'Video lirik gaya pencarian dark mode dengan efek blur halus dan garis cahaya berputar di kartu lagu.'
  },
  {
    id: 'anime',
    command: 'lirikanime',
    name: 'Anime AMV Edit',
    resolution: '720x1280',
    fps: 30,
    customBg: false,
    watermark: false,
    blurFlag: false,
    defaultBg: null,
    description: 'Video lirik AMV anime dengan kartu musik melayang, latar blur halus, dan efek rintik hujan.'
  },
  {
    id: 'gfxanime',
    command: 'lirikgfxanime',
    name: 'GFX Anime 1 (Hiroi)',
    resolution: '960x720',
    fps: 60,
    customBg: true,
    watermark: true,
    blurFlag: false,
    defaultBg: 'gfxanime-default-bg.jpg',
    description: 'Video lirik 60FPS anime dengan latar pilihan/default, karakter bergerak, dan watermark opsional.'
  },
  {
    id: 'gfxanime2',
    command: 'lirikgfxanime2',
    name: 'GFX Anime 2 (Cinematic)',
    resolution: '960x720',
    fps: 60,
    customBg: true,
    watermark: true,
    blurFlag: false,
    defaultBg: 'gfxanime-default-bg.jpg',
    description: 'Video lirik 60FPS anime sinematik dengan animasi karakter dan dukungan background kustom.'
  },
  {
    id: 'gfxanime3',
    command: 'lirikgfxanime3',
    name: 'GFX Anime 3 (Cafe Table)',
    resolution: '960x720',
    fps: 60,
    customBg: true,
    watermark: true,
    blurFlag: false,
    defaultBg: 'gfx3-cafe-bg.jpg',
    description: 'Video lirik 60FPS bertema kafe anime dengan foreground meja, karakter, dan lirik sinkron.'
  },
  {
    id: 'gfxanime4',
    command: 'lirikgfxanime4',
    name: 'GFX Anime 4 (Character Loop)',
    resolution: '960x720',
    fps: 60,
    customBg: false,
    watermark: true,
    blurFlag: false,
    defaultBg: null,
    description: 'Video lirik 60FPS dengan loop karakter anime dan efek gerak halus.'
  },
  {
    id: 'gfxanime5',
    command: 'lirikgfxanime5',
    name: 'GFX Anime 5 (Sunset)',
    resolution: '960x720',
    fps: 60,
    customBg: true,
    watermark: true,
    blurFlag: false,
    defaultBg: 'gfxanime5-default-bg.jpg',
    description: 'Video lirik 60FPS bernuansa senja anime dengan latar default atau foto kustom.'
  },
  {
    id: 'gfxanime6',
    command: 'lirikgfxanime6',
    name: 'GFX Anime 6 (City Night Live2D)',
    resolution: '960x720',
    fps: 60,
    customBg: true,
    watermark: true,
    blurFlag: false,
    defaultBg: 'gfxanime6-bg.jpg',
    description: 'Video lirik 60FPS malam kota dengan paralaks Live2D dan sapuan cahaya ungu sinkron irama.'
  },
  {
    id: 'gfxanime7',
    command: 'lirikgfxanime7',
    name: 'GFX Anime 7 (Crush On You)',
    resolution: '960x720',
    fps: 60,
    customBg: false,
    watermark: true,
    blurFlag: false,
    defaultBg: null,
    description: 'Video lirik 60FPS dua adegan: telepon malam lalu berubah merah muda penuh hati saat reff, lirik miring muncul per kata.'
  },
  {
    id: 'gfxanime8',
    command: 'lirikgfxanime8',
    name: 'GFX Anime 8 (Moonlight Call)',
    resolution: '960x720',
    fps: 60,
    customBg: false,
    watermark: true,
    blurFlag: false,
    defaultBg: null,
    description: 'Video lirik 60FPS dua adegan: telepon malam berbulan lalu merah muda saat reff, karakter dan lirik bertukar sisi.'
  },
  {
    id: 'gfxanime9',
    command: 'lirikgfxanime9',
    name: 'GFX Anime 9 (Purple City)',
    resolution: '960x720',
    fps: 60,
    customBg: false,
    watermark: true,
    blurFlag: false,
    defaultBg: null,
    description: 'Video lirik 60FPS kota ungu dengan kunang-kunang, lirik tulisan tangan huruf kecil muncul per kata.'
  },
  {
    id: 'neon',
    command: 'lirikneon',
    name: 'Neon Glow',
    resolution: '720x1280',
    fps: 30,
    customBg: false,
    watermark: false,
    blurFlag: false,
    defaultBg: null,
    description: 'Video lirik neon bercahaya kontras tinggi di latar gelap modern.'
  },
  {
    id: 'polaroid',
    command: 'lirikpolaroid',
    name: 'Polaroid Aesthetic',
    resolution: '720x1280',
    fps: 30,
    customBg: false,
    watermark: false,
    blurFlag: false,
    defaultBg: null,
    description: 'Video lirik bergaya bingkai foto Polaroid aesthetic lengkap dengan cover lagu.'
  },
  {
    id: 'foto',
    command: 'lirikfoto',
    name: 'Night Selfie iPhone Camera',
    resolution: '720x1280',
    fps: 60,
    customBg: true,
    watermark: true,
    blurFlag: false,
    defaultBg: 'lirikfoto-default-bg.jpg',
    description: 'Video lirik portrait 60FPS bergaya kamera malam iPhone (grid 3x3, indikator 0.5x) dengan lirik ALL-CAPS dinamis.'
  },
  {
    id: 'foto2',
    command: 'lirikfoto2',
    name: 'Editorial Italic Photo',
    resolution: '720x1280',
    fps: 60,
    customBg: true,
    watermark: true,
    blurFlag: false,
    defaultBg: 'lirikfoto-default-bg.jpg',
    description: 'Video lirik portrait 60FPS bergaya editorial romantis serif italic dengan foto latar kustom/default.'
  },
  {
    id: 'sad',
    command: 'liriksad',
    name: 'Sad / Calm Spoken 4:3',
    resolution: '768x576',
    fps: 30,
    customBg: true,
    watermark: true,
    blurFlag: false,
    defaultBg: 'liriksad-default-bg.jpg',
    description: 'Video lirik 4:3 bernuansa gelap tenang dengan efek film grain, transisi warna dingin-ke-hangat, dan teks italic glow.'
  }
]

export function getLirikBgPath(styleOrFile = 'gfxanime') {
  const key = String(styleOrFile || '').trim()
  if (!key) return path.join(LIRIK_MEDIA_DIR, 'gfxanime-default-bg.jpg')
  const direct = path.join(LIRIK_MEDIA_DIR, key)
  if (fs.existsSync(direct)) return direct
  const meta = LIRIK_STYLES.find((s) => s.id === key.toLowerCase())
  if (meta?.defaultBg) {
    const p = path.join(LIRIK_MEDIA_DIR, meta.defaultBg)
    if (fs.existsSync(p)) return p
  }
  return path.join(LIRIK_MEDIA_DIR, 'gfxanime-default-bg.jpg')
}

export async function renderLyricsVideo({
  input,
  style = 'code',
  blur = true,
  bgPath = '',
  bgBuffer = null,
  watermark = '',
  outputPath = '',
  returnBuffer = false,
  worker = true,
  timeoutMs = 210_000,
  env = {}
} = {}) {
  const cleanInput = String(input || '').trim()
  if (!cleanInput) {
    const err = new Error('Masukkan judul lagu atau link YouTube.')
    err.isUserError = true
    throw err
  }

  let tempBgPath = ''
  let resolvedBgPath = bgPath ? path.resolve(bgPath) : ''
  if (!resolvedBgPath && bgBuffer && Buffer.isBuffer(bgBuffer)) {
    tempBgPath = path.join(
      os.tmpdir(),
      `zireku-lirik-bg-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`
    )
    await fs.promises.writeFile(tempBgPath, bgBuffer)
    resolvedBgPath = tempBgPath
  }

  const shouldAutoCleanOut = !outputPath && returnBuffer
  const outPath = outputPath
    ? path.resolve(outputPath)
    : path.join(
      os.tmpdir(),
      `lirik-${style}-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.mp4`
    )

  try {
    let info
    if (!worker) {
      info = await lirikEngine.generateLyricsMotionVideo({
        input: cleanInput,
        outputPath: outPath,
        blur,
        style,
        bgPath: resolvedBgPath,
        watermark
      })
    } else {
      const args = [LIRIK_ENGINE_PATH, '--json', '--style', style]
      if (!blur) args.push('--no-blur')
      if (resolvedBgPath) args.push('--bg', resolvedBgPath)
      if (watermark) args.push('--watermark', watermark)
      args.push('-o', outPath, cleanInput)

      let stdout = ''
      try {
        const execRes = await execFileAsync(process.execPath, args, {
          cwd: process.cwd(),
          timeout: timeoutMs,
          maxBuffer: 2 * 1024 * 1024,
          env: {
            ...process.env,
            ZIREKU_LIRIK_MEDIA_DIR: LIRIK_MEDIA_DIR,
            ...env
          }
        })
        stdout = String(execRes.stdout || '').trim()
      } catch (execErr) {
        stdout = String(execErr?.stdout || '').trim()
        const lastJsonLine = stdout.split(/\r?\n/).reverse().find((l) => l.trim().startsWith('{'))
        if (lastJsonLine) {
          try {
            const parsedErr = JSON.parse(lastJsonLine)
            if (parsedErr?.error) {
              const e = new Error(parsedErr.error)
              e.isUserError = Boolean(parsedErr.userError)
              throw e
            }
          } catch (rethrow) {
            if (rethrow?.message && rethrow.isUserError !== undefined) throw rethrow
          }
        }
        if (execErr?.killed) {
          throw new Error('Waktu render melebihi batas. Coba kurangi durasi klip.')
        }
        throw execErr
      }

      const jsonLine = stdout.split(/\r?\n/).reverse().find((l) => l.trim().startsWith('{'))
      if (!jsonLine) throw new Error('Output render tidak valid.')
      info = JSON.parse(jsonLine)
      if (!info?.ok || !info?.outPath || !fs.existsSync(info.outPath)) {
        throw new Error(info?.error || 'Gagal membuat file video.')
      }
    }

    if (returnBuffer) {
      info.buffer = await fs.promises.readFile(info.outPath)
      if (shouldAutoCleanOut) {
        try { fs.unlinkSync(info.outPath) } catch {}
      }
    }
    return info
  } finally {
    if (tempBgPath) {
      try { fs.unlinkSync(tempBgPath) } catch {}
    }
  }
}

export {
  parseLrc,
  buildPhrases,
  resolveSadAudioAndLyrics,
  renderLirikSad,
  renderLirikSadVideo,
  DEFAULT_SAD_BG
}

export default {
  LIRIK_ENGINE_PATH,
  LIRIK_THEMES_PATH,
  LIRIK_UNIVERSAL_FONTS_PATH,
  LIRIK_MEDIA_DIR,
  LIRIK_FONTS_DIR,
  LIRIK_STYLES,
  DEFAULT_SAD_BG,
  getLirikBgPath,
  renderLyricsVideo,
  renderLirikSad,
  renderLirikSadVideo,
  parseLrc,
  buildPhrases,
  resolveSadAudioAndLyrics,
  universalFonts,
  lirikEngine
}
