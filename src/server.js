import http from 'node:http'
import sharp from 'sharp'
import zirekuCanvas from './index.js'

const PORT = process.env.PORT || 3000

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', chunk => {
      body += chunk
      if (body.length > 20 * 1024 * 1024) {
        reject(new Error('Payload terlalu besar (maksimal 20MB)'))
      }
    })
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {})
      } catch (err) {
        reject(new Error('Format JSON tidak valid'))
      }
    })
    req.on('error', reject)
  })
}

async function resolveOptionalImageBuffer(base64Str, imageUrl) {
  let raw = null
  if (base64Str && typeof base64Str === 'string') {
    const cleaned = base64Str.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim()
    if (cleaned) raw = Buffer.from(cleaned, 'base64')
  } else if (imageUrl && typeof imageUrl === 'string' && /^https?:\/\//i.test(imageUrl.trim())) {
    const r = await fetch(imageUrl.trim(), { signal: AbortSignal.timeout(15000) })
    if (!r.ok) throw new Error(`Gagal mengunduh gambar latar (HTTP ${r.status})`)
    raw = Buffer.from(await r.arrayBuffer())
  }
  if (!raw || raw.length < 10) return null
  return sharp(raw).rotate().png().toBuffer()
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    return res.end()
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)

  if (url.pathname === '/' || url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify({
      status: 'ok',
      engine: 'zireku-canvas',
      version: '1.6.0',
      uptime: process.uptime()
    }))
  }

  if (req.method === 'GET' && url.pathname === '/api/lirik/styles') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify({
      status: 'ok',
      total: zirekuCanvas.LIRIK_STYLES.length,
      styles: zirekuCanvas.LIRIK_STYLES
    }))
  }

  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify({ error: 'Gunakan HTTP POST untuk memanggil endpoint render canvas.' }))
  }

  try {
    const body = await parseJsonBody(req)

    if (url.pathname === '/api/iqc') {
      const buffer = await zirekuCanvas.renderIQC(body)
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/iqs') {
      const buffer = await zirekuCanvas.renderIQS(body)
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/iqontact') {
      const buffer = await zirekuCanvas.renderIQontact(body)
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/clubquotes') {
      const buffer = await zirekuCanvas.renderClubQuotes(body)
      res.writeHead(200, { 'Content-Type': 'image/jpeg' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/fakech') {
      const buffer = await zirekuCanvas.renderFakeCH(body)
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/fakegc') {
      const buffer = await zirekuCanvas.renderFakeGC(body)
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/bikinqris') {
      const buffer = await zirekuCanvas.renderBikinQRIS(body)
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/bikinstokakun') {
      const buffer = await zirekuCanvas.renderBikinStokAkun(body)
      res.writeHead(200, { 'Content-Type': 'image/jpeg' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/bikintesti') {
      const buffer = await zirekuCanvas.renderBikinTesti(body)
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/setupgaming') {
      const buffer = await zirekuCanvas.renderSetupGaming(body)
      res.writeHead(200, { 'Content-Type': 'image/jpeg' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/fakettvt') {
      const buffer = await zirekuCanvas.renderFakeTTVT(body)
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/fakemlcouple') {
      const buffer = await zirekuCanvas.renderFakeMlCoupleApi(body)
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/fakemlcouple/preview') {
      const buffer = await zirekuCanvas.buildFakeMlCouplePreviewBuffer()
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/mlbbss') {
      const { buffer } = await zirekuCanvas.renderMlbbSsApi(body)
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/mlbbss/preview') {
      const buffer = await zirekuCanvas.buildMlbbSsPreviewBuffer()
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/mlbbss/board2' || url.pathname === '/api/mlbbss/preview/2') {
      const buffer = await zirekuCanvas.buildMlbbSsBoard2PreviewBuffer()
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/mlbbss/board3' || url.pathname === '/api/mlbbss/solo/preview' || url.pathname === '/api/mlbbss/preview/3') {
      const buffer = await zirekuCanvas.buildMlbbSsBoard3PreviewBuffer()
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/mlbbcouple') {
      const { buffer } = await zirekuCanvas.renderMlbbCoupleApi(body)
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/mlbbcouple/preview') {
      const buffer = await zirekuCanvas.buildMlbbCouplePreviewBuffer()
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(buffer)
    }

    if (url.pathname === '/api/lirik/render') {
      const style = String(body.style || 'code').trim().toLowerCase()
      const input = String(body.input || body.query || '').trim()
      if (!input) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ error: 'Parameter "input" (judul lagu / link YT) wajib diisi.' }))
      }
      const bgBuffer = await resolveOptionalImageBuffer(body.bgBase64, body.bgUrl)
      const styleMeta = zirekuCanvas.LIRIK_STYLES.find((s) => s.id === style)
      const defaultBgPath = !bgBuffer && styleMeta?.defaultBg ? zirekuCanvas.getLirikBgPath(style) : ''
      const result = await zirekuCanvas.renderLyricsVideo({
        input,
        style,
        blur: body.blur !== false,
        bgBuffer,
        bgPath: defaultBgPath,
        watermark: String(body.watermark || '').trim(),
        returnBuffer: true,
        worker: true
      })
      res.writeHead(200, {
        'Content-Type': 'video/mp4',
        'X-Lirik-Title': encodeURIComponent(result.title || ''),
        'X-Lirik-Artist': encodeURIComponent(result.artist || ''),
        'X-Lirik-Style': result.style || style,
        'X-Lirik-Duration': String(result.durationSec || ''),
        'X-Lirik-Range': `${result.startClock || ''}-${result.endClock || ''}`
      })
      return res.end(result.buffer)
    }

    if (url.pathname === '/api/lirik/sad') {
      const query = String(body.query || body.input || '').trim()
      if (!query) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ error: 'Parameter "query" (judul lagu) wajib diisi.' }))
      }
      const photoBuf = await resolveOptionalImageBuffer(body.photoBase64 || body.bgBase64, body.photoUrl || body.bgUrl)
      const result = await zirekuCanvas.renderLirikSadVideo({
        query,
        startSec: body.startSec ?? null,
        durationSec: body.durationSec ?? null,
        credit: String(body.credit || body.watermark || '').trim(),
        photoBuf,
        returnBuffer: true
      })
      res.writeHead(200, {
        'Content-Type': 'video/mp4',
        'X-Lirik-Title': encodeURIComponent(result.title || ''),
        'X-Lirik-Artist': encodeURIComponent(result.artist || ''),
        'X-Lirik-Style': 'sad',
        'X-Lirik-Duration': String(result.durationSec || '')
      })
      return res.end(result.buffer)
    }

    res.writeHead(404, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify({ error: 'Endpoint tidak ditemukan.' }))

  } catch (err) {
    res.writeHead(err?.isUserError ? 400 : 500, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify({ error: err.message || 'Internal Server Error' }))
  }
})

server.listen(PORT, () => {
  console.log(`[zireku-canvas] REST API Server aktif berjalan di http://localhost:${PORT}`)
})
