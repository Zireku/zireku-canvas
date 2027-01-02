/**
 * Aesthetic theme renderers for Lirik Motion / Spotify / Neon / Polaroid.
 * Designed for 720x1280 portrait canvas with cached offscreen backdrops for fast CPU rendering.
 */

// Each lit karaoke row lives in its own isolated vertical slot so glow is never hard-clipped into horizontal bands
const __pathLirik = require("path");
const __LIRIK_PKG_ROOT = __pathLirik.resolve(__dirname, "../..");
const __LIRIK_MEDIA_DIR = process.env.ZIREKU_LIRIK_MEDIA_DIR ? __pathLirik.resolve(process.env.ZIREKU_LIRIK_MEDIA_DIR) : __pathLirik.join(__LIRIK_PKG_ROOT, "media/lirik");
const __LIRIK_FONTS_DIR = __pathLirik.join(__LIRIK_MEDIA_DIR, "fonts");
const __PKG_SHARED_FONT_DIR = __pathLirik.join(__LIRIK_PKG_ROOT, "media/font");
const { ensureUniversalFonts, withUniversalFallback, splitGraphemes } = require("./universal-fonts.cjs");
ensureUniversalFonts();
const KARAOKE_SLOT_PAD = 26;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

function computeLineRevealPx(activeLyric, t, totalRowWidth) {
  if (!activeLyric || !totalRowWidth) return 0;
  // Prefer exact TTML word timings; fall back to tempo-adaptive syllable + onset-snapped autoWords!
  const words = (activeLyric.hasWordTiming && Array.isArray(activeLyric.words) && activeLyric.words.length > 0)
    ? activeLyric.words
    : (Array.isArray(activeLyric.autoWords) && activeLyric.autoWords.length > 0 ? activeLyric.autoWords : null);
  if (words) {
    const totalChars = words.reduce((acc, w) => acc + Math.max(1, String(w.text || "").length), 0) || 1;
    let charsDone = 0;
    for (let i = 0; i < words.length; i += 1) {
      const w = words[i];
      const wLen = Math.max(1, String(w.text || "").length);
      if (t < w.start) break;
      if (t >= w.end) {
        charsDone += wLen;
      } else {
        const wDur = Math.max(0.055, w.end - w.start);
        charsDone += wLen * clamp((t - w.start) / wDur, 0, 1);
        break;
      }
    }
    return clamp(charsDone / totalChars, 0, 1) * totalRowWidth;
  }
  const age = Math.max(0, t - activeLyric.start);
  const singEnd = Number.isFinite(activeLyric.sungEnd) ? activeLyric.sungEnd : activeLyric.end;
  const span = Math.max(0.26, singEnd - activeLyric.start);
  const singDur = Math.max(0.22, span);
  return clamp(age / singDur, 0, 1) * totalRowWidth;
}

function formatClock(sec) {
  const total = Math.max(0, Math.round(sec));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function roundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCoverImage(ctx, img, x, y, w, h) {
  const iw = img.width || img.naturalWidth || w;
  const ih = img.height || img.naturalHeight || h;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawFallbackArt(ctx, x, y, w, h, accent = "#1db954") {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, "#1e293b");
  g.addColorStop(1, "#0f172a");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(2, w * 0.025);
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, w * 0.28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, w * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

function wrapTextLines(ctx, text, maxWidth) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        let part = "";
        for (const ch of splitGraphemes(word)) {
          if (ctx.measureText(part + ch).width > maxWidth && part) {
            lines.push(part);
            part = ch;
          } else {
            part += ch;
          }
        }
        current = part;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function ellipsize(ctx, text, maxWidth) {
  let str = String(text || "").trim();
  if (!str) return "";
  if (ctx.measureText(str).width <= maxWidth) return str;
  const g = splitGraphemes(str);
  while (g.length > 2 && ctx.measureText(`${g.join("")}…`).width > maxWidth) {
    g.pop();
  }
  return `${g.join("").trim()}…`;
}

function createBlurredBackdropCanvas(createCanvas, width, height, thumbImage, darkTop, darkBottom, blurPx = 28) {
  const bg = createCanvas(width, height);
  const bctx = bg.getContext("2d");
  bctx.fillStyle = "#080a0f";
  bctx.fillRect(0, 0, width, height);

  if (thumbImage) {
    bctx.save();
    bctx.filter = `blur(${blurPx}px)`;
    drawCoverImage(bctx, thumbImage, -48, -48, width + 96, height + 96);
    bctx.filter = "none";
    bctx.restore();
  }

  const grad = bctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, darkTop);
  grad.addColorStop(0.45, darkTop);
  grad.addColorStop(1, darkBottom);
  bctx.fillStyle = grad;
  bctx.fillRect(0, 0, width, height);
  return bg;
}

function findActiveLyricState(lyrics, t) {
  if (!lyrics.length) {
    return { index: 0, active: { text: "", start: 0, end: 1 }, prev: null, next: null, next2: null, age: 0, lineProgress: 0 };
  }
  let idx = 0;
  for (let i = 0; i < lyrics.length; i += 1) {
    if (t >= lyrics[i].start) idx = i;
    else break;
  }
  const active = lyrics[idx];
  const prev = idx > 0 ? lyrics[idx - 1] : null;
  const next = idx + 1 < lyrics.length ? lyrics[idx + 1] : null;
  const next2 = idx + 2 < lyrics.length ? lyrics[idx + 2] : null;
  const span = Math.max(0.35, active.end - active.start);
  const age = Math.max(0, t - active.start);
  const lineProgress = clamp(age / span, 0, 1);
  return { index: idx, active, prev, next, next2, age, lineProgress };
}

function drawFadeOverlay(ctx, width, height, t, durationSec, fill = "#050608") {
  if (t < 0.35) {
    ctx.globalAlpha = 1 - t / 0.35;
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  } else if (t > durationSec - 0.55) {
    ctx.globalAlpha = clamp((t - (durationSec - 0.55)) / 0.55, 0, 1);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }
}

const SANS = withUniversalFallback('"DejaVu Sans", "Liberation Sans", "Nimbus Sans", sans-serif');
const SERIF = withUniversalFallback('"DejaVu Serif", "Liberation Serif", "Nimbus Roman", serif');
const MONO = withUniversalFallback('"DejaVu Sans Mono", "Liberation Mono", "Noto Sans Mono", monospace');

function createSpotifyRenderer({ createCanvas, ctx, width, height, lyrics, title, artist, durationSec, thumbImage }) {
  const backdrop = createBlurredBackdropCanvas(
    createCanvas,
    width,
    height,
    thumbImage,
    "rgba(10, 12, 18, 0.80)",
    "rgba(5, 7, 11, 0.95)",
    28,
  );

  const trackTitle = title || "Spotify Lyrics";
  const trackArtist = artist || "Unknown Artist";

  function drawFrame(t, _dt, fgUpdated = true) {
    ctx.drawImage(backdrop, 0, 0);

    // Subtle emerald glow orb top-right
    const glow = ctx.createRadialGradient(width * 0.82, height * 0.16, 10, width * 0.82, height * 0.16, 320);
    glow.addColorStop(0, `rgba(29, 185, 84, ${0.14 + 0.05 * Math.sin(t * 1.6)})`);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // Top mini status pill
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.09)";
    roundedRectPath(ctx, 48, 52, 232, 38, 19);
    ctx.fill();
    ctx.fillStyle = "#1db954";
    ctx.beginPath();
    ctx.arc(72, 71, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e2e8f0";
    ctx.font = `bold 15px ${SANS}`;
    ctx.textBaseline = "middle";
    ctx.fillText("SYNCED LYRICS", 90, 72);
    ctx.restore();

    // Glass Now-Playing Card
    const cardX = 48;
    const cardY = 114;
    const cardW = width - 96;
    const cardH = 196;
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.075)";
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, 26);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1.5;
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, 26);
    ctx.stroke();

    // Album cover inside card
    const artSize = 144;
    const artX = cardX + 26;
    const artY = cardY + 26;
    ctx.save();
    roundedRectPath(ctx, artX, artY, artSize, artSize, 18);
    ctx.clip();
    if (thumbImage) drawCoverImage(ctx, thumbImage, artX, artY, artSize, artSize);
    else drawFallbackArt(ctx, artX, artY, artSize, artSize, "#1db954");
    ctx.restore();

    // Title & Artist
    const metaX = artX + artSize + 24;
    const metaW = cardX + cardW - metaX - 24;
    ctx.textBaseline = "top";
    ctx.font = `bold 30px ${SANS}`;
    const titleLines = wrapTextLines(ctx, trackTitle, metaW).slice(0, 2);
    if (titleLines.length === 2) titleLines[1] = ellipsize(ctx, titleLines[1], metaW);
    ctx.fillStyle = "#ffffff";
    titleLines.forEach((ln, idx) => {
      ctx.fillText(ln, metaX, artY + 14 + idx * 38);
    });
    const artistY = artY + 24 + titleLines.length * 38;
    ctx.font = `22px ${SANS}`;
    ctx.fillStyle = "rgba(255, 255, 255, 0.68)";
    ctx.fillText(ellipsize(ctx, trackArtist, metaW), metaX, artistY);

    // Animated tiny green audio equalizer inside card bottom-right
    for (let b = 0; b < 4; b += 1) {
      const hFrac = 0.28 + 0.72 * Math.abs(Math.sin(t * (4.5 + b * 1.1) + b * 1.2));
      const bh = Math.round(22 * hFrac);
      ctx.fillStyle = "#1db954";
      roundedRectPath(ctx, cardX + cardW - 58 + b * 9, cardY + cardH - 28 - bh, 5, bh, 2.5);
      ctx.fill();
    }
    ctx.restore();

    // Spotify Lyrics Stage
    const state = findActiveLyricState(lyrics, t);
    const enterEase = easeOutCubic(clamp(state.age / 0.32, 0, 1));
    const slideOffset = lerp(22, 0, enterEase);
    const stageX = 56;
    const maxLyricW = width - 112;
    const activeYCenter = 670;

    ctx.save();
    ctx.textBaseline = "top";

    // Active line
    ctx.font = `bold 44px ${SANS}`;
    const activeLines = wrapTextLines(ctx, state.active.text, maxLyricW);
    const activeLH = 56;
    const activeBlockH = activeLines.length * activeLH;
    const activeTop = activeYCenter - activeBlockH / 2 + slideOffset;

    ctx.save();
    ctx.shadowColor = "rgba(255, 255, 255, 0.25)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = `rgba(255, 255, 255, ${lerp(0.84, 1, enterEase)})`;
    activeLines.forEach((ln, idx) => {
      ctx.fillText(ln, stageX, activeTop + idx * activeLH);
    });
    ctx.restore();

    // Previous line above active
    if (state.prev) {
      ctx.font = `bold 29px ${SANS}`;
      const prevLines = wrapTextLines(ctx, state.prev.text, maxLyricW).slice(-2);
      const prevLH = 38;
      let py = activeTop - 36 - prevLines.length * prevLH;
      ctx.fillStyle = `rgba(255, 255, 255, ${lerp(0.65, 0.28, enterEase)})`;
      prevLines.forEach((ln) => {
        if (py >= 340) ctx.fillText(ln, stageX, py);
        py += prevLH;
      });
    }

    // Next & Next2 below active
    let ny = activeTop + activeBlockH + 42;
    for (const [candidate, baseAlpha] of [[state.next, 0.44], [state.next2, 0.22]]) {
      if (!candidate || ny > 1030) break;
      ctx.font = `bold 29px ${SANS}`;
      const linesOut = wrapTextLines(ctx, candidate.text, maxLyricW).slice(0, 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${baseAlpha})`;
      for (const ln of linesOut) {
        if (ny + 36 <= 1045) ctx.fillText(ln, stageX, ny);
        ny += 38;
      }
      ny += 24;
    }
    ctx.restore();

    // Bottom Spotify Scrubber Bar
    const prog = clamp(t / Math.max(0.1, durationSec), 0, 1);
    const barX = 48;
    const barY = height - 118;
    const barW = width - 96;
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
    roundedRectPath(ctx, barX, barY, barW, 8, 4);
    ctx.fill();

    const fillW = Math.max(8, barW * prog);
    ctx.fillStyle = "#1db954";
    roundedRectPath(ctx, barX, barY, fillW, 8, 4);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(barX + fillW, barY + 4, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.textBaseline = "top";
    ctx.font = `bold 20px ${MONO}`;
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.fillText(formatClock(t), barX, barY + 22);
    const totalStr = formatClock(durationSec);
    ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
    ctx.fillText(totalStr, barX + barW - ctx.measureText(totalStr).width, barY + 22);
    ctx.restore();

    drawFadeOverlay(ctx, width, height, t, durationSec, "#050608");
  }

  return { drawFrame };
}

function traceRoundedRectSegment(ctx, x, y, w, h, r, startFrac, spanFrac, steps = 120) {
  const rad = Math.min(r, w / 2, h / 2);
  const straightW = Math.max(0, w - 2 * rad);
  const straightH = Math.max(0, h - 2 * rad);
  const cornerLen = (Math.PI / 2) * rad;
  const perim = 2 * straightW + 2 * straightH + 4 * cornerLen;

  const pointAt = (uRaw) => {
    const u = ((uRaw % 1) + 1) % 1;
    let d = u * perim;
    if (d <= straightW) return { x: x + rad + d, y };
    d -= straightW;
    if (d <= cornerLen) {
      const a = -Math.PI / 2 + (d / cornerLen) * (Math.PI / 2);
      return { x: x + w - rad + Math.cos(a) * rad, y: y + rad + Math.sin(a) * rad };
    }
    d -= cornerLen;
    if (d <= straightH) return { x: x + w, y: y + rad + d };
    d -= straightH;
    if (d <= cornerLen) {
      const a = (d / cornerLen) * (Math.PI / 2);
      return { x: x + w - rad + Math.cos(a) * rad, y: y + h - rad + Math.sin(a) * rad };
    }
    d -= cornerLen;
    if (d <= straightW) return { x: x + w - rad - d, y: y + h };
    d -= straightW;
    if (d <= cornerLen) {
      const a = Math.PI / 2 + (d / cornerLen) * (Math.PI / 2);
      return { x: x + rad + Math.cos(a) * rad, y: y + h - rad + Math.sin(a) * rad };
    }
    d -= cornerLen;
    if (d <= straightH) return { x, y: y + h - rad - d };
    d -= straightH;
    const a = Math.PI + (d / cornerLen) * (Math.PI / 2);
    return { x: x + rad + Math.cos(a) * rad, y: y + rad + Math.sin(a) * rad };
  };

  ctx.beginPath();
  for (let i = 0; i <= steps; i += 1) {
    const p = pointAt(startFrac + (i / steps) * spanFrac);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

function drawSmoothOrbitComets(ctx, x, y, w, h, r, orbitFrac, baseAlpha = 1) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Subtle base hairline framing the focused card so edges never look broken
  ctx.globalAlpha = baseAlpha * 0.14;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.6;
  roundedRectPath(ctx, x, y, w, h, r);
  ctx.stroke();

  // Layered continuous paths create a silky tapered glowing comet tail with zero stepped artifacts
  const layers = [
    { offset: 0.00, span: 0.32, width: 2.6, alpha: 0.22, blur: 10 },
    { offset: 0.10, span: 0.22, width: 3.0, alpha: 0.42, blur: 14 },
    { offset: 0.19, span: 0.13, width: 3.4, alpha: 0.72, blur: 16 },
    { offset: 0.26, span: 0.06, width: 3.8, alpha: 1.00, blur: 18 },
  ];

  for (const arcBase of [orbitFrac, (orbitFrac + 0.5) % 1]) {
    for (const layer of layers) {
      ctx.globalAlpha = baseAlpha * layer.alpha;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = layer.width;
      ctx.shadowColor = "rgba(255, 255, 255, 0.92)";
      ctx.shadowBlur = layer.blur;
      traceRoundedRectSegment(ctx, x, y, w, h, r, (arcBase + layer.offset) % 1, layer.span, 110);
    }
  }
  ctx.restore();
}

function createFocusRenderer({ createCanvas, ctx, width, height, lyrics, title, artist, searchQuery, durationSec, thumbImage }) {
  const trackTitle = String(title || "Featured Track").trim();
  const trackArtist = String(artist || "Unknown Artist").trim();
  const rawQuery = String(searchQuery || "").trim();
  const queryText = (rawQuery && !/^https?:\/\//i.test(rawQuery) ? rawQuery : trackTitle).toLowerCase().slice(0, 34);

  const sharpCanvas = createCanvas(width, height);
  const sctx = sharpCanvas.getContext("2d");
  sctx.fillStyle = "#121212";
  sctx.fillRect(0, 0, width, height);

  // Top Search Bar Header
  sctx.save();
  sctx.strokeStyle = "#d4d4d4";
  sctx.lineWidth = 3.2;
  sctx.lineCap = "round";
  sctx.lineJoin = "round";
  sctx.beginPath();
  sctx.moveTo(64, 72);
  sctx.lineTo(44, 72);
  sctx.moveTo(54, 62);
  sctx.lineTo(44, 72);
  sctx.lineTo(54, 82);
  sctx.stroke();

  const pillX = 92;
  const pillY = 44;
  const pillW = width - 172;
  const pillH = 56;
  sctx.fillStyle = "#242424";
  roundedRectPath(sctx, pillX, pillY, pillW, pillH, 28);
  sctx.fill();

  sctx.font = `24px ${SANS}`;
  sctx.fillStyle = "#cccccc";
  sctx.textBaseline = "middle";
  sctx.fillText(ellipsize(sctx, queryText, pillW - 76), pillX + 26, pillY + pillH / 2 + 1);

  const clrX = pillX + pillW - 28;
  const clrY = pillY + pillH / 2;
  sctx.fillStyle = "#8a8a8a";
  sctx.beginPath();
  sctx.arc(clrX, clrY, 14, 0, Math.PI * 2);
  sctx.fill();
  sctx.strokeStyle = "#1e1e1e";
  sctx.lineWidth = 2.4;
  sctx.beginPath();
  sctx.moveTo(clrX - 5, clrY - 5);
  sctx.lineTo(clrX + 5, clrY + 5);
  sctx.moveTo(clrX + 5, clrY - 5);
  sctx.lineTo(clrX - 5, clrY + 5);
  sctx.stroke();

  sctx.strokeStyle = "#8a8a8a";
  sctx.lineWidth = 2.4;
  roundedRectPath(sctx, width - 58, 59, 28, 22, 3);
  sctx.stroke();

  const tabs = ["All", "Tracks", "Profiles", "Playlists"];
  const tabY = 148;
  sctx.font = `bold 22px ${SANS}`;
  const tabCenters = [84, 214, 382, 566];
  tabs.forEach((lbl, idx) => {
    const active = idx === 1;
    sctx.fillStyle = active ? "#ffffff" : "#8e8e8e";
    const tw = sctx.measureText(lbl).width;
    sctx.fillText(lbl, tabCenters[idx] - tw / 2, tabY);
    if (active) {
      sctx.fillStyle = "#ffffff";
      sctx.fillRect(tabCenters[idx] - 78, 178, 156, 3);
    }
  });
  sctx.restore();

  const rowX = 24;
  const rowW = width - 48;
  const rowH = 166;
  const rowStartY = 236;
  const rowGap = 18;

  const variants = [
    { t: trackTitle, a: trackArtist, plays: "241K", dur: "3:42", liked: true, color: true },
    { t: `${trackTitle} (altare remix) mashup`, a: "Itzdisco", plays: "39,3K", dur: "4:04", liked: false, color: false },
    { t: `${trackTitle.toLowerCase()} (slowed + reverb)`, a: "luiziyana", plays: "112K", dur: "4:22", liked: false, color: false },
    { t: `${trackArtist.toLowerCase()} - ${trackTitle.toLowerCase()} edit`, a: "deli", plays: "61,9K", dur: "4:17", liked: false, color: false },
    { t: `${trackTitle.toUpperCase()} [ACOUSTIC]`, a: trackArtist, plays: "2M", dur: "4:43", liked: false, color: false },
  ];

  let grayThumbCanvas = null;
  if (thumbImage) {
    grayThumbCanvas = createCanvas(128, 128);
    const gctx = grayThumbCanvas.getContext("2d");
    drawCoverImage(gctx, thumbImage, 0, 0, 128, 128);
    const imgData = gctx.getImageData(0, 0, 128, 128);
    const d = imgData.data;
    for (let p = 0; p < d.length; p += 4) {
      const lum = Math.round((0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]) * 0.72);
      d[p] = lum;
      d[p + 1] = lum;
      d[p + 2] = lum;
    }
    gctx.putImageData(imgData, 0, 0);
  }

  const rowRects = [];
  variants.forEach((item, idx) => {
    const ry = rowStartY + idx * (rowH + rowGap);
    rowRects.push({ x: rowX, y: ry, w: rowW, h: rowH });

    const thumbSize = 128;
    const tx = rowX + 16;
    const ty = ry + (rowH - thumbSize) / 2;

    sctx.save();
    roundedRectPath(sctx, tx, ty, thumbSize, thumbSize, 12);
    sctx.clip();
    if (item.color) {
      if (thumbImage) drawCoverImage(sctx, thumbImage, tx, ty, thumbSize, thumbSize);
      else drawFallbackArt(sctx, tx, ty, thumbSize, thumbSize, "#ff5500");
    } else if (grayThumbCanvas) {
      const crop = idx * 8;
      sctx.drawImage(grayThumbCanvas, crop, crop, 128 - crop * 1.4, 128 - crop * 1.4, tx, ty, thumbSize, thumbSize);
    } else {
      drawFallbackArt(sctx, tx, ty, thumbSize, thumbSize, "#525252");
    }
    sctx.restore();

    const mx = tx + thumbSize + 20;
    const mw = rowX + rowW - mx - 46;
    sctx.save();
    sctx.textBaseline = "top";
    sctx.font = `bold 25px ${SANS}`;
    sctx.fillStyle = item.color ? "#ffffff" : "#e5e5e5";
    sctx.fillText(ellipsize(sctx, item.t, mw), mx, ty + 14);

    sctx.font = `22px ${SANS}`;
    sctx.fillStyle = "#a3a3a3";
    sctx.fillText(ellipsize(sctx, item.a, mw), mx, ty + 52);

    sctx.fillStyle = "#9ca3af";
    sctx.beginPath();
    sctx.moveTo(mx + 2, ty + 94);
    sctx.lineTo(mx + 14, ty + 101);
    sctx.lineTo(mx + 2, ty + 108);
    sctx.closePath();
    sctx.fill();

    sctx.font = `20px ${SANS}`;
    const statStr = `${item.plays}  •  ${item.dur}`;
    sctx.fillText(statStr, mx + 22, ty + 90);

    if (item.liked) {
      const hx = mx + 22 + sctx.measureText(statStr).width + 20;
      const hy = ty + 101;
      sctx.fillStyle = "#ff5500";
      sctx.beginPath();
      sctx.arc(hx - 4, hy - 3, 5, 0, Math.PI * 2);
      sctx.arc(hx + 4, hy - 3, 5, 0, Math.PI * 2);
      sctx.moveTo(hx - 9, hy - 1);
      sctx.lineTo(hx, hy + 8);
      sctx.lineTo(hx + 9, hy - 1);
      sctx.fill();
    }

    const dotX = rowX + rowW - 24;
    sctx.fillStyle = "#a3a3a3";
    for (let d = -1; d <= 1; d += 1) {
      sctx.beginPath();
      sctx.arc(dotX, ry + rowH / 2 + d * 10, 2.6, 0, Math.PI * 2);
      sctx.fill();
    }
    sctx.restore();
  });

  // Authentic buttery-smooth Skia Gaussian blur ONCE (zero pixelation or checker artifacts!)
  const blurredCanvas = createCanvas(width, height);
  const bctx = blurredCanvas.getContext("2d");
  bctx.fillStyle = "#0e0e0e";
  bctx.fillRect(0, 0, width, height);
  bctx.save();
  bctx.filter = "blur(11px)";
  bctx.drawImage(sharpCanvas, 0, 0);
  bctx.filter = "none";
  bctx.restore();
  bctx.fillStyle = "rgba(0, 0, 0, 0.28)";
  bctx.fillRect(0, 0, width, height);

  // Adaptive unhurried selector glide synced ahead of lyrics
  const firstLyricSec = lyrics.length ? lyrics[0].start : 2.5;
  const scanDuration = firstLyricSec < 1.2 ? 1.5 : clamp(Math.min(2.6, firstLyricSec + 0.35), 1.8, 2.6);
  const row0 = rowRects[0];
  const row4 = rowRects[4];
  const blurStart = Math.max(0.9, scanDuration - 0.55);
  const blurDur = 0.85;

  const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;

  function drawFrame(t, _dt, fgUpdated = true) {
    // 1. Background blur transition (silky smooth Gaussian crossfade)
    const blurMix = easeInOutSine(clamp((t - blurStart) / blurDur, 0, 1));
    ctx.drawImage(sharpCanvas, 0, 0);
    if (blurMix > 0.005) {
      ctx.save();
      ctx.globalAlpha = blurMix;
      ctx.drawImage(blurredCanvas, 0, 0);
      ctx.restore();
    }

    // 2. Smooth continuous upward glide of selector (with gentle deceleration — never snappy or jerky!)
    const scanT = clamp((t - 0.12) / Math.max(0.5, scanDuration - 0.12), 0, 1);
    const locked = scanT >= 1;
    // Continuous multi-step cosine-weighted glide from row 4 -> row 0
    const floatIdx = 4 * (1 - easeInOutSine(scanT));
    const selY = lerp(row0.y, row4.y, floatIdx / 4);

    // Slight gentle zoom pop on focused Row 0 card once locked/blurring
    const focusZoom = lerp(1.0, 1.016, blurMix);
    const cx = row0.x + row0.w / 2;
    const cy = row0.y + row0.h / 2;

    if (blurMix > 0.005) {
      ctx.save();
      ctx.globalAlpha = blurMix;
      ctx.translate(cx, cy);
      ctx.scale(focusZoom, focusZoom);
      ctx.translate(-cx, -cy);

      // Soft depth drop-shadow behind focused card
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = "#141414";
      roundedRectPath(ctx, row0.x, row0.y, row0.w, row0.h, 16);
      ctx.fill();
      ctx.restore();

      roundedRectPath(ctx, row0.x, row0.y, row0.w, row0.h, 16);
      ctx.clip();
      ctx.drawImage(sharpCanvas, row0.x, row0.y, row0.w, row0.h, row0.x, row0.y, row0.w, row0.h);
      ctx.restore();
    }

    // 3. Selector frame while scanning -> seamless handoff to smooth orbiting neon comet arcs
    const introAlpha = clamp((t - 0.08) / 0.35, 0, 1);
    if (introAlpha > 0.005) {
      if (!locked) {
        ctx.save();
        ctx.globalAlpha = introAlpha * 0.92;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.8;
        ctx.lineJoin = "round";
        ctx.shadowColor = "rgba(255, 255, 255, 0.75)";
        ctx.shadowBlur = 14;
        roundedRectPath(ctx, row0.x, selY, row0.w, row0.h, 16);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(focusZoom, focusZoom);
        ctx.translate(-cx, -cy);
        const orbit = ((t - scanDuration) * 0.22) % 1;
        drawSmoothOrbitComets(ctx, row0.x, row0.y, row0.w, row0.h, 16, orbit, introAlpha);
        ctx.restore();
      }
    }

    // 4. Lyrics strictly synchronized to LRC timestamps [lyric.start, lyric.end]
    const activeLyric = lyrics.find((l) => t >= l.start && t <= l.end) || null;
    if (activeLyric && activeLyric.text) {
      const age = Math.max(0, t - activeLyric.start);
      const rem = Math.max(0, activeLyric.end - t);
      const popIn = easeOutCubic(clamp(age / 0.24, 0, 1));
      const popOut = rem < 0.16 ? clamp(rem / 0.16, 0, 1) : 1;
      const alpha = popIn * popOut;
      const yLift = lerp(10, 0, popIn);

      ctx.save();
      ctx.translate(width / 2, Math.round(height * 0.56) + yLift);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `bold 38px ${SANS}`;

      const maxW = width - 92;
      const linesOut = wrapTextLines(ctx, activeLyric.text, maxW);
      const lh = 48;
      const startY = -((linesOut.length - 1) * lh) / 2;

      // Soft dark aura scrim when lyrics appear before background finishes blurring
      if (blurMix < 0.9) {
        const scrim = ctx.createRadialGradient(0, 0, 20, 0, 0, 280);
        scrim.addColorStop(0, `rgba(10, 10, 10, ${(1 - blurMix) * 0.55 * alpha})`);
        scrim.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = scrim;
        ctx.fillRect(-340, -140, 680, 280);
      }

      ctx.globalAlpha = alpha;
      ctx.shadowColor = "rgba(255, 255, 255, 0.85)";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#ffffff";
      linesOut.forEach((ln, idx) => {
        ctx.fillText(ln, 0, startY + idx * lh);
      });
      ctx.restore();
    }

    drawFadeOverlay(ctx, width, height, t, durationSec, "#060606");
  }

  return { drawFrame };
}

function createNeonRenderer({ createCanvas, ctx, width, height, lyrics, title, artist, durationSec, thumbImage }) {
  const backdrop = createBlurredBackdropCanvas(
    createCanvas,
    width,
    height,
    thumbImage,
    "rgba(6, 7, 15, 0.84)",
    "rgba(4, 5, 12, 0.96)",
    32,
  );
  const trackTitle = title || "Neon Lyrics";
  const trackArtist = artist || "Unknown Artist";

  function drawFrame(t, _dt, fgUpdated = true) {
    ctx.drawImage(backdrop, 0, 0);

    const orb1x = width * (0.22 + 0.08 * Math.sin(t * 0.9));
    const orb1y = height * (0.28 + 0.04 * Math.cos(t * 1.1));
    const g1 = ctx.createRadialGradient(orb1x, orb1y, 10, orb1x, orb1y, 340);
    g1.addColorStop(0, "rgba(255, 46, 147, 0.24)");
    g1.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, width, height);

    const orb2x = width * (0.78 + 0.07 * Math.cos(t * 0.8));
    const orb2y = height * (0.72 + 0.05 * Math.sin(t * 1.0));
    const g2 = ctx.createRadialGradient(orb2x, orb2y, 10, orb2x, orb2y, 360);
    g2.addColorStop(0, "rgba(0, 245, 212, 0.20)");
    g2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.strokeStyle = "rgba(0, 245, 212, 0.22)";
    ctx.lineWidth = 2;
    roundedRectPath(ctx, 26, 26, width - 52, height - 52, 28);
    ctx.stroke();

    ctx.font = `bold 15px ${MONO}`;
    ctx.fillStyle = "#00f5d4";
    ctx.textBaseline = "top";
    const badge = "NEON LYRICS // CYBER KINETIC";
    ctx.fillText(badge, (width - ctx.measureText(badge).width) / 2, 52);

    const artSize = 186;
    const artX = (width - artSize) / 2;
    const artY = 98 + Math.sin(t * 1.7) * 5;
    const ringGrad = ctx.createLinearGradient(artX, artY, artX + artSize, artY + artSize);
    ringGrad.addColorStop(0, "#00f5d4");
    ringGrad.addColorStop(1, "#ff2e93");

    ctx.save();
    ctx.shadowColor = "rgba(0, 245, 212, 0.45)";
    ctx.shadowBlur = 24;
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = 4;
    roundedRectPath(ctx, artX - 5, artY - 5, artSize + 10, artSize + 10, 28);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    roundedRectPath(ctx, artX, artY, artSize, artSize, 24);
    ctx.clip();
    if (thumbImage) drawCoverImage(ctx, thumbImage, artX, artY, artSize, artSize);
    else drawFallbackArt(ctx, artX, artY, artSize, artSize, "#00f5d4");
    ctx.restore();

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = `bold 32px ${SANS}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(ellipsize(ctx, trackTitle, width - 110), width / 2, artY + artSize + 24);

    ctx.font = `bold 21px ${SANS}`;
    ctx.fillStyle = "#7dd3fc";
    ctx.fillText(ellipsize(ctx, trackArtist, width - 120), width / 2, artY + artSize + 68);

    const eqCount = 28;
    const eqW = 8;
    const eqGap = 7;
    const totalEqW = eqCount * eqW + (eqCount - 1) * eqGap;
    const eqStartX = (width - totalEqW) / 2;
    const eqMidY = artY + artSize + 128;
    for (let i = 0; i < eqCount; i += 1) {
      const distCenter = Math.abs(i - (eqCount - 1) / 2) / ((eqCount - 1) / 2);
      const envelope = 1 - distCenter * 0.55;
      const amp = (0.2 + 0.8 * Math.abs(Math.sin(t * 5.2 + i * 0.65) * Math.cos(t * 2.4 - i * 0.3))) * envelope;
      const barH = Math.max(8, Math.round(44 * amp));
      const barGrad = ctx.createLinearGradient(0, eqMidY - barH / 2, 0, eqMidY + barH / 2);
      barGrad.addColorStop(0, "#00f5d4");
      barGrad.addColorStop(1, "#ff2e93");
      ctx.fillStyle = barGrad;
      roundedRectPath(ctx, eqStartX + i * (eqW + eqGap), eqMidY - barH / 2, eqW, barH, 4);
      ctx.fill();
    }
    ctx.restore();

    const state = findActiveLyricState(lyrics, t);
    const enterEase = easeOutCubic(clamp(state.age / 0.28, 0, 1));
    const maxLyricW = width - 104;
    const words = state.active.text.split(/\s+/).filter(Boolean);
    const activeTokensCount = Math.max(1, Math.ceil(clamp(state.lineProgress * 1.15, 0.05, 1) * words.length));

    ctx.save();
    ctx.textBaseline = "top";
    ctx.font = `bold 44px ${SANS}`;
    const wrapped = wrapTextLines(ctx, state.active.text, maxLyricW);
    const lineH = 60;
    const totalH = wrapped.length * lineH;
    const startY = 770 - totalH / 2 + lerp(16, 0, enterEase);

    if (state.prev) {
      ctx.save();
      ctx.font = `bold 26px ${SANS}`;
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(148, 163, 184, 0.34)";
      const prevLines = wrapTextLines(ctx, state.prev.text, maxLyricW).slice(-1);
      if (prevLines[0]) ctx.fillText(prevLines[0], width / 2, startY - 62);
      ctx.restore();
    }

    let wordCursor = 0;
    const spaceW = ctx.measureText(" ").width;
    wrapped.forEach((ln, lIdx) => {
      const lineWords = ln.split(/\s+/).filter(Boolean);
      const lineW = ctx.measureText(ln).width;
      let wx = (width - lineW) / 2;
      const wy = startY + lIdx * lineH;
      for (const w of lineWords) {
        const lit = wordCursor < activeTokensCount;
        ctx.save();
        if (lit) {
          ctx.fillStyle = "#ffffff";
          ctx.shadowColor = wordCursor === activeTokensCount - 1 ? "#ff2e93" : "#00f5d4";
          ctx.shadowBlur = 18;
        } else {
          ctx.fillStyle = "rgba(226, 232, 240, 0.30)";
        }
        ctx.fillText(w, wx, wy);
        ctx.restore();
        wx += ctx.measureText(w).width + spaceW;
        wordCursor += 1;
      }
    });

    if (state.next) {
      ctx.save();
      ctx.font = `bold 26px ${SANS}`;
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(148, 163, 184, 0.36)";
      const nextLines = wrapTextLines(ctx, state.next.text, maxLyricW).slice(0, 1);
      if (nextLines[0]) ctx.fillText(nextLines[0], width / 2, startY + totalH + 34);
      ctx.restore();
    }
    ctx.restore();

    const prog = clamp(t / Math.max(0.1, durationSec), 0, 1);
    const barX = 48;
    const barY = height - 102;
    const barW = width - 96;
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
    roundedRectPath(ctx, barX, barY, barW, 6, 3);
    ctx.fill();
    const pGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    pGrad.addColorStop(0, "#00f5d4");
    pGrad.addColorStop(1, "#ff2e93");
    ctx.shadowColor = "#00f5d4";
    ctx.shadowBlur = 12;
    ctx.fillStyle = pGrad;
    roundedRectPath(ctx, barX, barY, Math.max(8, barW * prog), 6, 3);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.textBaseline = "top";
    ctx.font = `bold 19px ${MONO}`;
    ctx.fillStyle = "#00f5d4";
    ctx.fillText(formatClock(t), barX, barY + 16);
    const totalStr = formatClock(durationSec);
    ctx.fillStyle = "#ff2e93";
    ctx.fillText(totalStr, barX + barW - ctx.measureText(totalStr).width, barY + 16);
    ctx.restore();

    drawFadeOverlay(ctx, width, height, t, durationSec, "#040508");
  }

  return { drawFrame };
}

function createPolaroidRenderer({ createCanvas, ctx, width, height, lyrics, title, artist, durationSec, thumbImage }) {
  const backdrop = createBlurredBackdropCanvas(
    createCanvas,
    width,
    height,
    thumbImage,
    "rgba(18, 14, 11, 0.88)",
    "rgba(9, 7, 5, 0.97)",
    28,
  );
  // Pre-bake subtle vintage film grain onto backdrop ONCE
  const bctx = backdrop.getContext("2d");
  for (let i = 0; i < 2400; i += 1) {
    const gx = (i * 7919) % width;
    const gy = (i * 6271) % height;
    bctx.fillStyle = i % 2 ? "rgba(255, 244, 224, 0.035)" : "rgba(0, 0, 0, 0.08)";
    bctx.fillRect(gx, gy, 2, 2);
  }

  const trackTitle = title || "Vintage Track";
  const trackArtist = artist || "Unknown Artist";

  function drawFrame(t, _dt, fgUpdated = true) {
    ctx.drawImage(backdrop, 0, 0);

    // Warm golden ambient glow
    const warm = ctx.createRadialGradient(width * 0.5, 320, 20, width * 0.5, 320, 420);
    warm.addColorStop(0, "rgba(245, 158, 11, 0.14)");
    warm.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, width, height);

    // Top film frame label
    ctx.save();
    ctx.textBaseline = "top";
    ctx.font = `bold 16px ${MONO}`;
    ctx.fillStyle = "rgba(245, 222, 179, 0.72)";
    ctx.fillText(`REC • 30FPS • ${formatClock(t)}`, 48, 46);
    const frameTag = "FILM // POLAROID";
    ctx.fillText(frameTag, width - 48 - ctx.measureText(frameTag).width, 46);
    ctx.restore();

    // Tilted Polaroid Card
    const tilt = -0.032 + 0.008 * Math.sin(t * 0.8);
    const pW = 368;
    const pH = 442;
    ctx.save();
    ctx.translate(width / 2, 322);
    ctx.rotate(tilt);

    ctx.shadowColor = "rgba(0, 0, 0, 0.68)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = "#f4efe6";
    roundedRectPath(ctx, -pW / 2, -pH / 2, pW, pH, 8);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Washi tape strip on top
    ctx.fillStyle = "rgba(217, 176, 120, 0.58)";
    ctx.fillRect(-52, -pH / 2 - 14, 104, 28);

    // Photo inside Polaroid
    const photoS = 324;
    const photoX = -photoS / 2;
    const photoY = -pH / 2 + 22;
    ctx.save();
    ctx.beginPath();
    ctx.rect(photoX, photoY, photoS, photoS);
    ctx.clip();
    if (thumbImage) drawCoverImage(ctx, thumbImage, photoX, photoY, photoS, photoS);
    else drawFallbackArt(ctx, photoX, photoY, photoS, photoS, "#d97706");
    // Warm vintage tint over photo
    ctx.fillStyle = "rgba(255, 224, 180, 0.08)";
    ctx.fillRect(photoX, photoY, photoS, photoS);
    ctx.restore();

    // Caption printed below photo on cream paper
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.font = `bold 23px ${SERIF}`;
    ctx.fillStyle = "#1f1a17";
    ctx.fillText(ellipsize(ctx, trackTitle, pW - 44), 0, photoY + photoS + 18);

    ctx.font = `italic 18px ${SERIF}`;
    ctx.fillStyle = "#5c5146";
    ctx.fillText(ellipsize(ctx, trackArtist, pW - 48), 0, photoY + photoS + 52);
    ctx.restore();

    // Warm hairline divider
    ctx.save();
    ctx.strokeStyle = "rgba(245, 222, 179, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(110, 588);
    ctx.lineTo(width - 110, 588);
    ctx.stroke();
    ctx.restore();

    // Serif Lyric Stage
    const state = findActiveLyricState(lyrics, t);
    const enterEase = easeOutCubic(clamp(state.age / 0.36, 0, 1));
    const maxW = width - 108;
    const centerY = 815;

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    ctx.font = `bold italic 41px ${SERIF}`;
    const activeLines = wrapTextLines(ctx, state.active.text, maxW);
    const activeLH = 56;
    const activeBlockH = activeLines.length * activeLH;
    const activeTop = centerY - activeBlockH / 2 + lerp(16, 0, enterEase);

    ctx.save();
    ctx.shadowColor = "rgba(245, 194, 122, 0.28)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = `rgba(255, 246, 230, ${lerp(0.84, 1, enterEase)})`;
    activeLines.forEach((ln, idx) => {
      ctx.fillText(ln, width / 2, activeTop + idx * activeLH);
    });
    ctx.restore();

    if (state.prev) {
      ctx.font = `25px ${SERIF}`;
      ctx.fillStyle = "rgba(245, 232, 212, 0.34)";
      const prevLines = wrapTextLines(ctx, state.prev.text, maxW).slice(-1);
      if (prevLines[0] && activeTop - 58 > 610) ctx.fillText(prevLines[0], width / 2, activeTop - 58);
    }

    if (state.next) {
      ctx.font = `25px ${SERIF}`;
      ctx.fillStyle = "rgba(245, 232, 212, 0.36)";
      const nextLines = wrapTextLines(ctx, state.next.text, maxW).slice(0, 2);
      nextLines.forEach((ln, idx) => {
        const ny = activeTop + activeBlockH + 34 + idx * 34;
        if (ny < 1090) ctx.fillText(ln, width / 2, ny);
      });
    }
    ctx.restore();

    // Vintage Cassette / Tape Progress
    const prog = clamp(t / Math.max(0.1, durationSec), 0, 1);
    const barX = 64;
    const barY = height - 92;
    const barW = width - 128;
    ctx.save();
    ctx.fillStyle = "rgba(245, 222, 179, 0.16)";
    roundedRectPath(ctx, barX, barY, barW, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = "#e8b878";
    roundedRectPath(ctx, barX, barY, Math.max(6, barW * prog), 5, 2.5);
    ctx.fill();

    ctx.textBaseline = "top";
    ctx.font = `18px ${MONO}`;
    ctx.fillStyle = "rgba(245, 222, 179, 0.72)";
    ctx.fillText(formatClock(t), barX, barY + 14);
    const totalStr = formatClock(durationSec);
    ctx.fillText(totalStr, barX + barW - ctx.measureText(totalStr).width, barY + 14);
    ctx.restore();

    drawFadeOverlay(ctx, width, height, t, durationSec, "#0a0806");
  }

  return { drawFrame };
}

function createAnimeRenderer({ createCanvas, ctx, width, height, lyrics, title, artist, durationSec, thumbImage, animeFrames = [], animeImage = null, fgFrameCanvas = null }) {
  const trackTitle = String(title || "Featured Track").trim();
  const trackArtist = String(artist || "Unknown Artist").trim();
  const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;

  // 1. Pre-render tilted dark Spotify Player + Tracklist background onto sharpBg ONCE
  const sharpBg = createCanvas(width, height);
  const bctx = sharpBg.getContext("2d");
  bctx.fillStyle = "#060709";
  bctx.fillRect(0, 0, width, height);

  bctx.save();
  bctx.translate(width * 0.5, height * 0.5);
  bctx.rotate(-0.2); // ~ -11.5 degrees perspective tilt
  bctx.translate(-width * 0.5, -height * 0.5);

  // Dark tilted phone canvas frame
  bctx.fillStyle = "#0c0d11";
  bctx.fillRect(-120, -140, width + 320, height + 300);

  // Left half: tilted Spotify Now Playing view
  const pX = 62;
  const pY = 230;
  const covSize = 310;
  bctx.save();
  roundedRectPath(bctx, pX, pY, covSize, covSize, 14);
  bctx.clip();
  if (thumbImage) drawCoverImage(bctx, thumbImage, pX, pY, covSize, covSize);
  else drawFallbackArt(bctx, pX, pY, covSize, covSize, "#1db954");
  const covShade = bctx.createLinearGradient(0, pY + covSize - 80, 0, pY + covSize);
  covShade.addColorStop(0, "rgba(0,0,0,0)");
  covShade.addColorStop(1, "rgba(0,0,0,0.55)");
  bctx.fillStyle = covShade;
  bctx.fillRect(pX, pY, covSize, covSize);
  bctx.restore();

  bctx.textBaseline = "top";
  bctx.font = `bold 32px ${SANS}`;
  bctx.fillStyle = "#ffffff";
  bctx.fillText(ellipsize(bctx, trackTitle, 250), pX, pY + covSize + 28);
  bctx.font = `20px ${SANS}`;
  bctx.fillStyle = "#a8abb3";
  bctx.fillText(ellipsize(bctx, trackArtist, 250), pX, pY + covSize + 70);

  // (+) plus badge on player card
  bctx.strokeStyle = "#ffffff";
  bctx.lineWidth = 2.5;
  bctx.beginPath();
  bctx.arc(pX + 292, pY + covSize + 58, 16, 0, Math.PI * 2);
  bctx.moveTo(pX + 284, pY + covSize + 58);
  bctx.lineTo(pX + 300, pY + covSize + 58);
  bctx.moveTo(pX + 292, pY + covSize + 50);
  bctx.lineTo(pX + 292, pY + covSize + 66);
  bctx.stroke();

  // Scrubber & Transport controls
  const scY = pY + covSize + 114;
  bctx.fillStyle = "rgba(255,255,255,0.22)";
  roundedRectPath(bctx, pX, scY, covSize, 5, 2.5);
  bctx.fill();
  bctx.fillStyle = "#ffffff";
  roundedRectPath(bctx, pX, scY, 108, 5, 2.5);
  bctx.fill();
  bctx.beginPath();
  bctx.arc(pX + 108, scY + 2.5, 8, 0, Math.PI * 2);
  bctx.fill();

  bctx.font = `16px ${MONO}`;
  bctx.fillStyle = "#9ca3af";
  bctx.fillText("1:39", pX, scY + 14);
  bctx.fillText("-2:33", pX + covSize - 48, scY + 14);

  const ctlY = scY + 68;
  // White Play Circle
  bctx.fillStyle = "#ffffff";
  bctx.beginPath();
  bctx.arc(pX + covSize / 2, ctlY, 34, 0, Math.PI * 2);
  bctx.fill();
  bctx.fillStyle = "#0c0d11";
  bctx.beginPath();
  bctx.moveTo(pX + covSize / 2 - 8, ctlY - 12);
  bctx.lineTo(pX + covSize / 2 + 14, ctlY);
  bctx.lineTo(pX + covSize / 2 - 8, ctlY + 12);
  bctx.closePath();
  bctx.fill();

  // Previous / Next transport icons
  bctx.fillStyle = "#ffffff";
  bctx.fillRect(pX + 52, ctlY - 14, 5, 28);
  bctx.beginPath();
  bctx.moveTo(pX + 82, ctlY - 14);
  bctx.lineTo(pX + 58, ctlY);
  bctx.lineTo(pX + 82, ctlY + 14);
  bctx.closePath();
  bctx.fill();

  bctx.fillRect(pX + covSize - 57, ctlY - 14, 5, 28);
  bctx.beginPath();
  bctx.moveTo(pX + covSize - 82, ctlY - 14);
  bctx.lineTo(pX + covSize - 58, ctlY);
  bctx.lineTo(pX + covSize - 82, ctlY + 14);
  bctx.closePath();
  bctx.fill();

  // Right column: Tilted Playlist / Track Feed peeking on right edge
  const listX = 485;
  const sideRows = [
    { name: trackArtist, sub: "Artist", circle: true, green: false },
    { name: `${trackTitle} Mix`, sub: "Playlist", circle: false, green: false },
    { name: trackTitle, sub: `Song • ${trackArtist}`, circle: false, green: true },
    { name: "The Weeknd", sub: "Artist", circle: true, green: false },
    { name: "Lana Del Rey", sub: "Artist", circle: true, green: false },
    { name: "Arctic Monkeys", sub: "Artist", circle: true, green: false },
  ];
  sideRows.forEach((sr, i) => {
    const sy = 56 + i * 144;
    const sz = 104;
    bctx.save();
    if (sr.circle) {
      bctx.beginPath();
      bctx.arc(listX + sz / 2, sy + sz / 2, sz / 2, 0, Math.PI * 2);
      bctx.clip();
    } else {
      roundedRectPath(bctx, listX, sy, sz, sz, 10);
      bctx.clip();
    }
    if (thumbImage) drawCoverImage(bctx, thumbImage, listX, sy, sz, sz);
    else drawFallbackArt(bctx, listX, sy, sz, sz, sr.green ? "#1db954" : "#64748b");
    if (!sr.green) {
      bctx.fillStyle = i % 2 ? "rgba(15, 23, 42, 0.35)" : "rgba(0, 0, 0, 0.25)";
      bctx.fillRect(listX, sy, sz, sz);
    }
    bctx.restore();

    bctx.font = `bold 24px ${SANS}`;
    bctx.fillStyle = sr.green ? "#1db954" : "#e5e7eb";
    bctx.fillText(ellipsize(bctx, sr.name, 200), listX + sz + 18, sy + 24);
    bctx.font = `18px ${SANS}`;
    bctx.fillStyle = "#9ca3af";
    bctx.fillText(ellipsize(bctx, sr.sub, 200), listX + sz + 18, sy + 58);
  });
  bctx.restore();

  // Soft dark mood vignette over background collage
  const bgVig = bctx.createRadialGradient(width * 0.5, height * 0.45, 80, width * 0.5, height * 0.5, height * 0.72);
  bgVig.addColorStop(0, "rgba(0, 0, 0, 0.14)");
  bgVig.addColorStop(1, "rgba(0, 0, 0, 0.68)");
  bctx.fillStyle = bgVig;
  bctx.fillRect(0, 0, width, height);

  // 2. Pre-render smooth native Skia Gaussian blur backdrop ONCE with rich cinematic contrast
  const thumbTone = sampleSceneryTone(createCanvas, thumbImage);
  const aniSceneTone = {
    r: Math.round(lerp(thumbTone.r, 110, 0.45)),
    g: Math.round(lerp(thumbTone.g, 152, 0.45)),
    b: Math.round(lerp(thumbTone.b, 224, 0.48)),
    mr: Math.round(lerp(thumbTone.mr, 58, 0.48)),
    mg: Math.round(lerp(thumbTone.mg, 80, 0.48)),
    mb: Math.round(lerp(thumbTone.mb, 128, 0.52)),
    dr: Math.round(lerp(thumbTone.dr, 12, 0.55)),
    dg: Math.round(lerp(thumbTone.dg, 18, 0.55)),
    db: Math.round(lerp(thumbTone.db, 34, 0.55)),
    lum: 0.24,
    keyX: 0.50,
    keyY: 0.16,
  };
  const aniSceneGrade = createUnifiedSceneGrade(createCanvas, width, height, aniSceneTone, {
    keyX: 0.50, keyY: 0.18, gradeAlpha: 0.30, bloomAlpha: 0.24, vignetteAlpha: 0.40,
  });

  const blurredBg = createCanvas(width, height);
  const blctx = blurredBg.getContext("2d");
  blctx.fillStyle = "#060709";
  blctx.fillRect(0, 0, width, height);
  blctx.save();
  blctx.filter = "blur(12px) contrast(1.16) saturate(1.22) brightness(0.94)";
  blctx.drawImage(sharpBg, 0, 0);
  blctx.filter = "none";
  blctx.restore();
  blctx.fillStyle = `rgba(${Math.round(aniSceneTone.dr * 0.6)}, ${Math.round(aniSceneTone.dg * 0.6)}, ${Math.round(aniSceneTone.db * 0.7)}, 0.34)`;
  blctx.fillRect(0, 0, width, height);

  // 3. Pre-scale monochrome animated anime GIF frames ONCE for crisp fast per-frame blitting
  const rawFrames = animeFrames.length ? animeFrames : (animeImage ? [animeImage] : []);
  const scaledAnimeFrames = [];
  let fgW = 0;
  let fgH = 0;
  if (rawFrames.length) {
    fgW = width + 20;
    fgH = Math.round((rawFrames[0].height / rawFrames[0].width) * fgW);
    for (const srcFrame of rawFrames) {
      const fc = createCanvas(fgW, fgH);
      fc.getContext("2d").drawImage(srcFrame, 0, 0, fgW, fgH);
      scaledAnimeFrames.push(fc);
    }
  }

  // Slot reel decoy tracks + target track
  const reelCards = [
    { t: "Play (Slowed + Reverb)", a: "K-391, Alan Walker", target: false },
    { t: "Different World", a: "Alan Walker, K-391", target: false },
    { t: "505", a: "Arctic Monkeys", target: false },
    { t: trackTitle, a: trackArtist, target: true },
  ];

  // Organic refractive glass raindrops (clinging + slowly trickling) + diagonal falling rain streaks
  const glassDrops = Array.from({ length: 34 }, (_, i) => {
    const sliding = i % 5 === 0;
    return {
      x: ((i * 211 + 37) % (width - 36)) + 18,
      y0: (i * 349 + 61) % (height - 40),
      rx: 2.8 + (i % 5) * 1.15,
      ry: 3.4 + (i % 5) * 1.45,
      skew: ((i % 3) - 1) * 0.22,
      speed: sliding ? 18 + (i % 4) * 9 : 1.2 + (i % 3) * 0.6,
      wobbleAmp: sliding ? 2.5 : 0.4,
      phase: i * 1.37,
    };
  });

  const rainStreaks = Array.from({ length: 34 }, (_, i) => ({
    x0: (i * 173 + 29) % (width + 120) - 60,
    y0: (i * 281 + 83) % height,
    len: 26 + (i % 5) * 11,
    speed: 360 + (i % 4) * 95,
    alpha: 0.08 + (i % 4) * 0.04,
  }));

  // Pre-render 3 realistic varied convex glass raindrop sprites ONCE (zero Skia self-read stalls!)
  const dropSprites = [0, 1, 2].map((variant) => {
    const sp = createCanvas(44, 54);
    const dsCtx = sp.getContext("2d");
    const cx = 22;
    const cy = 27;
    const rx = variant === 0 ? 13 : variant === 1 ? 15 : 16;
    const ry = variant === 0 ? 16 : variant === 1 ? 19 : 21;
    const skewX = variant === 1 ? 2.5 : variant === 2 ? -2.0 : 0;

    dsCtx.save();
    dsCtx.beginPath();
    dsCtx.moveTo(cx + skewX, cy - ry);
    dsCtx.bezierCurveTo(cx + rx * 0.85, cy - ry * 0.45, cx + rx * 1.15, cy + ry * 0.55, cx, cy + ry);
    dsCtx.bezierCurveTo(cx - rx * 1.15, cy + ry * 0.55, cx - rx * 0.85, cy - ry * 0.45, cx + skewX, cy - ry);
    dsCtx.closePath();
    dsCtx.clip();

    const bodyG = dsCtx.createRadialGradient(cx - 4, cy - 6, 1, cx, cy, ry + 3);
    bodyG.addColorStop(0, variant === 2 ? "rgba(255, 255, 255, 0.34)" : "rgba(235, 244, 255, 0.25)");
    bodyG.addColorStop(0.55, "rgba(155, 178, 210, 0.10)");
    bodyG.addColorStop(1, "rgba(6, 10, 18, 0.62)");
    dsCtx.fillStyle = bodyG;
    dsCtx.fillRect(0, 0, 44, 54);

    // Subtle dark outer meniscus curvature along lower arc
    dsCtx.strokeStyle = "rgba(0, 0, 0, 0.78)";
    dsCtx.lineWidth = 3.2;
    dsCtx.beginPath();
    dsCtx.arc(cx, cy - 1, rx * 0.88, 0.14 * Math.PI, 0.86 * Math.PI);
    dsCtx.stroke();

    // Bright glass refraction caustic along bottom rim
    dsCtx.strokeStyle = "rgba(225, 240, 255, 0.44)";
    dsCtx.lineWidth = 1.6;
    dsCtx.beginPath();
    dsCtx.arc(cx, cy + 2, rx * 0.68, 0.22 * Math.PI, 0.78 * Math.PI);
    dsCtx.stroke();

    // Crisp specular sky reflection dot top-left
    dsCtx.fillStyle = "rgba(255, 255, 255, 0.88)";
    dsCtx.beginPath();
    dsCtx.ellipse(cx - 4.5 + skewX * 0.3, cy - 7.5, 3.6, 2.3, -0.45, 0, Math.PI * 2);
    dsCtx.fill();
    dsCtx.restore();
    return sp;
  });

  // Pre-render Floating Spotify Card Soft Outer Aura Sprite ONCE (eliminates 60fps shadowBlur overhead)
  const cardW = 616;
  const cardH = 104;
  const cardX = (width - cardW) / 2;
  const auraPad = 26;
  const cardAuraCanvas = createCanvas(cardW + auraPad * 2, cardH + auraPad * 2);
  {
    const aCtx = cardAuraCanvas.getContext("2d");
    aCtx.shadowColor = "rgba(255, 255, 255, 0.46)";
    aCtx.shadowBlur = 18;
    aCtx.fillStyle = "rgba(14, 16, 20, 0.90)";
    roundedRectPath(aCtx, auraPad, auraPad, cardW, cardH, 16);
    aCtx.fill();
  }

  // Stationary "• •" dots + PoppinsBlack stacked Karaoke Sweep lyrics matching lirikgfxanime / anime2
  const ANI_DISPLAY_FONT = `"PoppinsBlack", "PoppinsExtraBold", ${SANS}`;
  const ANI_SUB_FONT = `"PoppinsRegular", ${SANS}`;
  const aniFontSize = 42;
  const aniLineH = Math.round(aniFontSize * 1.12);
  const aniLyricX = 64;
  const aniLyricMaxW = width - 136;
  let aniMaxWrappedLines = 2;
  ctx.save();
  ctx.font = `${aniFontSize}px ${ANI_DISPLAY_FONT}`;
  for (const l of lyrics) {
    if (!l?.text) continue;
    const n = wrapTextLines(ctx, l.text, aniLyricMaxW).slice(0, 3).length;
    if (n > aniMaxWrappedLines) aniMaxWrappedLines = n;
  }
  ctx.restore();
  const aniAnchorTopY = Math.round(535 - (aniMaxWrappedLines * aniLineH) / 2);
  const aniSubFixedY = aniAnchorTopY + aniMaxWrappedLines * aniLineH + 14;
  const aniFirstLyricStart = lyrics.length ? lyrics[0].start : 0.2;

  let cachedAniLyricIdx = -1;
  let cachedAniRowWidths = [];
  let cachedAniTotalW = 1;
  const aniLyricW = aniLyricMaxW + 48;
  const aniLyricH = aniLineH * 3 + 44;
  const aniDimCanvas = createCanvas(aniLyricW, aniLyricH);
  const aniLitCanvas = createCanvas(aniLyricW, aniLyricH + KARAOKE_SLOT_PAD * 6 + 28);

  // Unified rainy-night color grading + rim light + soft depth shadow for anime foreground (updated only at fgUpdated!)
  const afW = fgFrameCanvas ? fgFrameCanvas.width : 0;
  const afH = fgFrameCanvas ? fgFrameCanvas.height : 0;
  const drawAniFgWithShadow = afW > 0
    ? createGfxCharacterCompositor(createCanvas, aniSceneTone, afW, afH, {
        contrast: 1.20,
        saturate: 0.94,
        brightness: 0.86,
        colorMatch: 0.50,
        hueUnify: 0.36,
        shadowStrength: 0.66,
        rimStrength: 0.78,
        rimDx: 0,
        rimDy: 5,
        keyX: 0.50,
        keyY: 0.04,
        bottomFade: 0.58,
        castShadowAlpha: 0.68,
      })
    : null;

  // Bottom dark rain mist overlay (blends character bottom edge smoothly into moody frame)
  const bottomMistGrad = ctx.createLinearGradient(0, height - 150, 0, height);
  bottomMistGrad.addColorStop(0, "rgba(5, 6, 9, 0)");
  bottomMistGrad.addColorStop(0.55, "rgba(5, 6, 9, 0.42)");
  bottomMistGrad.addColorStop(1, "rgba(4, 5, 7, 0.92)");

  // Reusable composite offscreen frame ONLY used during brief sharp->blur fade
  const bgComposite = createCanvas(width, height);
  const bcctx = bgComposite.getContext("2d");

  const firstLyricSec = lyrics.length ? lyrics[0].start : 2.5;
  const rollEnd = firstLyricSec < 1.2 ? 1.5 : clamp(Math.min(2.5, firstLyricSec + 0.2), 1.7, 2.5);
  const blurStart = Math.max(0.95, rollEnd - 0.6);
  const blurDur = 0.9;

  function drawCardContent(item, x, y, w, h, t) {
    const covS = 72;
    const cx = x + 16;
    const cy = y + (h - covS) / 2;
    ctx.save();
    roundedRectPath(ctx, cx, cy, covS, covS, 10);
    ctx.clip();
    if (item.target && thumbImage) drawCoverImage(ctx, thumbImage, cx, cy, covS, covS);
    else if (thumbImage) {
      ctx.globalAlpha = 0.65;
      drawCoverImage(ctx, thumbImage, cx, cy, covS, covS);
    } else {
      drawFallbackArt(ctx, cx, cy, covS, covS, item.target ? "#1db954" : "#64748b");
    }
    ctx.restore();

    const tx = cx + covS + 18;
    const maxTW = x + w - tx - 56;
    ctx.save();
    ctx.textBaseline = "top";
    if (item.target) {
      // Animated green Spotify bars left of title
      for (let b = 0; b < 3; b += 1) {
        const hf = 0.35 + 0.65 * Math.abs(Math.sin(t * (4.6 + b) + b));
        const bh = Math.round(16 * hf);
        ctx.fillStyle = "#1db954";
        ctx.fillRect(tx + b * 6, cy + 28 - bh, 4, bh);
      }
      ctx.font = `bold 23px ${SANS}`;
      ctx.fillStyle = "#1db954";
      ctx.fillText(ellipsize(ctx, item.t, maxTW - 26), tx + 24, cy + 10);
    } else {
      ctx.font = `bold 22px ${SANS}`;
      ctx.fillStyle = "#f1f5f9";
      ctx.fillText(ellipsize(ctx, item.t, maxTW), tx, cy + 10);
    }

    // [E] badge + artist name
    ctx.fillStyle = "#9ca3af";
    roundedRectPath(ctx, tx, cy + 43, 19, 19, 3);
    ctx.fill();
    ctx.font = `bold 12px ${SANS}`;
    ctx.fillStyle = "#111827";
    ctx.fillText("E", tx + 5, cy + 46);

    ctx.font = `19px ${SANS}`;
    ctx.fillStyle = "rgba(255, 255, 255, 0.80)";
    ctx.fillText(ellipsize(ctx, item.a, maxTW - 28), tx + 26, cy + 41);

    // Three horizontal dots menu on right
    const dx = x + w - 34;
    ctx.fillStyle = "#cbd5e1";
    for (let d = 0; d < 3; d += 1) {
      ctx.beginPath();
      ctx.arc(dx + d * 7, y + h / 2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function traceWaterDropletPath(x, y, rx, ry, skew) {
    // Pear/water-bead silhouette heavier at bottom, narrow slight taper at top
    ctx.beginPath();
    ctx.moveTo(x + skew * rx, y - ry);
    ctx.bezierCurveTo(
      x + rx * 0.85, y - ry * 0.45,
      x + rx * 1.15, y + ry * 0.55,
      x, y + ry
    );
    ctx.bezierCurveTo(
      x - rx * 1.15, y + ry * 0.55,
      x - rx * 0.85, y - ry * 0.45,
      x + skew * rx, y - ry
    );
    ctx.closePath();
  }

  function drawFrame(t, _dt, fgUpdated = true) {
    // A. Background Tilted UI -> Smooth Gaussian Blur + Fast Strip Wave Motion
    const blurMix = easeInOutSine(clamp((t - blurStart) / blurDur, 0, 1));
    let srcWaveBg;
    if (blurMix <= 0.005) {
      srcWaveBg = sharpBg;
    } else if (blurMix >= 0.995) {
      srcWaveBg = blurredBg;
    } else {
      bcctx.clearRect(0, 0, width, height);
      bcctx.drawImage(sharpBg, 0, 0);
      bcctx.globalAlpha = blurMix;
      bcctx.drawImage(blurredBg, 0, 0);
      bcctx.globalAlpha = 1;
      srcWaveBg = bgComposite;
    }

    const bgZoom = 1.05 + 0.018 * Math.sin(t * 0.75);
    const bgTilt = Math.sin(t * 0.55) * 0.018;
    const waveAmp = lerp(4, 18, blurMix);

    ctx.fillStyle = "#050608";
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate(bgTilt);
    ctx.scale(bgZoom, bgZoom);
    ctx.translate(-width / 2, -height / 2);

    const stripH = 40;
    for (let sy = 0; sy < height; sy += stripH) {
      const waveX =
        Math.sin(sy * 0.013 + t * 2.1) * waveAmp +
        Math.cos(sy * 0.007 - t * 1.25) * (waveAmp * 0.42);
      const waveY = Math.sin(sy * 0.011 + t * 1.55) * (waveAmp * 0.22);
      ctx.drawImage(srcWaveBg, 0, sy, width, stripH, waveX - 24, sy + waveY, width + 48, stripH + 4);
    }
    ctx.restore();

    // B. Midground Floating White-Bordered Spotify Pill Card (pre-cached aura + 60fps glass shimmer)
    const rollFrac = clamp(t / Math.max(0.5, rollEnd), 0, 1);
    const cardRollPhase = clamp(t / Math.max(0.4, rollEnd * 0.65), 0, 1);
    const cardFloatY = t < rollEnd
      ? lerp(740, 268, easeInOutSine(rollFrac))
      : 268 + Math.sin((t - rollEnd) * 1.4) * 2.5;
    const cardScale = t < rollEnd ? lerp(0.92, 1.0, easeOutCubic(rollFrac)) : 1.0;

    ctx.save();
    ctx.translate(width / 2, cardFloatY + cardH / 2);
    ctx.scale(cardScale, cardScale);
    ctx.translate(-width / 2, -(cardFloatY + cardH / 2));

    ctx.drawImage(cardAuraCanvas, cardX - auraPad, cardFloatY - auraPad);

    ctx.save();
    roundedRectPath(ctx, cardX, cardFloatY, cardW, cardH, 16);
    ctx.clip();
    const totalScroll = (reelCards.length - 1) * cardH;
    const scrollPx = lerp(0, totalScroll, easeOutCubic(cardRollPhase));
    reelCards.forEach((item, idx) => {
      const oy = cardFloatY + idx * cardH - scrollPx;
      if (oy > cardFloatY - cardH && oy < cardFloatY + cardH) {
        drawCardContent(item, cardX, oy, cardW, cardH, t);
      }
    });

    // Periodic sleek diagonal glass shimmer gliding across Spotify pill card
    const sweepCyc = t % 5.0;
    if (sweepCyc < 1.05) {
      const sf = easeInOutSine(sweepCyc / 1.05);
      const swX = lerp(cardX - 120, cardX + cardW + 120, sf);
      ctx.save();
      ctx.translate(swX, cardFloatY + cardH / 2);
      ctx.rotate(0.40);
      const sBeam = ctx.createLinearGradient(-46, 0, 46, 0);
      sBeam.addColorStop(0, "rgba(255, 255, 255, 0)");
      sBeam.addColorStop(0.5, "rgba(255, 255, 255, 0.14)");
      sBeam.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = sBeam;
      ctx.fillRect(-46, -cardH, 92, cardH * 2);
      ctx.restore();
    }
    ctx.restore();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    ctx.lineWidth = 2.2;
    roundedRectPath(ctx, cardX, cardFloatY, cardW, cardH, 16);
    ctx.stroke();
    ctx.restore();

    // C. Foreground Animated Anime Loop with Unified Rainy Night Lighting, Rim Light & Mist Blend
    if (fgFrameCanvas && drawAniFgWithShadow) {
      const fx = (width - afW) / 2;
      const fy = height - afH + 6;
      drawAniFgWithShadow(ctx, fgFrameCanvas, fgUpdated, fx, fy, 0, 8);

      // Subtle dark bottom mist grounding legs/skirt into bottom edge
      ctx.fillStyle = bottomMistGrad;
      ctx.fillRect(0, height - 150, width, 150);
    } else if (scaledAnimeFrames.length) {
      const gifIdx = Math.floor(t * 12) % scaledAnimeFrames.length;
      const fx = (width - fgW) / 2;
      const fy = height - fgH + 8;
      ctx.save();
      ctx.shadowColor = "rgba(255, 255, 255, 0.30)";
      ctx.shadowBlur = 20;
      ctx.drawImage(scaledAnimeFrames[gifIdx], fx, fy);
      ctx.restore();
    }

    // Unified atmospheric color-grade & overhead light bloom binding background + anime together
    aniSceneGrade.apply(ctx, 1);

    // D. Stationary "• •" Dots + Steady "<Title>..." + PoppinsBlack Karaoke Rhythm Sweep (matching lirikgfxanime / anime2)
    const dotsAlpha = easeOutCubic(clamp((t - aniFirstLyricStart + 0.15) / 0.32, 0, 1));
    if (dotsAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = dotsAlpha;
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(aniLyricX + 8, aniAnchorTopY - 24, 5.2, 0, Math.PI * 2);
      ctx.arc(aniLyricX + 27, aniAnchorTopY - 24, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const subSize = Math.round(aniFontSize * 0.46);
      ctx.save();
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = `${subSize}px ${ANI_SUB_FONT}`;
      ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
      ctx.fillText(ellipsize(ctx, `${trackTitle}...`, aniLyricMaxW), aniLyricX + 2, aniSubFixedY);
      ctx.restore();
      ctx.restore();
    }

    const activeIdx = lyrics.findIndex((l) => t >= l.start && t <= l.end);
    const activeLyric = activeIdx >= 0 ? lyrics[activeIdx] : null;
    if (activeLyric && activeLyric.text) {
      if (cachedAniLyricIdx !== activeIdx) {
        const dctx = aniDimCanvas.getContext("2d");
        const lctx = aniLitCanvas.getContext("2d");
        dctx.clearRect(0, 0, aniLyricW, aniLyricH);
        lctx.clearRect(0, 0, aniLitCanvas.width, aniLitCanvas.height);
        dctx.textAlign = "left";
        dctx.textBaseline = "top";
        dctx.font = `${aniFontSize}px ${ANI_DISPLAY_FONT}`;
        lctx.textAlign = "left";
        lctx.textBaseline = "top";
        lctx.font = `${aniFontSize}px ${ANI_DISPLAY_FONT}`;

        const linesOut = wrapTextLines(lctx, activeLyric.text, aniLyricMaxW).slice(0, 3);
        cachedAniRowWidths = linesOut.map((ln) => Math.max(8, Math.ceil(lctx.measureText(ln).width)));
        cachedAniTotalW = cachedAniRowWidths.reduce((acc, w) => acc + w, 0) || 1;

        dctx.shadowColor = "rgba(0, 0, 0, 0.55)";
        dctx.shadowBlur = 10;
        dctx.shadowOffsetY = 2;
        dctx.fillStyle = "rgba(255, 255, 255, 0.36)";
        linesOut.forEach((ln, idx) => dctx.fillText(ln, 18, 14 + idx * aniLineH));

        lctx.shadowColor = "rgba(190, 215, 255, 0.78)";
        lctx.shadowBlur = 16;
        lctx.shadowOffsetY = 2;
        lctx.fillStyle = "#ffffff";
        linesOut.forEach((ln, idx) => lctx.fillText(ln, 18, 14 + KARAOKE_SLOT_PAD + idx * (aniLineH + KARAOKE_SLOT_PAD * 2)));
        lctx.shadowColor = "rgba(0, 0, 0, 0.62)";
        lctx.shadowBlur = 6;
        linesOut.forEach((ln, idx) => lctx.fillText(ln, 18, 14 + KARAOKE_SLOT_PAD + idx * (aniLineH + KARAOKE_SLOT_PAD * 2)));
        cachedAniLyricIdx = activeIdx;
      }

      const age = Math.max(0, t - activeLyric.start);
      const rem = Math.max(0, activeLyric.end - t);
      const popIn = easeOutCubic(clamp(age / 0.16, 0, 1));
      const popOut = rem < 0.18 ? clamp(rem / 0.18, 0, 1) : 1;
      const slideY = lerp(10, 0, popIn);
      const baseAlpha = popIn * popOut;
      const revealPxTotal = computeLineRevealPx(activeLyric, t, cachedAniTotalW);

      const drawBaseX = aniLyricX - 18;
      const drawBaseY = aniAnchorTopY + slideY - 14;
      ctx.save();
      ctx.globalAlpha = baseAlpha;
      ctx.drawImage(aniDimCanvas, drawBaseX, drawBaseY);
      let pxAccum = 0;
      for (let rIdx = 0; rIdx < cachedAniRowWidths.length; rIdx += 1) {
        const rowW = cachedAniRowWidths[rIdx];
        const rowReveal = clamp(revealPxTotal - pxAccum, 0, rowW);
        pxAccum += rowW;
        if (rowReveal <= 0.5) break;
        const sliceY = drawBaseY + 14 + rIdx * aniLineH - KARAOKE_SLOT_PAD;
        const sliceH = aniLineH + KARAOKE_SLOT_PAD * 2;
        const fullW = 18 + rowReveal;

        ctx.save();
        ctx.globalAlpha = baseAlpha;
        ctx.beginPath();
        ctx.rect(drawBaseX, sliceY, fullW, sliceH);
        ctx.clip();
        ctx.drawImage(aniLitCanvas, drawBaseX, drawBaseY - KARAOKE_SLOT_PAD * (1 + 2 * rIdx));
        ctx.restore();

        if (rowReveal < rowW - 1) {
          for (const [off, wSpan, aMul] of [[0, 7, 0.65], [7, 7, 0.35], [14, 7, 0.14]]) {
            ctx.save();
            ctx.globalAlpha = baseAlpha * aMul;
            ctx.beginPath();
            ctx.rect(drawBaseX + fullW + off, sliceY, wSpan, sliceH);
            ctx.clip();
            ctx.drawImage(aniLitCanvas, drawBaseX, drawBaseY - KARAOKE_SLOT_PAD * (1 + 2 * rIdx));
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }

    // E1. Batched Two-Layer Diagonal Rain Streaks (fast 2-call stroke rendering at 60 FPS!)
    ctx.save();
    ctx.strokeStyle = "rgba(215, 228, 245, 0.12)";
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    for (let i = 0; i < rainStreaks.length; i += 2) {
      const rs = rainStreaks[i];
      const rx = ((rs.x0 - t * rs.speed * 0.14) % (width + 120) + (width + 120)) % (width + 120) - 60;
      const ry = (rs.y0 + t * rs.speed) % (height + 80) - 40;
      ctx.moveTo(rx + rs.len * 0.14, ry - rs.len);
      ctx.lineTo(rx, ry);
    }
    ctx.stroke();

    ctx.strokeStyle = "rgba(235, 244, 255, 0.22)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 1; i < rainStreaks.length; i += 2) {
      const rs = rainStreaks[i];
      const rx = ((rs.x0 - t * rs.speed * 0.16) % (width + 120) + (width + 120)) % (width + 120) - 60;
      const ry = (rs.y0 + t * (rs.speed * 1.15)) % (height + 80) - 40;
      ctx.moveTo(rx + rs.len * 0.15, ry - rs.len);
      ctx.lineTo(rx, ry);
    }
    ctx.stroke();
    ctx.restore();

    // E2. Varied Realistic Glass Raindrop Sprites + Subtle Wet Trickle Trails for Sliding Drops
    ctx.save();
    for (let i = 0; i < glassDrops.length; i += 1) {
      const gd = glassDrops[i];
      const dx = clamp(gd.x + Math.sin(t * 1.4 + gd.phase) * gd.wobbleAmp, gd.rx + 4, width - gd.rx - 4);
      const dy = ((gd.y0 + t * gd.speed) % (height + 24)) - 12;
      if (dy < 4 || dy > height - 4) continue;

      if (gd.speed > 10) {
        ctx.strokeStyle = "rgba(220, 235, 255, 0.14)";
        ctx.lineWidth = Math.max(1.2, gd.rx * 0.35);
        ctx.beginPath();
        ctx.moveTo(dx - Math.sin(t * 1.4 + gd.phase) * 1.5, Math.max(0, dy - 26));
        ctx.lineTo(dx, dy);
        ctx.stroke();
      }
      const dw = gd.rx * 2.5;
      const dh = gd.ry * 2.5;
      ctx.drawImage(dropSprites[i % 3], dx - dw / 2, dy - dh / 2, dw, dh);
    }
    ctx.restore();

    drawFadeOverlay(ctx, width, height, t, durationSec, "#050608");
  }

  return { drawFrame };
}

function sampleSceneryTone(createCanvas, img) {
  const fallback = {
    r: 245, g: 185, b: 120,
    mr: 170, mg: 125, mb: 85,
    dr: 28, dg: 20, db: 16,
    lum: 0.45,
    keyX: 0.5, keyY: 0.18,
  };
  if (!img) return fallback;
  try {
    const c = createCanvas(20, 20);
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, 20, 20);
    const data = ctx.getImageData(0, 0, 20, 20).data;

    let hiR = 0, hiG = 0, hiB = 0, hiW = 0;
    let midR = 0, midG = 0, midB = 0, midW = 0;
    let loR = 0, loG = 0, loB = 0, loW = 0;
    let sumLum = 0;
    let kxSum = 0, kySum = 0, kWeight = 0;

    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 20; x++) {
        const i = (y * 20 + x) * 4;
        const R = data[i], G = data[i + 1], B = data[i + 2];
        const lum = (0.299 * R + 0.587 * G + 0.114 * B) / 255;
        const maxC = Math.max(R, G, B);
        const minC = Math.min(R, G, B);
        const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
        sumLum += lum;

        // Vibrant key-light highlight color (bright + saturated pixels)
        const wHi = Math.pow(Math.max(0.08, lum), 1.6) * (0.45 + sat * 1.45);
        hiR += R * wHi; hiG += G * wHi; hiB += B * wHi; hiW += wHi;

        // Ambient midtone color across entire scene
        const wMid = 0.35 + sat * 0.85;
        midR += R * wMid; midG += G * wMid; midB += B * wMid; midW += wMid;

        // Deep shadow color (darker pixels)
        const wLo = Math.pow(Math.max(0.08, 1 - lum), 1.8) * (0.4 + sat * 0.9);
        loR += R * wLo; loG += G * wLo; loB += B * wLo; loW += wLo;

        // Light source direction centroid in upper 70% of frame
        if (y < 14) {
          const wk = Math.pow(Math.max(0, lum - 0.15), 2.4);
          if (wk > 0.001) {
            kxSum += ((x + 0.5) / 20) * wk;
            kySum += ((y + 0.5) / 20) * wk;
            kWeight += wk;
          }
        }
      }
    }

    const boostSat = (r, g, b, amt) => {
      const avg = 0.299 * r + 0.587 * g + 0.114 * b;
      return [
        clamp(Math.round(avg + (r - avg) * amt), 0, 255),
        clamp(Math.round(avg + (g - avg) * amt), 0, 255),
        clamp(Math.round(avg + (b - avg) * amt), 0, 255),
      ];
    };

    const [r, g, b] = boostSat(
      Math.min(255, Math.round(lerp(hiR / Math.max(1e-4, hiW), 255, 0.12))),
      Math.min(255, Math.round(lerp(hiG / Math.max(1e-4, hiW), 255, 0.10))),
      Math.min(255, Math.round(lerp(hiB / Math.max(1e-4, hiW), 255, 0.08))),
      1.26
    );
    const [mr, mg, mb] = boostSat(
      Math.round(midR / Math.max(1e-4, midW)),
      Math.round(midG / Math.max(1e-4, midW)),
      Math.round(midB / Math.max(1e-4, midW)),
      1.18
    );
    const rawLoR = loR / Math.max(1e-4, loW);
    const rawLoG = loG / Math.max(1e-4, loW);
    const rawLoB = loB / Math.max(1e-4, loW);
    const dr = clamp(Math.round(rawLoR * 0.45), 6, 90);
    const dg = clamp(Math.round(rawLoG * 0.45), 6, 90);
    const db = clamp(Math.round(rawLoB * 0.45), 8, 105);

    return {
      r, g, b,
      mr, mg, mb,
      dr, dg, db,
      lum: clamp(sumLum / 400, 0.14, 0.88),
      keyX: kWeight > 0.01 ? clamp(kxSum / kWeight, 0.12, 0.88) : 0.5,
      keyY: kWeight > 0.01 ? clamp(kySum / kWeight, 0.06, 0.48) : 0.18,
    };
  } catch {
    return fallback;
  }
}

function createGfxAnimeRenderer({
  createCanvas,
  ctx,
  width,
  height,
  fps = 60,
  layoutMode = "landscape",
  lyrics,
  title,
  artist,
  durationSec,
  bgImage = null,
  hasCustomBg = false,
  thumbImage = null,
  watermark = "",
  animeFrames = [],
  fgFrameCanvas = null,
  audioLevels = null,
}) {
  const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
  const easeOutBack = (x) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };
  const DISPLAY_FONT = `"PoppinsBlack", "PoppinsExtraBold", ${SANS}`;
  const SUB_FONT = `"PoppinsRegular", ${SANS}`;
  const trackTitle = String(title || "Lyrics").trim();
  const trackArtist = String(artist || "Featured Artist").trim();
  const srcBg = hasCustomBg ? bgImage : (bgImage || thumbImage);
  const widgetArt = thumbImage || bgImage;

  const sampleAudio = (t) => {
    if (!audioLevels || !audioLevels.length) {
      return clamp(0.45 + 0.35 * Math.sin(t * 3.1) + 0.2 * Math.sin(t * 7.3), 0.14, 1.0);
    }
    const f = clamp(t * fps, 0, audioLevels.length - 1);
    const i0 = Math.floor(f);
    const i1 = Math.min(audioLevels.length - 1, i0 + 1);
    return lerp(audioLevels[i0], audioLevels[i1], f - i0);
  };

  // 1. Pre-render cinema-graded scenery backdrop + unified scene lighting ONCE
  const sceneTone = sampleSceneryTone(createCanvas, srcBg);
  const bgCanvas = renderGfxSceneBackdrop(createCanvas, srcBg, width, height, layoutMode, sceneTone);
  const sceneGrade = createUnifiedSceneGrade(createCanvas, width, height, sceneTone, {
    gradeAlpha: 0.28, bloomAlpha: 0.24, vignetteAlpha: 0.34,
  });

  // 2. Compute responsive Anime Hero geometry & Lyric Block region for 16:9 / 1:1 / 9:16
  let targetFgH;
  let targetFgW = 0;
  let fgTargetX;
  let fgTargetY;
  let lyricX;
  let lyricCenterY;
  let lyricMaxW;
  let fontSize;

  if (layoutMode === "landscape") {
    targetFgH = Math.round(height * 0.80);
    lyricX = Math.round(width * 0.08);
    lyricCenterY = Math.round(height * 0.56);
    lyricMaxW = Math.round(width * 0.45);
    fontSize = width >= 900 ? 40 : 36;
  } else if (layoutMode === "square") {
    targetFgH = Math.round(height * 0.64);
    lyricX = Math.round(width * 0.075);
    lyricCenterY = Math.round(height * 0.50);
    lyricMaxW = Math.round(width * 0.46);
    fontSize = 38;
  } else {
    // Portrait 9:16: Hiroi bottom-right foreground, lyrics sit cleanly upper-left above/beside her
    targetFgH = Math.round(height * 0.44);
    lyricX = Math.round(width * 0.085);
    lyricCenterY = Math.round(height * 0.34);
    lyricMaxW = Math.round(width * 0.66);
    fontSize = 44;
  }

  const scaledFrames = [];
  if (fgFrameCanvas) {
    targetFgW = fgFrameCanvas.width;
    targetFgH = fgFrameCanvas.height;
  } else if (animeFrames.length) {
    const aspect = animeFrames[0].width / Math.max(1, animeFrames[0].height);
    targetFgW = Math.round(targetFgH * aspect);
    for (const srcF of animeFrames) {
      const fc = createCanvas(targetFgW, targetFgH);
      fc.getContext("2d").drawImage(srcF, 0, 0, targetFgW, targetFgH);
      scaledFrames.push(fc);
    }
  }
  fgTargetX = layoutMode === "portrait" ? width - targetFgW + 18 : width - targetFgW - 10;
  fgTargetY = height - targetFgH + 4;

  // Floating subtle night/ambient motes (sparse cinematic dust like VP7OwZ)
  const motes = Array.from({ length: 14 }, (_, i) => ({
    x0: (i * 193 + 47) % width,
    y0: (i * 137 + 29) % Math.round(height * 0.68),
    r: 1.2 + (i % 3) * 0.7,
    vx: 4 + (i % 3) * 3,
    vy: -3 - (i % 4) * 2.5,
    alpha: 0.25 + (i % 4) * 0.12,
  }));

  const zoomStart = 1.6;
  const zoomDur = 3.8;
  const enterStart = 1.5;
  const enterDur = 2.6;

  // Responsive AG4kOT-style Vinyl Glass Player placement (3.05 : 1 sleek slate glass + glossy emerging vinyl)
  const wScale = layoutMode === "landscape" ? 0.90 : layoutMode === "square" ? 0.82 : 0.96;
  const pCardW = Math.round(354 * wScale);
  const pCardH = Math.round(116 * wScale);
  const pCardR = Math.round(14 * wScale);
  const pCardX = Math.round(width * (layoutMode === "portrait" ? 0.06 : 0.052));
  const pCardY = Math.round(layoutMode === "portrait" ? 56 : layoutMode === "square" ? 28 : 26);
  const discR = Math.round(pCardH * 0.45);
  const pad = Math.round(10 * wScale);
  const artS = pCardH - pad * 2 - Math.round(12 * wScale);
  const artR = Math.round(11 * wScale);

  // Pre-rendered Frosted Slate-Glass Card Base (tinted slightly with blurred album cover tones like glass)
  const cardBaseCanvas = createCanvas(pCardW, pCardH);
  {
    const cctx = cardBaseCanvas.getContext("2d");
    roundedRectPath(cctx, 0, 0, pCardW, pCardH, pCardR);
    cctx.clip();

    if (widgetArt) {
      cctx.save();
      cctx.globalAlpha = 0.24;
      cctx.filter = "blur(18px)";
      drawCoverImage(cctx, widgetArt, -18, -18, pCardW + 36, pCardH + 36);
      cctx.filter = "none";
      cctx.restore();
    }

    const slateGrad = cctx.createLinearGradient(0, 0, pCardW, pCardH);
    slateGrad.addColorStop(0, "rgba(74, 76, 82, 0.86)");
    slateGrad.addColorStop(0.5, "rgba(52, 54, 60, 0.88)");
    slateGrad.addColorStop(1, "rgba(38, 40, 45, 0.92)");
    cctx.fillStyle = slateGrad;
    cctx.fillRect(0, 0, pCardW, pCardH);

    // Soft internal ambient specular glow at top-right like frosted glass
    const topGlow = cctx.createRadialGradient(pCardW * 0.72, pCardH * 0.14, 4, pCardW * 0.72, pCardH * 0.14, pCardW * 0.55);
    topGlow.addColorStop(0, "rgba(255, 255, 255, 0.11)");
    topGlow.addColorStop(1, "rgba(255, 255, 255, 0)");
    cctx.fillStyle = topGlow;
    cctx.fillRect(0, 0, pCardW, pCardH);
  }

  // Pre-rendered Piano-Black Vinyl Base + Grooves + Anisotropic Conic Reflection Wedges (ZERO dark shadow smudges)
  const vinylPad = 12;
  const vinylSize = discR * 2 + vinylPad * 2;
  const vinylVtx = vinylSize / 2;

  const vinylBaseCanvas = createCanvas(vinylSize, vinylSize);
  {
    const vctx = vinylBaseCanvas.getContext("2d");
    const vGrad = vctx.createRadialGradient(vinylVtx, vinylVtx, discR * 0.25, vinylVtx, vinylVtx, discR);
    vGrad.addColorStop(0, "#141519");
    vGrad.addColorStop(0.65, "#090a0d");
    vGrad.addColorStop(0.95, "#15171c");
    vGrad.addColorStop(1, "#060709");
    vctx.fillStyle = vGrad;
    vctx.beginPath();
    vctx.arc(vinylVtx, vinylVtx, discR, 0, Math.PI * 2);
    vctx.fill();

    // Fine concentric vinyl micro-grooves
    vctx.lineWidth = 0.85;
    for (const frac of [0.94, 0.88, 0.82, 0.75, 0.68, 0.61, 0.54, 0.47]) {
      vctx.strokeStyle = frac > 0.85 ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.08)";
      vctx.beginPath();
      vctx.arc(vinylVtx, vinylVtx, discR * frac, 0, Math.PI * 2);
      vctx.stroke();
    }
  }

  const vinylSheenCanvas = createCanvas(vinylSize, vinylSize);
  {
    const sctx = vinylSheenCanvas.getContext("2d");
    sctx.save();
    sctx.beginPath();
    sctx.arc(vinylVtx, vinylVtx, discR - 0.5, 0, Math.PI * 2);
    sctx.clip();
    // Dual opposing light reflection wedges matching AG4kOT's glossy vinyl highlight
    for (const ang of [-Math.PI * 0.30, Math.PI * 0.70]) {
      const wedge = sctx.createRadialGradient(vinylVtx, vinylVtx, discR * 0.38, vinylVtx, vinylVtx, discR);
      wedge.addColorStop(0, "rgba(255, 255, 255, 0)");
      wedge.addColorStop(0.45, "rgba(255, 255, 255, 0.16)");
      wedge.addColorStop(0.85, "rgba(255, 255, 255, 0.22)");
      wedge.addColorStop(1, "rgba(255, 255, 255, 0.04)");
      sctx.fillStyle = wedge;
      sctx.beginPath();
      sctx.moveTo(vinylVtx, vinylVtx);
      sctx.arc(vinylVtx, vinylVtx, discR, ang - 0.34, ang + 0.34);
      sctx.closePath();
      sctx.fill();
    }
    sctx.restore();
  }

  // Pre-rendered Rounded Album Art Sprite for Card Left
  const coverSprite = createCanvas(artS, artS);
  {
    const actx = coverSprite.getContext("2d");
    roundedRectPath(actx, 0, 0, artS, artS, artR);
    actx.clip();
    if (widgetArt) drawCoverImage(actx, widgetArt, 0, 0, artS, artS);
    else drawFallbackArt(actx, 0, 0, artS, artS, "#fbbf24");
  }

  // Precompute stationary lyric layout anchor & line slots so "• •" dots and subtitle NEVER jump or blink
  const lineH = Math.round(fontSize * 1.12);
  let maxWrappedLines = 2;
  ctx.save();
  ctx.font = `${fontSize}px ${DISPLAY_FONT}`;
  for (const l of lyrics) {
    if (!l?.text) continue;
    const n = wrapTextLines(ctx, l.text, lyricMaxW).slice(0, 3).length;
    if (n > maxWrappedLines) maxWrappedLines = n;
  }
  ctx.restore();
  const anchorTopY = clamp(Math.round(lyricCenterY - (maxWrappedLines * lineH) / 2), 68, height - lineH * maxWrappedLines - 72);
  const subFixedY = anchorTopY + maxWrappedLines * lineH + 12;
  const firstLyricStart = lyrics.length ? lyrics[0].start : 0.2;
  const watermarkText = String(watermark || "").trim();

  // Unified Photorealistic Scenery-Matched Anime Compositor (color harmony + rim light + scene-tinted shadow)
  const drawAnimeWithShadow = createGfxCharacterCompositor(createCanvas, sceneTone, targetFgW, targetFgH, {
    contrast: 1.16,
    saturate: 1.08,
    colorMatch: 0.44,
    hueUnify: 0.30,
    shadowStrength: 0.50,
    rimStrength: 0.84,
    castShadowAlpha: 0.46,
  });

  // Offscreen cached lyric block canvases (Dim upcoming + Lit Karaoke active/sung, redrawn ONLY on line change)
  let cachedLyricIdx = -1;
  let cachedRowWidths = [];
  let cachedTotalRowWidth = 1;
  const lyricCacheW = lyricMaxW + 48;
  const lyricCacheH = lineH * 3 + 44;
  const lyricDimCanvas = createCanvas(lyricCacheW, lyricCacheH);
  const lyricLitCanvas = createCanvas(lyricCacheW, lyricCacheH + KARAOKE_SLOT_PAD * 6 + 28);

  function drawVinylGlassWidget(t) {
    const enterRaw = clamp((t - 0.10) / 0.72, 0, 1);
    if (enterRaw <= 0.005) return;

    const widAlpha = easeOutCubic(clamp(enterRaw / 0.55, 0, 1));
    const scalePop = lerp(0.92, 1.0, easeOutBack(enterRaw));
    const enterLiftY = lerp(16, 0, easeOutCubic(enterRaw));
    const floatY = Math.sin(t * 1.35) * 1.4;

    const vinylSlide = easeOutCubic(clamp((t - 0.42) / 1.05, 0, 1));
    // Starts tucked behind card's right edge, glides smoothly out so half vinyl + label edge peek cleanly
    const discCx = lerp(pCardX + pCardW - discR * 0.94, pCardX + pCardW + discR * 0.08, vinylSlide);
    const discCy = pCardY + pCardH * 0.50;

    const audioLevel = sampleAudio(t);
    const beatPulse = clamp((audioLevel - 0.38) / 0.62, 0, 1);

    const cxWidget = pCardX + pCardW * 0.5;
    const cyWidget = pCardY + pCardH * 0.5;

    ctx.save();
    ctx.globalAlpha = widAlpha * 0.98;
    ctx.translate(cxWidget, cyWidget + enterLiftY + floatY);
    ctx.scale(scalePop, scalePop);
    ctx.translate(-cxWidget, -cyWidget);

    // 1. Emerging Spinning Glossy Vinyl Disc (clean crisp disc without dark halo smudges)
    if (vinylSlide > 0.01) {
      ctx.save();
      ctx.translate(discCx, discCy);

      ctx.save();
      ctx.rotate(t * 2.35);
      ctx.drawImage(vinylBaseCanvas, -vinylVtx, -vinylVtx);
      ctx.restore();

      // Anisotropic diagonal studio reflection wedges softly rocking across spinning grooves
      ctx.save();
      ctx.rotate(Math.sin(t * 1.1) * 0.14);
      ctx.drawImage(vinylSheenCanvas, -vinylVtx, -vinylVtx);
      ctx.restore();

      // Crisp metallic outer edge rim
      ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, discR - 0.6, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating Center Album Artwork Label + Spindle Hole
      const lblR = Math.round(discR * 0.37);
      ctx.save();
      ctx.rotate(t * 2.35);
      ctx.beginPath();
      ctx.arc(0, 0, lblR, 0, Math.PI * 2);
      ctx.clip();
      if (widgetArt) drawCoverImage(ctx, widgetArt, -lblR, -lblR, lblR * 2, lblR * 2);
      else drawFallbackArt(ctx, -lblR, -lblR, lblR * 2, lblR * 2, "#fbbf24");
      ctx.restore();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, lblR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#0d0e12";
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2.6, discR * 0.085), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Frosted Slate-Glass Container Card (crisp clean edge, zero blurry dark halo around card)
    ctx.drawImage(cardBaseCanvas, pCardX, pCardY);

    // Clipped inside glass card: Pure Glass Specular Shimmer Sweep (yellow particles removed cleanly)
    ctx.save();
    roundedRectPath(ctx, pCardX, pCardY, pCardW, pCardH, pCardR);
    ctx.clip();

    const sweepCycle = t % 5.6;
    if (sweepCycle < 1.15) {
      const sf = easeInOutSine(sweepCycle / 1.15);
      const swX = lerp(pCardX - pCardW * 0.35, pCardX + pCardW * 1.35, sf);
      ctx.save();
      ctx.translate(swX, pCardY + pCardH * 0.5);
      ctx.rotate(0.38);
      const beam = ctx.createLinearGradient(-44, 0, 44, 0);
      beam.addColorStop(0, "rgba(255, 255, 255, 0)");
      beam.addColorStop(0.5, "rgba(255, 255, 255, 0.13)");
      beam.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = beam;
      ctx.fillRect(-44, -pCardH, 88, pCardH * 2);
      ctx.restore();
    }
    ctx.restore();

    // Fine frosted glass highlight bevel border
    ctx.strokeStyle = "rgba(255, 255, 255, 0.20)";
    ctx.lineWidth = 1.1;
    roundedRectPath(ctx, pCardX + 0.5, pCardY + 0.5, pCardW - 1, pCardH - 1, pCardR);
    ctx.stroke();

    // 3. Rounded Cover Art on Left with Soft Shadow
    const artX = pCardX + pad;
    const artY = pCardY + pad;
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    roundedRectPath(ctx, artX, artY, artS, artS, artR);
    ctx.fillStyle = "#111";
    ctx.fill();
    ctx.restore();
    ctx.drawImage(coverSprite, artX, artY);

    // 4. Crisp Track Title & Artist Metadata
    const mx = artX + artS + Math.round(13 * wScale);
    const mw = pCardX + pCardW - mx - pad;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = `bold ${Math.round(15 * wScale)}px ${SANS}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(ellipsize(ctx, trackTitle, mw), mx, artY + 1);

    ctx.font = `${Math.round(11.5 * wScale)}px ${SUB_FONT}`;
    ctx.fillStyle = "rgba(235, 240, 248, 0.80)";
    ctx.fillText(ellipsize(ctx, trackArtist, mw), mx, artY + Math.round(18.5 * wScale));

    // 5. Dense 46-Bar Audio-Reactive Spectrum Waveform (exact AG4kOT aesthetic!)
    const spCount = 46;
    const spStep = mw / spCount;
    const spBaseY = artY + Math.round(42 * wScale);
    const l1 = 0.22 + 0.56 * (0.5 + 0.5 * Math.sin(t * 1.45));
    const l2 = 0.18 + 0.64 * (0.5 + 0.5 * Math.cos(t * 1.95 + 1.2));
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    for (let i = 0; i < spCount; i += 1) {
      const u = i / (spCount - 1);
      const lobeA = Math.exp(-Math.pow((u - l1) / 0.16, 2));
      const lobeB = Math.exp(-Math.pow((u - l2) / 0.14, 2));
      const ripple = 0.45 + 0.55 * Math.abs(Math.sin(t * 9.5 + i * 0.55) * Math.cos(t * 4.2 - i * 0.28));
      const amp = audioLevel * (0.14 + 0.86 * clamp(lobeA * 0.85 + lobeB * 0.72 + ripple * 0.28, 0, 1));
      const bw = Math.max(1.8, spStep * 0.52);
      const bh = Math.max(bw, Math.round(15 * wScale * amp));
      roundedRectPath(ctx, mx + i * spStep, spBaseY - bh / 2, bw, bh, bw / 2);
      ctx.fill();
    }

    // 6. Full Transport Controls Row (Heart ♡ | Prev | Pause || | Next | Minus ⊖)
    const ctlY = artY + Math.round(64 * wScale);
    const heartX = mx + mw * 0.045;
    const prevX = mx + mw * 0.27;
    const playX = mx + mw * 0.50;
    const nextX = mx + mw * 0.73;
    const minusX = mx + mw * 0.94;

    // Heart Outline Icon with gentle beat pulse
    const hS = (4.8 * wScale) * (1 + beatPulse * 0.14);
    ctx.save();
    ctx.translate(heartX, ctlY);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
    ctx.lineWidth = Math.max(1.2, 1.3 * wScale);
    ctx.beginPath();
    ctx.moveTo(0, hS * 0.78);
    ctx.bezierCurveTo(-hS * 1.35, -hS * 0.05, -hS * 0.95, -hS * 0.98, 0, -hS * 0.35);
    ctx.bezierCurveTo(hS * 0.95, -hS * 0.98, hS * 1.35, -hS * 0.05, 0, hS * 0.78);
    ctx.stroke();
    ctx.restore();

    // Previous Track (|<)
    const trS = 4.2 * wScale;
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.fillRect(prevX - trS * 1.05, ctlY - trS * 0.85, Math.max(1.4, 1.5 * wScale), trS * 1.7);
    ctx.beginPath();
    ctx.moveTo(prevX - trS * 0.7, ctlY);
    ctx.lineTo(prevX + trS * 0.75, ctlY - trS * 0.88);
    ctx.lineTo(prevX + trS * 0.75, ctlY + trS * 0.88);
    ctx.closePath();
    ctx.fill();

    // Center White Pause Circle
    const pRad = Math.round(9.2 * wScale);
    ctx.save();
    ctx.shadowColor = `rgba(255, 255, 255, ${0.22 + beatPulse * 0.22})`;
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(playX, ctlY, pRad, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#34363b";
    roundedRectPath(ctx, playX - pRad * 0.34, ctlY - pRad * 0.42, pRad * 0.23, pRad * 0.84, 1.2);
    ctx.fill();
    roundedRectPath(ctx, playX + pRad * 0.11, ctlY - pRad * 0.42, pRad * 0.23, pRad * 0.84, 1.2);
    ctx.fill();

    // Next Track (>|)
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.beginPath();
    ctx.moveTo(nextX + trS * 0.7, ctlY);
    ctx.lineTo(nextX - trS * 0.75, ctlY - trS * 0.88);
    ctx.lineTo(nextX - trS * 0.75, ctlY + trS * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(nextX + trS * 0.8, ctlY - trS * 0.85, Math.max(1.4, 1.5 * wScale), trS * 1.7);

    // Minus-in-Circle Icon
    const mRad = 4.6 * wScale;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.76)";
    ctx.lineWidth = Math.max(1.1, 1.2 * wScale);
    ctx.beginPath();
    ctx.arc(minusX, ctlY, mRad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(minusX - mRad * 0.48, ctlY);
    ctx.lineTo(minusX + mRad * 0.48, ctlY);
    ctx.stroke();

    // Mini Secondary Row (Device icon bottom-left & Queue bars bottom-right matching AG4kOT)
    const subY = pCardY + pCardH - Math.round(17.5 * wScale);
    ctx.save();
    ctx.globalAlpha = widAlpha * 0.46;
    ctx.strokeStyle = "#ffffff";
    ctx.fillStyle = "#ffffff";
    ctx.lineWidth = Math.max(0.9, 1.0 * wScale);
    const dS = 3.2 * wScale;
    ctx.strokeRect(heartX - dS, subY - dS * 0.65, dS * 2, dS * 1.3);
    for (let q = -1; q <= 1; q += 1) {
      ctx.fillRect(minusX - dS * 1.1, subY + q * (2.2 * wScale) - 0.5, dS * 2.2, Math.max(1, 1.1 * wScale));
    }
    ctx.restore();

    // 7. Smooth 60 FPS Track Progress Scrubber Bar + Softly Glowing Thumb
    const prog = clamp(t / Math.max(0.1, durationSec), 0, 1);
    const barY = pCardY + pCardH - Math.round(8.5 * wScale);
    const barX = pCardX + pad;
    const barW = pCardW - pad * 2;
    const barH = Math.max(2.4, 2.8 * wScale);
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    roundedRectPath(ctx, barX, barY, barW, barH, barH / 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    roundedRectPath(ctx, barX, barY, Math.max(barH, barW * prog), barH, barH / 2);
    ctx.fill();

    ctx.save();
    ctx.shadowColor = "rgba(255, 255, 255, 0.72)";
    ctx.shadowBlur = 7;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(barX + barW * prog, barY + barH / 2, Math.round(3.8 * wScale), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawFrame(t, _dt, fgUpdated = true) {
    // A. Unified World Camera Zoom-Out (1.32x -> 1.00x): anime character is ALREADY part of the scene from t=0!
    const expAlpha = easeOutCubic(clamp(t / 0.55, 0, 1));
    const zoomOutFrac = easeInOutSine(clamp((t - 0.20) / 4.2, 0, 1));
    const postDrift = t > 4.4 ? Math.sin((t - 4.4) * 0.25) * 0.010 : 0;
    const camScale = lerp(1.32, 1.00, zoomOutFrac) + postDrift;
    const camFocusX = lerp(width * 0.55, width * 0.50, zoomOutFrac);
    const camFocusY = lerp(height * 0.44, height * 0.50, zoomOutFrac);

    ctx.fillStyle = "#040508";
    ctx.fillRect(0, 0, width, height);

    const activeFg = fgFrameCanvas || (scaledFrames.length ? scaledFrames[Math.floor(t * 24) % scaledFrames.length] : null);

    // World Space: Background + Realistic Shadow + Scenery-Harmonized Anime zoom out smoothly TOGETHER!
    ctx.save();
    ctx.globalAlpha = lerp(0.18, 1.0, expAlpha);
    ctx.translate(width / 2, height / 2);
    ctx.scale(camScale, camScale);
    ctx.translate(-camFocusX, -camFocusY);
    ctx.drawImage(bgCanvas, 0, 0);

    if (activeFg) {
      drawAnimeWithShadow(ctx, activeFg, fgUpdated, fgTargetX, fgTargetY, -10, 12);
    }
    ctx.restore();

    // Unified cinematic color-grade & atmospheric light-wrap binding background + character into 1 color world
    sceneGrade.apply(ctx, lerp(0.2, 1.0, expAlpha));

    // B. Top-left Dynamic Vinyl Glass Music Player Widget (UI Foreground)
    drawVinylGlassWidget(t);

    // D. Stationary "• •" dots & "<Title>..." + Only Lyric Text Animates (Media 3 fix!)
    const dotsAlpha = easeOutCubic(clamp((t - firstLyricStart + 0.15) / 0.32, 0, 1));
    if (dotsAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = dotsAlpha;
      // Stationary double white dot indicator "• •" (stays completely fixed while lyrics swap below)
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(lyricX + 8, anchorTopY - 24, 5.2, 0, Math.PI * 2);
      ctx.arc(lyricX + 27, anchorTopY - 24, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Stationary Song Title Subtitle ("About You...") cleanly anchored below lyric slot
      const subSize = Math.round(fontSize * 0.46);
      ctx.save();
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = `${subSize}px ${SUB_FONT}`;
      ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
      ctx.fillText(ellipsize(ctx, `${trackTitle}...`, lyricMaxW), lyricX + 2, subFixedY);
      ctx.restore();
      ctx.restore();
    }

    const activeIdx = lyrics.findIndex((l) => t >= l.start && t <= l.end);
    const activeLyric = activeIdx >= 0 ? lyrics[activeIdx] : null;
    if (activeLyric && activeLyric.text) {
      if (cachedLyricIdx !== activeIdx) {
        const dctx = lyricDimCanvas.getContext("2d");
        const lctx = lyricLitCanvas.getContext("2d");
        dctx.clearRect(0, 0, lyricCacheW, lyricCacheH);
        lctx.clearRect(0, 0, lyricLitCanvas.width, lyricLitCanvas.height);

        dctx.textAlign = "left";
        dctx.textBaseline = "top";
        dctx.font = `${fontSize}px ${DISPLAY_FONT}`;

        lctx.textAlign = "left";
        lctx.textBaseline = "top";
        lctx.font = `${fontSize}px ${DISPLAY_FONT}`;

        const linesOut = wrapTextLines(lctx, activeLyric.text, lyricMaxW).slice(0, 3);
        cachedRowWidths = linesOut.map((ln) => Math.max(8, Math.ceil(lctx.measureText(ln).width)));
        cachedTotalRowWidth = cachedRowWidths.reduce((acc, w) => acc + w, 0) || 1;

        // Upcoming / un-sung base text (translucent muted white)
        dctx.shadowColor = "rgba(0, 0, 0, 0.52)";
        dctx.shadowBlur = 10;
        dctx.shadowOffsetY = 2;
        dctx.fillStyle = "rgba(255, 255, 255, 0.36)";
        linesOut.forEach((ln, idx) => {
          dctx.fillText(ln, 18, 14 + idx * lineH);
        });

        // Active / sung text (crisp bright white + scenery-matched ambient glow)
        lctx.shadowColor = `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.80)`;
        lctx.shadowBlur = 16;
        lctx.shadowOffsetY = 2;
        lctx.fillStyle = "#ffffff";
        linesOut.forEach((ln, idx) => {
          lctx.fillText(ln, 18, 14 + KARAOKE_SLOT_PAD + idx * (lineH + KARAOKE_SLOT_PAD * 2));
        });
        // Crisp second pass so letters stay razor sharp over bloom
        lctx.shadowColor = "rgba(0, 0, 0, 0.58)";
        lctx.shadowBlur = 6;
        linesOut.forEach((ln, idx) => {
          lctx.fillText(ln, 18, 14 + KARAOKE_SLOT_PAD + idx * (lineH + KARAOKE_SLOT_PAD * 2));
        });

        cachedLyricIdx = activeIdx;
      }

      const age = Math.max(0, t - activeLyric.start);
      const rem = Math.max(0, activeLyric.end - t);
      const popIn = easeOutCubic(clamp(age / 0.16, 0, 1));
      const popOut = rem < 0.18 ? clamp(rem / 0.18, 0, 1) : 1;
      const slideY = lerp(10, 0, popIn);
      const baseAlpha = popIn * popOut;
      const revealPxTotal = computeLineRevealPx(activeLyric, t, cachedTotalRowWidth);

      const drawBaseX = lyricX - 18;
      const drawBaseY = anchorTopY + slideY - 14;

      ctx.save();
      ctx.globalAlpha = baseAlpha;
      ctx.drawImage(lyricDimCanvas, drawBaseX, drawBaseY);

      let pxAccum = 0;
      for (let rIdx = 0; rIdx < cachedRowWidths.length; rIdx += 1) {
        const rowW = cachedRowWidths[rIdx];
        const rowReveal = clamp(revealPxTotal - pxAccum, 0, rowW);
        pxAccum += rowW;
        if (rowReveal <= 0.5) break;

        const sliceY = drawBaseY + 14 + rIdx * lineH - KARAOKE_SLOT_PAD;
        const sliceH = lineH + KARAOKE_SLOT_PAD * 2;
        const fullW = 18 + rowReveal;

        // Solid lit portion of current row
        ctx.save();
        ctx.globalAlpha = baseAlpha;
        ctx.beginPath();
        ctx.rect(drawBaseX, sliceY, fullW, sliceH);
        ctx.clip();
        ctx.drawImage(lyricLitCanvas, drawBaseX, drawBaseY - KARAOKE_SLOT_PAD * (1 + 2 * rIdx));
        ctx.restore();

        // Smooth feathered 18px karaoke transition edge while row is actively sweeping
        if (rowReveal < rowW - 1) {
          for (const [off, wSpan, aMul] of [[0, 7, 0.65], [7, 7, 0.35], [14, 7, 0.14]]) {
            ctx.save();
            ctx.globalAlpha = baseAlpha * aMul;
            ctx.beginPath();
            ctx.rect(drawBaseX + fullW + off, sliceY, wSpan, sliceH);
            ctx.clip();
            ctx.drawImage(lyricLitCanvas, drawBaseX, drawBaseY - KARAOKE_SLOT_PAD * (1 + 2 * rIdx));
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }

    // E. Subtle Bottom Watermark (e.g. "@agus")
    if (watermarkText) {
      const wmAlpha = easeOutCubic(clamp((t - 0.25) / 0.6, 0, 1));
      if (wmAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = wmAlpha * 0.78;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        const wmSize = layoutMode === "portrait" ? 19 : 16;
        ctx.font = `${wmSize}px ${SUB_FONT}`;
        ctx.shadowColor = "rgba(0, 0, 0, 0.78)";
        ctx.shadowBlur = 7;
        ctx.fillStyle = "#ffffff";
        ctx.fillText(ellipsize(ctx, watermarkText, Math.round(width * 0.72)), width / 2, height - 16);
        ctx.restore();
      }
    }

    if (t > durationSec - 0.6) {
      ctx.globalAlpha = clamp((t - (durationSec - 0.6)) / 0.6, 0, 1);
      ctx.fillStyle = "#040508";
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    }
  }

  return { drawFrame };
}

function sampleAudioAt(audioLevels, fps, t) {
  if (!audioLevels || !audioLevels.length) {
    return clamp(0.45 + 0.35 * Math.sin(t * 3.1) + 0.2 * Math.sin(t * 7.3), 0.14, 1.0);
  }
  const f = clamp(t * fps, 0, audioLevels.length - 1);
  const i0 = Math.floor(f);
  const i1 = Math.min(audioLevels.length - 1, i0 + 1);
  return lerp(audioLevels[i0], audioLevels[i1], f - i0);
}

function renderGfxSceneBackdrop(createCanvas, srcBg, width, height, layoutMode, sceneTone = null) {
  const tone = sceneTone || sampleSceneryTone(createCanvas, srcBg);
  const bgCanvas = createCanvas(width, height);
  const bctx = bgCanvas.getContext("2d");
  if (srcBg) {
    bctx.save();
    bctx.filter = "contrast(1.14) saturate(1.18) brightness(0.95)";
    drawCoverImage(bctx, srcBg, 0, 0, width, height);
    bctx.filter = "none";
    bctx.restore();
  } else {
    const sky = bctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#17253b");
    sky.addColorStop(0.65, "#253143");
    sky.addColorStop(1, "#0d1117");
    bctx.fillStyle = sky;
    bctx.fillRect(0, 0, width, height);
  }

  // Directional atmospheric light bloom anchored to the scenery's natural light source
  bctx.save();
  bctx.globalCompositeOperation = "screen";
  const kx = width * (tone.keyX ?? 0.5);
  const ky = height * (tone.keyY ?? 0.18);
  const bloom = bctx.createRadialGradient(kx, ky, Math.min(width, height) * 0.04, kx, ky, Math.max(width, height) * 0.68);
  bloom.addColorStop(0, `rgba(${tone.r}, ${tone.g}, ${tone.b}, 0.24)`);
  bloom.addColorStop(0.45, `rgba(${tone.r}, ${tone.g}, ${tone.b}, 0.09)`);
  bloom.addColorStop(1, "rgba(0, 0, 0, 0)");
  bctx.fillStyle = bloom;
  bctx.fillRect(0, 0, width, height);
  bctx.restore();

  // Deep shadow-tinted readability scrim so white lyrics stay crisp without muddy gray wash
  const sr = Math.round((tone.dr ?? 12) * 0.35);
  const sg = Math.round((tone.dg ?? 12) * 0.35);
  const sb = Math.round((tone.db ?? 18) * 0.35);
  if (layoutMode === "portrait") {
    const vg = bctx.createLinearGradient(0, 0, 0, height * 0.68);
    vg.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, 0.50)`);
    vg.addColorStop(0.55, `rgba(${sr}, ${sg}, ${sb}, 0.26)`);
    vg.addColorStop(1, "rgba(0, 0, 0, 0)");
    bctx.fillStyle = vg;
    bctx.fillRect(0, 0, width, height);
  } else {
    const hg = bctx.createLinearGradient(0, 0, width * 0.68, 0);
    hg.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, 0.54)`);
    hg.addColorStop(0.75, `rgba(${sr}, ${sg}, ${sb}, 0.18)`);
    hg.addColorStop(1, "rgba(0, 0, 0, 0)");
    bctx.fillStyle = hg;
    bctx.fillRect(0, 0, width, height);
  }

  // Subtle cinematic edge vignette
  const vig = bctx.createRadialGradient(
    width * 0.54, height * 0.46, Math.min(width, height) * 0.22,
    width * 0.50, height * 0.50, Math.max(width, height) * 0.78
  );
  vig.addColorStop(0, "rgba(0, 0, 0, 0)");
  vig.addColorStop(0.68, "rgba(0, 0, 0, 0.08)");
  vig.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, 0.46)`);
  bctx.fillStyle = vig;
  bctx.fillRect(0, 0, width, height);
  return bgCanvas;
}

function createUnifiedSceneGrade(createCanvas, width, height, sceneTone, opts = {}) {
  const tone = sceneTone || { r: 245, g: 185, b: 120, mr: 170, mg: 125, mb: 85, dr: 24, dg: 18, db: 14, keyX: 0.5, keyY: 0.18 };
  const keyX = opts.keyX ?? tone.keyX ?? 0.5;
  const keyY = opts.keyY ?? tone.keyY ?? 0.18;
  const gradeAlpha = opts.gradeAlpha ?? 0.28;
  const bloomAlpha = opts.bloomAlpha ?? 0.22;
  const vignetteAlpha = opts.vignetteAlpha ?? 0.36;

  // Pre-render soft-light unified color-grading canvas ONCE (0ms per frame to build!)
  const gradeCanvas = createCanvas(width, height);
  {
    const gctx = gradeCanvas.getContext("2d");
    const kx = width * keyX;
    const ky = height * keyY;
    const gg = gctx.createRadialGradient(kx, ky, Math.min(width, height) * 0.05, width * 0.5, height * 0.5, Math.max(width, height) * 0.85);
    gg.addColorStop(0, `rgb(${Math.min(255, Math.round(lerp(tone.r, 255, 0.25)))}, ${Math.min(255, Math.round(lerp(tone.g, 255, 0.22)))}, ${Math.min(255, Math.round(lerp(tone.b, 255, 0.18)))})`);
    gg.addColorStop(0.55, `rgb(${tone.mr ?? tone.r}, ${tone.mg ?? tone.g}, ${tone.mb ?? tone.b})`);
    gg.addColorStop(1, `rgb(${tone.dr ?? 18}, ${tone.dg ?? 18}, ${tone.db ?? 24})`);
    gctx.fillStyle = gg;
    gctx.fillRect(0, 0, width, height);
  }

  // Pre-render atmospheric directional light-wrap haze ONCE
  const bloomCanvas = createCanvas(width, height);
  {
    const bctx = bloomCanvas.getContext("2d");
    const kx = width * keyX;
    const ky = height * keyY;
    const bg = bctx.createRadialGradient(kx, ky, 10, kx, ky, Math.max(width, height) * 0.65);
    bg.addColorStop(0, `rgba(${tone.r}, ${tone.g}, ${tone.b}, 0.72)`);
    bg.addColorStop(0.40, `rgba(${tone.r}, ${tone.g}, ${tone.b}, 0.22)`);
    bg.addColorStop(1, "rgba(0, 0, 0, 0)");
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, width, height);
  }

  // Pre-render subtle filmic edge vignette ONCE
  const vigCanvas = createCanvas(width, height);
  {
    const vctx = vigCanvas.getContext("2d");
    const sr = Math.round((tone.dr ?? 12) * 0.28);
    const sg = Math.round((tone.dg ?? 12) * 0.28);
    const sb = Math.round((tone.db ?? 18) * 0.28);
    const vg = vctx.createRadialGradient(
      width * 0.5, height * 0.46, Math.min(width, height) * 0.26,
      width * 0.5, height * 0.50, Math.max(width, height) * 0.80
    );
    vg.addColorStop(0, "rgba(0, 0, 0, 0)");
    vg.addColorStop(0.68, "rgba(0, 0, 0, 0.06)");
    vg.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, ${vignetteAlpha})`);
    vctx.fillStyle = vg;
    vctx.fillRect(0, 0, width, height);
  }

  return {
    apply(ctx, intensity = 1) {
      if (intensity <= 0.01) return;
      ctx.save();
      if (gradeAlpha > 0.005) {
        ctx.globalCompositeOperation = "soft-light";
        ctx.globalAlpha = gradeAlpha * intensity;
        ctx.drawImage(gradeCanvas, 0, 0);
      }
      if (bloomAlpha > 0.005) {
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = bloomAlpha * intensity;
        ctx.drawImage(bloomCanvas, 0, 0);
      }
      if (vignetteAlpha > 0.005) {
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = intensity;
        ctx.drawImage(vigCanvas, 0, 0);
      }
      ctx.restore();
    },
  };
}

function createGfxCharacterCompositor(createCanvas, sceneTone, targetFgW, targetFgH, opts = {}) {
  const tone = sceneTone || { r: 245, g: 185, b: 120, mr: 170, mg: 125, mb: 85, dr: 24, dg: 18, db: 14, lum: 0.45, keyX: 0.5, keyY: 0.18 };
  const fgGradedCanvas = targetFgW > 0 && targetFgH > 0 ? createCanvas(targetFgW, targetFgH) : null;
  const fgShScale = 0.5;
  const fgShPad = 24;
  const sw = Math.max(1, Math.round(targetFgW * fgShScale));
  const sh = Math.max(1, Math.round(targetFgH * fgShScale));
  const fgShadowCanvas = targetFgW > 0 && targetFgH > 0
    ? createCanvas(sw + fgShPad * 2, sh + fgShPad * 2)
    : null;
  const fgShadowTint = targetFgW > 0 && targetFgH > 0 ? createCanvas(sw, sh) : null;
  const fgRimCanvas = targetFgW > 0 && targetFgH > 0 ? createCanvas(sw, sh) : null;

  const contrast = opts.contrast ?? 1.15;
  const saturate = opts.saturate ?? 1.08;
  const autoBright = lerp(0.84, 1.03, clamp(((tone.lum ?? 0.45) - 0.16) / 0.56, 0, 1));
  const brightness = opts.brightness ?? autoBright;
  const colorMatch = opts.colorMatch ?? 0.44;
  const hueUnify = opts.hueUnify ?? 0.30;
  const shadowStrength = opts.shadowStrength ?? 0.52;
  const rimStrength = opts.rimStrength ?? 0.80;
  const keyX = opts.keyX ?? clamp(tone.keyX ?? 0.35, 0.05, 0.95);
  const keyY = opts.keyY ?? clamp(tone.keyY ?? 0.14, 0.02, 0.55);
  const rimDx = opts.rimDx ?? Math.round((0.5 - keyX) * 8);
  const rimDy = opts.rimDy ?? Math.round(clamp((0.45 - keyY) * 10, 2, 6));
  const bottomFade = opts.bottomFade ?? 0;
  const castShadowAlpha = opts.castShadowAlpha ?? 0.54;

  const envR = Math.round(lerp(tone.mr ?? tone.r, tone.r, 0.48));
  const envG = Math.round(lerp(tone.mg ?? tone.g, tone.g, 0.48));
  const envB = Math.round(lerp(tone.mb ?? tone.b, tone.b, 0.48));
  const rimR = Math.min(255, Math.round(lerp(tone.r, 255, 0.40)));
  const rimG = Math.min(255, Math.round(lerp(tone.g, 255, 0.36)));
  const rimB = Math.min(255, Math.round(lerp(tone.b, 255, 0.30)));
  const dr = tone.dr ?? 22;
  const dg = tone.dg ?? 18;
  const db = tone.db ?? 24;

  let hasFgShadow = false;
  let lastFgRef = null;

  function renderGraded(activeFg) {
    const gCtx = fgGradedCanvas.getContext("2d");
    gCtx.clearRect(0, 0, targetFgW, targetFgH);

    // 1. Base character with filmic contrast & scene-matched exposure
    gCtx.save();
    gCtx.globalCompositeOperation = "source-over";
    gCtx.filter = `contrast(${contrast.toFixed(2)}) saturate(${saturate.toFixed(2)}) brightness(${brightness.toFixed(2)})`;
    gCtx.drawImage(activeFg, 0, 0, targetFgW, targetFgH);
    gCtx.filter = "none";
    gCtx.restore();

    // 2. Multiply ambient scene color temperature (preserves crisp ink lineart while tinting whites/skin/hair)
    if (colorMatch > 0.01) {
      gCtx.save();
      gCtx.globalCompositeOperation = "multiply";
      gCtx.globalAlpha = colorMatch;
      gCtx.fillStyle = `rgb(${envR}, ${envG}, ${envB})`;
      gCtx.fillRect(0, 0, targetFgW, targetFgH);
      gCtx.restore();
    }

    // 3. Hue unification pass so character shares ONE cohesive color palette with the background
    if (hueUnify > 0.01) {
      gCtx.save();
      gCtx.globalCompositeOperation = "color";
      gCtx.globalAlpha = hueUnify;
      gCtx.fillStyle = `rgb(${tone.r}, ${tone.g}, ${tone.b})`;
      gCtx.fillRect(0, 0, targetFgW, targetFgH);
      gCtx.restore();
    }

    // 4. 3D directional ambient shading (light side clear -> opposite shadow side deepened into scene shadow tone)
    if (shadowStrength > 0.01) {
      gCtx.save();
      gCtx.globalCompositeOperation = "multiply";
      const lx0 = targetFgW * keyX;
      const ly0 = targetFgH * keyY;
      const lx1 = targetFgW * (1 - keyX * 0.65);
      const ly1 = targetFgH * 0.96;
      const shadeG = gCtx.createLinearGradient(lx0, ly0, lx1, ly1);
      shadeG.addColorStop(0, "rgba(255, 255, 255, 0)");
      shadeG.addColorStop(0.45, `rgba(${Math.round(lerp(255, dr, 0.35))}, ${Math.round(lerp(255, dg, 0.35))}, ${Math.round(lerp(255, db, 0.35))}, ${(shadowStrength * 0.45).toFixed(2)})`);
      shadeG.addColorStop(1, `rgba(${dr}, ${dg}, ${db}, ${shadowStrength.toFixed(2)})`);
      gCtx.fillStyle = shadeG;
      gCtx.fillRect(0, 0, targetFgW, targetFgH);
      gCtx.restore();
    }

    // 5. Optional bottom grounding fade (blends lower legs/coat into dark atmosphere)
    if (bottomFade > 0.01) {
      gCtx.save();
      gCtx.globalCompositeOperation = "multiply";
      const botG = gCtx.createLinearGradient(0, targetFgH * 0.56, 0, targetFgH);
      botG.addColorStop(0, "rgba(255, 255, 255, 0)");
      botG.addColorStop(1, `rgba(${Math.round(dr * 0.4)}, ${Math.round(dg * 0.4)}, ${Math.round(db * 0.4)}, ${bottomFade.toFixed(2)})`);
      gCtx.fillStyle = botG;
      gCtx.fillRect(0, 0, targetFgW, targetFgH);
      gCtx.restore();
    }

    // 6. Pixel-accurate directional edge rim light + soft key-light wrap (Screen blend)
    if (rimStrength > 0.01 && fgRimCanvas) {
      const rCtx = fgRimCanvas.getContext("2d");
      rCtx.clearRect(0, 0, sw, sh);
      rCtx.globalCompositeOperation = "source-over";
      rCtx.drawImage(activeFg, 0, 0, sw, sh);
      rCtx.globalCompositeOperation = "source-in";
      rCtx.fillStyle = `rgb(${rimR}, ${rimG}, ${rimB})`;
      rCtx.fillRect(0, 0, sw, sh);
      rCtx.globalCompositeOperation = "destination-out";
      rCtx.drawImage(activeFg, rimDx, rimDy, sw, sh);
      rCtx.globalCompositeOperation = "source-over";

      gCtx.save();
      gCtx.globalCompositeOperation = "screen";
      gCtx.globalAlpha = rimStrength;
      gCtx.filter = "blur(2.5px)";
      gCtx.drawImage(fgRimCanvas, 0, 0, targetFgW, targetFgH);
      gCtx.filter = "none";

      // Soft directional key light wrapping onto face/hair from light source side
      const keyGlow = gCtx.createRadialGradient(
        targetFgW * keyX, targetFgH * keyY, targetFgW * 0.02,
        targetFgW * keyX, targetFgH * Math.min(0.45, keyY + 0.14), targetFgW * 0.68
      );
      keyGlow.addColorStop(0, `rgba(${rimR}, ${rimG}, ${rimB}, ${(0.28 * rimStrength).toFixed(2)})`);
      keyGlow.addColorStop(0.55, `rgba(${tone.r}, ${tone.g}, ${tone.b}, ${(0.10 * rimStrength).toFixed(2)})`);
      keyGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      gCtx.globalAlpha = 1;
      gCtx.fillStyle = keyGlow;
      gCtx.fillRect(0, 0, targetFgW, targetFgH);
      gCtx.restore();
    }

    // 7. Re-mask cleanly to exact antialiased character silhouette (ZERO bleed outside character!)
    gCtx.save();
    gCtx.globalCompositeOperation = "destination-in";
    gCtx.globalAlpha = 1;
    gCtx.drawImage(activeFg, 0, 0, targetFgW, targetFgH);
    gCtx.restore();

    // 8. Scene-tinted realistic soft cast shadow (0.5x buffer)
    const tCtx = fgShadowTint.getContext("2d");
    tCtx.clearRect(0, 0, sw, sh);
    tCtx.globalCompositeOperation = "source-over";
    tCtx.drawImage(activeFg, 0, 0, sw, sh);
    tCtx.globalCompositeOperation = "source-in";
    tCtx.fillStyle = `rgba(${Math.round(dr * 0.3)}, ${Math.round(dg * 0.3)}, ${Math.round(db * 0.3)}, ${castShadowAlpha.toFixed(2)})`;
    tCtx.fillRect(0, 0, sw, sh);
    tCtx.globalCompositeOperation = "source-over";

    const sCtx = fgShadowCanvas.getContext("2d");
    sCtx.clearRect(0, 0, fgShadowCanvas.width, fgShadowCanvas.height);
    sCtx.save();
    sCtx.filter = "blur(9px)";
    sCtx.drawImage(fgShadowTint, fgShPad, fgShPad);
    sCtx.filter = "none";
    sCtx.restore();
    hasFgShadow = true;
    lastFgRef = activeFg;
  }

  function updateAndDraw(ctx, activeFg, fgUpdated, x, y, offX = -12, offY = 14) {
    if (!activeFg || !fgGradedCanvas || !fgShadowCanvas || !fgShadowTint) return;
    if (fgUpdated || !hasFgShadow || lastFgRef !== activeFg) {
      renderGraded(activeFg);
    }
    if (hasFgShadow && castShadowAlpha > 0.01) {
      ctx.drawImage(
        fgShadowCanvas,
        x + offX - fgShPad / fgShScale,
        y + offY - fgShPad / fgShScale,
        fgShadowCanvas.width / fgShScale,
        fgShadowCanvas.height / fgShScale
      );
    }
    ctx.drawImage(fgGradedCanvas, x, y);
  }

  updateAndDraw.getGradedCanvas = (activeFg, forceRefresh = false) => {
    if (!activeFg || !fgGradedCanvas) return activeFg;
    if (forceRefresh || !hasFgShadow || lastFgRef !== activeFg) renderGraded(activeFg);
    return fgGradedCanvas;
  };

  return updateAndDraw;
}

function createGfxAnime2Renderer({
  createCanvas,
  ctx,
  width,
  height,
  fps = 60,
  layoutMode = "landscape",
  lyrics,
  title,
  artist,
  durationSec,
  bgImage = null,
  hasCustomBg = false,
  thumbImage = null,
  watermark = "",
  fgFrameCanvas = null,
  audioLevels = null,
}) {
  const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
  const easeOutBack = (x) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };
  const DISPLAY_FONT = `"PoppinsBlack", "PoppinsExtraBold", ${SANS}`;
  const SUB_FONT = `"PoppinsRegular", ${SANS}`;
  const trackTitle = String(title || "Lyrics").trim();
  const trackArtist = String(artist || "Featured Artist").trim();
  const srcBg = hasCustomBg ? bgImage : (bgImage || thumbImage);
  const widgetArt = thumbImage || bgImage;
  const sceneTone = sampleSceneryTone(createCanvas, srcBg);
  const accentCss = `rgb(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b})`;
  const bgCanvas = renderGfxSceneBackdrop(createCanvas, srcBg, width, height, layoutMode, sceneTone);
  const sceneGrade = createUnifiedSceneGrade(createCanvas, width, height, sceneTone, {
    gradeAlpha: 0.28, bloomAlpha: 0.24, vignetteAlpha: 0.34,
  });

  // Geometry for flipped anime character anchored cleanly bottom-right (aspect 708/1070)
  const targetFgW = fgFrameCanvas ? fgFrameCanvas.width : Math.round(height * 0.55);
  const targetFgH = fgFrameCanvas ? fgFrameCanvas.height : Math.round(height * 0.84);
  const fgTargetX = layoutMode === "portrait" ? width - targetFgW + 14 : width - targetFgW - 6;
  const fgTargetY = height - targetFgH + 4;

  let lyricX, lyricCenterY, lyricMaxW, fontSize;
  if (layoutMode === "landscape") {
    lyricX = Math.round(width * 0.068);
    lyricCenterY = Math.round(height * 0.59);
    lyricMaxW = Math.round(width * 0.45);
    fontSize = width >= 900 ? 39 : 35;
  } else if (layoutMode === "square") {
    lyricX = Math.round(width * 0.070);
    lyricCenterY = Math.round(height * 0.53);
    lyricMaxW = Math.round(width * 0.46);
    fontSize = 37;
  } else {
    lyricX = Math.round(width * 0.080);
    lyricCenterY = Math.round(height * 0.36);
    lyricMaxW = Math.round(width * 0.68);
    fontSize = 43;
  }

  // 3D Perspective Floating Glass Music Card geometry (upper-left hero card + side GFX beside anime)
  const wScale = layoutMode === "landscape" ? 0.92 : layoutMode === "square" ? 0.84 : 0.96;
  const cardW = Math.round(356 * wScale);
  const cardH = Math.round(126 * wScale);
  const cardR = Math.round(16 * wScale);
  const cardX = Math.round(width * (layoutMode === "portrait" ? 0.065 : 0.055));
  const cardY = Math.round(layoutMode === "portrait" ? 54 : 30);
  const pad = Math.round(11 * wScale);
  const artS = Math.round(76 * wScale);
  const artR = Math.round(12 * wScale);

  // Pre-rendered Frosted 3D Glass Card Face (translucent slate glass tinted with blurred album cover + bevel rim)
  const cardFaceCanvas = createCanvas(cardW, cardH);
  {
    const cctx = cardFaceCanvas.getContext("2d");
    roundedRectPath(cctx, 0, 0, cardW, cardH, cardR);
    cctx.clip();
    if (widgetArt) {
      cctx.save();
      cctx.globalAlpha = 0.28;
      cctx.filter = "blur(20px)";
      drawCoverImage(cctx, widgetArt, -18, -18, cardW + 36, cardH + 36);
      cctx.filter = "none";
      cctx.restore();
    }
    const g = cctx.createLinearGradient(0, 0, cardW, cardH);
    g.addColorStop(0, "rgba(62, 66, 78, 0.86)");
    g.addColorStop(0.5, "rgba(38, 42, 52, 0.88)");
    g.addColorStop(1, "rgba(24, 27, 35, 0.92)");
    cctx.fillStyle = g;
    cctx.fillRect(0, 0, cardW, cardH);

    // Subtle top-left glass specular edge sheen
    const sheen = cctx.createLinearGradient(0, 0, cardW * 0.6, cardH * 0.4);
    sheen.addColorStop(0, `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.16)`);
    sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
    cctx.fillStyle = sheen;
    cctx.fillRect(0, 0, cardW, cardH);
  }

  // Pre-rendered Pop-Out 3D Album Cover Sprite
  const coverSprite = createCanvas(artS, artS);
  {
    const actx = coverSprite.getContext("2d");
    roundedRectPath(actx, 0, 0, artS, artS, artR);
    actx.clip();
    if (widgetArt) drawCoverImage(actx, widgetArt, 0, 0, artS, artS);
    else drawFallbackArt(actx, 0, 0, artS, artS, accentCss);
  }

  // Stationary lyric dots + karaoke sweep controller
  const lineH = Math.round(fontSize * 1.12);
  let maxWrappedLines = 2;
  ctx.save();
  ctx.font = `${fontSize}px ${DISPLAY_FONT}`;
  for (const l of lyrics) {
    if (!l?.text) continue;
    const n = wrapTextLines(ctx, l.text, lyricMaxW).slice(0, 3).length;
    if (n > maxWrappedLines) maxWrappedLines = n;
  }
  ctx.restore();
  const anchorTopY = clamp(Math.round(lyricCenterY - (maxWrappedLines * lineH) / 2), 68, height - lineH * maxWrappedLines - 72);
  const subFixedY = anchorTopY + maxWrappedLines * lineH + 12;
  const firstLyricStart = lyrics.length ? lyrics[0].start : 0.2;
  const watermarkText = String(watermark || "").trim();

  let cachedLyricIdx = -1;
  let cachedRowWidths = [];
  let cachedTotalRowWidth = 1;
  const lyricCacheW = lyricMaxW + 48;
  const lyricCacheH = lineH * 3 + 44;
  const lyricDimCanvas = createCanvas(lyricCacheW, lyricCacheH);
  const lyricLitCanvas = createCanvas(lyricCacheW, lyricCacheH + KARAOKE_SLOT_PAD * 6 + 28);

  const drawAnimeWithShadow = createGfxCharacterCompositor(createCanvas, sceneTone, targetFgW, targetFgH);

  function draw3DGlassCard(t, audioLevel) {
    const enterRaw = clamp((t - 0.10) / 0.78, 0, 1);
    if (enterRaw <= 0.005) return;

    const widAlpha = easeOutCubic(clamp(enterRaw / 0.55, 0, 1));
    const popScale = lerp(0.90, 1.0, easeOutBack(enterRaw));
    const floatY = Math.sin(t * 1.25) * 2.2;
    const beatPulse = clamp((audioLevel - 0.35) / 0.65, 0, 1);

    // Subtle 3D perspective skew tilting card cleanly in space
    const skewY = -0.028 + Math.sin(t * 0.92) * 0.011;
    const skewX = 0.018 + Math.cos(t * 0.78) * 0.008;
    const cx = cardX + cardW * 0.5;
    const cy = cardY + cardH * 0.5;

    ctx.save();
    ctx.globalAlpha = widAlpha;
    ctx.translate(cx, cy + floatY);
    ctx.scale(popScale, popScale);
    ctx.transform(1, skewY, skewX, 1, 0, 0);
    ctx.translate(-cx, -cy);

    // 1. 3D Extruded Back Glass Slab (physical card thickness + side highlight bevel)
    const extX = 6;
    const extY = 7;
    ctx.fillStyle = "rgba(18, 22, 32, 0.78)";
    roundedRectPath(ctx, cardX + extX, cardY + extY, cardW, cardH, cardR);
    ctx.fill();
    ctx.strokeStyle = `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.42)`;
    ctx.lineWidth = 1.2;
    roundedRectPath(ctx, cardX + extX + 0.5, cardY + extY + 0.5, cardW - 1, cardH - 1, cardR);
    ctx.stroke();

    // 2. Main Frosted 3D Card Face + Diagonal Specular Sweep
    ctx.drawImage(cardFaceCanvas, cardX, cardY);
    ctx.save();
    roundedRectPath(ctx, cardX, cardY, cardW, cardH, cardR);
    ctx.clip();
    const sweepCycle = t % 5.2;
    if (sweepCycle < 1.1) {
      const sf = easeInOutSine(sweepCycle / 1.1);
      const swX = lerp(cardX - cardW * 0.35, cardX + cardW * 1.35, sf);
      ctx.save();
      ctx.translate(swX, cardY + cardH * 0.5);
      ctx.rotate(0.40);
      const beam = ctx.createLinearGradient(-42, 0, 42, 0);
      beam.addColorStop(0, "rgba(255, 255, 255, 0)");
      beam.addColorStop(0.5, "rgba(255, 255, 255, 0.16)");
      beam.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = beam;
      ctx.fillRect(-42, -cardH, 84, cardH * 2);
      ctx.restore();
    }
    ctx.restore();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.lineWidth = 1.2;
    roundedRectPath(ctx, cardX + 0.5, cardY + 0.5, cardW - 1, cardH - 1, cardR);
    ctx.stroke();

    // 3. Elevated Pop-Out 3D Cover Art (-4px, -4px parallax layer above glass slab!)
    const artX = cardX + pad - 4;
    const artY = cardY + pad - 4;
    ctx.fillStyle = `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.28)`;
    roundedRectPath(ctx, artX + 4, artY + 4, artS, artS, artR);
    ctx.fill();
    ctx.drawImage(coverSprite, artX, artY);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
    ctx.lineWidth = 1;
    roundedRectPath(ctx, artX + 0.5, artY + 0.5, artS - 1, artS - 1, artR);
    ctx.stroke();

    // 4. Mini Spinning Disc Accent Badge + "HI-RES 3D" pill in top-right of card
    const miniR = Math.round(11 * wScale);
    const miniCx = cardX + cardW - pad - miniR - 1;
    const miniCy = cardY + pad + miniR;
    ctx.save();
    ctx.translate(miniCx, miniCy);
    ctx.rotate(t * 2.5);
    ctx.fillStyle = "#0e1016";
    ctx.beginPath();
    ctx.arc(0, 0, miniR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.72)`;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, miniR * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = accentCss;
    ctx.fill();
    ctx.fillStyle = "#0e1016";
    ctx.beginPath();
    ctx.arc(0, 0, miniR * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 5. Title & Artist beside Pop-Out Cover
    const mx = artX + artS + Math.round(13 * wScale);
    const mw = cardX + cardW - mx - pad;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = `bold ${Math.round(15 * wScale)}px ${SANS}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(ellipsize(ctx, trackTitle, mw - miniR * 2.6), mx, artY + 3);

    ctx.font = `${Math.round(11.5 * wScale)}px ${SUB_FONT}`;
    ctx.fillStyle = "rgba(232, 238, 250, 0.80)";
    ctx.fillText(ellipsize(ctx, trackArtist, mw - miniR * 2.6), mx, artY + Math.round(21 * wScale));

    // 6. Mirrored Dual-Sided 3D Capsule Audio Equalizer Wave (38 crisp bars synced to audioLevels!)
    const eqCount = 38;
    const eqStep = mw / eqCount;
    const eqBaseY = artY + Math.round(51 * wScale);
    const waveC1 = 0.25 + 0.50 * (0.5 + 0.5 * Math.sin(t * 1.5));
    const waveC2 = 0.20 + 0.60 * (0.5 + 0.5 * Math.cos(t * 2.0 + 1.1));
    for (let i = 0; i < eqCount; i += 1) {
      const u = i / (eqCount - 1);
      const env = Math.exp(-Math.pow((u - waveC1) / 0.17, 2)) * 0.85 + Math.exp(-Math.pow((u - waveC2) / 0.15, 2)) * 0.72;
      const rip = 0.45 + 0.55 * Math.abs(Math.sin(t * 9.0 + i * 0.52) * Math.cos(t * 3.8 - i * 0.26));
      const amp = audioLevel * (0.14 + 0.86 * clamp(env + rip * 0.26, 0, 1));
      const bw = Math.max(2.0, eqStep * 0.52);
      const bh = Math.max(bw, Math.round(17 * wScale * amp));
      ctx.fillStyle = env > 0.55 ? accentCss : "rgba(255, 255, 255, 0.90)";
      roundedRectPath(ctx, mx + i * eqStep, eqBaseY - bh / 2, bw, bh, bw / 2);
      ctx.fill();
    }

    // 7. Compact Sleek Controls + Gradient Progress Bar along bottom of 3D Card
    const ctlY = cardY + cardH - Math.round(28 * wScale);
    const heartX = mx + mw * 0.06;
    const prevX = mx + mw * 0.28;
    const playX = mx + mw * 0.50;
    const nextX = mx + mw * 0.72;
    const hS = (4.4 * wScale) * (1 + beatPulse * 0.16);
    ctx.save();
    ctx.translate(heartX, ctlY);
    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, hS * 0.78);
    ctx.bezierCurveTo(-hS * 1.35, -hS * 0.05, -hS * 0.95, -hS * 0.98, 0, -hS * 0.35);
    ctx.bezierCurveTo(hS * 0.95, -hS * 0.98, hS * 1.35, -hS * 0.05, 0, hS * 0.78);
    ctx.stroke();
    ctx.restore();

    const trS = 3.8 * wScale;
    ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
    ctx.fillRect(prevX - trS, ctlY - trS * 0.82, 1.4, trS * 1.64);
    ctx.beginPath();
    ctx.moveTo(prevX - trS * 0.65, ctlY);
    ctx.lineTo(prevX + trS * 0.7, ctlY - trS * 0.85);
    ctx.lineTo(prevX + trS * 0.7, ctlY + trS * 0.85);
    ctx.closePath();
    ctx.fill();

    const pRad = Math.round(8.2 * wScale);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(playX, ctlY, pRad, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#222632";
    roundedRectPath(ctx, playX - pRad * 0.34, ctlY - pRad * 0.42, pRad * 0.23, pRad * 0.84, 1);
    ctx.fill();
    roundedRectPath(ctx, playX + pRad * 0.11, ctlY - pRad * 0.42, pRad * 0.23, pRad * 0.84, 1);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
    ctx.beginPath();
    ctx.moveTo(nextX + trS * 0.65, ctlY);
    ctx.lineTo(nextX - trS * 0.7, ctlY - trS * 0.85);
    ctx.lineTo(nextX - trS * 0.7, ctlY + trS * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(nextX + trS * 0.78, ctlY - trS * 0.82, 1.4, trS * 1.64);

    // Bottom Scrubber Track
    const prog = clamp(t / Math.max(0.1, durationSec), 0, 1);
    const barY = cardY + cardH - Math.round(10 * wScale);
    const barX = cardX + pad;
    const barW = cardW - pad * 2;
    const barH = Math.max(2.6, 3.0 * wScale);
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    roundedRectPath(ctx, barX, barY, barW, barH, barH / 2);
    ctx.fill();

    const barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    barGrad.addColorStop(0, "#ffffff");
    barGrad.addColorStop(1, accentCss);
    ctx.fillStyle = barGrad;
    roundedRectPath(ctx, barX, barY, Math.max(barH, barW * prog), barH, barH / 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(barX + barW * prog, barY + barH / 2, Math.round(3.8 * wScale), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawSideGfxBehindAnime(t, audioLevel, slideFrac) {
    if (slideFrac <= 0.05) return;
    const alpha = easeOutCubic(clamp((slideFrac - 0.05) / 0.55, 0, 1));
    const beat = clamp((audioLevel - 0.3) / 0.7, 0, 1);
    const orbitCx = fgTargetX + targetFgW * 0.52;
    const orbitCy = fgTargetY + targetFgH * 0.42;

    ctx.save();
    // 1. Dual 3D Tilted Orbital Rings behind her upper silhouette (rotates & breathes smoothly at 60 FPS)
    for (const [rxM, ryM, tilt, speed, colA] of [
      [0.48, 0.14, -0.34, 0.38, 0.44],
      [0.54, 0.17, 0.22, -0.26, 0.28],
    ]) {
      ctx.save();
      ctx.translate(orbitCx, orbitCy);
      ctx.rotate(tilt + Math.sin(t * 0.45) * 0.06);
      ctx.globalAlpha = alpha * (colA + beat * 0.18);
      ctx.strokeStyle = accentCss;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, targetFgW * rxM, targetFgW * ryM, 0, Math.PI * 0.85 + t * speed, Math.PI * 2.15 + t * speed);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.26;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(0, 0, targetFgW * rxM, targetFgW * ryM, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Vertical Sleek Side GFX Equalizer Rail flanking next to anime silhouette
    if (layoutMode !== "portrait") {
      const railX = fgTargetX - 18;
      const railTop = fgTargetY + Math.round(targetFgH * 0.22);
      const railBot = fgTargetY + Math.round(targetFgH * 0.78);
      const railH = railBot - railTop;
      ctx.save();
      ctx.globalAlpha = alpha * 0.55;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(railX, railTop);
      ctx.lineTo(railX, railBot);
      ctx.stroke();

      const progFrac = clamp(t / Math.max(0.1, durationSec), 0, 1);
      ctx.strokeStyle = accentCss;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(railX, railTop);
      ctx.lineTo(railX, railTop + railH * progFrac);
      ctx.stroke();

      // Side reactive micro equalizer pips along the left edge of anime
      const pipCount = 12;
      for (let p = 0; p < pipCount; p += 1) {
        const py = railTop + (p + 0.5) * (railH / pipCount);
        const wMag = (0.3 + 0.7 * Math.abs(Math.sin(t * 7.2 + p * 0.75))) * (4 + audioLevel * 14);
        ctx.fillStyle = p % 3 === 0 ? accentCss : "rgba(255, 255, 255, 0.78)";
        roundedRectPath(ctx, railX - wMag - 4, py - 1.3, wMag, 2.6, 1.3);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawSideGfxFrontAccent(t, slideFrac) {
    if (slideFrac <= 0.2) return;
    const alpha = easeOutCubic(clamp((slideFrac - 0.2) / 0.55, 0, 1));
    const orbitCx = fgTargetX + targetFgW * 0.52;
    const orbitCy = fgTargetY + targetFgH * 0.42;

    // Front orbital foreground arc passing lightly across lower shoulder corner for 3D depth separation
    ctx.save();
    ctx.translate(orbitCx, orbitCy);
    ctx.rotate(-0.34 + Math.sin(t * 0.45) * 0.06);
    ctx.globalAlpha = alpha * 0.34;
    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, targetFgW * 0.48, targetFgW * 0.14, 0, 0.15, Math.PI * 0.72);
    ctx.stroke();
    ctx.restore();
  }

  const zoomStart = 0.20;
  const zoomDur = 4.2;

  function drawFrame(t, _dt, fgUpdated = true) {
    // Unified World Camera Zoom-Out (1.30x -> 1.00x): character + 3D side rings are ALREADY in the scene from frame 0!
    const expAlpha = easeOutCubic(clamp(t / 0.55, 0, 1));
    const zoomFrac = easeInOutSine(clamp((t - zoomStart) / zoomDur, 0, 1));
    const drift = t > zoomStart + zoomDur ? Math.sin((t - (zoomStart + zoomDur)) * 0.3) * 0.01 : 0;
    const camScale = lerp(1.30, 1.00, zoomFrac) + drift;
    const camFocusX = lerp(width * 0.55, width * 0.50, zoomFrac);
    const camFocusY = lerp(height * 0.44, height * 0.50, zoomFrac);

    ctx.fillStyle = "#040508";
    ctx.fillRect(0, 0, width, height);

    const audioLevel = sampleAudioAt(audioLevels, fps, t);
    const activeFg = fgFrameCanvas;

    // World Space: Background + Side Orbital 3D GFX + Realistic Shadow + Flipped HD Anime zoom out TOGETHER!
    ctx.save();
    ctx.globalAlpha = lerp(0.18, 1.0, expAlpha);
    ctx.translate(width / 2, height / 2);
    ctx.scale(camScale, camScale);
    ctx.translate(-camFocusX, -camFocusY);
    ctx.drawImage(bgCanvas, 0, 0);

    drawSideGfxBehindAnime(t, audioLevel, 1);

    if (activeFg) {
      drawAnimeWithShadow(ctx, activeFg, fgUpdated, fgTargetX, fgTargetY, -12, 14);
    }

    drawSideGfxFrontAccent(t, 1);
    ctx.restore();

    // Unified cinematic color-grade & light-wrap pass binding background + character + side GFX together
    sceneGrade.apply(ctx, lerp(0.2, 1.0, expAlpha));

    // UI Foreground: 3D Perspective Floating Glass Music Card (top-left)
    draw3DGlassCard(t, audioLevel);

    // 5. Stationary "• •" Dots + Steady Subtitle + 60FPS Karaoke Rhythm Sweep Lyrics
    const dotsAlpha = easeOutCubic(clamp((t - firstLyricStart + 0.15) / 0.32, 0, 1));
    if (dotsAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = dotsAlpha;
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(lyricX + 8, anchorTopY - 24, 5.2, 0, Math.PI * 2);
      ctx.arc(lyricX + 27, anchorTopY - 24, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const subSize = Math.round(fontSize * 0.46);
      ctx.save();
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = `${subSize}px ${SUB_FONT}`;
      ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
      ctx.fillText(ellipsize(ctx, `${trackTitle}...`, lyricMaxW), lyricX + 2, subFixedY);
      ctx.restore();
      ctx.restore();
    }

    const activeIdx = lyrics.findIndex((l) => t >= l.start && t <= l.end);
    const activeLyric = activeIdx >= 0 ? lyrics[activeIdx] : null;
    if (activeLyric && activeLyric.text) {
      if (cachedLyricIdx !== activeIdx) {
        const dctx = lyricDimCanvas.getContext("2d");
        const lctx = lyricLitCanvas.getContext("2d");
        dctx.clearRect(0, 0, lyricCacheW, lyricCacheH);
        lctx.clearRect(0, 0, lyricLitCanvas.width, lyricLitCanvas.height);
        dctx.textAlign = "left";
        dctx.textBaseline = "top";
        dctx.font = `${fontSize}px ${DISPLAY_FONT}`;
        lctx.textAlign = "left";
        lctx.textBaseline = "top";
        lctx.font = `${fontSize}px ${DISPLAY_FONT}`;

        const linesOut = wrapTextLines(lctx, activeLyric.text, lyricMaxW).slice(0, 3);
        cachedRowWidths = linesOut.map((ln) => Math.max(8, Math.ceil(lctx.measureText(ln).width)));
        cachedTotalRowWidth = cachedRowWidths.reduce((acc, w) => acc + w, 0) || 1;

        dctx.shadowColor = "rgba(0, 0, 0, 0.52)";
        dctx.shadowBlur = 10;
        dctx.shadowOffsetY = 2;
        dctx.fillStyle = "rgba(255, 255, 255, 0.36)";
        linesOut.forEach((ln, idx) => dctx.fillText(ln, 18, 14 + idx * lineH));

        lctx.shadowColor = `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.82)`;
        lctx.shadowBlur = 16;
        lctx.shadowOffsetY = 2;
        lctx.fillStyle = "#ffffff";
        linesOut.forEach((ln, idx) => lctx.fillText(ln, 18, 14 + KARAOKE_SLOT_PAD + idx * (lineH + KARAOKE_SLOT_PAD * 2)));
        lctx.shadowColor = "rgba(0, 0, 0, 0.58)";
        lctx.shadowBlur = 6;
        linesOut.forEach((ln, idx) => lctx.fillText(ln, 18, 14 + KARAOKE_SLOT_PAD + idx * (lineH + KARAOKE_SLOT_PAD * 2)));
        cachedLyricIdx = activeIdx;
      }

      const age = Math.max(0, t - activeLyric.start);
      const rem = Math.max(0, activeLyric.end - t);
      const popIn = easeOutCubic(clamp(age / 0.16, 0, 1));
      const popOut = rem < 0.18 ? clamp(rem / 0.18, 0, 1) : 1;
      const slideY = lerp(10, 0, popIn);
      const baseAlpha = popIn * popOut;
      const revealPxTotal = computeLineRevealPx(activeLyric, t, cachedTotalRowWidth);

      const drawBaseX = lyricX - 18;
      const drawBaseY = anchorTopY + slideY - 14;
      ctx.save();
      ctx.globalAlpha = baseAlpha;
      ctx.drawImage(lyricDimCanvas, drawBaseX, drawBaseY);
      let pxAccum = 0;
      for (let rIdx = 0; rIdx < cachedRowWidths.length; rIdx += 1) {
        const rowW = cachedRowWidths[rIdx];
        const rowReveal = clamp(revealPxTotal - pxAccum, 0, rowW);
        pxAccum += rowW;
        if (rowReveal <= 0.5) break;
        const sliceY = drawBaseY + 14 + rIdx * lineH - KARAOKE_SLOT_PAD;
        const sliceH = lineH + KARAOKE_SLOT_PAD * 2;
        const fullW = 18 + rowReveal;

        ctx.save();
        ctx.globalAlpha = baseAlpha;
        ctx.beginPath();
        ctx.rect(drawBaseX, sliceY, fullW, sliceH);
        ctx.clip();
        ctx.drawImage(lyricLitCanvas, drawBaseX, drawBaseY - KARAOKE_SLOT_PAD * (1 + 2 * rIdx));
        ctx.restore();

        if (rowReveal < rowW - 1) {
          for (const [off, wSpan, aMul] of [[0, 7, 0.65], [7, 7, 0.35], [14, 7, 0.14]]) {
            ctx.save();
            ctx.globalAlpha = baseAlpha * aMul;
            ctx.beginPath();
            ctx.rect(drawBaseX + fullW + off, sliceY, wSpan, sliceH);
            ctx.clip();
            ctx.drawImage(lyricLitCanvas, drawBaseX, drawBaseY - KARAOKE_SLOT_PAD * (1 + 2 * rIdx));
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }

    // 6. Subtle Bottom Watermark
    if (watermarkText) {
      const wmAlpha = easeOutCubic(clamp((t - 0.25) / 0.6, 0, 1));
      if (wmAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = wmAlpha * 0.78;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        const wmSize = layoutMode === "portrait" ? 19 : 16;
        ctx.font = `${wmSize}px ${SUB_FONT}`;
        ctx.shadowColor = "rgba(0, 0, 0, 0.78)";
        ctx.shadowBlur = 7;
        ctx.fillStyle = "#ffffff";
        ctx.fillText(ellipsize(ctx, watermarkText, Math.round(width * 0.72)), width / 2, height - 16);
        ctx.restore();
      }
    }

    if (t > durationSec - 0.6) {
      ctx.globalAlpha = clamp((t - (durationSec - 0.6)) / 0.6, 0, 1);
      ctx.fillStyle = "#040508";
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    }
  }

  return { drawFrame };
}

function drawOptionalWatermark(ctx, watermarkText, width, height, font, layoutMode, t) {
  if (!watermarkText) return;
  const wmAlpha = easeOutCubic(clamp((t - 0.25) / 0.6, 0, 1));
  if (wmAlpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = wmAlpha * 0.78;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  const wmSize = layoutMode === "portrait" ? 19 : 16;
  ctx.font = `${wmSize}px ${font}`;
  ctx.shadowColor = "rgba(0, 0, 0, 0.78)";
  ctx.shadowBlur = 7;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(ellipsize(ctx, watermarkText, Math.round(width * 0.72)), width / 2, height - 16);
  ctx.restore();
}

function createGfxAnime3Renderer({
  createCanvas,
  ctx,
  width,
  height,
  fps = 60,
  layoutMode = "portrait",
  lyrics,
  title,
  durationSec,
  bgImage = null,
  tableImage = null,
  hasCustomBg = false,
  thumbImage = null,
  watermark = "",
  fgFrameCanvas = null,
}) {
  const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
  const DISPLAY_FONT = `"PoppinsBlack", "PoppinsExtraBold", ${SANS}`;
  const SUB_FONT = `"PoppinsRegular", ${SANS}`;
  const trackTitle = String(title || "Lyrics").trim();
  const watermarkText = String(watermark || "").trim();
  const srcBg = hasCustomBg ? bgImage : (bgImage || thumbImage);
  const rawTone = sampleSceneryTone(createCanvas, srcBg);
  // Harmonize toward rich warm tungsten café light overhead so anime blends realistically into the wooden café
  const sceneTone = {
    r: Math.round(lerp(rawTone.r, 248, 0.42)),
    g: Math.round(lerp(rawTone.g, 174, 0.42)),
    b: Math.round(lerp(rawTone.b, 92, 0.44)),
    mr: Math.round(lerp(rawTone.mr, 186, 0.42)),
    mg: Math.round(lerp(rawTone.mg, 126, 0.42)),
    mb: Math.round(lerp(rawTone.mb, 68, 0.45)),
    dr: Math.round(lerp(rawTone.dr, 34, 0.45)),
    dg: Math.round(lerp(rawTone.dg, 20, 0.45)),
    db: Math.round(lerp(rawTone.db, 12, 0.45)),
    lum: clamp(lerp(rawTone.lum, 0.30, 0.5), 0.20, 0.50),
    keyX: 0.62,
    keyY: 0.14,
  };
  const cafeSceneGrade = createUnifiedSceneGrade(createCanvas, width, height, sceneTone, {
    keyX: 0.64, keyY: 0.16, gradeAlpha: 0.34, bloomAlpha: 0.28, vignetteAlpha: 0.42,
  });

  // 1. Pre-rendered Cozy Café Backdrop (cinema-graded rich warm contrast + overhead tungsten pendant glow)
  const bgCanvas = createCanvas(width, height);
  {
    const bctx = bgCanvas.getContext("2d");
    if (srcBg) {
      bctx.save();
      bctx.filter = "blur(1.4px) contrast(1.16) saturate(1.22) brightness(0.92)";
      drawCoverImage(bctx, srcBg, -6, -6, width + 12, height + 12);
      bctx.filter = "none";
      bctx.restore();
    } else {
      const g = bctx.createLinearGradient(0, 0, 0, height);
      g.addColorStop(0, "#241911");
      g.addColorStop(1, "#0f0a07");
      bctx.fillStyle = g;
      bctx.fillRect(0, 0, width, height);
    }

    // Overhead warm pendant lamp bloom above her seat
    bctx.save();
    bctx.globalCompositeOperation = "screen";
    const lampGlow = bctx.createRadialGradient(
      width * 0.65, height * 0.18, 12,
      width * 0.65, height * 0.24, Math.max(width, height) * 0.52
    );
    lampGlow.addColorStop(0, `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.34)`);
    lampGlow.addColorStop(0.45, `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.12)`);
    lampGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    bctx.fillStyle = lampGlow;
    bctx.fillRect(0, 0, width, height);
    bctx.restore();

    const leftScrim = bctx.createLinearGradient(0, 0, width * 0.62, 0);
    leftScrim.addColorStop(0, "rgba(12, 7, 4, 0.56)");
    leftScrim.addColorStop(0.55, "rgba(12, 7, 4, 0.26)");
    leftScrim.addColorStop(1, "rgba(0, 0, 0, 0)");
    bctx.fillStyle = leftScrim;
    bctx.fillRect(0, 0, width, height);

    const warmVignette = bctx.createRadialGradient(
      width * 0.55, height * 0.48, Math.min(width, height) * 0.18,
      width * 0.50, height * 0.50, Math.max(width, height) * 0.78
    );
    warmVignette.addColorStop(0, "rgba(255, 195, 130, 0.08)");
    warmVignette.addColorStop(0.65, "rgba(0, 0, 0, 0.06)");
    warmVignette.addColorStop(1, "rgba(6, 3, 2, 0.52)");
    bctx.fillStyle = warmVignette;
    bctx.fillRect(0, 0, width, height);
  }

  // Pre-grade foreground café table + coffee cup ONCE so it shares the exact warm cinematic contrast
  let gradedTableImage = tableImage;
  if (tableImage && tableImage.width && tableImage.height) {
    const tc = createCanvas(tableImage.width, tableImage.height);
    const tctx = tc.getContext("2d");
    tctx.filter = "contrast(1.13) saturate(1.14) brightness(0.94)";
    tctx.drawImage(tableImage, 0, 0);
    tctx.filter = "none";
    gradedTableImage = tc;
  }

  // 2. Character seated behind café table / bench
  const targetFgW = fgFrameCanvas ? fgFrameCanvas.width : Math.round(height * 0.58);
  const targetFgH = fgFrameCanvas ? fgFrameCanvas.height : Math.round(height * 0.40);

  // Crown restoration: the source clip crops the top of her head at y=0 (flat cut).
  // Rebuild a soft natural hair dome above the cut so the head is always complete.
  const crownCapH = fgFrameCanvas ? Math.max(16, Math.round(targetFgH * 0.058)) : 0;
  const crownCanvas = fgFrameCanvas ? createCanvas(targetFgW, targetFgH + crownCapH) : null;
  let crownL = -1;
  let crownR = -1;
  function rebuildCrownFrame(src) {
    const cctx = crownCanvas.getContext("2d");
    cctx.clearRect(0, 0, crownCanvas.width, crownCanvas.height);
    cctx.drawImage(src, 0, crownCapH);
    let row;
    try {
      row = src.getContext("2d").getImageData(0, 3, src.width, 1).data;
    } catch (_) {
      return;
    }
    let bestL = -1, bestR = -1, curL = -1;
    for (let x = 0; x <= src.width; x++) {
      const a = x < src.width ? row[x * 4 + 3] : 0;
      if (a > 110) {
        if (curL < 0) curL = x;
      } else if (curL >= 0) {
        if (x - 1 - curL > bestR - bestL) { bestL = curL; bestR = x - 1; }
        curL = -1;
      }
    }
    if (bestL < 0 || bestR - bestL < src.width * 0.08) return;
    crownL = crownL < 0 ? bestL : lerp(crownL, bestL, 0.35);
    crownR = crownR < 0 ? bestR : lerp(crownR, bestR, 0.35);
    const runW = crownR - crownL;
    const cx = (crownL + crownR) / 2;
    const baseY = crownCapH + 4;
    const topY = 2;
    cctx.save();
    cctx.beginPath();
    cctx.moveTo(crownL - 1, baseY);
    cctx.bezierCurveTo(crownL + runW * 0.20, baseY - crownCapH * 0.78, cx - runW * 0.26, topY, cx, topY);
    cctx.bezierCurveTo(cx + runW * 0.26, topY, crownR - runW * 0.20, baseY - crownCapH * 0.78, crownR + 1, baseY);
    cctx.closePath();
    cctx.clip();
    // Stretch the topmost hair rows upward, converging toward the crown so strands curve in naturally
    const bands = 10;
    const bandH = baseY / bands;
    for (let k = 0; k < bands; k++) {
      const yTop = k * bandH;
      const s = 0.62 + 0.38 * ((k + 1) / bands);
      const dw = src.width * s;
      cctx.drawImage(src, 0, 4, src.width, 5, cx - cx * s, yTop, dw, bandH + 1);
    }
    cctx.globalCompositeOperation = "source-atop";
    const vol = cctx.createLinearGradient(0, 0, 0, baseY);
    vol.addColorStop(0, "rgba(38, 42, 68, 0.30)");
    vol.addColorStop(0.55, "rgba(38, 42, 68, 0.10)");
    vol.addColorStop(1, "rgba(38, 42, 68, 0)");
    cctx.fillStyle = vol;
    cctx.fillRect(0, 0, crownCanvas.width, baseY);
    cctx.restore();
  }

  const drawAnimeWithShadow = createGfxCharacterCompositor(createCanvas, sceneTone, targetFgW, targetFgH + crownCapH, {
    contrast: 1.18,
    saturate: 1.06,
    brightness: 0.87,
    colorMatch: 0.56,
    hueUnify: 0.42,
    shadowStrength: 0.58,
    rimStrength: 0.92,
    rimDx: 0,
    rimDy: 6,
    keyX: 0.52,
    keyY: 0.02,
    castShadowAlpha: 0.58,
  });

  let fgTargetX, fgTargetY, lyricX, lyricCenterY, lyricMaxW, fontSize;
  let tableDrawX = 0, tableDrawY = 0, tableDrawW = width, tableDrawH = height;

  if (layoutMode === "portrait") {
    const woodEdgeY = Math.round(height * 0.630);
    fgTargetX = Math.round(width * 0.65 - targetFgW * 0.42);
    fgTargetY = woodEdgeY + 22 - targetFgH;
    lyricX = 26;
    lyricCenterY = Math.round(height * 0.445);
    lyricMaxW = Math.round(width * 0.42);
    fontSize = 35;
    const tblBleed = 1.12;
    tableDrawW = Math.round(width * tblBleed);
    tableDrawH = Math.round(height * tblBleed);
    tableDrawX = Math.round((width - tableDrawW) / 2);
    tableDrawY = height - tableDrawH + Math.round(height * 0.06);
  } else if (layoutMode === "square") {
    fgTargetX = Math.round(width * 0.63 - targetFgW * 0.44);
    fgTargetY = Math.round(height * 0.72) - targetFgH;
    lyricX = 32;
    lyricCenterY = Math.round(height * 0.48);
    lyricMaxW = Math.round(width * 0.43);
    fontSize = 34;
    tableDrawW = Math.round(width * 1.10);
    tableDrawH = Math.round(tableDrawW * (1280 / 720));
    tableDrawX = Math.round((width - tableDrawW) / 2);
    tableDrawY = Math.round(height * 0.69 - tableDrawH * 0.629);
  } else {
    fgTargetX = Math.round(width * 0.64 - targetFgW * 0.44);
    fgTargetY = Math.round(height * 0.76) - targetFgH;
    lyricX = 44;
    lyricCenterY = Math.round(height * 0.48);
    lyricMaxW = Math.round(width * 0.41);
    fontSize = 36;
    tableDrawW = Math.round(width * 1.06);
    tableDrawH = Math.round(tableDrawW * (1280 / 720));
    tableDrawX = Math.round((width - tableDrawW) / 2);
    tableDrawY = Math.round(height * 0.72 - tableDrawH * 0.629);
  }

  // 3. Precompute side Karaoke Sweep buffers (identical smoothness to gfxanime/gfxanime2, NO watermark)
  const lineH = Math.round(fontSize * 1.14);
  let maxWrappedLines = 2;
  ctx.save();
  ctx.font = `${fontSize}px ${DISPLAY_FONT}`;
  for (const l of lyrics) {
    if (!l?.text) continue;
    const n = wrapTextLines(ctx, l.text, lyricMaxW).slice(0, 3).length;
    if (n > maxWrappedLines) maxWrappedLines = n;
  }
  ctx.restore();
  const anchorTopY = clamp(Math.round(lyricCenterY - (maxWrappedLines * lineH) / 2), 68, height - lineH * maxWrappedLines - 72);
  const subFixedY = anchorTopY + maxWrappedLines * lineH + 12;
  const firstLyricStart = lyrics.length ? lyrics[0].start : 0.2;

  let cachedLyricIdx = -1;
  let cachedRowWidths = [];
  let cachedTotalRowWidth = 1;
  const lyricCacheW = lyricMaxW + 48;
  const lyricCacheH = lineH * 3 + 44;
  const lyricDimCanvas = createCanvas(lyricCacheW, lyricCacheH);
  const lyricLitCanvas = createCanvas(lyricCacheW, lyricCacheH + KARAOKE_SLOT_PAD * 6 + 28);

  // 4. Parametric 60FPS Smooth POV Eyelid Opening & Closing (mirrors Media 4 blinking curve cleanly)
  function getEyelidOpenFrac(t) {
    if (t < 2.85) {
      if (t < 0.55) return lerp(0.03, 0.24, easeInOutSine(t / 0.55));
      if (t < 1.05) return lerp(0.24, 0.36, easeInOutSine((t - 0.55) / 0.50));
      if (t < 1.32) return lerp(0.36, 0.04, easeInOutSine((t - 1.05) / 0.27));
      if (t < 1.62) return lerp(0.04, 0.54, easeInOutSine((t - 1.32) / 0.30));
      return lerp(0.54, 1.06, easeInOutSine((t - 1.62) / 1.23));
    }
    const rem = durationSec - t;
    if (rem <= 2.15) {
      if (rem > 1.75) return lerp(1.06, 0.22, easeInOutSine((2.15 - rem) / 0.40));
      if (rem > 1.38) return lerp(0.22, 0.62, easeInOutSine((1.75 - rem) / 0.37));
      if (rem > 0.20) return lerp(0.62, 0.00, easeInOutSine((1.38 - rem) / 1.18));
      return 0.0;
    }
    return 1.08;
  }

  function drawPovEyelidOverlay(openFrac) {
    if (openFrac >= 1.03) return;
    if (openFrac <= 0.004) {
      ctx.fillStyle = "#030305";
      ctx.fillRect(0, 0, width, height);
      return;
    }
    const cy = height * 0.49;
    const f = clamp(openFrac, 0, 1.08);
    // Keep almond eye shape wide & horizontal while opening/closing; open corners softly only near full open
    const ry = f * height * 0.56 + Math.max(0, f - 0.72) * height * 0.45;
    const cornerPinch = Math.max(0, f - 0.68) * height * 0.55;
    const topMidY = cy - ry;
    const botMidY = cy + ry;
    const edgeTopY = cy - cornerPinch;
    const edgeBotY = cy + cornerPinch;

    const dimAlpha = clamp((0.88 - openFrac) * 0.44, 0, 0.42);
    if (dimAlpha > 0.01) {
      ctx.fillStyle = `rgba(4, 3, 5, ${dimAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.96)";
    ctx.shadowBlur = 46;
    ctx.fillStyle = "#030305";

    // Upper Eyelid Mask
    ctx.beginPath();
    ctx.moveTo(-40, -40);
    ctx.lineTo(width + 40, -40);
    ctx.lineTo(width + 40, edgeTopY);
    ctx.bezierCurveTo(
      width * 0.72, topMidY,
      width * 0.28, topMidY,
      -40, edgeTopY
    );
    ctx.closePath();
    ctx.fill();

    // Lower Eyelid Mask
    ctx.beginPath();
    ctx.moveTo(-40, height + 40);
    ctx.lineTo(width + 40, height + 40);
    ctx.lineTo(width + 40, edgeBotY);
    ctx.bezierCurveTo(
      width * 0.72, botMidY,
      width * 0.28, botMidY,
      -40, edgeBotY
    );
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(6, 5, 8, 0.55)";
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(-40, edgeTopY);
    ctx.bezierCurveTo(width * 0.28, topMidY, width * 0.72, topMidY, width + 40, edgeTopY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-40, edgeBotY);
    ctx.bezierCurveTo(width * 0.28, botMidY, width * 0.72, botMidY, width + 40, edgeBotY);
    ctx.stroke();
    ctx.restore();
  }

  const zoomDur = 2.95;

  function drawFrame(t, _dt, fgUpdated = true) {
    // 1. Camera starts zoomed toward anime character on booth/bench, then smoothly zooms out into POV table scene!
    const zoomFrac = easeInOutSine(clamp(t / zoomDur, 0, 1));
    const camScale = lerp(1.34, 1.07, zoomFrac) + Math.sin(t * 0.65) * 0.011;
    const focusX = lerp(width * 0.62, width * 0.50, zoomFrac);
    const focusY = lerp(height * 0.45, height * 0.50, zoomFrac);

    // 2. Realistic Handheld Camera Sway & Micro-Tilt
    const swayX = Math.sin(t * 1.15) * 6.2 + Math.cos(t * 2.17) * 2.5;
    const swayY = Math.cos(t * 0.94) * 5.0 + Math.sin(t * 1.89) * 2.0;
    const camRot = Math.sin(t * 0.76) * 0.0075 + Math.cos(t * 1.54) * 0.0028;

    ctx.fillStyle = "#080605";
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(width / 2 + swayX, height / 2 + swayY);
    ctx.rotate(camRot);
    ctx.scale(camScale, camScale);
    ctx.translate(-focusX, -focusY);

    // Layer A: Cozy Café Background
    ctx.drawImage(bgCanvas, 0, 0);

    // Layer B: Animated Anime Character Sitting Across Bench/Table (feather top 14px inside frame alpha so source crop is invisible)
    const activeFg = fgFrameCanvas;
    if (activeFg) {
      if (fgUpdated || crownL < 0) rebuildCrownFrame(activeFg);
      drawAnimeWithShadow(ctx, crownCanvas, fgUpdated, fgTargetX, fgTargetY - crownCapH, -10, 12);
    }

    // Layer C: Foreground Wooden Café Table + Latte Cup (slight parallax shift for 3D POV depth!)
    if (gradedTableImage) {
      ctx.save();
      ctx.translate(swayX * 0.24, swayY * 0.22);
      ctx.drawImage(gradedTableImage, tableDrawX, tableDrawY, tableDrawW, tableDrawH);
      ctx.restore();
    }

    ctx.restore();

    // Unified warm café tungsten color-grade & lamp glow tying café + anime + table into 1 cohesive world
    cafeSceneGrade.apply(ctx, 1);

    // 3. Smooth Side Karaoke Lyrics (anchored nicely on middle-left with gentle stabilized motion)
    const lyrSwayX = swayX * 0.22;
    const lyrSwayY = swayY * 0.22;
    const dotsAlpha = easeOutCubic(clamp((t - firstLyricStart + 0.15) / 0.32, 0, 1));
    if (dotsAlpha > 0.01) {
      ctx.save();
      ctx.translate(lyrSwayX, lyrSwayY);
      ctx.globalAlpha = dotsAlpha;
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(lyricX + 8, anchorTopY - 22, 4.8, 0, Math.PI * 2);
      ctx.arc(lyricX + 26, anchorTopY - 22, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const subSize = Math.round(fontSize * 0.44);
      ctx.save();
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = `${subSize}px ${SUB_FONT}`;
      ctx.shadowColor = "rgba(0, 0, 0, 0.78)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "rgba(255, 255, 255, 0.84)";
      ctx.fillText(ellipsize(ctx, `${trackTitle}...`, lyricMaxW), lyricX + 2, subFixedY);
      ctx.restore();
      ctx.restore();
    }

    const activeIdx = lyrics.findIndex((l) => t >= l.start && t <= l.end);
    const activeLyric = activeIdx >= 0 ? lyrics[activeIdx] : null;
    if (activeLyric && activeLyric.text) {
      if (cachedLyricIdx !== activeIdx) {
        const dctx = lyricDimCanvas.getContext("2d");
        const lctx = lyricLitCanvas.getContext("2d");
        dctx.clearRect(0, 0, lyricCacheW, lyricCacheH);
        lctx.clearRect(0, 0, lyricLitCanvas.width, lyricLitCanvas.height);
        dctx.textAlign = "left";
        dctx.textBaseline = "top";
        dctx.font = `${fontSize}px ${DISPLAY_FONT}`;
        lctx.textAlign = "left";
        lctx.textBaseline = "top";
        lctx.font = `${fontSize}px ${DISPLAY_FONT}`;

        const linesOut = wrapTextLines(lctx, activeLyric.text, lyricMaxW).slice(0, 3);
        cachedRowWidths = linesOut.map((ln) => Math.max(8, Math.ceil(lctx.measureText(ln).width)));
        cachedTotalRowWidth = cachedRowWidths.reduce((acc, w) => acc + w, 0) || 1;

        dctx.shadowColor = "rgba(0, 0, 0, 0.58)";
        dctx.shadowBlur = 10;
        dctx.shadowOffsetY = 2;
        dctx.fillStyle = "rgba(255, 255, 255, 0.36)";
        linesOut.forEach((ln, idx) => dctx.fillText(ln, 18, 14 + idx * lineH));

        lctx.shadowColor = `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.78)`;
        lctx.shadowBlur = 16;
        lctx.shadowOffsetY = 2;
        lctx.fillStyle = "#ffffff";
        linesOut.forEach((ln, idx) => lctx.fillText(ln, 18, 14 + KARAOKE_SLOT_PAD + idx * (lineH + KARAOKE_SLOT_PAD * 2)));
        lctx.shadowColor = "rgba(0, 0, 0, 0.62)";
        lctx.shadowBlur = 6;
        linesOut.forEach((ln, idx) => lctx.fillText(ln, 18, 14 + KARAOKE_SLOT_PAD + idx * (lineH + KARAOKE_SLOT_PAD * 2)));
        cachedLyricIdx = activeIdx;
      }

      const age = Math.max(0, t - activeLyric.start);
      const rem = Math.max(0, activeLyric.end - t);
      const popIn = easeOutCubic(clamp(age / 0.16, 0, 1));
      const popOut = rem < 0.18 ? clamp(rem / 0.18, 0, 1) : 1;
      const slideY = lerp(10, 0, popIn);
      const baseAlpha = popIn * popOut;
      const revealPxTotal = computeLineRevealPx(activeLyric, t, cachedTotalRowWidth);

      const drawBaseX = lyricX - 18 + lyrSwayX;
      const drawBaseY = anchorTopY + slideY - 14 + lyrSwayY;
      ctx.save();
      ctx.globalAlpha = baseAlpha;
      ctx.drawImage(lyricDimCanvas, drawBaseX, drawBaseY);
      let pxAccum = 0;
      for (let rIdx = 0; rIdx < cachedRowWidths.length; rIdx += 1) {
        const rowW = cachedRowWidths[rIdx];
        const rowReveal = clamp(revealPxTotal - pxAccum, 0, rowW);
        pxAccum += rowW;
        if (rowReveal <= 0.5) break;
        const sliceY = drawBaseY + 14 + rIdx * lineH - KARAOKE_SLOT_PAD;
        const sliceH = lineH + KARAOKE_SLOT_PAD * 2;
        const fullW = 18 + rowReveal;

        ctx.save();
        ctx.globalAlpha = baseAlpha;
        ctx.beginPath();
        ctx.rect(drawBaseX, sliceY, fullW, sliceH);
        ctx.clip();
        ctx.drawImage(lyricLitCanvas, drawBaseX, drawBaseY - KARAOKE_SLOT_PAD * (1 + 2 * rIdx));
        ctx.restore();

        if (rowReveal < rowW - 1) {
          for (const [off, wSpan, aMul] of [[0, 7, 0.65], [7, 7, 0.35], [14, 7, 0.14]]) {
            ctx.save();
            ctx.globalAlpha = baseAlpha * aMul;
            ctx.beginPath();
            ctx.rect(drawBaseX + fullW + off, sliceY, wSpan, sliceH);
            ctx.clip();
            ctx.drawImage(lyricLitCanvas, drawBaseX, drawBaseY - KARAOKE_SLOT_PAD * (1 + 2 * rIdx));
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }

    // Optional subtle bottom watermark (only shown when user passes "| <watermark>")
    drawOptionalWatermark(ctx, watermarkText, width, height, SUB_FONT, layoutMode, t);

    // 4. POV Eyelid Blinking Layer (opens at start, closes smoothly at end)
    drawPovEyelidOverlay(getEyelidOpenFrac(t));
  }

  return { drawFrame };
}

function createGfxAnime4Renderer({
  createCanvas,
  ctx,
  width,
  height,
  fps = 60,
  lyrics,
  title,
  artist,
  durationSec,
  thumbImage = null,
  watermark = "",
  animeFrames = [],
  fgFrameCanvas = null,
  audioLevels = null,
}) {
  const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
  const easeOutBack = (x) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };
  const DISPLAY_FONT = `"PoppinsBlack", "PoppinsExtraBold", ${SANS}`;
  const SUB_FONT = `"PoppinsRegular", ${SANS}`;
  const trackTitle = String(title || "Lyrics").trim();
  const trackArtist = String(artist || "Featured Artist").trim();
  const watermarkText = String(watermark || "").trim();
  const fallChar = animeFrames && animeFrames.length ? animeFrames[0] : null;
  const sceneTone = sampleSceneryTone(createCanvas, thumbImage);
  const coolAccent = {
    r: Math.round(lerp(sceneTone.r, 128, 0.48)),
    g: Math.round(lerp(sceneTone.g, 168, 0.48)),
    b: Math.round(lerp(sceneTone.b, 232, 0.52)),
    mr: Math.round(lerp(sceneTone.mr, 68, 0.50)),
    mg: Math.round(lerp(sceneTone.mg, 92, 0.50)),
    mb: Math.round(lerp(sceneTone.mb, 142, 0.52)),
    dr: Math.round(lerp(sceneTone.dr, 12, 0.55)),
    dg: Math.round(lerp(sceneTone.dg, 18, 0.55)),
    db: Math.round(lerp(sceneTone.db, 34, 0.55)),
    lum: 0.24,
    keyX: 0.50,
    keyY: 0.16,
  };
  const sadSceneGrade = createUnifiedSceneGrade(createCanvas, width, height, coolAccent, {
    keyX: 0.50, keyY: 0.22, gradeAlpha: 0.34, bloomAlpha: 0.26, vignetteAlpha: 0.44,
  });

  const sampleAudio = (t) => {
    if (!audioLevels || !audioLevels.length) {
      return clamp(0.45 + 0.32 * Math.sin(t * 2.8) + 0.20 * Math.sin(t * 6.7), 0.14, 1.0);
    }
    const f = clamp(t * fps, 0, audioLevels.length - 1);
    const i0 = Math.floor(f);
    const i1 = Math.min(audioLevels.length - 1, i0 + 1);
    return lerp(audioLevels[i0], audioLevels[i1], f - i0);
  };

  // 1. Dark/Sad Blurred Spotify Feed Collage Background (same dark blurry aesthetic as lirikanime, NO rain)
  const sharpBg = createCanvas(width, height);
  {
    const bctx = sharpBg.getContext("2d");
    bctx.fillStyle = "#060709";
    bctx.fillRect(0, 0, width, height);

    bctx.save();
    bctx.translate(width * 0.5, height * 0.5);
    bctx.rotate(-0.2);
    bctx.translate(-width * 0.5, -height * 0.5);

    bctx.fillStyle = "#0c0d11";
    bctx.fillRect(-120, -140, width + 320, height + 300);

    const pX = 62;
    const pY = 230;
    const covSize = 310;
    bctx.save();
    roundedRectPath(bctx, pX, pY, covSize, covSize, 14);
    bctx.clip();
    if (thumbImage) drawCoverImage(bctx, thumbImage, pX, pY, covSize, covSize);
    else drawFallbackArt(bctx, pX, pY, covSize, covSize, "#1db954");
    const covShade = bctx.createLinearGradient(0, pY + covSize - 80, 0, pY + covSize);
    covShade.addColorStop(0, "rgba(0,0,0,0)");
    covShade.addColorStop(1, "rgba(0,0,0,0.55)");
    bctx.fillStyle = covShade;
    bctx.fillRect(pX, pY, covSize, covSize);
    bctx.restore();

    bctx.textBaseline = "top";
    bctx.font = `bold 32px ${SANS}`;
    bctx.fillStyle = "#ffffff";
    bctx.fillText(ellipsize(bctx, trackTitle, 250), pX, pY + covSize + 28);
    bctx.font = `20px ${SANS}`;
    bctx.fillStyle = "#a8abb3";
    bctx.fillText(ellipsize(bctx, trackArtist, 250), pX, pY + covSize + 70);

    const scY = pY + covSize + 114;
    bctx.fillStyle = "rgba(255,255,255,0.22)";
    roundedRectPath(bctx, pX, scY, covSize, 5, 2.5);
    bctx.fill();
    bctx.fillStyle = "#ffffff";
    roundedRectPath(bctx, pX, scY, 108, 5, 2.5);
    bctx.fill();

    const listX = 485;
    const sideRows = [
      { name: trackArtist, sub: "Artist", circle: true, green: false },
      { name: `${trackTitle} Mix`, sub: "Playlist", circle: false, green: false },
      { name: trackTitle, sub: `Song • ${trackArtist}`, circle: false, green: true },
      { name: "The Weeknd", sub: "Artist", circle: true, green: false },
      { name: "Lana Del Rey", sub: "Artist", circle: true, green: false },
      { name: "Arctic Monkeys", sub: "Artist", circle: true, green: false },
    ];
    sideRows.forEach((sr, i) => {
      const sy = 56 + i * 144;
      const sz = 104;
      bctx.save();
      if (sr.circle) {
        bctx.beginPath();
        bctx.arc(listX + sz / 2, sy + sz / 2, sz / 2, 0, Math.PI * 2);
        bctx.clip();
      } else {
        roundedRectPath(bctx, listX, sy, sz, sz, 10);
        bctx.clip();
      }
      if (thumbImage) drawCoverImage(bctx, thumbImage, listX, sy, sz, sz);
      else drawFallbackArt(bctx, listX, sy, sz, sz, sr.green ? "#1db954" : "#64748b");
      bctx.fillStyle = i % 2 ? "rgba(15, 23, 42, 0.35)" : "rgba(0, 0, 0, 0.25)";
      bctx.fillRect(listX, sy, sz, sz);
      bctx.restore();

      bctx.font = `bold 24px ${SANS}`;
      bctx.fillStyle = sr.green ? "#1db954" : "#e5e7eb";
      bctx.fillText(ellipsize(bctx, sr.name, 200), listX + sz + 18, sy + 24);
      bctx.font = `18px ${SANS}`;
      bctx.fillStyle = "#9ca3af";
      bctx.fillText(ellipsize(bctx, sr.sub, 200), listX + sz + 18, sy + 58);
    });
    bctx.restore();

    const bgVig = bctx.createRadialGradient(width * 0.5, height * 0.45, 80, width * 0.5, height * 0.5, height * 0.72);
    bgVig.addColorStop(0, "rgba(0, 0, 0, 0.14)");
    bgVig.addColorStop(1, "rgba(0, 0, 0, 0.68)");
    bctx.fillStyle = bgVig;
    bctx.fillRect(0, 0, width, height);
  }

  const bgCanvas = createCanvas(width, height);
  {
    const blctx = bgCanvas.getContext("2d");
    blctx.fillStyle = "#060709";
    blctx.fillRect(0, 0, width, height);
    blctx.save();
    blctx.filter = "blur(12px) contrast(1.18) saturate(1.22) brightness(0.92)";
    blctx.drawImage(sharpBg, 0, 0);
    blctx.filter = "none";
    blctx.restore();
    blctx.fillStyle = `rgba(${Math.round(coolAccent.dr * 0.6)}, ${Math.round(coolAccent.dg * 0.6)}, ${Math.round(coolAccent.db * 0.75)}, 0.34)`;
    blctx.fillRect(0, 0, width, height);
  }

  // 2. Centered Straight Horizontal Vinyl Glass Player Card (matching lirikgfxanime aesthetic, centered!)
  const wScale = 1.24;
  const pCardW = Math.round(354 * wScale); // 439
  const pCardH = Math.round(116 * wScale); // 144
  const pCardR = Math.round(14 * wScale);
  const discR = Math.round(pCardH * 0.45);
  // Center the combined visual card + peeking vinyl disc horizontally on screen
  const pCardX = Math.round((width - (pCardW + discR * 0.96)) / 2);
  const pCardY = 148;
  const pad = Math.round(10 * wScale);
  const artS = pCardH - pad * 2 - Math.round(12 * wScale);
  const artR = Math.round(11 * wScale);

  const cardBaseCanvas = createCanvas(pCardW, pCardH);
  {
    const cctx = cardBaseCanvas.getContext("2d");
    roundedRectPath(cctx, 0, 0, pCardW, pCardH, pCardR);
    cctx.clip();
    if (thumbImage) {
      cctx.save();
      cctx.globalAlpha = 0.24;
      cctx.filter = "blur(18px)";
      drawCoverImage(cctx, thumbImage, -18, -18, pCardW + 36, pCardH + 36);
      cctx.filter = "none";
      cctx.restore();
    }
    const slateGrad = cctx.createLinearGradient(0, 0, pCardW, pCardH);
    slateGrad.addColorStop(0, "rgba(74, 76, 82, 0.86)");
    slateGrad.addColorStop(0.5, "rgba(52, 54, 60, 0.88)");
    slateGrad.addColorStop(1, "rgba(38, 40, 45, 0.92)");
    cctx.fillStyle = slateGrad;
    cctx.fillRect(0, 0, pCardW, pCardH);

    const topGlow = cctx.createRadialGradient(pCardW * 0.72, pCardH * 0.14, 4, pCardW * 0.72, pCardH * 0.14, pCardW * 0.55);
    topGlow.addColorStop(0, "rgba(255, 255, 255, 0.11)");
    topGlow.addColorStop(1, "rgba(255, 255, 255, 0)");
    cctx.fillStyle = topGlow;
    cctx.fillRect(0, 0, pCardW, pCardH);
  }

  const vinylPad = 12;
  const vinylSize = discR * 2 + vinylPad * 2;
  const vinylVtx = vinylSize / 2;
  const vinylBaseCanvas = createCanvas(vinylSize, vinylSize);
  {
    const vctx = vinylBaseCanvas.getContext("2d");
    const vGrad = vctx.createRadialGradient(vinylVtx, vinylVtx, discR * 0.25, vinylVtx, vinylVtx, discR);
    vGrad.addColorStop(0, "#141519");
    vGrad.addColorStop(0.65, "#090a0d");
    vGrad.addColorStop(0.95, "#15171c");
    vGrad.addColorStop(1, "#060709");
    vctx.fillStyle = vGrad;
    vctx.beginPath();
    vctx.arc(vinylVtx, vinylVtx, discR, 0, Math.PI * 2);
    vctx.fill();
    vctx.lineWidth = 0.85;
    for (const frac of [0.94, 0.88, 0.82, 0.75, 0.68, 0.61, 0.54, 0.47]) {
      vctx.strokeStyle = frac > 0.85 ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.08)";
      vctx.beginPath();
      vctx.arc(vinylVtx, vinylVtx, discR * frac, 0, Math.PI * 2);
      vctx.stroke();
    }
  }

  const vinylSheenCanvas = createCanvas(vinylSize, vinylSize);
  {
    const sctx = vinylSheenCanvas.getContext("2d");
    sctx.save();
    sctx.beginPath();
    sctx.arc(vinylVtx, vinylVtx, discR - 0.5, 0, Math.PI * 2);
    sctx.clip();
    for (const ang of [-Math.PI * 0.30, Math.PI * 0.70]) {
      const wedge = sctx.createRadialGradient(vinylVtx, vinylVtx, discR * 0.38, vinylVtx, vinylVtx, discR);
      wedge.addColorStop(0, "rgba(255, 255, 255, 0)");
      wedge.addColorStop(0.45, "rgba(255, 255, 255, 0.16)");
      wedge.addColorStop(0.85, "rgba(255, 255, 255, 0.22)");
      wedge.addColorStop(1, "rgba(255, 255, 255, 0.04)");
      sctx.fillStyle = wedge;
      sctx.beginPath();
      sctx.moveTo(vinylVtx, vinylVtx);
      sctx.arc(vinylVtx, vinylVtx, discR, ang - 0.34, ang + 0.34);
      sctx.closePath();
      sctx.fill();
    }
    sctx.restore();
  }

  const artSprite = createCanvas(artS, artS);
  {
    const actx = artSprite.getContext("2d");
    roundedRectPath(actx, 0, 0, artS, artS, artR);
    actx.clip();
    if (thumbImage) drawCoverImage(actx, thumbImage, 0, 0, artS, artS);
    else drawFallbackArt(actx, 0, 0, artS, artS, `rgb(${coolAccent.r},${coolAccent.g},${coolAccent.b})`);
  }

  function drawCenteredVinylGlassCard(t, audioLevel) {
    const enterRaw = clamp((t - 0.10) / 0.72, 0, 1);
    if (enterRaw <= 0.005) return;

    const widAlpha = easeOutCubic(clamp(enterRaw / 0.55, 0, 1));
    const scalePop = lerp(0.92, 1.0, easeOutBack(enterRaw));
    const enterLiftY = lerp(16, 0, easeOutCubic(enterRaw));
    const floatY = Math.sin(t * 1.35) * 1.8;

    const vinylSlide = easeOutCubic(clamp((t - 0.35) / 1.0, 0, 1));
    const discCx = lerp(pCardX + pCardW - discR * 0.94, pCardX + pCardW + discR * 0.08, vinylSlide);
    const discCy = pCardY + pCardH * 0.50;
    const beatPulse = clamp((audioLevel - 0.38) / 0.62, 0, 1);

    const cxWidget = pCardX + pCardW * 0.5;
    const cyWidget = pCardY + pCardH * 0.5;

    ctx.save();
    ctx.globalAlpha = widAlpha * 0.98;
    ctx.translate(cxWidget, cyWidget + enterLiftY + floatY);
    ctx.scale(scalePop, scalePop);
    ctx.translate(-cxWidget, -cyWidget);

    if (vinylSlide > 0.01) {
      ctx.save();
      ctx.translate(discCx, discCy);
      ctx.save();
      ctx.rotate(t * 2.35);
      ctx.drawImage(vinylBaseCanvas, -vinylVtx, -vinylVtx);
      ctx.restore();
      ctx.save();
      ctx.rotate(Math.sin(t * 1.1) * 0.14);
      ctx.drawImage(vinylSheenCanvas, -vinylVtx, -vinylVtx);
      ctx.restore();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, discR - 0.6, 0, Math.PI * 2);
      ctx.stroke();

      const lblR = Math.round(discR * 0.37);
      ctx.save();
      ctx.rotate(t * 2.35);
      ctx.beginPath();
      ctx.arc(0, 0, lblR, 0, Math.PI * 2);
      ctx.clip();
      if (thumbImage) drawCoverImage(ctx, thumbImage, -lblR, -lblR, lblR * 2, lblR * 2);
      else drawFallbackArt(ctx, -lblR, -lblR, lblR * 2, lblR * 2, "#fbbf24");
      ctx.restore();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, lblR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = "#0d0e12";
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2.6, discR * 0.085), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.drawImage(cardBaseCanvas, pCardX, pCardY);

    ctx.save();
    roundedRectPath(ctx, pCardX, pCardY, pCardW, pCardH, pCardR);
    ctx.clip();
    const sweepCycle = t % 5.6;
    if (sweepCycle < 1.15) {
      const sf = easeInOutSine(sweepCycle / 1.15);
      const swX = lerp(pCardX - pCardW * 0.35, pCardX + pCardW * 1.35, sf);
      ctx.save();
      ctx.translate(swX, pCardY + pCardH * 0.5);
      ctx.rotate(0.38);
      const beam = ctx.createLinearGradient(-44, 0, 44, 0);
      beam.addColorStop(0, "rgba(255, 255, 255, 0)");
      beam.addColorStop(0.5, "rgba(255, 255, 255, 0.13)");
      beam.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = beam;
      ctx.fillRect(-44, -pCardH, 88, pCardH * 2);
      ctx.restore();
    }
    ctx.restore();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.20)";
    ctx.lineWidth = 1.2;
    roundedRectPath(ctx, pCardX + 0.5, pCardY + 0.5, pCardW - 1, pCardH - 1, pCardR);
    ctx.stroke();

    const artX = pCardX + pad;
    const artY = pCardY + pad;
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    roundedRectPath(ctx, artX, artY, artS, artS, artR);
    ctx.fillStyle = "#111";
    ctx.fill();
    ctx.restore();
    ctx.drawImage(artSprite, artX, artY);

    const mx = artX + artS + Math.round(13 * wScale);
    const mw = pCardX + pCardW - mx - pad;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = `bold ${Math.round(15 * wScale)}px ${SANS}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(ellipsize(ctx, trackTitle, mw), mx, artY + 1);

    ctx.font = `${Math.round(11.5 * wScale)}px ${SUB_FONT}`;
    ctx.fillStyle = "rgba(235, 240, 248, 0.80)";
    ctx.fillText(ellipsize(ctx, trackArtist, mw), mx, artY + Math.round(18.5 * wScale));

    // Dense 46-bar white waveform matching lirikgfxanime
    const spCount = 46;
    const spStep = mw / spCount;
    const spBaseY = artY + Math.round(42 * wScale);
    const l1 = 0.22 + 0.56 * (0.5 + 0.5 * Math.sin(t * 1.45));
    const l2 = 0.18 + 0.64 * (0.5 + 0.5 * Math.cos(t * 1.95 + 1.2));
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    for (let i = 0; i < spCount; i += 1) {
      const u = i / (spCount - 1);
      const lobeA = Math.exp(-Math.pow((u - l1) / 0.16, 2));
      const lobeB = Math.exp(-Math.pow((u - l2) / 0.14, 2));
      const ripple = 0.45 + 0.55 * Math.abs(Math.sin(t * 9.5 + i * 0.55) * Math.cos(t * 4.2 - i * 0.28));
      const amp = audioLevel * (0.14 + 0.86 * clamp(lobeA * 0.85 + lobeB * 0.72 + ripple * 0.28, 0, 1));
      const bw = Math.max(1.8, spStep * 0.52);
      const bh = Math.max(bw, Math.round(15 * wScale * amp));
      roundedRectPath(ctx, mx + i * spStep, spBaseY - bh / 2, bw, bh, bw / 2);
      ctx.fill();
    }

    // Transport Controls Row
    const ctlY = artY + Math.round(64 * wScale);
    const heartX = mx + mw * 0.045;
    const prevX = mx + mw * 0.27;
    const playX = mx + mw * 0.50;
    const nextX = mx + mw * 0.73;
    const minusX = mx + mw * 0.94;

    const hS = (4.8 * wScale) * (1 + beatPulse * 0.14);
    ctx.save();
    ctx.translate(heartX, ctlY);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
    ctx.lineWidth = Math.max(1.2, 1.3 * wScale);
    ctx.beginPath();
    ctx.moveTo(0, hS * 0.78);
    ctx.bezierCurveTo(-hS * 1.35, -hS * 0.05, -hS * 0.95, -hS * 0.98, 0, -hS * 0.35);
    ctx.bezierCurveTo(hS * 0.95, -hS * 0.98, hS * 1.35, -hS * 0.05, 0, hS * 0.78);
    ctx.stroke();
    ctx.restore();

    const trS = 4.2 * wScale;
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.fillRect(prevX - trS * 1.05, ctlY - trS * 0.85, Math.max(1.4, 1.5 * wScale), trS * 1.7);
    ctx.beginPath();
    ctx.moveTo(prevX - trS * 0.7, ctlY);
    ctx.lineTo(prevX + trS * 0.75, ctlY - trS * 0.88);
    ctx.lineTo(prevX + trS * 0.75, ctlY + trS * 0.88);
    ctx.closePath();
    ctx.fill();

    const pRad = Math.round(9.2 * wScale);
    ctx.save();
    ctx.shadowColor = `rgba(255, 255, 255, ${0.22 + beatPulse * 0.22})`;
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(playX, ctlY, pRad, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#34363b";
    roundedRectPath(ctx, playX - pRad * 0.34, ctlY - pRad * 0.42, pRad * 0.23, pRad * 0.84, 1.2);
    ctx.fill();
    roundedRectPath(ctx, playX + pRad * 0.11, ctlY - pRad * 0.42, pRad * 0.23, pRad * 0.84, 1.2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.beginPath();
    ctx.moveTo(nextX + trS * 0.7, ctlY);
    ctx.lineTo(nextX - trS * 0.75, ctlY - trS * 0.88);
    ctx.lineTo(nextX - trS * 0.75, ctlY + trS * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(nextX + trS * 0.8, ctlY - trS * 0.85, Math.max(1.4, 1.5 * wScale), trS * 1.7);

    const mRad = 4.6 * wScale;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.76)";
    ctx.lineWidth = Math.max(1.1, 1.2 * wScale);
    ctx.beginPath();
    ctx.arc(minusX, ctlY, mRad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(minusX - mRad * 0.48, ctlY);
    ctx.lineTo(minusX + mRad * 0.48, ctlY);
    ctx.stroke();

    const subY = pCardY + pCardH - Math.round(17.5 * wScale);
    ctx.save();
    ctx.globalAlpha = widAlpha * 0.46;
    ctx.strokeStyle = "#ffffff";
    ctx.fillStyle = "#ffffff";
    ctx.lineWidth = Math.max(0.9, 1.0 * wScale);
    const dS = 3.2 * wScale;
    ctx.strokeRect(heartX - dS, subY - dS * 0.65, dS * 2, dS * 1.3);
    for (let q = -1; q <= 1; q += 1) {
      ctx.fillRect(minusX - dS * 1.1, subY + q * (2.2 * wScale) - 0.5, dS * 2.2, Math.max(1, 1.1 * wScale));
    }
    ctx.restore();

    const prog = clamp(t / Math.max(0.1, durationSec), 0, 1);
    const barY = pCardY + pCardH - Math.round(8.5 * wScale);
    const barX = pCardX + pad;
    const barW = pCardW - pad * 2;
    const barH = Math.max(2.4, 2.8 * wScale);
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    roundedRectPath(ctx, barX, barY, barW, barH, barH / 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    roundedRectPath(ctx, barX, barY, Math.max(barH, barW * prog), barH, barH / 2);
    ctx.fill();
    ctx.save();
    ctx.shadowColor = "rgba(255, 255, 255, 0.55)";
    ctx.shadowBlur = 6;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(barX + barW * prog, barY + barH / 2, barH * 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  const fontSize = 40;
  const lineH = Math.round(fontSize * 1.15);
  const lyricMaxW = Math.round(width * 0.84);
  let maxWrappedLines = 2;
  ctx.save();
  ctx.font = `${fontSize}px ${DISPLAY_FONT}`;
  for (const l of lyrics) {
    if (!l?.text) continue;
    const n = wrapTextLines(ctx, l.text, lyricMaxW).slice(0, 3).length;
    if (n > maxWrappedLines) maxWrappedLines = n;
  }
  ctx.restore();

  const lyricCenterY = Math.round(height * 0.415);
  const anchorTopY = Math.round(lyricCenterY - (maxWrappedLines * lineH) / 2);
  const subFixedY = anchorTopY + maxWrappedLines * lineH + 10;
  const firstLyricStart = lyrics.length ? lyrics[0].start : 0.2;

  let cachedLyricIdx = -1;
  let cachedRows = []; // { width, xOffset, yOffset }
  let cachedTotalRowWidth = 1;
  const lyricCacheW = lyricMaxW + 48;
  const lyricCacheH = lineH * 3 + 48;
  const lyricDimCanvas = createCanvas(lyricCacheW, lyricCacheH);
  const lyricLitCanvas = createCanvas(lyricCacheW, lyricCacheH + KARAOKE_SLOT_PAD * 6 + 28);

  // Falling anime character target size (lower center directly underneath lyrics) + Unified live dark-sad compositor!
  const charH = fgFrameCanvas ? fgFrameCanvas.height : 596;
  const charW = fgFrameCanvas
    ? fgFrameCanvas.width
    : (fallChar && fallChar.width && fallChar.height
        ? Math.round(charH * (fallChar.width / fallChar.height))
        : 416);
  const fallCompositor = (fgFrameCanvas || fallChar)
    ? createGfxCharacterCompositor(createCanvas, coolAccent, charW, charH, {
        contrast: 1.20,
        saturate: 0.90,
        brightness: 0.84,
        colorMatch: 0.54,
        hueUnify: 0.42,
        shadowStrength: 0.64,
        rimStrength: 0.88,
        rimDx: 0,
        rimDy: 6,
        keyX: 0.50,
        keyY: 0.04,
        bottomFade: 0.42,
        castShadowAlpha: 0,
      })
    : null;

  function drawFrame(t, _dt, fgUpdated = true) {
    const expAlpha = easeOutCubic(clamp(t / 0.6, 0, 1));
    const audioLevel = sampleAudio(t);

    // 1. Full Smooth Dark Blurred Background (gentle breathing zoom, zero empty pixel, NO rain streaks)
    const bgScale = 1.05 + 0.022 * Math.sin(t * 0.42);
    ctx.fillStyle = "#04050a";
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.globalAlpha = lerp(0.15, 1.0, expAlpha);
    ctx.translate(width / 2, height / 2);
    ctx.scale(bgScale, bgScale);
    ctx.translate(-width / 2, -height / 2);
    ctx.drawImage(bgCanvas, 0, 0);
    ctx.restore();

    // 2. Animated Falling Male Anime Character centered right BELOW the lyrics — real flapping wind loop!
    const activeFallSrc = fgFrameCanvas || fallChar;
    if (activeFallSrc && fallCompositor) {
      const gradedFallFrame = (fgFrameCanvas && fgUpdated)
        ? fallCompositor.getGradedCanvas(activeFallSrc, true)
        : fallCompositor.getGradedCanvas(activeFallSrc, false);
      const charEnter = easeOutCubic(clamp(t / 0.65, 0, 1));
      const dropY = lerp(-24, 0, charEnter);
      const bobY = Math.sin(t * 1.35) * 10.5;
      const driftX = Math.cos(t * 0.85) * 7.0;
      const tilt = Math.sin(t * 0.92) * 0.032;
      const charScale = lerp(0.94, 1.0, charEnter) + Math.sin(t * 1.1) * 0.008;
      const charCx = width * 0.50 + driftX;
      const charCy = Math.round(height * 0.742) + dropY + bobY;

      ctx.save();
      ctx.globalAlpha = charEnter;
      ctx.translate(charCx, charCy);
      ctx.rotate(tilt);
      ctx.scale(charScale, charScale);

      // Soft dark atmospheric drop shadow behind falling character
      ctx.shadowColor = "rgba(2, 4, 12, 0.84)";
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 12;
      ctx.drawImage(gradedFallFrame, -charW / 2, -charH / 2, charW, charH);
      ctx.restore();
    }

    // Unified dark-sad atmospheric lighting & color-grade wash tying background + falling character into 1 color tone
    sadSceneGrade.apply(ctx, lerp(0.2, 1.0, expAlpha));

    // 3. Centered Straight Vinyl Glass Player Card (lirikgfxanime aesthetic, centered!)
    drawCenteredVinylGlassCard(t, audioLevel);

    // 5. Center Karaoke Sweep Lyrics directly ABOVE falling anime character (NO watermark)
    const dotsAlpha = easeOutCubic(clamp((t - firstLyricStart + 0.15) / 0.32, 0, 1));
    if (dotsAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = dotsAlpha;
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(width / 2 - 10, anchorTopY - 22, 4.8, 0, Math.PI * 2);
      ctx.arc(width / 2 + 10, anchorTopY - 22, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const subSize = Math.round(fontSize * 0.44);
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.font = `${subSize}px ${SUB_FONT}`;
      ctx.shadowColor = "rgba(0, 0, 0, 0.78)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "rgba(220, 228, 244, 0.82)";
      ctx.fillText(ellipsize(ctx, `${trackTitle}...`, lyricMaxW), width / 2, subFixedY);
      ctx.restore();
      ctx.restore();
    }

    const activeIdx = lyrics.findIndex((l) => t >= l.start && t <= l.end);
    const activeLyric = activeIdx >= 0 ? lyrics[activeIdx] : null;
    if (activeLyric && activeLyric.text) {
      if (cachedLyricIdx !== activeIdx) {
        const dctx = lyricDimCanvas.getContext("2d");
        const lctx = lyricLitCanvas.getContext("2d");
        dctx.clearRect(0, 0, lyricCacheW, lyricCacheH);
        lctx.clearRect(0, 0, lyricLitCanvas.width, lyricLitCanvas.height);
        dctx.textAlign = "center";
        dctx.textBaseline = "top";
        dctx.font = `${fontSize}px ${DISPLAY_FONT}`;
        lctx.textAlign = "center";
        lctx.textBaseline = "top";
        lctx.font = `${fontSize}px ${DISPLAY_FONT}`;

        const linesOut = wrapTextLines(lctx, activeLyric.text, lyricMaxW).slice(0, 3);
        const centerInCache = lyricCacheW / 2;
        cachedRows = linesOut.map((ln, idx) => {
          const w = Math.max(8, Math.ceil(lctx.measureText(ln).width));
          return {
            width: w,
            xOffset: centerInCache - w / 2,
            yOffset: 14 + idx * lineH,
          };
        });
        cachedTotalRowWidth = cachedRows.reduce((acc, r) => acc + r.width, 0) || 1;

        dctx.shadowColor = "rgba(0, 0, 0, 0.65)";
        dctx.shadowBlur = 10;
        dctx.shadowOffsetY = 2;
        dctx.fillStyle = "rgba(255, 255, 255, 0.34)";
        linesOut.forEach((ln, idx) => dctx.fillText(ln, centerInCache, 14 + idx * lineH));

        lctx.shadowColor = `rgba(${coolAccent.r}, ${coolAccent.g}, ${coolAccent.b}, 0.85)`;
        lctx.shadowBlur = 18;
        lctx.shadowOffsetY = 2;
        lctx.fillStyle = "#ffffff";
        linesOut.forEach((ln, idx) => lctx.fillText(ln, centerInCache, 14 + KARAOKE_SLOT_PAD + idx * (lineH + KARAOKE_SLOT_PAD * 2)));
        lctx.shadowColor = "rgba(0, 0, 0, 0.68)";
        lctx.shadowBlur = 6;
        linesOut.forEach((ln, idx) => lctx.fillText(ln, centerInCache, 14 + KARAOKE_SLOT_PAD + idx * (lineH + KARAOKE_SLOT_PAD * 2)));
        cachedLyricIdx = activeIdx;
      }

      const age = Math.max(0, t - activeLyric.start);
      const rem = Math.max(0, activeLyric.end - t);
      const popIn = easeOutCubic(clamp(age / 0.16, 0, 1));
      const popOut = rem < 0.18 ? clamp(rem / 0.18, 0, 1) : 1;
      const slideY = lerp(10, 0, popIn);
      const baseAlpha = popIn * popOut;
      const revealPxTotal = computeLineRevealPx(activeLyric, t, cachedTotalRowWidth);

      const drawBaseX = width / 2 - lyricCacheW / 2;
      const drawBaseY = anchorTopY + slideY - 14;
      ctx.save();
      ctx.globalAlpha = baseAlpha;
      ctx.drawImage(lyricDimCanvas, drawBaseX, drawBaseY);
      let pxAccum = 0;
      for (let rIdx = 0; rIdx < cachedRows.length; rIdx += 1) {
        const row = cachedRows[rIdx];
        const rowReveal = clamp(revealPxTotal - pxAccum, 0, row.width);
        pxAccum += row.width;
        if (rowReveal <= 0.5) break;
        const sliceX = drawBaseX + row.xOffset - 26;
        const sliceY = drawBaseY + row.yOffset - KARAOKE_SLOT_PAD;
        const sliceW = 26 + rowReveal;
        const sliceH = lineH + KARAOKE_SLOT_PAD * 2;

        ctx.save();
        ctx.globalAlpha = baseAlpha;
        ctx.beginPath();
        ctx.rect(sliceX, sliceY, sliceW, sliceH);
        ctx.clip();
        ctx.drawImage(lyricLitCanvas, drawBaseX, drawBaseY - KARAOKE_SLOT_PAD * (1 + 2 * rIdx));
        ctx.restore();

        if (rowReveal < row.width - 1) {
          for (const [off, wSpan, aMul] of [[0, 7, 0.65], [7, 7, 0.35], [14, 7, 0.14]]) {
            ctx.save();
            ctx.globalAlpha = baseAlpha * aMul;
            ctx.beginPath();
            ctx.rect(sliceX + sliceW + off, sliceY, wSpan, sliceH);
            ctx.clip();
            ctx.drawImage(lyricLitCanvas, drawBaseX, drawBaseY - KARAOKE_SLOT_PAD * (1 + 2 * rIdx));
            ctx.restore();
          }
        }
      }
      ctx.restore();
    }

    drawOptionalWatermark(ctx, watermarkText, width, height, SUB_FONT, "portrait", t);

    if (t < 0.45) {
      ctx.globalAlpha = 1 - t / 0.45;
      ctx.fillStyle = "#04050a";
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    } else if (t > durationSec - 0.65) {
      ctx.globalAlpha = clamp((t - (durationSec - 0.65)) / 0.65, 0, 1);
      ctx.fillStyle = "#04050a";
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    }
  }

  return { drawFrame };
}

function createGfxAnime5Renderer({
  createCanvas,
  ctx,
  width,
  height,
  fps = 60,
  layoutMode = "portrait",
  lyrics,
  title,
  artist,
  durationSec,
  bgImage = null,
  hasCustomBg = false,
  thumbImage = null,
  watermark = "",
  animeFrames = [],
  fgFrameCanvas = null,
  audioLevels = null,
}) {
  const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
  const DISPLAY_FONT = `"PoppinsBlack", "PoppinsExtraBold", ${SANS}`;
  const SUB_FONT = `"PoppinsRegular", ${SANS}`;
  const trackTitle = String(title || "Lyrics").trim();
  const trackArtist = String(artist || "Featured Artist").trim();
  const watermarkText = String(watermark || "").trim();
  const srcBg = hasCustomBg ? bgImage : (bgImage || thumbImage);
  const widgetArt = thumbImage || bgImage;
  const heroChar = animeFrames.length ? animeFrames[0] : null;

  const sampleAudio = (t) => {
    if (!audioLevels || !audioLevels.length) {
      return clamp(0.45 + 0.30 * Math.sin(t * 2.8) + 0.18 * Math.sin(t * 6.9), 0.16, 1.0);
    }
    const f = clamp(t * fps, 0, audioLevels.length - 1);
    const i0 = Math.floor(f);
    const i1 = Math.min(audioLevels.length - 1, i0 + 1);
    return lerp(audioLevels[i0], audioLevels[i1], f - i0);
  };

  // 1. Sample golden-hour scenery palette & render rich HD backdrop + unified grade
  const rawTone = sampleSceneryTone(createCanvas, srcBg);
  // Enhance sunset warmth subtly for default park walkway while still honoring custom user images
  const sceneTone = hasCustomBg ? rawTone : {
    ...rawTone,
    r: Math.min(255, Math.round(lerp(rawTone.r, 255, 0.30))),
    g: Math.min(255, Math.round(lerp(rawTone.g, 198, 0.32))),
    b: Math.min(255, Math.round(lerp(rawTone.b, 108, 0.25))),
    keyX: clamp(rawTone.keyX, 0.72, 0.90),
    keyY: clamp(rawTone.keyY, 0.28, 0.44),
  };

  const bgCanvas = renderGfxSceneBackdrop(createCanvas, srcBg, width, height, layoutMode, sceneTone);
  // Add subtle translucent canopy scrim in the lyric band so pure white emerging words stay effortlessly legible
  {
    const bctx = bgCanvas.getContext("2d");
    if (layoutMode === "portrait") {
      const topScrim = bctx.createLinearGradient(0, 0, 0, height * 0.44);
      topScrim.addColorStop(0, "rgba(10, 14, 10, 0.56)");
      topScrim.addColorStop(0.68, "rgba(10, 14, 10, 0.28)");
      topScrim.addColorStop(1, "rgba(0, 0, 0, 0)");
      bctx.fillStyle = topScrim;
      bctx.fillRect(0, 0, width, height * 0.44);
    } else {
      const sideScrim = bctx.createLinearGradient(0, 0, width * 0.62, 0);
      sideScrim.addColorStop(0, "rgba(10, 14, 10, 0.58)");
      sideScrim.addColorStop(0.72, "rgba(10, 14, 10, 0.24)");
      sideScrim.addColorStop(1, "rgba(0, 0, 0, 0)");
      bctx.fillStyle = sideScrim;
      bctx.fillRect(0, 0, width * 0.62, height);
    }
  }

  const sceneGrade = createUnifiedSceneGrade(createCanvas, width, height, sceneTone, {
    gradeAlpha: 0.24,
    bloomAlpha: 0.26,
    vignetteAlpha: 0.26,
  });

  // 2. Responsive geometry: girl anchored bottom-center/right with generous headroom for progressive lyrics above her head
  let charH, charW, charBaseX, charBaseY;
  let lyricCenterX, lyricTopY, lyricMaxW, lyricAlign, fontSize;
  let widgetX, widgetY, widgetW, widgetH;

  if (layoutMode === "landscape") {
    charH = Math.round(height * 0.90);
    charW = Math.round(charH * (864 / 1080));
    charBaseX = width - charW + Math.round(charW * 0.04);
    charBaseY = height - charH + 8;
    lyricAlign = "left";
    lyricCenterX = Math.round(width * 0.065);
    lyricTopY = Math.round(height * 0.36);
    lyricMaxW = Math.round(width * 0.46);
    fontSize = width >= 900 ? 44 : 38;
    widgetX = Math.round(width * 0.055);
    widgetY = 26;
    widgetW = 310;
    widgetH = 68;
  } else if (layoutMode === "square") {
    charH = Math.round(height * 0.78);
    charW = Math.round(charH * (864 / 1080));
    charBaseX = width - charW + Math.round(charW * 0.06);
    charBaseY = height - charH + 8;
    lyricAlign = "left";
    lyricCenterX = Math.round(width * 0.065);
    lyricTopY = Math.round(height * 0.36);
    lyricMaxW = Math.round(width * 0.48);
    fontSize = 40;
    widgetX = Math.round(width * 0.055);
    widgetY = 24;
    widgetW = 296;
    widgetH = 64;
  } else {
    // Portrait (default 720x1080): smiling girl fills lower 66% harmoniously; clean lyrics sit right above her crown
    charH = Math.round(height * 0.67);
    charW = Math.round(charH * (864 / 1080));
    charBaseX = Math.round((width - charW) * 0.50);
    charBaseY = height - charH + 10;
    lyricAlign = "center";
    lyricCenterX = Math.round(width * 0.50);
    lyricTopY = Math.round(height * 0.145);
    lyricMaxW = Math.round(width * 0.86);
    fontSize = 44;
    widgetW = 336;
    widgetH = 68;
    widgetX = Math.round((width - widgetW) / 2);
    widgetY = 30;
  }

  // 3. Live unified sunset compositor (supports real animated MP4 stream at 30fps + PNG fallback!)
  const charCompositor = (fgFrameCanvas || heroChar)
    ? createGfxCharacterCompositor(createCanvas, sceneTone, charW, charH, {
        contrast: 1.14,
        saturate: 1.09,
        brightness: 1.01,
        colorMatch: 0.34,
        hueUnify: 0.22,
        shadowStrength: 0.40,
        rimStrength: 0.90,
        keyX: sceneTone.keyX,
        keyY: 0.28,
        rimDx: layoutMode === "portrait" ? -4 : -5,
        rimDy: 2,
        castShadowAlpha: 0.36,
      })
    : null;
  const drawHeroCharLive = (ctx, activeFg, fgUpdated) => {
    if (!charCompositor || !activeFg) return;
    charCompositor(ctx, activeFg, fgUpdated, 0, 0, -10, 8);
  };

  // Pre-render soft golden bokeh sun dust sprite (dreamy blurred radial orb, zero harsh square/yellow particles!)
  const bokehSprite = createCanvas(48, 48);
  {
    const bk = bokehSprite.getContext("2d");
    const rg = bk.createRadialGradient(24, 24, 2, 24, 24, 22);
    rg.addColorStop(0, "rgba(255, 246, 214, 0.72)");
    rg.addColorStop(0.45, `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.28)`);
    rg.addColorStop(1, "rgba(255, 220, 150, 0)");
    bk.fillStyle = rg;
    bk.fillRect(0, 0, 48, 48);
  }
  const orbs = Array.from({ length: 12 }, (_, i) => ({
    x0: (i * 179 + 55) % width,
    y0: (i * 223 + 30) % height,
    size: 14 + (i % 4) * 11,
    vx: -5 - (i % 3) * 3,
    vy: -9 - (i % 4) * 4,
    phase: i * 1.17,
    alpha: 0.16 + (i % 3) * 0.10,
  }));

  // Pre-render rounded album art sprite for sleek compact pill widget
  const artPad = 9;
  const artS = widgetH - artPad * 2;
  const artSprite = createCanvas(artS, artS);
  {
    const ac = artSprite.getContext("2d");
    roundedRectPath(ac, 0, 0, artS, artS, 11);
    ac.clip();
    if (widgetArt) drawCoverImage(ac, widgetArt, 0, 0, artS, artS);
    else drawFallbackArt(ac, 0, 0, artS, artS, "#fbbf24");
  }

  // Sun flare glow sprite anchored at right-edge sun source
  const flareSize = Math.round(Math.max(width, height) * 0.62);
  const flareSprite = createCanvas(flareSize, flareSize);
  {
    const fc = flareSprite.getContext("2d");
    const c0 = flareSize / 2;
    const fg = fc.createRadialGradient(c0, c0, 4, c0, c0, c0);
    fg.addColorStop(0, "rgba(255, 248, 220, 0.56)");
    fg.addColorStop(0.28, `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.28)`);
    fg.addColorStop(0.65, `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.06)`);
    fg.addColorStop(1, "rgba(255, 200, 120, 0)");
    fc.fillStyle = fg;
    fc.fillRect(0, 0, flareSize, flareSize);
  }

  // 4. Progressive Word-by-Word Invisible -> Pure White Lyric Layout Cache
  const lineH = Math.round(fontSize * 1.24);
  const padX = 28;
  const padY = KARAOKE_SLOT_PAD;
  let cachedIdx = -1;
  let cachedWordSprites = []; // { canvas, drawX, drawY, w, h, start, end }
  let cachedTotalH = lineH;

  function buildWordLayoutForLine(lyric) {
    const measureCtx = createCanvas(16, 16).getContext("2d");
    measureCtx.font = `${fontSize}px ${DISPLAY_FONT}`;

    // Build word tokens with exact TTML timestamps OR natural syllable-weighted pacing
    let tokens = [];
    if (lyric.hasWordTiming && Array.isArray(lyric.words) && lyric.words.length > 0) {
      tokens = lyric.words.map((w) => ({
        text: String(w.text || "").trim(),
        start: Number(w.start),
        end: Math.max(Number(w.start) + 0.09, Number(w.end)),
        wsBefore: w.wsBefore !== false,
      })).filter((w) => w.text);
    } else {
      const rawWords = String(lyric.text || "").trim().split(/\s+/).filter(Boolean);
      const singEnd = Number.isFinite(lyric.sungEnd) ? lyric.sungEnd : lyric.end;
      const totalSpan = Math.max(0.35, singEnd - lyric.start);
      // Weight each word by character length (+ vowel-ish weight) so short words move fast & long words glide naturally
      const weights = rawWords.map((rw) => Math.max(1.2, rw.replace(/[^a-zA-Z0-9]/g, "").length * 0.72 + 1.0));
      const sumW = weights.reduce((a, b) => a + b, 0) || 1;
      let cursor = lyric.start;
      tokens = rawWords.map((rw, idx) => {
        const dur = (weights[idx] / sumW) * totalSpan;
        const tok = {
          text: rw,
          start: cursor,
          end: cursor + Math.max(0.10, dur),
          wsBefore: idx > 0,
        };
        cursor += dur;
        return tok;
      });
    }

    // Wrap word tokens cleanly into max 3 balanced rows
    const spaceW = measureCtx.measureText(" ").width;
    const rows = [[]];
    const rowWidths = [0];
    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      const tw = Math.ceil(measureCtx.measureText(tok.text).width);
      const curRow = rows[rows.length - 1];
      const addGap = curRow.length > 0 && tok.wsBefore ? spaceW : 0;
      if (curRow.length > 0 && rowWidths[rows.length - 1] + addGap + tw > lyricMaxW && rows.length < 3) {
        rows.push([{ ...tok, w: tw, gapBefore: 0 }]);
        rowWidths.push(tw);
      } else {
        curRow.push({ ...tok, w: tw, gapBefore: addGap });
        rowWidths[rows.length - 1] += addGap + tw;
      }
    }

    cachedTotalH = rows.length * lineH;
    const blockTop = layoutMode === "portrait"
      ? clamp(lyricTopY + Math.round((lineH * 2.35 - cachedTotalH) / 2), widgetY + widgetH + 26, charBaseY - cachedTotalH - 22)
      : lyricTopY - Math.round(cachedTotalH / 2);

    const sprites = [];
    for (let r = 0; r < rows.length; r += 1) {
      const rw = rowWidths[r];
      let xCursor = lyricAlign === "center" ? Math.round(lyricCenterX - rw / 2) : lyricCenterX;
      const yRow = blockTop + r * lineH;

      for (const tok of rows[r]) {
        xCursor += tok.gapBefore;
        const cw = Math.max(8, tok.w + padX * 2);
        const ch = lineH + padY * 2;
        const wc = createCanvas(cw, ch);
        const wctx = wc.getContext("2d");
        wctx.textAlign = "left";
        wctx.textBaseline = "top";
        wctx.font = `${fontSize}px ${DISPLAY_FONT}`;

        // Layer 1: Soft dark shadow for crisp daylight legibility
        wctx.shadowColor = "rgba(8, 12, 8, 0.72)";
        wctx.shadowBlur = 14;
        wctx.shadowOffsetY = 3;
        wctx.fillStyle = "#ffffff";
        wctx.fillText(tok.text, padX, padY + 4);

        // Layer 2: Golden sunset ambient bloom matching background key light
        wctx.shadowColor = `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.75)`;
        wctx.shadowBlur = 18;
        wctx.shadowOffsetY = 0;
        wctx.fillStyle = "#ffffff";
        wctx.fillText(tok.text, padX, padY + 4);

        // Layer 3: Razor-sharp pure white letter core
        wctx.shadowColor = "rgba(0, 0, 0, 0.40)";
        wctx.shadowBlur = 4;
        wctx.fillStyle = "#ffffff";
        wctx.fillText(tok.text, padX, padY + 4);

        sprites.push({
          canvas: wc,
          drawX: Math.round(xCursor) - padX,
          drawY: Math.round(yRow) - padY,
          w: tok.w,
          cw,
          ch,
          start: tok.start,
          end: tok.end,
        });
        xCursor += tok.w;
      }
    }
    return sprites;
  }

  function drawCompactGlassWidget(t, audioLevel) {
    const enter = easeOutCubic(clamp((t - 0.08) / 0.55, 0, 1));
    if (enter <= 0.01) return;
    const liftY = lerp(-12, 0, enter);
    ctx.save();
    ctx.globalAlpha = enter * 0.94;
    ctx.translate(0, liftY);

    // Warm frosted glass pill container
    roundedRectPath(ctx, widgetX, widgetY, widgetW, widgetH, 16);
    const wg = ctx.createLinearGradient(widgetX, widgetY, widgetX + widgetW, widgetY + widgetH);
    wg.addColorStop(0, "rgba(28, 24, 18, 0.62)");
    wg.addColorStop(1, "rgba(18, 16, 12, 0.72)");
    ctx.fillStyle = wg;
    ctx.fill();

    // Subtle thin progress fill inside bottom edge
    const prog = clamp(t / Math.max(0.1, durationSec), 0, 1);
    ctx.save();
    roundedRectPath(ctx, widgetX, widgetY, widgetW, widgetH, 16);
    ctx.clip();
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    ctx.fillRect(widgetX, widgetY + widgetH - 3, widgetW, 3);
    ctx.fillStyle = `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.95)`;
    ctx.fillRect(widgetX, widgetY + widgetH - 3, Math.max(4, widgetW * prog), 3);
    ctx.restore();

    ctx.strokeStyle = `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.28)`;
    ctx.lineWidth = 1.1;
    roundedRectPath(ctx, widgetX + 0.5, widgetY + 0.5, widgetW - 1, widgetH - 1, 16);
    ctx.stroke();

    // Cover art thumbnail
    ctx.drawImage(artSprite, widgetX + artPad, widgetY + artPad);

    // Track title & artist
    const textX = widgetX + artPad + artS + 12;
    const eqW = 48;
    const maxTextW = widgetX + widgetW - textX - eqW - 16;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = `bold 15px ${SANS}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(ellipsize(ctx, trackTitle, maxTextW), textX, widgetY + 15);
    ctx.font = `12px ${SUB_FONT}`;
    ctx.fillStyle = "rgba(255, 244, 224, 0.78)";
    ctx.fillText(ellipsize(ctx, trackArtist, maxTextW), textX, widgetY + 35);

    // Compact 8-bar audio-reactive sunset equalizer
    const eqX = widgetX + widgetW - eqW - 12;
    const eqCy = widgetY + widgetH / 2 - 1;
    for (let i = 0; i < 8; i += 1) {
      const wave = 0.35 + 0.65 * Math.abs(Math.sin(t * (5.2 + i * 0.75) + i * 0.9));
      const bh = Math.max(4, Math.round(24 * audioLevel * wave));
      ctx.fillStyle = i % 2 === 0 ? "#ffffff" : `rgba(${sceneTone.r}, ${sceneTone.g}, ${sceneTone.b}, 0.95)`;
      roundedRectPath(ctx, eqX + i * 6, eqCy - bh / 2, 3.2, bh, 1.6);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawFrame(t, _dt, fgUpdated = true) {
    const expAlpha = easeOutCubic(clamp(t / 0.45, 0, 1));
    const audioLevel = sampleAudio(t);

    // A. Unified World Camera Zoom-Out (1.18 -> 1.00) + soft living drift
    const zoomFrac = easeInOutSine(clamp(t / 3.2, 0, 1));
    const drift = t > 3.2 ? Math.sin((t - 3.2) * 0.32) * 0.012 : 0;
    const camScale = lerp(1.18, 1.00, zoomFrac) + drift;
    const focusX = lerp(width * 0.54, width * 0.50, zoomFrac);
    const focusY = lerp(height * 0.56, height * 0.50, zoomFrac);

    ctx.fillStyle = "#080a08";
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.globalAlpha = lerp(0.25, 1.0, expAlpha);
    ctx.translate(width / 2, height / 2);
    ctx.scale(camScale, camScale);
    ctx.translate(-focusX, -focusY);

    ctx.drawImage(bgCanvas, 0, 0);

    // Live animated smiling anime girl (real MP4 frames with unified sunset lighting & cast shadow!)
    const activeHero = fgFrameCanvas || heroChar;
    if (activeHero && charCompositor) {
      const hasMp4 = Boolean(fgFrameCanvas);
      const breathScale = hasMp4 ? 1.0 : (1.0 + Math.sin(t * 1.45) * 0.0085);
      const swayX = hasMp4 ? Math.sin(t * 0.72) * 1.8 : Math.sin(t * 0.72) * 4.5;
      const floatY = hasMp4 ? Math.cos(t * 1.15) * 1.5 : Math.cos(t * 1.15) * 3.8;
      const tilt = hasMp4 ? 0 : Math.sin(t * 0.64) * 0.010;
      const pivotX = charBaseX + charW * 0.50 + swayX;
      const pivotY = charBaseY + charH * 0.96 + floatY;

      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.rotate(tilt);
      ctx.scale(breathScale, breathScale);
      ctx.translate(-charW * 0.50, -charH * 0.96);
      drawHeroCharLive(ctx, activeHero, fgUpdated);
      ctx.restore();
    }

    // Subtle golden sun-flare pulse on the right edge synced gently to audio energy
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = 0.24 + audioLevel * 0.14 + Math.sin(t * 1.2) * 0.04;
    const fx = width * sceneTone.keyX - flareSize / 2;
    const fy = height * sceneTone.keyY - flareSize / 2;
    ctx.drawImage(flareSprite, fx, fy);
    ctx.restore();

    ctx.restore();

    // Unified sunset color grade binding background & girl seamlessly into one HD frame
    sceneGrade.apply(ctx, lerp(0.25, 1.0, expAlpha));

    // Sparse drifting soft golden bokeh orbs
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (const o of orbs) {
      const ox = ((o.x0 + t * o.vx) % (width + 60) + (width + 60)) % (width + 60) - 30;
      const oy = ((o.y0 + t * o.vy) % (height + 60) + (height + 60)) % (height + 60) - 30;
      const twinkle = 0.55 + 0.45 * Math.sin(t * 1.8 + o.phase);
      ctx.globalAlpha = o.alpha * twinkle * expAlpha;
      ctx.drawImage(bokehSprite, ox - o.size / 2, oy - o.size / 2, o.size, o.size);
    }
    ctx.restore();

    // B. Compact Warm-Glass Music Pill Widget
    drawCompactGlassWidget(t, audioLevel);

    // C. PROGRESSIVE INVISIBLE -> PURE WHITE LYRIC REVEAL (ZERO dim sentence upfront!)
    const activeIdx = lyrics.findIndex((l) => t >= l.start && t <= l.end);
    const activeLyric = activeIdx >= 0 ? lyrics[activeIdx] : null;
    if (activeLyric && activeLyric.text) {
      if (cachedIdx !== activeIdx) {
        cachedWordSprites = buildWordLayoutForLine(activeLyric);
        cachedIdx = activeIdx;
      }

      const rem = Math.max(0, activeLyric.end - t);
      const lineFadeOut = rem < 0.26 ? easeOutCubic(clamp(rem / 0.26, 0, 1)) : 1;

      for (const sp of cachedWordSprites) {
        // Un-sung words remain 100% INVISIBLE until their exact vocal cue!
        if (t < sp.start) continue;

        const wDur = Math.max(0.11, sp.end - sp.start);
        const wAge = t - sp.start;
        // Progressive completion wipe timed to the singer's exact word pacing (smooth fast or slow!)
        const wipeProg = easeOutCubic(clamp(wAge / (wDur * 0.96), 0, 1));
        const fadeIn = easeOutCubic(clamp(wAge / Math.min(0.15, wDur * 0.58), 0, 1));
        const riseY = lerp(8, 0, fadeIn);
        const wordAlpha = fadeIn * lineFadeOut;

        if (wordAlpha <= 0.01) continue;

        const drawX = sp.drawX;
        const drawY = sp.drawY + riseY;

        if (wipeProg >= 0.995) {
          ctx.save();
          ctx.globalAlpha = wordAlpha;
          ctx.drawImage(sp.canvas, drawX, drawY);
          ctx.restore();
        } else {
          // Left-to-right feathered mask wipe completing white letters smoothly in sync with melody
          const solidW = padX + sp.w * wipeProg;
          ctx.save();
          ctx.globalAlpha = wordAlpha;
          ctx.beginPath();
          ctx.rect(drawX, drawY, solidW, sp.ch);
          ctx.clip();
          ctx.drawImage(sp.canvas, drawX, drawY);
          ctx.restore();

          // Soft 22px feathered leading edge so text emerges organically with zero sharp cut line
          for (const [off, wSpan, aMul] of [[0, 7, 0.72], [7, 7, 0.40], [14, 8, 0.16]]) {
            if (solidW + off >= sp.cw) break;
            ctx.save();
            ctx.globalAlpha = wordAlpha * aMul;
            ctx.beginPath();
            ctx.rect(drawX + solidW + off, drawY, wSpan, sp.ch);
            ctx.clip();
            ctx.drawImage(sp.canvas, drawX, drawY);
            ctx.restore();
          }
        }
      }
    }

    drawOptionalWatermark(ctx, watermarkText, width, height, SUB_FONT, layoutMode, t);

    if (t > durationSec - 0.55) {
      ctx.globalAlpha = clamp((t - (durationSec - 0.55)) / 0.55, 0, 1);
      ctx.fillStyle = "#080a08";
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    }
  }

  return { drawFrame };
}


function createFotoRenderer({
  createCanvas,
  ctx,
  width,
  height,
  fps = 60,
  lyrics,
  title,
  durationSec,
  thumbImage,
  bgImage,
  watermark = "",
  audioLevels = null,
}) {
  const pathMod = require("path");
  const fsMod = require("fs");

  let fontHero = '"Liberation Sans", "DejaVu Sans", sans-serif';
  let fontSub = '"Liberation Sans", "DejaVu Sans", sans-serif';
  let fontUi = '"Liberation Sans", "DejaVu Sans", sans-serif';
  let fontKo = '"Liberation Sans", "DejaVu Sans", sans-serif';
  let hasKoFont = false;

  try {
    const { GlobalFonts } = require("@napi-rs/canvas");
    const fontDir = __PKG_SHARED_FONT_DIR;
    const mediaDir = __LIRIK_FONTS_DIR;
    const reg = (fp, family) => {
      if (fsMod.existsSync(fp)) {
        GlobalFonts.registerFromPath(fp, family);
        return true;
      }
      return false;
    };
    const okSfBold = reg(pathMod.join(fontDir, "SF-Pro-Display-Bold.otf"), "ZirekuNightBold");
    const okPopBold = reg(pathMod.join(fontDir, "Poppins-Bold.ttf"), "ZirekuNightPopBold");
    const okSfMed = reg(pathMod.join(fontDir, "SF-Pro-Display-Medium.otf"), "ZirekuNightMed");
    const okSfReg = reg(pathMod.join(fontDir, "SF-Pro-Text-Regular.otf"), "ZirekuNightReg");
    const okKo = reg(pathMod.join(mediaDir, "NanumGothic-Regular.ttf"), "ZirekuNightKo");

    if (okSfBold) fontHero = '"ZirekuNightBold", "ZirekuNightPopBold", "Liberation Sans", sans-serif';
    else if (okPopBold) fontHero = '"ZirekuNightPopBold", "Liberation Sans", sans-serif';

    if (okSfMed) fontSub = '"ZirekuNightMed", "ZirekuNightBold", "Liberation Sans", sans-serif';
    else fontSub = fontHero;

    if (okSfReg) fontUi = '"ZirekuNightReg", "Liberation Sans", sans-serif';
    else fontUi = fontSub;

    if (okKo) {
      fontKo = '"ZirekuNightKo", "ZirekuNightReg", sans-serif';
      hasKoFont = true;
    }
  } catch {}
  fontHero = withUniversalFallback(fontHero);
  fontSub = withUniversalFallback(fontSub);
  fontUi = withUniversalFallback(fontUi);
  fontKo = withUniversalFallback(fontKo);

  const heroImg = bgImage || thumbImage || null;
  const wmText = String(watermark || "").trim();
  const safeDur = Math.max(1, Number(durationSec || 20));

  // Korean Night Mode iPhone Camera portrait geometry (720 x 1280)
  const topBarH = 108;
  const botBarH = 276;
  const vfY = topBarH;
  const vfH = height - topBarH - botBarH; // 896px

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const easeOutCubic = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const easeInOutCubic = (x) => {
    const k = clamp(x, 0, 1);
    return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  };

  const roundedRect = (c, x, y, w, h, r) => {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  };

  const drawCover = (c, img, x, y, w, h, zoom = 1, biasY = 0.38) => {
    if (!img || !img.width || !img.height) return;
    const scale = Math.max(w / img.width, h / img.height) * zoom;
    const dw = img.width * scale;
    const dh = img.height * scale;
    const dx = x + (w - dw) * 0.5;
    const dy = y + (h - dh) * biasY;
    c.drawImage(img, dx, dy, dw, dh);
  };

  // Pre-bake static camera UI + cool moody graded photo + grid + grain ONCE
  const staticFrame = createCanvas(width, height);
  const sctx = staticFrame.getContext("2d");

  sctx.fillStyle = "#000000";
  sctx.fillRect(0, 0, width, height);

  // --- Center Viewfinder Photo (cool moody night grade) ---
  sctx.save();
  sctx.beginPath();
  sctx.rect(0, vfY, width, vfH);
  sctx.clip();

  if (heroImg) {
    sctx.save();
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = "high";
    // Subtle moody cool desaturation like low-light night camera photo
    sctx.filter = "saturate(0.76) contrast(1.06) brightness(0.84)";
    drawCover(sctx, heroImg, 0, vfY, width, vfH, 1.0, 0.38);
    sctx.restore();

    // Very subtle cool cyan/slate atmospheric shadow tint
    sctx.fillStyle = "rgba(10, 22, 26, 0.22)";
    sctx.fillRect(0, vfY, width, vfH);
  } else {
    sctx.fillStyle = "#0f1417";
    sctx.fillRect(0, vfY, width, vfH);
  }

  // Delicate low-light sensor grain
  for (let i = 0; i < 5500; i += 1) {
    const gx = (i * 7919 + 19) % width;
    const gy = vfY + ((i * 6271 + 41) % vfH);
    sctx.fillStyle = (i & 1) === 0 ? "rgba(235, 248, 250, 0.025)" : "rgba(0, 0, 0, 0.048)";
    sctx.fillRect(gx, gy, 1.5, 1.5);
  }

  // Subtle lower-left dark scrim for crisp white ALL-CAPS lyrics readability
  const lyrScrim = sctx.createRadialGradient(130, vfY + vfH - 170, 20, 150, vfY + vfH - 180, 380);
  lyrScrim.addColorStop(0, "rgba(0, 0, 0, 0.56)");
  lyrScrim.addColorStop(0.55, "rgba(0, 0, 0, 0.24)");
  lyrScrim.addColorStop(1, "rgba(0, 0, 0, 0)");
  sctx.fillStyle = lyrScrim;
  sctx.fillRect(0, vfY, width, vfH);

  // Thin top & bottom inner vignette inside viewfinder
  const vTop = sctx.createLinearGradient(0, vfY, 0, vfY + 90);
  vTop.addColorStop(0, "rgba(0, 0, 0, 0.30)");
  vTop.addColorStop(1, "rgba(0, 0, 0, 0)");
  sctx.fillStyle = vTop;
  sctx.fillRect(0, vfY, width, 90);

  const vBot = sctx.createLinearGradient(0, vfY + vfH - 110, 0, vfY + vfH);
  vBot.addColorStop(0, "rgba(0, 0, 0, 0)");
  vBot.addColorStop(1, "rgba(0, 0, 0, 0.48)");
  sctx.fillStyle = vBot;
  sctx.fillRect(0, vfY + vfH - 110, width, 110);

  // Thin 3x3 Rule-of-Thirds camera grid
  sctx.strokeStyle = "rgba(255, 255, 255, 0.20)";
  sctx.lineWidth = 1.0;
  for (let i = 1; i <= 2; i += 1) {
    const gx = Math.round((width * i) / 3) + 0.5;
    sctx.beginPath();
    sctx.moveTo(gx, vfY);
    sctx.lineTo(gx, vfY + vfH);
    sctx.stroke();

    const gy = Math.round(vfY + (vfH * i) / 3) + 0.5;
    sctx.beginPath();
    sctx.moveTo(0, gy);
    sctx.lineTo(width, gy);
    sctx.stroke();
  }

  // Bottom-center "0.5x" wide-angle badge
  {
    const bx = 360;
    const by = vfY + vfH - 44;
    sctx.save();
    sctx.fillStyle = "rgba(0, 0, 0, 0.46)";
    sctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    sctx.lineWidth = 1.2;
    sctx.beginPath();
    sctx.arc(bx, by, 27, 0, Math.PI * 2);
    sctx.fill();
    sctx.stroke();
    sctx.fillStyle = "#FFFFFF";
    sctx.font = `600 18px ${fontUi}`;
    sctx.textAlign = "center";
    sctx.textBaseline = "middle";
    sctx.fillText("0.5x", bx, by + 1);
    sctx.restore();
  }
  sctx.restore();

  // --- Top Bar UI (Flash-off circle, yellow 3초 pill, +0.7 center, Live-off circle) ---
  const topY = 52;

  // 1. Far Left: circular flash-off icon
  {
    const cx = 48, cy = topY;
    sctx.save();
    sctx.translate(cx, cy);
    sctx.strokeStyle = "rgba(255, 255, 255, 0.68)";
    sctx.lineWidth = 1.5;
    sctx.beginPath();
    sctx.arc(0, 0, 19, 0, Math.PI * 2);
    sctx.stroke();
    // Small lightning bolt
    sctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    sctx.beginPath();
    sctx.moveTo(2, -10);
    sctx.lineTo(-5.5, 1);
    sctx.lineTo(0.2, 1);
    sctx.lineTo(-2, 10);
    sctx.lineTo(5.5, -1);
    sctx.lineTo(-0.2, -1);
    sctx.closePath();
    sctx.fill();
    // Slash cutout + stroke
    sctx.strokeStyle = "#000000";
    sctx.lineWidth = 4.2;
    sctx.lineCap = "round";
    sctx.beginPath();
    sctx.moveTo(-10, -9);
    sctx.lineTo(10, 9);
    sctx.stroke();
    sctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    sctx.lineWidth = 1.8;
    sctx.beginPath();
    sctx.moveTo(-9.5, -8.5);
    sctx.lineTo(9.5, 8.5);
    sctx.stroke();
    sctx.restore();
  }

  // 2. Left-Center: yellow Night Mode pill "3초" / "3s"
  {
    const px = 86, py = topY - 19, pw = 88, ph = 38;
    sctx.save();
    sctx.fillStyle = "rgba(246, 197, 66, 0.14)";
    sctx.strokeStyle = "rgba(246, 197, 66, 0.55)";
    sctx.lineWidth = 1.4;
    roundedRect(sctx, px, py, pw, ph, ph * 0.5);
    sctx.fill();
    sctx.stroke();

    // Small yellow Night Mode circle + crescent moon
    const mx = px + 20, my = topY;
    sctx.fillStyle = "#F6C542";
    sctx.beginPath();
    sctx.arc(mx, my, 12.5, 0, Math.PI * 2);
    sctx.fill();
    // Dark crescent cutout moon
    sctx.fillStyle = "#18150c";
    sctx.beginPath();
    sctx.arc(mx + 1, my, 6.2, 0, Math.PI * 2);
    sctx.fill();
    sctx.fillStyle = "#F6C542";
    sctx.beginPath();
    sctx.arc(mx + 3.6, my - 1.2, 5.2, 0, Math.PI * 2);
    sctx.fill();

    // "3초" label
    sctx.fillStyle = "#F6C542";
    sctx.textAlign = "left";
    sctx.textBaseline = "middle";
    sctx.font = hasKoFont ? `400 18px ${fontKo}` : `600 17px ${fontUi}`;
    sctx.fillText(hasKoFont ? "3초" : "3s", px + 40, topY + 1);
    sctx.restore();
  }

  // 3. Center: "+0.7" exposure + optional tiny watermark directly underneath
  {
    sctx.save();
    sctx.textAlign = "center";
    sctx.textBaseline = "middle";
    sctx.fillStyle = "rgba(255, 255, 255, 0.94)";
    sctx.font = `400 22px ${fontUi}`;
    sctx.fillText("+0.7", 360, wmText ? topY - 4 : topY + 1);
    if (wmText) {
      sctx.fillStyle = "rgba(255, 255, 255, 0.44)";
      sctx.font = `400 13px ${fontUi}`;
      sctx.fillText(wmText, 360, topY + 18);
    }
    sctx.restore();
  }

  // 4. Far Right: circular Live Photo-off icon
  {
    const cx = 672, cy = topY;
    sctx.save();
    sctx.translate(cx, cy);
    sctx.strokeStyle = "rgba(255, 255, 255, 0.56)";
    sctx.lineWidth = 1.4;
    sctx.beginPath();
    sctx.arc(0, 0, 19, 0, Math.PI * 2);
    sctx.stroke();

    sctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    sctx.lineWidth = 1.4;
    sctx.setLineDash([2.0, 2.8]);
    sctx.beginPath();
    sctx.arc(0, 0, 12.2, 0, Math.PI * 2);
    sctx.stroke();
    sctx.setLineDash([]);
    sctx.beginPath();
    sctx.arc(0, 0, 7.6, 0, Math.PI * 2);
    sctx.stroke();
    sctx.beginPath();
    sctx.arc(0, 0, 3.3, 0, Math.PI * 2);
    sctx.stroke();

    sctx.strokeStyle = "#000000";
    sctx.lineWidth = 4.2;
    sctx.lineCap = "round";
    sctx.beginPath();
    sctx.moveTo(-12, -10);
    sctx.lineTo(12, 10);
    sctx.stroke();
    sctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    sctx.lineWidth = 1.7;
    sctx.beginPath();
    sctx.moveTo(-11, -9.5);
    sctx.lineTo(11, 9.5);
    sctx.stroke();
    sctx.restore();
  }

  // --- Bottom Bar UI (Night dial + 자동(3초) + 야간, Tick slider, Cream shutter + Flip circle) ---
  const row1Y = vfY + vfH + 40;

  // Left: Yellow-striped circular Night Mode icon
  {
    const cx = 64, cy = row1Y + 24;
    sctx.save();
    sctx.translate(cx, cy);
    // Clip diagonal yellow lines inside circle
    sctx.save();
    sctx.beginPath();
    sctx.arc(0, 0, 22, 0, Math.PI * 2);
    sctx.clip();
    sctx.fillStyle = "#161410";
    sctx.fillRect(-24, -24, 48, 48);
    sctx.strokeStyle = "#F6C542";
    sctx.lineWidth = 2.6;
    for (let y = -18; y <= 18; y += 7) {
      sctx.beginPath();
      sctx.moveTo(-22, y + 6);
      sctx.lineTo(22, y - 6);
      sctx.stroke();
    }
    // Subtle dark moon-slice mask on right half
    sctx.fillStyle = "rgba(0, 0, 0, 0.72)";
    sctx.beginPath();
    sctx.arc(10, -4, 19, 0, Math.PI * 2);
    sctx.fill();
    sctx.restore();
    sctx.strokeStyle = "rgba(246, 197, 66, 0.55)";
    sctx.lineWidth = 1.5;
    sctx.beginPath();
    sctx.arc(0, 0, 22, 0, Math.PI * 2);
    sctx.stroke();
    sctx.restore();
  }

  // Center: "자동(3초)" / Right: "야간"
  sctx.save();
  sctx.textBaseline = "middle";
  sctx.textAlign = "center";
  sctx.fillStyle = "rgba(255, 255, 255, 0.94)";
  sctx.font = hasKoFont ? `400 20px ${fontKo}` : `500 18px ${fontUi}`;
  sctx.fillText(hasKoFont ? "자동(3초)" : "AUTO (3s)", 360, row1Y);

  sctx.textAlign = "right";
  sctx.fillStyle = "rgba(255, 255, 255, 0.42)";
  sctx.font = hasKoFont ? `400 20px ${fontKo}` : `400 18px ${fontUi}`;
  sctx.fillText(hasKoFont ? "야간" : "NIGHT", 674, row1Y);
  sctx.restore();

  // Horizontal tick-mark slider with yellow marker
  {
    const slY = row1Y + 46;
    const xStart = 128;
    const xEnd = 592;
    const count = 21;
    const activeIdx = 7; // left-center yellow marker like reference!
    for (let i = 0; i < count; i += 1) {
      const x = xStart + ((xEnd - xStart) * i) / (count - 1);
      const isActive = i === activeIdx;
      const distNorm = Math.abs(i - (count - 1) / 2) / ((count - 1) / 2);
      const alpha = isActive ? 1 : (0.62 - distNorm * 0.36);
      const th = isActive ? 24 : (i % 5 === 0 ? 18 : 13);
      sctx.fillStyle = isActive ? "#F6C542" : `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      sctx.fillRect(Math.round(x) - (isActive ? 1.5 : 0.75), slY - th * 0.5, isActive ? 3 : 1.5, th);
    }
  }

  // Bottom Row: empty left, warm cream shutter center, dark circular flip right
  const ctrlY = vfY + vfH + 188;
  {
    // Cream-white shutter button with thin dark inner gap & crisp white outer ring
    sctx.save();
    sctx.strokeStyle = "#FFFFFF";
    sctx.lineWidth = 3.8;
    sctx.beginPath();
    sctx.arc(360, ctrlY, 50, 0, Math.PI * 2);
    sctx.stroke();

    sctx.fillStyle = "#000000";
    sctx.beginPath();
    sctx.arc(360, ctrlY, 45, 0, Math.PI * 2);
    sctx.fill();

    sctx.fillStyle = "#F5ECE2";
    sctx.beginPath();
    sctx.arc(360, ctrlY, 42, 0, Math.PI * 2);
    sctx.fill();
    sctx.restore();
  }

  // Right: dark grey circle with razor-sharp, 180°-symmetrical iOS flip arrows
  {
    const fx = 650, fy = ctrlY;
    sctx.save();
    sctx.translate(fx, fy);
    sctx.fillStyle = "#1C1C1E";
    sctx.beginPath();
    sctx.arc(0, 0, 31, 0, Math.PI * 2);
    sctx.fill();
    sctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
    sctx.lineWidth = 1;
    sctx.stroke();

    const r = 12.6;
    const aStart = Math.PI * 1.14;
    const aEnd = Math.PI * 1.88;
    const headLen = 5.8;
    const wingSpread = (42 * Math.PI) / 180;

    sctx.strokeStyle = "#FFFFFF";
    sctx.lineWidth = 2.6;
    sctx.lineCap = "round";
    sctx.lineJoin = "round";

    for (let k = 0; k < 2; k += 1) {
      sctx.save();
      if (k === 1) sctx.rotate(Math.PI);

      // Smooth circular arc
      sctx.beginPath();
      sctx.arc(0, 0, r, aStart, aEnd);
      sctx.stroke();

      // Symmetrical tangent-aligned chevron arrowhead anchored precisely at arc tip
      const tx = Math.cos(aEnd) * r;
      const ty = Math.sin(aEnd) * r;
      // Tangent direction along increasing angle (clockwise)
      const tangAngle = aEnd + Math.PI * 0.5;
      sctx.save();
      sctx.translate(tx, ty);
      sctx.rotate(tangAngle);
      // Slight inward pitch (-8°) to follow the curve cleanly like iOS SF Symbols arrow.triangle.2.circlepath
      sctx.rotate(-0.14);
      sctx.beginPath();
      sctx.moveTo(-headLen * Math.cos(wingSpread), -headLen * Math.sin(wingSpread));
      sctx.lineTo(0, 0);
      sctx.lineTo(-headLen * Math.cos(wingSpread), headLen * Math.sin(wingSpread));
      sctx.stroke();
      sctx.restore();

      sctx.restore();
    }
    sctx.restore();
  }

  // --- Helper: Crisp white upper-left Focus Square + yellow sun icon inside upper-right ---
  const drawFocusBox = (time) => {
    const lockT = easeOutCubic(time / 0.38);
    const boxSize = Math.round(lerp(178, 160, lockT));
    const cx = 192;
    const cy = vfY + Math.round(vfH * 0.27);
    const x = cx - boxSize * 0.5;
    const y = cy - boxSize * 0.5;
    const a = lerp(0.45, 0.78, lockT);

    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x, y, boxSize, boxSize);

    // Subtle midpoint ticks
    const tick = 7;
    ctx.beginPath();
    ctx.moveTo(cx, y); ctx.lineTo(cx, y + tick);
    ctx.moveTo(cx, y + boxSize); ctx.lineTo(cx, y + boxSize - tick);
    ctx.moveTo(x, cy); ctx.lineTo(x + tick, cy);
    ctx.moveTo(x + boxSize, cy); ctx.lineTo(x + boxSize - tick, cy);
    ctx.stroke();

    // Small yellow sun exposure icon tucked near upper-right inside box
    const sx = x + boxSize - 26;
    const sy = y + 26;
    const sunColor = `rgba(246, 201, 69, ${lerp(0.55, 0.96, lockT).toFixed(3)})`;
    ctx.fillStyle = sunColor;
    ctx.strokeStyle = sunColor;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(sx, sy, 4.8, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i += 1) {
      const ang = (Math.PI * 2 * i) / 8;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(ang) * 7.4, sy + Math.sin(ang) * 7.4);
      ctx.lineTo(sx + Math.cos(ang) * 10.6, sy + Math.sin(ang) * 10.6);
      ctx.stroke();
    }
    ctx.restore();
  };

  // --- Tempo-Adaptive Syllable & Acoustic-Onset Helpers ---
  const countSyllables = (raw) => {
    const clean = String(raw || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!clean) return 1;
    if (clean.length <= 3) return 1;
    // Strip trailing silent 'e' except -le/-ee/-oe/-ye
    let w = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "");
    w = w.replace(/^y/, "");
    const groups = w.match(/[aeiouy]{1,2}/g);
    let count = groups ? groups.length : 1;
    // Slight bonus for hyphenated/compound long words
    if (String(raw).includes("-")) count += 0.6;
    return Math.max(1, Math.min(6, count));
  };

  // Sample 60 FPS RMS audio envelope helper
  const envAt = (sec) => {
    if (!audioLevels || !audioLevels.length) return 0;
    const idx = Math.max(0, Math.min(audioLevels.length - 1, Math.round(sec * fps)));
    return Number(audioLevels[idx] || 0);
  };

  // Detect nearest sharp positive energy transient within [searchFrom, searchTo]
  const snapToOnset = (targetSec, backSec = 0.12, fwdSec = 0.04, minJump = 0.055) => {
    if (!audioLevels || audioLevels.length < 8) return targetSec;
    const iFrom = Math.max(2, Math.floor((targetSec - backSec) * fps));
    const iTo = Math.min(audioLevels.length - 1, Math.ceil((targetSec + fwdSec) * fps));
    let bestSec = targetSec;
    let bestScore = minJump;
    for (let idx = iFrom; idx <= iTo; idx += 1) {
      const jump = Number(audioLevels[idx] || 0) - Number(audioLevels[idx - 2] || 0);
      // Slight preference for hits very close to original lyric timestamp
      const distPenalty = Math.abs(idx / fps - targetSec) * 0.18;
      const score = jump - distPenalty;
      if (score > bestScore) {
        bestScore = score;
        bestSec = idx / fps;
      }
    }
    return bestSec;
  };

  // --- Build ALL-CAPS Editorial Kinetic Lyric Blocks ---
  const normLyrics = Array.isArray(lyrics) && lyrics.length
    ? lyrics.map((ln, idx) => {
        const start = Math.max(0, Number(ln.time ?? ln.start ?? 0));
        const nextStart = idx + 1 < lyrics.length
          ? Number(lyrics[idx + 1].time ?? lyrics[idx + 1].start ?? (start + 3.0))
          : safeDur;
        const end = Math.max(start + 0.30, Math.min(safeDur, Number(ln.end ?? nextStart)));
        // CRITICAL: use sungEnd (actual singing finish) so trailing silence pauses NEVER slow down words!
        const rawSungEnd = Number.isFinite(Number(ln.sungEnd)) ? Number(ln.sungEnd) : end;
        const sungEnd = Math.max(start + 0.25, Math.min(end, rawSungEnd));
        return {
          text: String(ln.text || "").trim(),
          start,
          sungEnd,
          end,
          hasWordTiming: Boolean(ln.hasWordTiming && Array.isArray(ln.words) && ln.words.length),
          words: Array.isArray(ln.words) ? ln.words : [],
          autoWords: Array.isArray(ln.autoWords) ? ln.autoWords : [],
        };
      }).filter(l => l.text)
    : [{ text: String(title || "LYRICS"), start: 0, sungEnd: safeDur, end: safeDur, hasWordTiming: false, words: [] }];

  const measureCtx = createCanvas(16, 16).getContext("2d");
  const MAX_LYR_W = 304;
  const LEFT_X = 36;

  // Dynamic editorial size pattern (mirrors the punchy magazine rhythm from the reference!)
  const styleCycle = [
    { px: 34, bold: true },
    { px: 23, bold: false },
    { px: 32, bold: true },
    { px: 26, bold: false },
    { px: 44, bold: true },
    { px: 26, bold: true },
  ];

  const blocks = [];
  for (let i = 0; i < normLyrics.length; i += 1) {
    const ln = normLyrics[i];
    let tokens = [];
    let isRealWordSync = false;

    if (ln.hasWordTiming) {
      tokens = ln.words
        .map((w) => ({
          word: String(w.text || "").trim().toUpperCase(),
          start: Math.max(0, Number(w.start)),
          end: Math.max(Number(w.start) + 0.06, Number(w.end)),
        }))
        .filter((w) => w.word);
      isRealWordSync = tokens.length > 0;
    }

    if (!tokens.length && Array.isArray(ln.autoWords) && ln.autoWords.length) {
      tokens = ln.autoWords
        .map((w) => ({
          word: String(w.text || "").trim().toUpperCase(),
          start: Math.max(0, Number(w.start)),
          end: Math.max(Number(w.start) + 0.06, Number(w.end)),
        }))
        .filter((w) => w.word);
    }
    if (!tokens.length) {
      const rawWords = ln.text.split(/\s+/).filter(Boolean).map((w) => w.toUpperCase());
      // Anchor line start to closest crisp audio onset (bias early so lyrics never lag behind fast vocals!)
      const minStart = i > 0 ? Math.max(0, normLyrics[i - 1].start + 0.25) : 0;
      const snappedStart = Math.max(minStart, snapToOnset(ln.start, 0.14, 0.03, 0.05));
      const sungSpan = Math.max(0.28, ln.sungEnd - snappedStart);

      // Phonetic syllable weighting + micro-breath for punctuation (far more musical than raw char count!)
      const weights = rawWords.map((w, wi) => {
        let wt = countSyllables(w);
        if (wi < rawWords.length - 1) {
          if (/[,;:]/.test(w)) wt += 0.35;
          else if (/[.!?]$/.test(w)) wt += 0.45;
        } else {
          // Slight natural sustain on final word of phrase
          wt += 0.22;
        }
        return Math.max(0.85, wt);
      });
      const totalW = weights.reduce((a, b) => a + b, 0) || 1;
      let cur = snappedStart;
      tokens = rawWords.map((w, wi) => {
        const dur = (weights[wi] / totalW) * sungSpan;
        // Subtle transient pull for non-first words (+-0.025s max) to lock with vocal/beat hits
        let wStart = cur;
        if (wi > 0) {
          const snappedW = snapToOnset(wStart, 0.035, 0.025, 0.065);
          wStart = Math.max(cur - 0.03, Math.min(cur + 0.025, snappedW));
        }
        const tok = { word: w, start: wStart, end: wStart + Math.max(0.07, dur) };
        cur += dur;
        return tok;
      });
    }

    // Measure THIS line's exact vocal speed (fast rap/pop vs medium pop vs slow ballad)
    const tokStart = tokens[0].start;
    const tokEnd = tokens[tokens.length - 1].end;
    const lineSungSpan = Math.max(0.22, tokEnd - tokStart);
    const avgWordSec = lineSungSpan / Math.max(1, tokens.length);

    let tempoMode = "medium";
    let leadEarly = 0.095;
    let attackFactor = 0.46;
    let attackMin = 0.055;
    let attackMax = 0.115;
    let fadeOutDur = 0.10;

    if (avgWordSec <= 0.275) {
      // Fast song / rapid verse / chorus (e.g. bloodline, trap, sped-up): zero lag, snappy hit!
      tempoMode = "fast";
      leadEarly = 0.125;
      attackFactor = 0.36;
      attackMin = 0.038;
      attackMax = 0.078;
      fadeOutDur = 0.075;
    } else if (avgWordSec >= 0.46) {
      // Slow ballad / airy dreamy track (e.g. About You, Indo ballad): silky smooth bloom!
      tempoMode = "slow";
      leadEarly = 0.075;
      attackFactor = 0.56;
      attackMin = 0.095;
      attackMax = 0.185;
      fadeOutDur = 0.145;
    }

    // Group tokens into punchy stacked visual rows (1-2 short words, max ~12 chars per row when possible)
    const rows = [];
    let wi = 0;
    let rIdx = 0;
    while (wi < tokens.length) {
      const rem = tokens.length - wi;
      let take = 1;
      if (rem >= 2) {
        const pairLen = tokens[wi].word.length + 1 + tokens[wi + 1].word.length;
        const preferTwo = (rIdx % 3 !== 1 && pairLen <= 12) || (pairLen <= 7);
        if (preferTwo) take = 2;
      }
      if (rem >= 3 && take === 2) {
        const triLen = tokens[wi].word.length + tokens[wi + 1].word.length + tokens[wi + 2].word.length + 2;
        if (triLen <= 13 && rIdx === 1) take = 3;
      }
      rows.push(tokens.slice(wi, wi + take));
      wi += take;
      rIdx += 1;
    }

    // Cap overly tall blocks (> 6 rows) by balancing into fewer rows cleanly
    while (rows.length > 6) {
      rows[rows.length - 2].push(...rows[rows.length - 1]);
      rows.pop();
    }

    // Measure & assign editorial sizes + auto-fit width
    let totalH = 0;
    const measuredRows = rows.map((rowTokens, ri) => {
      const preset = styleCycle[(ri + (i % 2)) % styleCycle.length];
      let px = preset.px;
      const fullStr = rowTokens.map((t) => t.word).join(" ");
      let fontStr = preset.bold ? `700 ${px}px ${fontHero}` : `500 ${px}px ${fontSub}`;
      measureCtx.font = fontStr;
      let fullW = measureCtx.measureText(fullStr).width;
      if (fullW > MAX_LYR_W) {
        px = Math.max(17, Math.floor((px * MAX_LYR_W) / fullW));
        fontStr = preset.bold ? `700 ${px}px ${fontHero}` : `500 ${px}px ${fontSub}`;
        measureCtx.font = fontStr;
      }
      const spW = measureCtx.measureText(" ").width;
      let xCursor = 0;
      const items = rowTokens.map((tok) => {
        const tw = measureCtx.measureText(tok.word).width;
        const item = { ...tok, x: xCursor, w: tw };
        xCursor += tw + spW;
        return item;
      });
      const rowH = Math.round(px * 0.96);
      const yOffset = totalH + rowH * 0.5;
      totalH += rowH + 3;
      return { items, px, fontStr, bold: preset.bold, rowH, yOffset };
    });

    blocks.push({
      rows: measuredRows,
      totalH,
      start: tokStart,
      end: tokEnd,
      sungEnd: ln.sungEnd,
      avgWordSec,
      tempoMode,
      isRealWordSync,
      leadEarly,
      attackFactor,
      attackMin,
      attackMax,
      fadeOutDur,
    });
  }

  // Strictly prevent block overlaps so rapid-fire verses flip cleanly on beat!
  for (let i = 0; i < blocks.length; i += 1) {
    const nextStart = i + 1 < blocks.length ? blocks[i + 1].start - blocks[i + 1].leadEarly : safeDur;
    const holdMax = blocks[i].tempoMode === "fast" ? 0.22 : (blocks[i].tempoMode === "slow" ? 0.85 : 0.45);
    blocks[i].displayEnd = i + 1 < blocks.length
      ? Math.max(blocks[i].end, Math.min(blocks[i].sungEnd + holdMax, nextStart))
      : safeDur;
    if (i + 1 < blocks.length && blocks[i].displayEnd > nextStart) {
      blocks[i].displayEnd = nextStart;
    }
  }

  // Anchor block bottom cleanly above 0.5x badge
  const BOTTOM_ANCHOR_Y = vfY + vfH - 88;

  function drawFrame(t) {
    const time = Math.max(0, Number(t || 0));
    const amp = envAt(time);

    // 1. Static Korean Night Mode camera frame + photo + grid + 0.5x badge
    ctx.drawImage(staticFrame, 0, 0);

    // 2. White upper-left focus square + yellow sun
    drawFocusBox(time);

    // 3. Lower-left editorial ALL-CAPS kinetic lyrics (tempo-adaptive 60 FPS sync)
    for (let i = 0; i < blocks.length; i += 1) {
      const blk = blocks[i];
      if (time < blk.start - blk.leadEarly - 0.01 || time > blk.displayEnd + 0.01) continue;

      const isLast = i === blocks.length - 1;
      const fadeOut = isLast
        ? 1
        : (1 - easeInOutCubic((time - (blk.displayEnd - blk.fadeOutDur)) / Math.max(0.05, blk.fadeOutDur)));
      if (fadeOut <= 0.01) continue;

      const topY = BOTTOM_ANCHOR_Y - blk.totalH;

      ctx.save();
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";

      for (const row of blk.rows) {
        const baseY = topY + row.yOffset;
        ctx.font = row.fontStr;

        for (const item of row.items) {
          const wDur = Math.max(0.06, item.end - item.start);
          const attackSpan = Math.min(blk.attackMax, Math.max(blk.attackMin, wDur * blk.attackFactor));
          const triggerAt = item.start - blk.leadEarly;
          const rp = easeOutCubic((time - triggerAt) / attackSpan);
          if (time < triggerAt) continue;

          const alpha = clamp((0.34 + 0.66 * rp) * fadeOut, 0, 1);
          const ySlide = (1 - rp) * (blk.tempoMode === "fast" ? 4.2 : 6.0);

          ctx.save();
          const isFresh = time >= triggerAt && time <= item.end + 0.08;
          if (isFresh) {
            // Subtle beat-reactive glow on active word attack
            const glowBoost = 0.18 + amp * 0.24;
            ctx.shadowColor = `rgba(255, 255, 255, ${(glowBoost * alpha).toFixed(3)})`;
            ctx.shadowBlur = blk.tempoMode === "fast" ? 9 : 12;
          } else {
            ctx.shadowColor = "rgba(0, 0, 0, 0.48)";
            ctx.shadowBlur = 8;
            ctx.shadowOffsetY = 2;
          }
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
          ctx.fillText(item.word, LEFT_X + item.x, baseY + ySlide);
          ctx.restore();
        }
      }
      ctx.restore();
    }
  }

  return { drawFrame };
}

function createFoto2Renderer({
  createCanvas,
  ctx,
  width,
  height,
  fps = 60,
  lyrics,
  title,
  artist,
  durationSec,
  thumbImage,
  bgImage,
  watermark = "",
}) {
  const pathMod = require("path");
  const fsMod = require("fs");

  let fontBold = '"Liberation Sans", "DejaVu Sans", sans-serif';
  let fontReg = '"Liberation Sans", "DejaVu Sans", sans-serif';
  let fontLyric = '"Georgia", "Liberation Serif", serif';
  let fontScript = '"Liberation Sans", "DejaVu Sans", sans-serif';

  try {
    const { GlobalFonts } = require("@napi-rs/canvas");
    const fontDir = __PKG_SHARED_FONT_DIR;
    const mediaDir = __LIRIK_FONTS_DIR;
    const reg = (fp, family) => {
      if (fsMod.existsSync(fp)) {
        GlobalFonts.registerFromPath(fp, family);
        return true;
      }
      return false;
    };
    if (reg(pathMod.join(fontDir, "SF-Pro-Display-Bold.otf"), "ZirekuF2Bold")) fontBold = '"ZirekuF2Bold", "Liberation Sans", sans-serif';
    if (reg(pathMod.join(fontDir, "SF-Pro-Text-Regular.otf"), "ZirekuF2Reg")) fontReg = '"ZirekuF2Reg", "Liberation Sans", sans-serif';
    if (reg(pathMod.join(fontDir, "GreatVibes-Regular.ttf"), "ZirekuF2Script")) fontScript = '"ZirekuF2Script", "ZirekuF2Reg", sans-serif';
    // Aesthetic romantic editorial Latin italic serif font for lyrics!
    if (reg(pathMod.join(mediaDir, "DMSerifDisplay-Italic.ttf"), "ZirekuF2LyricItalic")) {
      fontLyric = '"ZirekuF2LyricItalic", "Georgia", serif';
    } else if (reg(pathMod.join(mediaDir, "PlayfairDisplay-Italic.ttf"), "ZirekuF2Playfair")) {
      fontLyric = '"ZirekuF2Playfair", "Georgia", serif';
    } else if (reg(pathMod.join(fontDir, "GreatVibes-Regular.ttf"), "ZirekuF2Script")) {
      fontLyric = '"ZirekuF2Script", "Georgia", serif';
    }
  } catch {}
  fontBold = withUniversalFallback(fontBold);
  fontReg = withUniversalFallback(fontReg);
  fontLyric = withUniversalFallback(fontLyric);
  fontScript = withUniversalFallback(fontScript);

  const heroImg = bgImage || thumbImage || null;
  const coverImg = thumbImage || heroImg || null;
  const trackTitle = String(title || "Music Track").trim();
  const trackArtist = String(artist || "").trim();
  const wmText = String(watermark || "").trim();
  const safeDur = Math.max(1, Number(durationSec || 21));

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const easeOutCubic = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const easeInOutCubic = (x) => {
    const k = clamp(x, 0, 1);
    return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  };

  const roundedRect = (c, x, y, w, h, r) => {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  };

  const drawCover = (c, img, x, y, w, h, zoom = 1, biasY = 0.36) => {
    if (!img || !img.width || !img.height) return;
    const scale = Math.max(w / img.width, h / img.height) * zoom;
    const dw = img.width * scale;
    const dh = img.height * scale;
    const dx = x + (w - dw) * 0.5;
    const dy = y + (h - dh) * biasY;
    c.drawImage(img, dx, dy, dw, dh);
  };

  const fitText = (c, str, maxW) => {
    const s = String(str || "");
    if (c.measureText(s).width <= maxW) return s;
    const g = splitGraphemes(s);
    while (g.length > 3 && c.measureText(g.join("") + "…").width > maxW) g.pop();
    return g.join("").trim() + "…";
  };

  const fmtClock = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  // Sample average soft tint from album cover
  let tintR = 40, tintG = 42, tintB = 46;
  if (coverImg && coverImg.width && coverImg.height) {
    try {
      const sc = createCanvas(20, 20);
      const sctx = sc.getContext("2d");
      sctx.drawImage(coverImg, 0, 0, 20, 20);
      const d = sctx.getImageData(0, 0, 20, 20).data;
      let rr = 0, gg = 0, bb = 0, cnt = 0;
      for (let i = 0; i < d.length; i += 4) {
        rr += d[i]; gg += d[i + 1]; bb += d[i + 2]; cnt += 1;
      }
      if (cnt > 0) {
        tintR = Math.round((rr / cnt) * 0.25 + 28 * 0.75);
        tintG = Math.round((gg / cnt) * 0.25 + 31 * 0.75);
        tintB = Math.round((bb / cnt) * 0.25 + 36 * 0.75);
      }
    } catch {}
  }

  // Subtle vintage film grain overlay
  const grainCanvas = createCanvas(width, height);
  const gctx = grainCanvas.getContext("2d");
  for (let i = 0; i < 4000; i += 1) {
    const gx = (i * 7919 + 29) % width;
    const gy = (i * 6271 + 53) % height;
    gctx.fillStyle = (i & 1) === 0 ? "rgba(255,252,248,0.018)" : "rgba(0,0,0,0.028)";
    gctx.fillRect(gx, gy, 1.5, 1.5);
  }

  // Exact tall sleek iOS Lock Screen media player card proportions (matches reference!)
  const cardW = 294;
  const cardH = 474;
  const cardRad = 28;
  const cardCenterX = 196;
  const cardCenterY = 398;

  const cardCanvas = createCanvas(cardW, cardH);
  const cctx = cardCanvas.getContext("2d");

  cctx.save();
  roundedRect(cctx, 0, 0, cardW, cardH, cardRad);
  cctx.clip();

  // Clean flat matte dark charcoal card (exact neutral tone from reference, zero gradient!)
  cctx.fillStyle = "rgba(17, 19, 22, 0.95)";
  cctx.fillRect(0, 0, cardW, cardH);

  // Crisp large square rounded album cover inside top of card
  const artPad = 18;
  const artW = cardW - artPad * 2; // 258
  const artH = 252;
  cctx.save();
  roundedRect(cctx, artPad, artPad, artW, artH, 16);
  cctx.clip();
  if (coverImg) {
    cctx.imageSmoothingEnabled = true;
    cctx.imageSmoothingQuality = "high";
    drawCover(cctx, coverImg, artPad, artPad, artW, artH, 1.0, 0.45);
  } else {
    cctx.fillStyle = "#2b2c32";
    cctx.fillRect(artPad, artPad, artW, artH);
  }
  cctx.restore();
  cctx.save();
  roundedRect(cctx, artPad, artPad, artW, artH, 16);
  cctx.strokeStyle = "rgba(255,255,255,0.05)";
  cctx.lineWidth = 0.8;
  cctx.stroke();
  cctx.restore();

  // "iPhone" + Bold Title + Artist
  const padX = 20;
  cctx.textAlign = "left";
  cctx.textBaseline = "alphabetic";
  cctx.font = `400 11.5px ${fontReg}`;
  cctx.fillStyle = "rgba(255, 255, 255, 0.62)";
  cctx.fillText("iPhone", padX, artPad + artH + 22);

  cctx.font = `700 17.5px ${fontBold}`;
  cctx.fillStyle = "#FFFFFF";
  cctx.fillText(fitText(cctx, trackTitle, cardW - padX * 2), padX, artPad + artH + 44);

  if (trackArtist) {
    cctx.font = `400 14.5px ${fontReg}`;
    cctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    cctx.fillText(fitText(cctx, trackArtist, cardW - padX * 2), padX, artPad + artH + 63);
  }

  // Media control icons row (Rewind, Pause, Fast-Forward, AirPlay)
  const ctrlY = 406;
  cctx.fillStyle = "#FFFFFF";
  cctx.strokeStyle = "#FFFFFF";

  // Rewind
  {
    const rx = 86;
    for (const off of [-7, 5]) {
      cctx.beginPath();
      cctx.moveTo(rx + off, ctrlY - 9);
      cctx.lineTo(rx + off - 12.5, ctrlY);
      cctx.lineTo(rx + off, ctrlY + 9);
      cctx.closePath();
      cctx.fill();
    }
  }
  // Pause
  {
    const px = 147;
    roundedRect(cctx, px - 10, ctrlY - 13, 6.8, 26, 2.5);
    cctx.fill();
    roundedRect(cctx, px + 3.2, ctrlY - 13, 6.8, 26, 2.5);
    cctx.fill();
  }
  // Fast-forward
  {
    const fx = 208;
    for (const off of [-5, 7]) {
      cctx.beginPath();
      cctx.moveTo(fx + off, ctrlY - 9);
      cctx.lineTo(fx + off + 12.5, ctrlY);
      cctx.lineTo(fx + off, ctrlY + 9);
      cctx.closePath();
      cctx.fill();
    }
  }
  // AirPlay (right edge)
  {
    const ax = 262, ay = ctrlY;
    cctx.lineWidth = 1.6;
    cctx.beginPath();
    cctx.arc(ax, ay - 1, 9.2, Math.PI * 0.72, Math.PI * 2.28);
    cctx.stroke();
    cctx.beginPath();
    cctx.arc(ax, ay - 1, 5.6, Math.PI * 0.78, Math.PI * 2.22);
    cctx.stroke();
    cctx.beginPath();
    cctx.moveTo(ax, ay + 2.5);
    cctx.lineTo(ax - 5.0, ay + 9.2);
    cctx.lineTo(ax + 5.0, ay + 9.2);
    cctx.closePath();
    cctx.fill();
  }

  // Bottom Volume Bar with muted speaker LEFT & loud speaker RIGHT (matches reference screenshot!)
  {
    const vy = 446;
    const vx = 40;
    const vw = cardW - 80;
    // Left low speaker icon
    const lsx = 24;
    cctx.fillStyle = "rgba(255,255,255,0.72)";
    cctx.beginPath();
    cctx.moveTo(lsx - 5, vy - 2.6);
    cctx.lineTo(lsx - 2, vy - 2.6);
    cctx.lineTo(lsx + 2, vy - 6);
    cctx.lineTo(lsx + 2, vy + 6);
    cctx.lineTo(lsx - 2, vy + 2.6);
    cctx.lineTo(lsx - 5, vy + 2.6);
    cctx.closePath();
    cctx.fill();

    // Bar
    cctx.fillStyle = "rgba(255, 255, 255, 0.24)";
    roundedRect(cctx, vx, vy - 2.8, vw, 5.6, 2.8);
    cctx.fill();
    cctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    roundedRect(cctx, vx, vy - 2.8, vw * 0.84, 5.6, 2.8);
    cctx.fill();

    // Right loud speaker icon
    const rsx = cardW - 26;
    cctx.fillStyle = "rgba(255,255,255,0.78)";
    cctx.beginPath();
    cctx.moveTo(rsx - 5.5, vy - 2.6);
    cctx.lineTo(rsx - 2, vy - 2.6);
    cctx.lineTo(rsx + 2, vy - 6.2);
    cctx.lineTo(rsx + 2, vy + 6.2);
    cctx.lineTo(rsx - 2, vy + 2.6);
    cctx.lineTo(rsx - 5.5, vy + 2.6);
    cctx.closePath();
    cctx.fill();
    cctx.strokeStyle = "rgba(255,255,255,0.78)";
    cctx.lineWidth = 1.3;
    cctx.beginPath();
    cctx.arc(rsx + 3.2, vy, 3.4, -Math.PI * 0.35, Math.PI * 0.35);
    cctx.stroke();
    cctx.beginPath();
    cctx.arc(rsx + 3.2, vy, 6.2, -Math.PI * 0.35, Math.PI * 0.35);
    cctx.stroke();
  }

  cctx.restore();

  // Subtle rim border on cardCanvas
  cctx.save();
  roundedRect(cctx, 0, 0, cardW, cardH, cardRad);
  cctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
  cctx.lineWidth = 1.0;
  cctx.stroke();
  cctx.restore();

  // --- Build aesthetic lowercase rolling lyrics (DM Serif Display Italic!) ---
  const normLyrics = Array.isArray(lyrics) && lyrics.length
    ? lyrics.map((ln, idx) => {
        const start = Math.max(0, Number(ln.time ?? ln.start ?? 0));
        const nextStart = idx + 1 < lyrics.length
          ? Number(lyrics[idx + 1].time ?? lyrics[idx + 1].start ?? (start + 3.0))
          : safeDur;
        const end = Math.max(start + 0.30, Math.min(safeDur, Number(ln.end ?? nextStart)));
        const rawSungEnd = Number.isFinite(Number(ln.sungEnd)) ? Number(ln.sungEnd) : end;
        const sungEnd = Math.max(start + 0.22, Math.min(end, rawSungEnd));
        return {
          text: String(ln.text || "").trim(),
          start,
          sungEnd,
          end,
          hasWordTiming: Boolean(ln.hasWordTiming && Array.isArray(ln.words) && ln.words.length),
          words: Array.isArray(ln.words) ? ln.words : [],
          autoWords: Array.isArray(ln.autoWords) ? ln.autoWords : [],
        };
      }).filter((l) => l.text)
    : [{ text: trackTitle, start: 0, sungEnd: safeDur, end: safeDur, hasWordTiming: false, words: [], autoWords: [] }];

  const lineBlocks = normLyrics.map((ln) => {
    let tokens = [];
    if (ln.hasWordTiming && ln.words.length) {
      tokens = ln.words.map((w) => ({
        word: String(w.text || "").trim().toLowerCase(),
        start: Math.max(0, Number(w.start)),
        end: Math.max(Number(w.start) + 0.06, Number(w.end)),
      })).filter((w) => w.word);
    } else if (ln.autoWords && ln.autoWords.length) {
      tokens = ln.autoWords.map((w) => ({
        word: String(w.text || "").trim().toLowerCase(),
        start: Math.max(0, Number(w.start)),
        end: Math.max(Number(w.start) + 0.06, Number(w.end)),
      })).filter((w) => w.word);
    } else {
      const raw = ln.text.split(/\s+/).filter(Boolean).map((w) => w.toLowerCase());
      const span = Math.max(0.3, ln.sungEnd - ln.start);
      tokens = raw.map((w, i) => ({
        word: w,
        start: ln.start + (i / raw.length) * span,
        end: ln.start + ((i + 1) / raw.length) * span,
      }));
    }

    const rows = [];
    let cur = [];
    let curLen = 0;
    for (const tok of tokens) {
      const addLen = (cur.length ? 1 : 0) + tok.word.length;
      if (cur.length && (curLen + addLen > 16 || cur.length >= 3)) {
        rows.push(cur);
        cur = [tok];
        curLen = tok.word.length;
      } else {
        cur.push(tok);
        curLen += addLen;
      }
    }
    if (cur.length) rows.push(cur);

    const start = tokens[0]?.start ?? ln.start;
    const end = tokens[tokens.length - 1]?.end ?? ln.sungEnd;
    const avgWordSec = Math.max(0.12, (end - start) / Math.max(1, tokens.length));
    const leadEarly = avgWordSec <= 0.275 ? 0.115 : (avgWordSec >= 0.46 ? 0.07 : 0.09);
    return { rows, start, end, sungEnd: ln.sungEnd, endHold: ln.end, leadEarly };
  });

  for (let i = 0; i < lineBlocks.length; i += 1) {
    const nextStart = i + 1 < lineBlocks.length ? lineBlocks[i + 1].start - lineBlocks[i + 1].leadEarly : safeDur;
    lineBlocks[i].displayEnd = i + 1 < lineBlocks.length
      ? Math.max(lineBlocks[i].end, Math.min(lineBlocks[i].endHold, nextStart - 0.02))
      : safeDur;
    if (i + 1 < lineBlocks.length && lineBlocks[i].displayEnd > nextStart) {
      lineBlocks[i].displayEnd = nextStart;
    }
  }

  const measureCtx = createCanvas(16, 16).getContext("2d");
  const LYRIC_PX = 42;
  const LYRIC_LINE_H = 48;
  const LYRIC_MAX_W = 292;
  const LYRIC_X = 398;
  const LYRIC_CENTER_Y = 720;

  for (const blk of lineBlocks) {
    for (let ri = 0; ri < blk.rows.length; ri += 1) {
      const r = blk.rows[ri];
      let px = LYRIC_PX;
      measureCtx.font = `italic 400 ${px}px ${fontLyric}`;
      const fullStr = r.map((x) => x.word).join(" ");
      let fw = measureCtx.measureText(fullStr).width;
      if (fw > LYRIC_MAX_W) {
        px = Math.max(26, Math.floor((px * LYRIC_MAX_W) / fw));
        measureCtx.font = `italic 400 ${px}px ${fontLyric}`;
      }
      const spW = measureCtx.measureText(" ").width;
      let xc = 0;
      for (const tok of r) {
        const tw = measureCtx.measureText(tok.word).width;
        tok.x = xc;
        tok.w = tw;
        tok.px = px;
        xc += tw + spW;
      }
      r.totalW = xc - spW;
      r.px = px;
    }
  }

  const liveCard = createCanvas(cardW, cardH);
  const bloomW = Math.round(width * 0.25);
  const bloomH = Math.round(height * 0.25);
  const bloomCanvas = createCanvas(bloomW, bloomH);
  const bctx = bloomCanvas.getContext("2d");

  function drawFrame(t) {
    const time = Math.max(0, Number(t || 0));
    const progress = clamp(time / safeDur, 0, 1);

    // 1. Background photo with smooth opening zoom-out settle
    const introZ = lerp(1.10, 1.0, easeOutCubic(time / 1.5));
    const breatheZ = 1.0 + 0.015 * Math.sin(progress * Math.PI);
    ctx.save();
    ctx.fillStyle = "#0b0b0e";
    ctx.fillRect(0, 0, width, height);
    if (heroImg) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.save();
      ctx.filter = "brightness(0.88) contrast(1.16) saturate(0.90)";
      drawCover(ctx, heroImg, 0, 0, width, height, introZ * breatheZ, 0.34);
      ctx.restore();
      // Moody dark edge vignette for crisp dark-and-light contrast (highlights pop, shadows stay deep!)
      const vig = ctx.createRadialGradient(width * 0.52, height * 0.44, 120, width * 0.5, height * 0.5, 680);
      vig.addColorStop(0, "rgba(0, 0, 0, 0)");
      vig.addColorStop(0.65, "rgba(0, 0, 0, 0.14)");
      vig.addColorStop(1, "rgba(0, 0, 0, 0.48)");
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();

    // Soft readability shadow behind right-side lyrics
    const lyrGlow = ctx.createRadialGradient(520, LYRIC_CENTER_Y, 10, 520, LYRIC_CENTER_Y, 235);
    lyrGlow.addColorStop(0, "rgba(0, 0, 0, 0.32)");
    lyrGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = lyrGlow;
    ctx.fillRect(280, LYRIC_CENTER_Y - 235, 440, 470);

    // Subtle film grain
    ctx.drawImage(grainCanvas, 0, 0);

    // 2. TRUE 3D Perspective Apple Music Card — EXACT MATCH to user screenshot direction!
    //    LEFT edge CLOSER & TALLER, RIGHT edge FARTHER & SMALLER (yaw < 0!), subtle slant!
    {
      const introPop = easeOutCubic(time / 1.15);
      const floatY = Math.sin(time * 0.92) * 5.2;
      const scale3d = lerp(1.06, 1.0, introPop);

      // yaw < 0 puts LEFT edge closer (z < 0, bigger) and RIGHT edge receding (z > 0, smaller)!
      const yawDeg = -22 + Math.sin(time * 0.72) * 3.2;
      const pitchDeg = -1.8 + Math.cos(time * 0.56) * 1.6;
      const rollDeg = -3.8 + Math.sin(time * 0.44) * 0.8;

      const yaw = (yawDeg * Math.PI) / 180;
      const pitch = (pitchDeg * Math.PI) / 180;
      const roll = (rollDeg * Math.PI) / 180;
      const focal = 660;

      const lc = liveCard.getContext("2d");
      lc.clearRect(0, 0, cardW, cardH);
      lc.drawImage(cardCanvas, 0, 0);

      // Inline progress bar WITH timestamps on left & right (exact reference screenshot!)
      const barY = 365;
      const tsLeftX = 20;
      const tsRightX = cardW - 20;
      const barX = 56;
      const barW = cardW - 114;

      lc.font = `400 11px ${fontReg}`;
      lc.fillStyle = "rgba(255, 255, 255, 0.72)";
      lc.textBaseline = "middle";
      lc.textAlign = "left";
      lc.fillText(fmtClock(time), tsLeftX, barY);
      lc.textAlign = "right";
      lc.fillText("-" + fmtClock(Math.max(0, safeDur - time)), tsRightX, barY);

      lc.fillStyle = "rgba(255, 255, 255, 0.24)";
      roundedRect(lc, barX, barY - 3, barW, 6, 3);
      lc.fill();
      lc.fillStyle = "rgba(255, 255, 255, 0.94)";
      roundedRect(lc, barX, barY - 3, Math.max(6, barW * progress), 6, 3);
      lc.fill();

      // Flat matte dark card: no gradient sheen overlay!

      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const cr = Math.cos(roll), sr = Math.sin(roll);
      const cx0 = cardCenterX;
      const cy0 = cardCenterY + floatY;

      const project3D = (lx, ly, lz = 0) => {
        const px = (lx - cardW * 0.5) * scale3d;
        const py = (ly - cardH * 0.5) * scale3d;
        const pz = lz * scale3d;

        const x1 = px * cy + pz * sy;
        const z1 = -px * sy + pz * cy;
        const y2 = py * cp - z1 * sp;
        const z2 = py * sp + z1 * cp;
        const x3 = x1 * cr - y2 * sr;
        const y3 = x1 * sr + y2 * cr;

        const persp = focal / (focal + z2);
        return { x: cx0 + x3 * persp, y: cy0 + y3 * persp, z: z2, s: persp };
      };

      const drawPolyRounded = (c, zOffset, fill, stroke, lw = 1) => {
        const steps = 10;
        const pts = [];
        const corners = [
          { cx: cardRad, cy: cardRad, a0: Math.PI, a1: Math.PI * 1.5 },
          { cx: cardW - cardRad, cy: cardRad, a0: Math.PI * 1.5, a1: Math.PI * 2 },
          { cx: cardW - cardRad, cy: cardH - cardRad, a0: 0, a1: Math.PI * 0.5 },
          { cx: cardRad, cy: cardH - cardRad, a0: Math.PI * 0.5, a1: Math.PI },
        ];
        for (const co of corners) {
          for (let i = 0; i <= steps; i += 1) {
            const ang = co.a0 + ((co.a1 - co.a0) * i) / steps;
            pts.push(project3D(co.cx + Math.cos(ang) * cardRad, co.cy + Math.sin(ang) * cardRad, zOffset));
          }
        }
        c.beginPath();
        c.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i].x, pts[i].y);
        c.closePath();
        if (fill) { c.fillStyle = fill; c.fill(); }
        if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
      };

      // A. Soft deep floating drop shadow
      ctx.save();
      ctx.translate(12, 22);
      ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = 38;
      drawPolyRounded(ctx, 12, "rgba(0, 0, 0, 0.45)", null);
      ctx.restore();

      // B. Sleek thin dark-glass 3D thickness (subtle, classy, never bulky!)
      const layers = 5;
      const depthPx = 7;
      for (let li = layers; li >= 1; li -= 1) {
        const zBack = (li / layers) * depthPx;
        drawPolyRounded(
          ctx,
          zBack,
          "rgba(14, 16, 18, 0.72)",
          "rgba(255, 255, 255, 0.06)",
          1.0
        );
      }

      // C. Crisp 72-strip perspective-correct front face
      const STRIPS = 72;
      ctx.save();
      drawPolyRounded(ctx, 0, null, null);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      for (let i = 0; i < STRIPS; i += 1) {
        const x0 = (i / STRIPS) * cardW;
        const x1 = ((i + 1) / STRIPS) * cardW;
        const sw = x1 - x0;

        const tl = project3D(x0, 0, 0);
        const tr = project3D(x1, 0, 0);
        const bl = project3D(x0, cardH, 0);

        const ux = (tr.x - tl.x) / sw;
        const uy = (tr.y - tl.y) / sw;
        const vx = (bl.x - tl.x) / cardH;
        const vy = (bl.y - tl.y) / cardH;

        ctx.save();
        ctx.setTransform(ux, uy, vx, vy, tl.x, tl.y);
        ctx.drawImage(liveCard, x0, 0, Math.min(cardW - x0, sw + 0.9), cardH, 0, 0, sw + 0.9, cardH);
        ctx.restore();
      }
      ctx.restore();

      // D. Crisp subtle outer rim highlight
      ctx.save();
      drawPolyRounded(ctx, 0, null, "rgba(255, 255, 255, 0.10)", 1.0);
      ctx.restore();
    }

    // 3. Optional delicate cursive watermark (upper-right)
    if (wmText) {
      ctx.save();
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.font = `400 32px ${fontScript}`;
      ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "rgba(255, 255, 255, 0.90)";
      ctx.fillText(fitText(ctx, wmText, 240), width - 26, 470);
      ctx.restore();
    }

    // 4. Rolling aesthetic Latin serif italic lyrics (center-right)
    for (let i = 0; i < lineBlocks.length; i += 1) {
      const blk = lineBlocks[i];
      if (time < blk.start - blk.leadEarly - 0.01 || time > blk.displayEnd + 0.02) continue;

      const isLast = i === lineBlocks.length - 1;
      const fadeOut = isLast
        ? 1
        : (1 - easeInOutCubic((time - (blk.displayEnd - 0.14)) / 0.14));
      if (fadeOut <= 0.01) continue;

      let activeRowIdx = 0;
      for (let ri = 0; ri < blk.rows.length; ri += 1) {
        if (time >= blk.rows[ri][0].start - blk.leadEarly) activeRowIdx = ri;
      }
      const winStart = Math.max(0, activeRowIdx - 1);
      const winEnd = Math.min(blk.rows.length - 1, winStart + 2);
      const visibleCount = winEnd - winStart + 1;
      const blockH = visibleCount * LYRIC_LINE_H;
      const startY = LYRIC_CENTER_Y - blockH * 0.5 + LYRIC_LINE_H * 0.5;

      ctx.save();
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";

      for (let ri = winStart; ri <= winEnd; ri += 1) {
        const row = blk.rows[ri];
        const drawY = startY + (ri - winStart) * LYRIC_LINE_H;
        const rowShiftX = ((ri - winStart) === 1 ? 16 : 0);

        for (const tok of row) {
          const triggerAt = tok.start - blk.leadEarly;
          if (time < triggerAt) continue;
          const wDur = Math.max(0.08, tok.end - tok.start);
          const rp = easeOutCubic((time - triggerAt) / Math.min(0.16, Math.max(0.06, wDur * 0.55)));
          const alpha = clamp((0.36 + 0.64 * rp) * fadeOut, 0, 1);
          const ySlide = (1 - rp) * 5.0;

          ctx.save();
          ctx.font = `italic 400 ${tok.px}px ${fontLyric}`;
          ctx.shadowColor = "rgba(0, 0, 0, 0.68)";
          ctx.shadowBlur = 12;
          ctx.shadowOffsetY = 2;
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
          ctx.fillText(tok.word, LYRIC_X + tok.x + rowShiftX, drawY + ySlide);
          ctx.restore();
        }
      }
      ctx.restore();
    }

    // 4.5 Cinema Pro-Mist Soft Bloom & Atmospheric Lighting (melts 3D card + lyrics into photo!)
    ctx.save();
    bctx.clearRect(0, 0, bloomW, bloomH);
    bctx.save();
    // High-contrast threshold: dark card & deep shadows stay pure black in bloom buffer,
    // so ONLY bright highlights & white lyrics emit silky halation glow!
    bctx.filter = "brightness(0.76) contrast(2.15) blur(9px)";
    bctx.drawImage(ctx.canvas, 0, 0, bloomW, bloomH);
    bctx.restore();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = 0.24;
    ctx.drawImage(bloomCanvas, 0, 0, width, height);
    ctx.restore();

    // 5. Gentle smooth fade-to-dark outro
    if (time > safeDur - 0.55) {
      const outro = easeInOutCubic((time - (safeDur - 0.55)) / 0.55);
      ctx.fillStyle = `rgba(0, 0, 0, ${(outro * 0.88).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  return { drawFrame };
}


function createSadRenderer({
  createCanvas,
  ctx,
  width,
  height,
  fps = 60,
  lyrics,
  title,
  durationSec,
  thumbImage,
  bgImage,
  watermark = "",
  audioLevels = null,
}) {
  const pathMod = require("path");
  const fsMod = require("fs");

  let fontSpoken = '"Liberation Sans", "DejaVu Sans", sans-serif';
  let fontUi = '"Liberation Sans", "DejaVu Sans", sans-serif';
  try {
    const { GlobalFonts } = require("@napi-rs/canvas");
    const fontDir = __PKG_SHARED_FONT_DIR;
    const reg = (fp, family) => {
      if (fsMod.existsSync(fp)) {
        GlobalFonts.registerFromPath(fp, family);
        return true;
      }
      return false;
    };
    const okSfBold = reg(pathMod.join(fontDir, "SF-Pro-Display-Bold.otf"), "ZirekuSadSfBold");
    const okSfSemi = reg(pathMod.join(fontDir, "SF-Pro-Display-Semibold.otf"), "ZirekuSadSfSemi");
    const okPopSemi = reg(pathMod.join(fontDir, "Poppins-SemiBold.ttf"), "ZirekuSadPopSemi");
    const okSfReg = reg(pathMod.join(fontDir, "SF-Pro-Text-Regular.otf"), "ZirekuSadSfReg");
    if (okSfBold) fontSpoken = '"ZirekuSadSfBold", "ZirekuSadSfSemi", "ZirekuSadPopSemi", sans-serif';
    else if (okSfSemi) fontSpoken = '"ZirekuSadSfSemi", "ZirekuSadPopSemi", sans-serif';
    else if (okPopSemi) fontSpoken = '"ZirekuSadPopSemi", sans-serif';
    if (okSfReg) fontUi = '"ZirekuSadSfReg", sans-serif';
    else fontUi = fontSpoken;
  } catch {}
  fontSpoken = withUniversalFallback(fontSpoken);
  fontUi = withUniversalFallback(fontUi);

  const heroImg = bgImage || thumbImage || null;
  const wmText = String(watermark || "").trim();
  const safeDur = Math.max(1, Number(durationSec || 20));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const easeOutCubic = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);

  const drawCover = (c, img, x, y, w, h) => {
    if (!img || !img.width || !img.height) return;
    const scale = Math.max(w / img.width, h / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    c.drawImage(img, x + (w - dw) * 0.5, y + (h - dh) * 0.45, dw, dh);
  };

  // Pre-bake crisp HD sad-vibe dark backdrop (very light 0.5px blur so details stay sharp HD!)
  const staticFrame = createCanvas(width, height);
  const sctx = staticFrame.getContext("2d");
  sctx.fillStyle = "#08090c";
  sctx.fillRect(0, 0, width, height);

  if (heroImg) {
    sctx.save();
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = "high";
    sctx.filter = "blur(0.5px) saturate(0.52) contrast(1.16) brightness(0.76)";
    drawCover(sctx, heroImg, -4, -4, width + 8, height + 8);
    sctx.restore();
  }

  sctx.fillStyle = "rgba(10, 12, 18, 0.24)";
  sctx.fillRect(0, 0, width, height);

  const sideGlow = sctx.createRadialGradient(width * 0.85, height * 0.30, 10, width * 0.85, height * 0.30, width * 0.65);
  sideGlow.addColorStop(0, "rgba(165, 178, 205, 0.14)");
  sideGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
  sctx.fillStyle = sideGlow;
  sctx.fillRect(0, 0, width, height);

  const vig = sctx.createRadialGradient(width * 0.5, height * 0.48, width * 0.22, width * 0.5, height * 0.5, width * 0.86);
  vig.addColorStop(0, "rgba(0, 0, 0, 0)");
  vig.addColorStop(1, "rgba(4, 5, 8, 0.58)");
  sctx.fillStyle = vig;
  sctx.fillRect(0, 0, width, height);

  if (wmText) {
    sctx.save();
    sctx.fillStyle = "rgba(255, 255, 255, 0.34)";
    sctx.font = `italic 400 17px ${fontUi}`;
    sctx.textAlign = "right";
    sctx.textBaseline = "bottom";
    sctx.fillText(wmText, width - 26, height - 22);
    sctx.restore();
  }

  const countSyllables = (raw) => {
    const clean = String(raw || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!clean || clean.length <= 3) return 1;
    let w = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
    const groups = w.match(/[aeiouy]{1,2}/g);
    return Math.max(1, Math.min(6, groups ? groups.length : 1));
  };

  const snapToOnset = (targetSec, backSec = 0.12, fwdSec = 0.04, minJump = 0.055) => {
    if (!audioLevels || audioLevels.length < 8) return targetSec;
    const iFrom = Math.max(2, Math.floor((targetSec - backSec) * fps));
    const iTo = Math.min(audioLevels.length - 1, Math.ceil((targetSec + fwdSec) * fps));
    let bestSec = targetSec;
    let bestScore = minJump;
    for (let idx = iFrom; idx <= iTo; idx += 1) {
      const jump = Number(audioLevels[idx] || 0) - Number(audioLevels[idx - 2] || 0);
      const score = jump - Math.abs(idx / fps - targetSec) * 0.18;
      if (score > bestScore) { bestScore = score; bestSec = idx / fps; }
    }
    return bestSec;
  };

  const normLyrics = Array.isArray(lyrics) && lyrics.length
    ? lyrics.map((ln, idx) => {
        const start = Math.max(0, Number(ln.time ?? ln.start ?? 0));
        const nextStart = idx + 1 < lyrics.length ? Number(lyrics[idx + 1].time ?? lyrics[idx + 1].start ?? (start + 3.0)) : safeDur;
        const end = Math.max(start + 0.30, Math.min(safeDur, Number(ln.end ?? nextStart)));
        const rawSungEnd = Number.isFinite(Number(ln.sungEnd)) ? Number(ln.sungEnd) : end;
        const sungEnd = Math.max(start + 0.25, Math.min(end, rawSungEnd));
        return {
          text: String(ln.text || "").trim(),
          start, sungEnd, end,
          hasWordTiming: Boolean(ln.hasWordTiming && Array.isArray(ln.words) && ln.words.length),
          words: Array.isArray(ln.words) ? ln.words : [],
          autoWords: Array.isArray(ln.autoWords) ? ln.autoWords : [],
        };
      }).filter(l => l.text)
    : [{ text: String(title || "Lyrics"), start: 0, sungEnd: safeDur, end: safeDur, hasWordTiming: false, words: [] }];

  const mctx = createCanvas(16, 16).getContext("2d");
  const anchorX = Math.round(width * 0.56);
  const centerY = Math.round(height * 0.42);
  const MAX_LYR_W = Math.round(width * 0.30); // compact 2-3 line aesthetic stack like CapCut/HYpcwl

  const blocks = [];
  for (let i = 0; i < normLyrics.length; i += 1) {
    const ln = normLyrics[i];
    let tokens = [];
    if (ln.hasWordTiming) {
      tokens = ln.words.map(w => ({ word: String(w.text || "").trim(), start: Math.max(0, Number(w.start)), end: Math.max(Number(w.start) + 0.06, Number(w.end)) })).filter(w => w.word);
    }
    if (!tokens.length && Array.isArray(ln.autoWords) && ln.autoWords.length) {
      tokens = ln.autoWords.map(w => ({ word: String(w.text || "").trim(), start: Math.max(0, Number(w.start)), end: Math.max(Number(w.start) + 0.06, Number(w.end)) })).filter(w => w.word);
    }
    if (!tokens.length) {
      const rawWords = ln.text.split(/\s+/).filter(Boolean);
      const minStart = i > 0 ? Math.max(0, normLyrics[i - 1].start + 0.25) : 0;
      const snappedStart = Math.max(minStart, snapToOnset(ln.start, 0.14, 0.03, 0.05));
      const sungSpan = Math.max(0.28, ln.sungEnd - snappedStart);
      const weights = rawWords.map((w, wi) => Math.max(0.85, countSyllables(w) + (wi === rawWords.length - 1 ? 0.22 : 0)));
      const totalW = weights.reduce((a, b) => a + b, 0) || 1;
      let cur = snappedStart;
      tokens = rawWords.map((w, wi) => {
        const dur = (weights[wi] / totalW) * sungSpan;
        const wStart = wi > 0 ? Math.max(cur - 0.03, Math.min(cur + 0.025, snapToOnset(cur, 0.035, 0.025, 0.065))) : cur;
        cur += dur;
        return { word: w, start: wStart, end: wStart + Math.max(0.07, dur) };
      });
    }

    const tokStart = tokens[0].start;
    const tokEnd = tokens[tokens.length - 1].end;
    const avgWordSec = Math.max(0.22, tokEnd - tokStart) / Math.max(1, tokens.length);
    let leadEarly = 0.08, attackFactor = 0.52, attackMin = 0.10, attackMax = 0.24, fadeOutDur = 0.22;
    if (avgWordSec <= 0.275) {
      leadEarly = 0.11; attackFactor = 0.38; attackMin = 0.055; attackMax = 0.11; fadeOutDur = 0.14;
    } else if (avgWordSec >= 0.46) {
      leadEarly = 0.06; attackFactor = 0.60; attackMin = 0.14; attackMax = 0.30; fadeOutDur = 0.28;
    }

    const fontPx = tokens.length <= 4 ? 27 : (tokens.length <= 8 ? 25 : 23);
    const fontStr = `italic 700 ${fontPx}px ${fontSpoken}`;
    mctx.font = fontStr;
    const spaceW = mctx.measureText(" ").width * 0.92;

    const lines = [];
    let curLine = [];
    let curW = 0;
    for (const tk of tokens) {
      const ww = mctx.measureText(tk.word).width;
      const addW = curLine.length ? spaceW + ww : ww;
      if (curLine.length && curW + addW > MAX_LYR_W) {
        lines.push(curLine);
        curLine = [{ ...tk, xOff: 0, w: ww }];
        curW = ww;
      } else {
        curLine.push({ ...tk, xOff: curLine.length ? curW + spaceW : 0, w: ww });
        curW += addW;
      }
    }
    if (curLine.length) lines.push(curLine);

    const lineH = Math.round(fontPx * 1.18);
    const startY = centerY - ((lines.length - 1) * lineH) * 0.5;
    const nextStart = i + 1 < normLyrics.length ? normLyrics[i + 1].start : safeDur;
    const blockEnd = Math.min(safeDur, Math.max(tokEnd + 0.35, Math.min(ln.end, nextStart - 0.05)));

    blocks.push({
      start: Math.max(0, tokStart - leadEarly),
      end: blockEnd,
      lines,
      fontStr,
      lineH,
      startY,
      leadEarly,
      attackFactor,
      attackMin,
      attackMax,
      fadeOutDur,
    });
  }

  return {
    drawFrame(t) {
      ctx.drawImage(staticFrame, 0, 0);

      // Opening soft glow-in that dims smoothly into dark HD sad vibe (0.0s -> 1.4s)
      if (t < 1.45) {
        const p = t < 0.35 ? easeOutCubic(t / 0.35) : (1 - easeOutCubic((t - 0.35) / 1.10));
        if (p > 0.01) {
          ctx.save();
          ctx.fillStyle = `rgba(225, 232, 245, ${(p * 0.18).toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
          ctx.restore();
        }
      }

      for (const b of blocks) {
        if (t < b.start || t > b.end + 0.02) continue;
        const tailAlpha = t > b.end - b.fadeOutDur
          ? clamp((b.end - t) / Math.max(0.05, b.fadeOutDur), 0, 1)
          : 1;
        if (tailAlpha <= 0.01) continue;

        ctx.save();
        ctx.font = b.fontStr;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";

        for (let li = 0; li < b.lines.length; li++) {
          const y = b.startY + li * b.lineH;
          for (const tk of b.lines[li]) {
            const wStart = tk.start - b.leadEarly;
            if (t < wStart) continue;
            const atk = clamp((tk.end - tk.start) * b.attackFactor, b.attackMin, b.attackMax);
            const p = easeOutCubic((t - wStart) / Math.max(0.04, atk));
            const alpha = p * tailAlpha;
            if (alpha <= 0.01) continue;

            const blurPx = (1 - p) * 4.2;
            const sc = 0.94 + p * 0.06;
            const cx = anchorX + tk.xOff;

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(cx + tk.w * 0.5, y);
            ctx.scale(sc, sc);
            if (blurPx > 0.35) ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
            ctx.shadowColor = "rgba(255, 255, 255, 0.52)";
            ctx.shadowBlur = 7;
            ctx.fillStyle = "rgba(246, 248, 252, 0.96)";
            ctx.fillText(tk.word, -tk.w * 0.5, 0);
            ctx.restore();
          }
        }
        ctx.restore();
      }

      // Gentle fade-out to black at end
      if (t > safeDur - 0.85) {
        ctx.fillStyle = `rgba(0, 0, 0, ${clamp((t - (safeDur - 0.85)) / 0.85, 0, 1).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      }
    }
  };
}
// ===== GFXANIME 6 — 60FPS city night Live2D parallax, chunky beat-synced lyrics & glowing purple sweep =====
function createGfxAnime6Renderer({
  createCanvas, ctx, width, height, lyrics = [], title, artist, durationSec,
  bgImage = null, thumbImage = null, watermark = "", fgFrameCanvas = null, animeFrames = [],
}) {
  const path = require("path");
  const fs = require("fs");
  const { GlobalFonts } = require("@napi-rs/canvas");
  for (const [file, family] of [["Montserrat.ttf", "GfxMontserrat"], ["OpenSans.ttf", "GfxOpenSans"]]) {
    const fp = path.join(__LIRIK_FONTS_DIR, file);
    if (fs.existsSync(fp)) GlobalFonts.registerFromPath(fp, family);
  }
  // Kanvas desain 1440x1080 diskalakan presisi ke 960x720 @ 60FPS
  const W = 1440, H = 1080;
  const LYRIC_STACK = withUniversalFallback('"PoppinsBlack", "PoppinsExtraBold", "GfxMontserrat", sans-serif');
  const CREDIT_STACK = withUniversalFallback('"PoppinsExtraBold", "GfxOpenSans", "PoppinsRegular", sans-serif');
  const LYRIC_FONT = (s) => `900 ${s}px ${LYRIC_STACK}`;
  const CREDIT_FONT = `700 29px ${CREDIT_STACK}`;
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smooth = (v) => { const x = clamp01(v); return x * x * (3 - 2 * x); };
  const easeOut = (v) => 1 - Math.pow(1 - clamp01(v), 3);
  const TAU = Math.PI * 2;

  // --- 1. Background: twilight dusk grade + warm upper-left sunset bloom (cached once) ---
  const BW = 1540, BH = 1156;
  const bg = createCanvas(BW, BH);
  {
    const c = bg.getContext("2d");
    const src = bgImage || thumbImage;
    c.fillStyle = "#12100e";
    c.fillRect(0, 0, BW, BH);
    if (src) {
      c.filter = "saturate(0.76) contrast(1.15) brightness(0.76)";
      drawCoverImage(c, src, 0, 0, BW, BH);
      c.filter = "none";
    }
    c.globalCompositeOperation = "soft-light";
    const tone = c.createLinearGradient(0, 0, BW * 0.85, BH);
    tone.addColorStop(0, "rgba(255,212,158,0.60)");
    tone.addColorStop(0.45, "rgba(110,82,66,0.28)");
    tone.addColorStop(1, "rgba(32,26,58,0.50)");
    c.fillStyle = tone;
    c.fillRect(0, 0, BW, BH);
    c.globalCompositeOperation = "screen";
    const sun = c.createRadialGradient(BW * 0.24, BH * 0.12, 20, BW * 0.24, BH * 0.12, BW * 0.45);
    sun.addColorStop(0, "rgba(255,222,165,0.22)");
    sun.addColorStop(0.55, "rgba(255,175,110,0.07)");
    sun.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = sun;
    c.fillRect(0, 0, BW, BH);
    c.globalCompositeOperation = "source-over";
    const vg = c.createRadialGradient(BW * 0.44, BH * 0.42, BH * 0.28, BW / 2, BH / 2, BW * 0.68);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.56)");
    c.fillStyle = vg;
    c.fillRect(0, 0, BW, BH);
  }

  // --- 2. Fallback static character (when mp4 unavailable) — natural shadow, ZERO fake neon border ---
  const CHAR_H = 1080;
  let staticCharCanvas = null;
  if (!fgFrameCanvas && animeFrames[0]) {
    const src = animeFrames[0];
    const cw = Math.round(CHAR_H * (src.width / src.height));
    staticCharCanvas = createCanvas(cw, CHAR_H);
    const g = staticCharCanvas.getContext("2d");
    g.filter = "saturate(0.88) contrast(1.08) brightness(0.94)";
    g.drawImage(src, 0, 0, cw, CHAR_H);
    g.filter = "none";
    g.globalCompositeOperation = "source-atop";
    const shade = g.createLinearGradient(0, CHAR_H * 0.6, 0, CHAR_H);
    shade.addColorStop(0, "rgba(6,5,10,0)");
    shade.addColorStop(1, "rgba(6,5,10,0.42)");
    g.fillStyle = shade;
    g.fillRect(0, 0, cw, CHAR_H);
  }

  // --- 3. Lyrics: chunky bold PoppinsBlack + beat-synced word reveal + PURPLE SWEEP ---
  const isShout = (s) => /(\p{L})\1{3,}/u.test(s) || /^(argh+|grr+|yeah+|woah+|oh+)\b.*!$/iu.test(s);
  function layoutLyric(l, idx) {
    const rawText = String(l.text || "").trim();
    let size = 84;
    let lines = [];
    do {
      ctx.font = LYRIC_FONT(size);
      lines = wrapTextLines(ctx, rawText, 595);
      size -= 4;
    } while (lines.length > 3 && size > 48);
    size += 4;

    const lineWords = lines.map((ln) => ln.split(/\s+/).filter(Boolean));
    const totalWords = lineWords.reduce((a, r) => a + r.length, 0) || 1;
    const srcWords = (l.hasWordTiming && Array.isArray(l.words) && l.words.length)
      ? l.words
      : (Array.isArray(l.autoWords) && l.autoWords.length ? l.autoWords : null);
    const span = Math.max(0.45, (l.sungEnd ?? l.end) - l.start);

    let wCursor = 0;
    const wordTiming = lineWords.map((row) =>
      row.map((wText) => {
        let wStart;
        if (srcWords && srcWords[wCursor]) {
          wStart = srcWords[wCursor].start;
        } else {
          wStart = l.start + (wCursor / totalWords) * Math.min(span * 0.62, 1.35);
        }
        wCursor += 1;
        return { text: wText, start: wStart };
      })
    );

    ctx.font = LYRIC_FONT(size);
    const maxRowW = Math.max(160, ...lines.map((ln) => ctx.measureText(ln).width));
    // Glowing PURPLE SWEEP ("animasi ungu lewat") on alternating / punchy / chorus lines!
    const hasPurpleSweep =
      idx % 2 === 1 ||
      /[?!]$/.test(rawText) ||
      (totalWords <= 4 && idx > 0);

    return { ...l, lines, size, wordTiming, maxRowW, shout: isShout(rawText), hasPurpleSweep };
  }

  const blocks = lyrics.map((l, idx) => layoutLyric(l, idx));
  const FADE_OUT = 0.22, GAP = 0.04;
  blocks.forEach((b, i) => {
    const next = blocks[i + 1];
    b.outEnd = next ? Math.min(b.end, next.start - GAP) : b.end;
    b.fadeOutStart = Math.max(b.start + 0.35, b.outEnd - FADE_OUT);
  });

  // Pill badge mata "oo" yang berkedip & melirik halus (tanpa getar!)
  function drawEyeBadge(t, topBaseline) {
    const y = topBaseline - 118;
    const blinkCycle = (t % 3.4);
    const blinkScale = (blinkCycle > 2.95 && blinkCycle < 3.18)
      ? Math.max(0.14, Math.abs(Math.cos(((blinkCycle - 2.95) / 0.23) * Math.PI)))
      : 1;
    const gazeX = Math.sin((t / 2.8) * TAU) * 2.1;
    ctx.save();
    ctx.fillStyle = "rgba(14, 14, 20, 0.52)";
    ctx.beginPath();
    ctx.roundRect(54, y - 19, 72, 38, 19);
    ctx.fill();
    for (const x of [76, 104]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, blinkScale);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 0, 11.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#161418";
      ctx.beginPath();
      ctx.arc(gazeX, 0.5, 4.4, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function solidText(text, x, y, color) {
    ctx.fillStyle = "rgba(0,0,0,0.68)";
    for (let d = 5; d >= 2; d -= 2) ctx.fillText(text, x + d * 0.5, y + d);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  let dotsTop = 640;
  function drawLyrics(t) {
    let shoutLevel = 0;
    let purpleGlowAmt = 0;
    for (const b of blocks) {
      if (t < b.start || t >= b.outEnd) continue;
      const outA = t > b.fadeOutStart ? 1 - smooth((t - b.fadeOutStart) / FADE_OUT) : 1;
      if (outA <= 0.005) continue;

      const lineH = Math.round(b.size * 1.16);
      const totalH = (b.lines.length - 1) * lineH;
      const first = 720 - totalH / 2;
      dotsTop = first;
      const baseX = 72;

      // Diagonal glowing PURPLE gradient wave sweeping smoothly left -> right across white letters!
      let purpleFill = null;
      let purpleGlow = 0;
      if (b.hasPurpleSweep && !b.shout) {
        const blockSpan = Math.max(0.85, b.fadeOutStart - b.start);
        const sweepDelay = Math.min(0.40, blockSpan * 0.22);
        const sweepDur = Math.min(1.42, Math.max(0.95, blockSpan * 0.72));
        const sp = (t - (b.start + sweepDelay)) / sweepDur;
        if (sp >= -0.15 && sp <= 1.25) {
          const bandHalf = Math.max(112, b.maxRowW * 0.30);
          const sweepX = baseX - bandHalf + sp * (b.maxRowW + bandHalf * 2.2);
          const grad = ctx.createLinearGradient(
            sweepX - bandHalf, first - 60,
            sweepX + bandHalf, first + totalH + 30
          );
          grad.addColorStop(0.00, "#ffffff");
          grad.addColorStop(0.24, "#ead1ff");
          grad.addColorStop(0.40, "#c05cff");
          grad.addColorStop(0.50, "#9333ea");
          grad.addColorStop(0.60, "#c05cff");
          grad.addColorStop(0.76, "#ead1ff");
          grad.addColorStop(1.00, "#ffffff");
          purpleFill = grad;
          purpleGlow = Math.sin(clamp01(sp) * Math.PI);
          purpleGlowAmt = Math.max(purpleGlowAmt, purpleGlow * outA);
        }
      }

      ctx.save();
      ctx.font = LYRIC_FONT(b.size);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      const spaceW = ctx.measureText(" ").width;

      b.wordTiming.forEach((row, ri) => {
        const rowY = first + ri * lineH;
        let wx = baseX;
        for (const wObj of row) {
          const wAge = t - wObj.start;
          const wWidth = ctx.measureText(wObj.text).width;
          if (wAge >= -0.04) {
            const p = easeOut((wAge + 0.04) / 0.24);
            const alpha = (0.35 + 0.65 * p) * outA;
            const slideY = (1 - p) * 10;
            const wy = rowY + slideY;

            ctx.save();
            ctx.globalAlpha = clamp01(alpha);
            if (b.shout) {
              shoutLevel = Math.max(shoutLevel, alpha);
              ctx.shadowColor = "#a855f7";
              for (const blur of [42, 18]) {
                ctx.shadowBlur = blur;
                ctx.fillStyle = "#c084fc";
                ctx.fillText(wObj.text, wx, wy);
              }
              ctx.shadowBlur = 0;
            } else {
              if (outA > 0.30) {
                ctx.fillStyle = "rgba(0, 0, 0, 0.68)";
                ctx.fillText(wObj.text, wx + 3, wy + 5);
              }
              if (purpleFill && purpleGlow > 0.04) {
                ctx.shadowColor = `rgba(168, 85, 247, ${(0.65 * purpleGlow).toFixed(3)})`;
                ctx.shadowBlur = 18;
                ctx.fillStyle = purpleFill;
              } else {
                ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
                ctx.shadowBlur = 8;
                ctx.fillStyle = "#ffffff";
              }
              ctx.fillText(wObj.text, wx, wy);
            }
            ctx.restore();
          }
          wx += wWidth + spaceW;
        }
      });
      ctx.restore();
    }
    return { shout: shoutLevel, purpleGlow: purpleGlowAmt };
  }

  const credit = [title, artist].filter(Boolean).join(" - ") + (watermark ? ` | ${watermark}` : "");

  function drawFrame(t) {
    // Kamera handheld melayang halus & stabil (60FPS, tanpa getaran jitter!)
    const phase = (t / 5.4) * TAU;
    const camX = Math.sin(phase) * 14;
    const camY = Math.sin(phase - 0.35) * 5.5;
    const intro = 1 + 0.04 * (1 - smooth(t / 2.0));

    ctx.save();
    ctx.scale(width / W, height / H);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);

    // 1. Background city dusk layer
    ctx.save();
    ctx.translate(W / 2 + camX, H / 2 + camY);
    ctx.scale(intro, intro);
    ctx.drawImage(bg, -BW / 2, -BH / 2);
    ctx.restore();

    // 2. Rock-solid Lyrics + Blinking "oo" Badge + Track Credit (NO jitter, crisp 60FPS!)
    ctx.save();
    ctx.translate(camX * 0.30, camY * 0.25);
    ctx.textBaseline = "alphabetic";
    const { shout, purpleGlow } = drawLyrics(t);
    drawEyeBadge(t, dotsTop);
    ctx.font = CREDIT_FONT;
    solidText(ellipsize(ctx, credit, 650), 70, 902, "#ffffff");
    ctx.restore();

    // 3. Foreground Live2D Animated Character (gfxanime6-char.mp4) — natural shadow, ZERO fake neon outline!
    const liveChar = fgFrameCanvas || staticCharCanvas;
    if (liveChar) {
      const targetH = 1095;
      const targetW = Math.round(targetH * (liveChar.width / liveChar.height));
      const cx = 1058 + camX * 1.18 + Math.sin((t / 7.2) * TAU) * 6;
      const cy = H + 22 + camY * 1.05;
      const breathe = 1 + 0.0045 * Math.sin((t / 3.4) * TAU);
      const tilt = ((-0.35 + 0.45 * Math.sin((t / 5.8) * TAU)) * Math.PI) / 180;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tilt);
      ctx.scale(intro * breathe, intro * breathe);
      ctx.shadowColor = "rgba(0, 0, 0, 0.52)";
      ctx.shadowBlur = 28;
      ctx.shadowOffsetX = -8;
      ctx.shadowOffsetY = 6;
      ctx.drawImage(liveChar, -targetW / 2, -targetH, targetW, targetH);
      ctx.restore();
    }

    // 4. Subtle bottom atmospheric vignette connecting character lower coat to dark street
    const botGrad = ctx.createLinearGradient(0, H * 0.80, 0, H);
    botGrad.addColorStop(0, "rgba(8, 7, 10, 0)");
    botGrad.addColorStop(1, "rgba(8, 7, 10, 0.36)");
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, H * 0.80, W, H * 0.20);

    // 5. Subtle purple ambient bloom on left while purple sweep glides across lyrics!
    const glowAmt = Math.max(purpleGlow * 0.65, shout);
    if (glowAmt > 0.02) {
      const violet = ctx.createRadialGradient(320, 720, 30, 320, 720, 760);
      violet.addColorStop(0, `rgba(168, 85, 247, ${(0.18 * glowAmt).toFixed(3)})`);
      violet.addColorStop(1, "rgba(168, 85, 247, 0)");
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = violet;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
    }

    // 6. Smooth fade-in / fade-out transitions
    const black = Math.max(1 - smooth(t / 1.0), smooth((t - (durationSec - 0.9)) / 0.9));
    if (black > 0) {
      ctx.fillStyle = `rgba(0,0,0,${black.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  return { drawFrame };
}

// ===== GFXANIME 7 — 60FPS dua adegan (telepon malam -> crush merah muda) dengan lirik miring per kata =====
// Waktu pindah adegan: awal reff (baris yang diulang) terdekat ke tengah klip, atau baris terdekat ke tengah.
function pickGfx7SwitchSec(lyrics = [], durationSec = 30) {
  const lines = lyrics.filter((l) => l && String(l.text || "").trim());
  const key = (l) => String(l.text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const count = new Map();
  for (const l of lines) count.set(key(l), (count.get(key(l)) || 0) + 1);
  const mid = durationSec * 0.48;
  const pool = lines.filter((l) => l.start > durationSec * 0.28 && l.start < durationSec * 0.72);
  if (!pool.length) return mid;
  let best = null;
  for (const l of pool) {
    const cost = Math.abs(l.start - mid) - (count.get(key(l)) > 1 ? durationSec * 0.12 : 0);
    if (!best || cost < best.cost) best = { cost, at: l.start };
  }
  return Math.max(1.2, best.at);
}

// ===== GFXANIME 9 — 60FPS kota malam ungu, lirik tulisan tangan huruf kecil muncul per kata =====
function createGfxAnime9Renderer({
  createCanvas, ctx, width, height, lyrics = [], durationSec, watermark = "", fgFrameCanvas = null,
}) {
  const path = require("path");
  const fs = require("fs");
  const { GlobalFonts } = require("@napi-rs/canvas");
  const hand = path.join(__LIRIK_FONTS_DIR, "ihatcs.ttf");
  if (fs.existsSync(hand)) GlobalFonts.registerFromPath(hand, "GfxHand");
  const W = 768, H = 576, K = width / W, TAU = Math.PI * 2;
  const STACK = withUniversalFallback('"GfxHand", "PoppinsExtraBold", sans-serif');
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smooth = (v) => { const x = clamp01(v); return x * x * (3 - 2 * x); };
  const rnd = (i, s) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
  const X0 = 442, TOP = 240, MAX_W = 302;
  // Font tulisan tangan tidak punya huruf beraksen: é -> e, dan tanda kutip miring -> lurus
  const plain = (s) => String(s || "").trim().toLowerCase()
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u00c0-\u024f\u1e00-\u1eff]/g, (c) => c.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));

  const blocks = lyrics.filter((l) => String(l.text || "").trim()).map((l, bi) => {
    const raw = plain(l.text);
    let size = 39, lines;
    if ("letterSpacing" in ctx) ctx.letterSpacing = "1px";
    for (;;) {
      ctx.font = `${size}px ${STACK}`;
      // Ukuran tiap kata sedikit berbeda, jadi sisakan ruang 6%
      lines = wrapTextLines(ctx, raw, MAX_W * 0.94);
      const wide = Math.max(0, ...lines.map((ln) => ctx.measureText(ln).width));
      if ((lines.length <= 3 && wide <= MAX_W * 0.96) || size <= 20) break;
      size -= 1.5;
    }
    const rows = lines.map((ln) => ln.split(/\s+/).filter(Boolean));
    const total = rows.reduce((a, r) => a + r.length, 0) || 1;
    const src = (l.hasWordTiming && l.words?.length) ? l.words : (l.autoWords?.length ? l.autoWords : null);
    const span = Math.max(0.5, (l.sungEnd ?? l.end) - l.start);
    const words = [];
    let n = 0;
    rows.forEach((row, ri) => {
      let x = 0;
      for (const text of row) {
        const k = bi * 17 + n;
        const sz = size * (0.94 + rnd(k, 1) * 0.15);
        ctx.font = `${sz}px ${STACK}`;
        words.push({
          text, x, ri, sz, dy: (rnd(k, 2) - 0.5) * 4, rot: (rnd(k, 3) - 0.5) * 0.05,
          start: src && src[n] ? src[n].start : l.start + (n / total) * Math.min(span * 0.75, 2.6),
        });
        x += ctx.measureText(text).width + size * 0.34;
        n += 1;
      }
    });
    // Data waktu kadang tidak urut: kata tidak boleh muncul setelah kata berikutnya
    for (let i = words.length - 2; i >= 0; i -= 1) words[i].start = Math.min(words[i].start, words[i + 1].start);
    if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    return { start: l.start, end: l.end, size, words };
  });
  blocks.forEach((b, i) => {
    const next = blocks[i + 1];
    b.out = next ? Math.min(Math.max(b.end, b.start + 0.5), next.start) : Math.max(b.end, b.start + 1);
  });
  // Penutup: gambar padam ke hitam, kunang-kunang tetap melayang sebentar
  const last = blocks[blocks.length - 1];
  const lastSung = last ? Math.max(...last.words.map((w) => w.start)) + 0.6 : 0;
  const outroAt = Math.min(durationSec - 0.7, Math.max(durationSec - 1.8, lastSung));

  const fly = createCanvas(64, 64);
  {
    const g = fly.getContext("2d");
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,225,255,1)");
    gr.addColorStop(0.1, "rgba(245,110,255,0.95)");
    gr.addColorStop(0.3, "rgba(200,40,255,0.32)");
    gr.addColorStop(1, "rgba(150,0,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  }
  function fireflies(t) {
    for (let i = 0; i < 20; i += 1) {
      const sp = 12 + rnd(i, 4) * 20;
      const y = H + 20 - ((t * sp + rnd(i, 5) * (H + 40)) % (H + 40));
      const x = rnd(i, 6) * W + Math.sin(t * 0.6 + i * 1.7) * 16;
      const s = 9 + rnd(i, 7) * 11;
      ctx.globalAlpha = 0.3 + 0.65 * Math.abs(Math.sin(t * 1.1 + i * 2.3));
      ctx.drawImage(fly, x - s, y - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawText(t) {
    const appear = smooth((t - 0.1) / 0.5);
    ctx.save();
    ctx.translate(X0 + Math.sin((t / 5.6) * TAU) * 4, TOP + Math.sin((t / 4.4) * TAU) * 3);
    ctx.rotate(((-0.8 + 0.8 * Math.sin((t / 6.8) * TAU)) * Math.PI) / 180);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#ffffff";
    if ("letterSpacing" in ctx) ctx.letterSpacing = "1px";
    ctx.shadowColor = "rgba(30,0,60,0.75)";
    ctx.shadowBlur = 5 * K;
    ctx.shadowOffsetX = 1.2 * K;
    ctx.shadowOffsetY = 1.6 * K;
    ctx.globalAlpha = appear;
    for (const k of [0, 1]) {
      ctx.beginPath();
      ctx.ellipse(6 + k * 14, -53 + Math.sin(t * 2.6 + k) * 0.8, 5.6, 7.6, 0.08, 0, TAU);
      ctx.fill();
    }
    for (const b of blocks) {
      if (t < b.start - 0.06 || t >= b.out) continue;
      const outA = clamp01((b.out - t) / Math.min(0.22, (b.out - b.start) * 0.25));
      const lh = b.size * 1.5;
      for (const w of b.words) {
        const p = smooth((t - w.start + 0.05) / 0.32);
        if (p <= 0) continue;
        ctx.save();
        ctx.globalAlpha = p * outA;
        ctx.font = `${w.sz}px ${STACK}`;
        ctx.translate(w.x, w.ri * lh + w.dy + (1 - p) * 5);
        ctx.rotate(w.rot);
        ctx.fillText(w.text, 0, 0);
        ctx.restore();
      }
    }
    ctx.restore();
    if (watermark) {
      ctx.save();
      ctx.globalAlpha = 0.72 * appear;
      ctx.font = `17px ${STACK}`;
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(30,0,60,0.75)";
      ctx.shadowBlur = 4 * K;
      ctx.textAlign = "right";
      ctx.fillText(ellipsize(ctx, plain(watermark), 300), W - 22, H - 22);
      ctx.restore();
    }
  }

  function drawFrame(t) {
    ctx.save();
    ctx.scale(width / W, height / H);
    ctx.fillStyle = "#0b0414";
    ctx.fillRect(0, 0, W, H);
    const off = smooth((t - outroAt) / 0.35);
    if (off < 1) {
      if (fgFrameCanvas) ctx.drawImage(fgFrameCanvas, 0, 0, W, H);
      drawText(t);
    }
    if (off > 0) {
      ctx.fillStyle = `rgba(8,0,14,${off.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    fireflies(t);
    const black = Math.max(1 - smooth(t / 0.4), smooth((t - (durationSec - 0.35)) / 0.35));
    if (black > 0) {
      ctx.fillStyle = `rgba(0,0,0,${black.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  return { drawFrame };
}

function createGfxAnime7Renderer({
  createCanvas, ctx, width, height, lyrics = [], title, artist, durationSec,
  watermark = "", fgFrameCanvas = null, switchSec = null, variant = "gfxanime7",
}) {
  const path = require("path");
  const fs = require("fs");
  const { GlobalFonts } = require("@napi-rs/canvas");
  const mont = path.join(__LIRIK_FONTS_DIR, "Montserrat.ttf");
  if (fs.existsSync(mont)) GlobalFonts.registerFromPath(mont, "GfxMontserrat");
  // Kanvas desain 768x576 (sama dengan klip latar) diskalakan ke ukuran video
  const W = 768, H = 576, K = width / W;
  const STACK = withUniversalFallback('"GfxMontserrat", "PoppinsExtraBold", sans-serif');
  // Montserrat adalah font variabel: tebalnya harus diatur lewat fontVariationSettings
  const setFont = (size, weight) => {
    ctx.font = `${weight} ${size}px ${STACK}`;
    if ("fontVariationSettings" in ctx) ctx.fontVariationSettings = `'wght' ${weight}`;
  };
  const TAU = Math.PI * 2;
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smooth = (v) => { const x = clamp01(v); return x * x * (3 - 2 * x); };
  // Posisi teks tiap adegan. Gaya 8: karakter pindah ke kanan di adegan kedua, jadi lirik pindah ke kiri
  const V8 = variant === "gfxanime8";
  const POS_A = V8 ? { x: 441, top: 218, maxW: 304 } : { x: 426, top: 212, maxW: 312 };
  const POS_B = V8 ? { x: 48, top: 216, maxW: 272 } : POS_A;
  const sw = Number.isFinite(switchSec) ? switchSec : pickGfx7SwitchSec(lyrics, durationSec);

  const HOT = /^(crush|love|loves|loved|loving|heart|hearts|baby|kiss|feel|feels|forever|darling|honey|beautiful|cinta|cintaku|sayang|sayangku|hati|hatiku|rindu|rinduku|kangen|suka|jatuh|kasih|kasihku|bahagia|selamanya|manis|cantik|amor|corazon)$/i;

  function layout(l, idx) {
    const raw = String(l.text || "").trim();
    const pos = l.start >= sw - 0.05 ? POS_B : POS_A;
    const MAX_W = pos.maxW;
    let size = 34, lines;
    for (;;) {
      setFont(size, 800);
      lines = wrapTextLines(ctx, raw, MAX_W);
      const wide = Math.max(0, ...lines.map((ln) => ctx.measureText(ln).width));
      if ((lines.length <= 3 && wide <= MAX_W + 6) || size <= 20) break;
      size -= 2;
    }
    const rows = lines.map((ln) => ln.split(/\s+/).filter(Boolean));
    const total = rows.reduce((a, r) => a + r.length, 0) || 1;
    const src = (l.hasWordTiming && l.words?.length) ? l.words : (l.autoWords?.length ? l.autoWords : null);
    const span = Math.max(0.5, (l.sungEnd ?? l.end) - l.start);
    const spaceW = ctx.measureText(" ").width;
    let n = 0;
    const words = [];
    rows.forEach((row, ri) => {
      let x = 0;
      for (const text of row) {
        const w = ctx.measureText(text).width;
        const start = src && src[n] ? src[n].start : l.start + (n / total) * Math.min(span * 0.75, 2.6);
        const bare = text.replace(/[^\p{L}\p{N}]/gu, "");
        words.push({ text, x, ri, start, hot: l.start >= sw - 0.05 && HOT.test(bare) });
        x += w + spaceW;
        n += 1;
      }
    });
    // Data waktu kadang tidak urut: kata tidak boleh muncul setelah kata berikutnya
    for (let i = words.length - 2; i >= 0; i -= 1) words[i].start = Math.min(words[i].start, words[i + 1].start);
    // Tanpa kata kunci: satu baris tiap tiga baris reff tetap diberi aksen di kata terakhir
    if (l.start >= sw - 0.05 && !words.some((w) => w.hot) && idx % 3 === 2 && words.length > 1) words[words.length - 1].hot = true;
    return { start: l.start, end: l.end, size, rows: rows.length, words, pos };
  }
  const blocks = lyrics.filter((l) => String(l.text || "").trim()).map(layout);
  blocks.forEach((b, i) => {
    const next = blocks[i + 1];
    b.out = next ? Math.min(Math.max(b.end, b.start + 0.5), next.start) : Math.max(b.end, b.start + 1);
    if (V8 && b.pos === POS_A) b.out = Math.min(b.out, sw - 0.15);
  });

  // Hati & bintang digambar sekali lalu ditempel, supaya ringan
  const mkHeart = (color) => {
    const c = createCanvas(64, 64), g = c.getContext("2d");
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(32, 54);
    g.bezierCurveTo(4, 34, 8, 10, 22, 10);
    g.bezierCurveTo(28, 10, 32, 15, 32, 19);
    g.bezierCurveTo(32, 15, 36, 10, 42, 10);
    g.bezierCurveTo(56, 10, 60, 34, 32, 54);
    g.fill();
    return c;
  };
  const heart = mkHeart("#ffb3d6");
  const star = createCanvas(24, 24);
  {
    const g = star.getContext("2d");
    const gr = g.createRadialGradient(12, 12, 0, 12, 12, 12);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.28, "rgba(255,255,255,0.75)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 24, 24);
  }
  const rnd = (i, s) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

  function particles(t) {
    for (let i = 0; i < 12; i += 1) {
      const sp = 9 + rnd(i, 1) * 12;
      const y = H + 10 - ((t * sp + rnd(i, 2) * (H + 20)) % (H + 20));
      const x = (V8 && t > sw - 0.1 ? 8 : 395) + rnd(i, 3) * 370 + Math.sin(t * 0.7 + i) * 8;
      const s = 4 + rnd(i, 4) * 4;
      ctx.globalAlpha = (0.35 + 0.45 * Math.abs(Math.sin(t * 1.3 + i * 2))) * smooth(t / 1.2);
      ctx.drawImage(star, x - s, y - s, s * 2, s * 2);
    }
    const burst = t - (sw - 1.0);
    if (burst > 0) {
      for (let i = 0; i < 26; i += 1) {
        const life = 3.2 + rnd(i, 5) * 2.6;
        const age = burst - rnd(i, 6) * 1.1;
        // Ledakan hati saat transisi, sesudahnya hanya beberapa yang terus naik
        if (age < 0 || (i > 8 && age > life)) continue;
        const p = (age % life) / life;
        const s = 7 + rnd(i, 7) * 13;
        const x = rnd(i, 8) * W + Math.sin(age * 1.6 + i) * 14;
        ctx.globalAlpha = 0.72 * Math.sin(Math.PI * clamp01(p)) * (i % 2 ? 1 : 0.7);
        ctx.drawImage(heart, x - s, H + 20 - p * (300 + rnd(i, 9) * 260) - s, s * 2, s * 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  const credit = `_ ${[title, artist].filter(Boolean).join(" - ").toLowerCase()} _`;
  let creditSize = 16;
  setFont(creditSize, 700);
  while (creditSize > 11 && ctx.measureText(credit).width > (V8 ? 288 : 322)) setFont(--creditSize, 700);

  function drawText(t) {
    const pink = smooth((t - sw + 0.4) / 0.8);
    const white = pink > 0.5 ? "#fff6fb" : "#ffffff";
    const pos = t > sw - 0.1 ? POS_B : POS_A;
    ctx.save();
    ctx.translate(pos.x + Math.sin((t / 5.2) * TAU) * 3, pos.top + Math.sin((t / 4.1) * TAU) * 2.2);
    ctx.rotate(((-1.9 + 0.7 * Math.sin((t / 6.4) * TAU)) * Math.PI) / 180);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    // Gaya 8: titik dan judul meredup sebentar saat pindah sisi
    const appear = smooth((t - 0.25) / 0.7) * (V8 ? smooth((Math.abs(t - (sw - 0.1)) - 0.04) / 0.5) : 1);

    // Dua titik di atas lirik, berdenyut pelan
    ctx.globalAlpha = appear;
    ctx.fillStyle = white;
    ctx.shadowColor = pink > 0.5 ? "rgba(255,140,205,0.8)" : "rgba(190,200,255,0.75)";
    ctx.shadowBlur = 8 * K;
    for (const k of [0, 1]) {
      ctx.beginPath();
      ctx.arc(4 + k * 18, -47, 6.2 + 0.5 * Math.sin(t * 3 + k * 1.4), 0, TAU);
      ctx.fill();
    }

    for (const b of blocks) {
      if (t < b.start - 0.06 || t >= b.out || b.pos !== pos) continue;
      const fade = Math.min(0.2, (b.out - b.start) * 0.25);
      const outA = clamp01((b.out - t) / fade);
      const lh = b.size * 1.13;
      setFont(b.size, 800);
      for (const w of b.words) {
        const p = smooth((t - w.start + 0.05) / 0.3);
        if (p <= 0) continue;
        ctx.globalAlpha = p * outA;
        ctx.shadowColor = w.hot ? "rgba(255,70,140,0.85)" : pink > 0.5 ? "rgba(255,170,220,0.6)" : "rgba(200,210,255,0.55)";
        ctx.shadowBlur = (w.hot ? 13 : 9) * K;
        ctx.fillStyle = w.hot ? "#ff5f97" : white;
        ctx.fillText(w.text, w.x, w.ri * lh + (1 - p) * 5);
      }
    }

    ctx.globalAlpha = 0.95 * appear;
    setFont(creditSize, 700);
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 4 * K;
    ctx.fillStyle = white;
    ctx.fillText(credit, 2, 119);
    if (watermark) {
      ctx.globalAlpha = 0.72 * appear;
      setFont(13, 700);
      ctx.fillText(ellipsize(ctx, String(watermark), V8 ? 270 : 300), 14, 140);
    }
    ctx.restore();
  }

  function drawFrame(t) {
    ctx.save();
    ctx.scale(width / W, height / H);
    ctx.fillStyle = "#0b0814";
    ctx.fillRect(0, 0, W, H);
    if (fgFrameCanvas) ctx.drawImage(fgFrameCanvas, 0, 0, W, H);
    particles(t);

    // Kilat merah muda lembut tepat saat pindah adegan
    const d = t - (sw - 0.25);
    const flash = d < 0 ? smooth(1 + d / 0.75) : 1 - smooth(d / 0.95);
    if (flash > 0.004) {
      const g = ctx.createRadialGradient(W * 0.3, H * 0.5, 20, W * 0.42, H * 0.55, W * 0.8);
      g.addColorStop(0, `rgba(255,205,226,${(0.62 * flash).toFixed(3)})`);
      g.addColorStop(1, `rgba(236,110,190,${(0.4 * flash).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    drawText(t);

    const black = Math.max(1 - smooth(t / 0.6), smooth((t - (durationSec - 0.9)) / 0.9));
    if (black > 0) {
      ctx.fillStyle = `rgba(0,0,0,${black.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }
  return { drawFrame };
}

function createStyleRenderer(style, opts) {
  switch (style) {
    case "spotify":
      return createSpotifyRenderer(opts);
    case "focus":
      return createFocusRenderer(opts);
    case "anime":
      return createAnimeRenderer(opts);
    case "gfxanime":
      return createGfxAnimeRenderer(opts);
    case "gfxanime2":
      return createGfxAnime2Renderer(opts);
    case "gfxanime3":
      return createGfxAnime3Renderer(opts);
    case "gfxanime4":
      return createGfxAnime4Renderer(opts);
    case "gfxanime5":
      return createGfxAnime5Renderer(opts);
    case "gfxanime6":
      return createGfxAnime6Renderer(opts);
    case "gfxanime7":
      return createGfxAnime7Renderer(opts);
    case "gfxanime8":
      return createGfxAnime7Renderer({ ...opts, variant: "gfxanime8" });
    case "gfxanime9":
      return createGfxAnime9Renderer(opts);
    case "neon":
      return createNeonRenderer(opts);
    case "polaroid":
      return createPolaroidRenderer(opts);
    case "foto":
      return createFotoRenderer(opts);
    case "foto2":
      return createFoto2Renderer(opts);
    case "sad":
      return createSadRenderer(opts);
    default:
      return null;
  }
}

module.exports = { createStyleRenderer, pickGfx7SwitchSec };
