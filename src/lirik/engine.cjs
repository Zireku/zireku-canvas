#!/usr/bin/env node
/**
 *  LYRICS MOTION — Engine & Worker
 *
 *  Original Source:
 *  Author     : Jeselynn
 *  WA Channel : https://whatsapp.com/channel/0029VbCGZBo2UPBAypTlCh2L
 *  Telegram   : t.me/jeselynn
 *  GitHub     : https://github.com/Bludpahri
 *  WA Group   : https://chat.whatsapp.com/CI1uGjhBEelBMFqkOxbmzT?s=cl&p=a&iam=2
 *
 *  Recode by  : Kyuu
 *  WA Channel : https://whatsapp.com/channel/0029VbDO8tI2phHLTSN2ed0U
 */

const fs = require("fs");
const path = require("path");
const os = require("os");
try { require("dotenv").config({ path: path.resolve(process.cwd(), ".env"), quiet: true }); } catch {}
const { createCanvas, loadImage, GlobalFonts } = require("@napi-rs/canvas");
const LIRIK_MEDIA_DIR = process.env.ZIREKU_LIRIK_MEDIA_DIR
  ? path.resolve(process.env.ZIREKU_LIRIK_MEDIA_DIR)
  : path.resolve(__dirname, "../../media/lirik");
const LIRIK_FONTS_DIR = path.join(LIRIK_MEDIA_DIR, "fonts");
try {
  const fontDir = LIRIK_FONTS_DIR;
  const register = (file, family) => {
    const p = path.join(fontDir, file);
    if (fs.existsSync(p) && GlobalFonts?.registerFromPath) GlobalFonts.registerFromPath(p, family);
  };
  register("Poppins-Black.ttf", "PoppinsBlack");
  register("Poppins-ExtraBold.ttf", "PoppinsExtraBold");
  register("Poppins-Regular.ttf", "PoppinsRegular");
} catch {}
const { ensureUniversalFonts, withUniversalFallback, splitGraphemes } = require("./universal-fonts.cjs");
ensureUniversalFonts();
const { createStyleRenderer, pickGfx7SwitchSec } = require("./themes.cjs");
// LIRIK_MEDIA_DIR resolved above from zireku-canvas/media/lirik

const getTempFile = (name, type, ext) =>
  path.join(os.tmpdir(), `${name}-${type}-${process.pid}-${Date.now()}.${ext}`);
const safeUnlink = (file) => {
  if (!file) return;
  try { fs.unlinkSync(file); } catch {}
};

const WIDTH = 720;
const HEIGHT = 1280;
const FPS = 30;
const MAX_CLIP_SECONDS = 60;
const MIN_CLIP_SECONDS = 5;

const FONT_FAMILY = withUniversalFallback(
  '"JetBrains Mono", "DejaVu Sans Mono", "Liberation Mono", "Noto Sans Mono", Menlo, Consolas, monospace'
);
const FONT_SIZE = 80;
const LINE_H = 128;
const PAD_X = 60;
const ROTATION = -0.06;
const ANCHOR_Y = 0.46;
const CARET_X = 0.62;
const BLUR_SHIFT = 1800;

const COLORS = {
  fn: "#82aaff",
  id: "#f78c6c",
  str: "#c3e88d",
  p: "#c8d3f5",
  kw: "#c792ea",
  type: "#ffcb6b",
  cm: "#697098",
  plain: "#d6deeb",
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function hashString(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h;
}

function formatClock(sec) {
  const total = Math.max(0, Math.round(sec));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

const TIME = "\\d+(?::\\d{1,2}){0,2}(?:\\.\\d+)?";
const RANGE_RE = new RegExp(`(?:^|\\s)(${TIME})\\s*(?:-|–|—|\\bto\\b)\\s*(${TIME})\\s*$`, "i");

function parseTimeToken(token) {
  const parts = String(token || "").trim().split(":");
  if (!parts.length || parts.length > 3) return NaN;
  let total = 0;
  for (const part of parts) {
    if (!/^\d+(?:\.\d+)?$/.test(part)) return NaN;
    total = total * 60 + Number(part);
  }
  return total;
}

function parseClipRange(input) {
  const text = String(input || "").trim();
  const match = text.match(RANGE_RE);
  if (!match) return { query: text, start: null, end: null };
  const start = parseTimeToken(match[1]);
  const end = parseTimeToken(match[2]);
  if (Number.isNaN(start) || Number.isNaN(end)) return { query: text, start: null, end: null };
  return { query: text.slice(0, match.index).trim(), start, end };
}

function checkClipLength(start, end) {
  if (!(end > start)) return "Waktu akhir harus lebih besar dari waktu mulai.";
  const length = end - start;
  if (length > MAX_CLIP_SECONDS + 1e-6) {
    return `Durasi video maksimal ${MAX_CLIP_SECONDS} detik (diminta ${Math.round(length)} detik).`;
  }
  if (length < MIN_CLIP_SECONDS - 1e-6) {
    return `Durasi video minimal ${MIN_CLIP_SECONDS} detik.`;
  }
  return "";
}

const slug = (text) =>
  String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function estimateSungDurationSec(text, maxSpanSec) {
  const clean = String(text || "").trim();
  const wordCount = Math.max(1, clean.split(/\s+/).filter(Boolean).length);
  const charCount = clean.replace(/\s+/g, "").length;
  // Natural vocal cadence: ~0.34s/word + ~0.042s/char, capped tightly so instrumental gaps never drag the sweep
  const est = clamp(wordCount * 0.34 + charCount * 0.042, 0.9, 6.2);
  return Math.min(maxSpanSec, Math.max(0.45, est));
}

function selectLyricLines(parsedLrc, startSec, endSec) {
  const duration = endSec - startSec;
  const startMs = startSec * 1000;
  const endMs = endSec * 1000;
  const lines = [];
  const fallback = [];
  for (let i = 0; i < parsedLrc.length; i += 1) {
    const item = parsedLrc[i];
    const { text, timeStamp } = item;
    if (!slug(text)) continue;
    const nextStamp = i + 1 < parsedLrc.length ? parsedLrc[i + 1].timeStamp : endMs;
    const rawLineEndMs = Number.isFinite(item.endTimeStamp) && item.endTimeStamp > timeStamp + 180
      ? Math.min(item.endTimeStamp, Math.max(nextStamp, timeStamp + 400))
      : nextStamp;

    if (nextStamp <= startMs + 300 || timeStamp >= endMs) continue;
    const start = Math.max(0, (timeStamp - startMs) / 1000);
    const maxEnd = Math.min(duration, Math.max(nextStamp - startMs, timeStamp - startMs + 500) / 1000);
    if (maxEnd - start < 0.2) continue;

    // Extract exact word-level timestamps relative to clip start when TTML spans exist
    let words = [];
    if (Array.isArray(item.words) && item.words.length) {
      for (const w of item.words) {
        const wText = String(w?.text || "").trim();
        if (!wText) continue;
        const wStart = Math.max(0, (Number(w.startMs) - startMs) / 1000);
        const rawWEnd = Number.isFinite(w.endMs) && w.endMs > w.startMs ? w.endMs : w.startMs + 280;
        const wEnd = Math.min(duration, Math.max(wStart + 0.08, (rawWEnd - startMs) / 1000));
        if (wEnd > 0 && wStart < duration) {
          words.push({ text: wText, start: wStart, end: wEnd, wsBefore: w.wsBefore !== false });
        }
      }
    }

    const hasWordTiming = words.length > 0;
    const actualSungEnd = Number.isFinite(item.endTimeStamp) && item.endTimeStamp > timeStamp + 180
      ? clamp((rawLineEndMs - startMs) / 1000, start + 0.25, maxEnd)
      : (hasWordTiming
          ? clamp(words[words.length - 1].end, start + 0.25, maxEnd)
          : Math.min(maxEnd, start + estimateSungDurationSec(text, maxEnd - start)));

    // Hold completed white line briefly during long instrumental pauses instead of disappearing abruptly
    const end = maxEnd - actualSungEnd > 1.8
      ? Math.min(maxEnd, actualSungEnd + 1.05)
      : maxEnd;

    const entry = {
      text: String(text).trim(),
      start,
      end,
      sungEnd: actualSungEnd,
      hasWordTiming,
      words,
    };
    if (timeStamp < startMs - 600) {
      fallback.push(entry);
    } else {
      lines.push(entry);
    }
  }
  return lines.length ? lines : fallback;
}

const T = (text, type) => ({ text, type });

function lyricToCode(text) {
  const w = slug(text).split(" ").filter(Boolean).slice(0, 14);
  if (!w.length) return [];
  const j = (arr) => arr.join("_");
  const h = hashString(text) % 5;

  if (w.length === 1) {
    return [{ indent: 1, tokens: [T(w[0], "fn"), T("()", "p"), T(";", "p")] }];
  }
  if (w.length === 2) {
    return [{ indent: 1, tokens: [T(w[0], "id"), T(".", "p"), T(w[1], "fn"), T("()", "p"), T(";", "p")] }];
  }
  if (h === 1 && w.length >= 5) {
    return [
      { indent: 1, tokens: [T(w[0], "id"), T(".", "p"), T(w[1], "fn"), T("(", "p"), T(w[2], "id"), T(")", "p")] },
      { indent: 2, tokens: [T(".", "p"), T(w[3], "fn"), T("(", "p"), T(`"${j(w.slice(4))}"`, "str"), T(")", "p"), T(";", "p")] },
    ];
  }
  if (h === 2) {
    return [
      { indent: 1, tokens: [T(w[0], "id"), T(".", "p"), T(w[1], "fn"), T("(", "p")] },
      { indent: 2, tokens: [T(`"${j(w.slice(2))}"`, "str"), T(",", "p")] },
      { indent: 1, tokens: [T(")", "p"), T(";", "p")] },
    ];
  }
  if (h === 3) {
    return [
      {
        indent: 1,
        tokens: [T("let", "kw"), T(" ", "plain"), T(j(w.slice(0, 2)), "fn"), T(" = ", "p"), T(j(w.slice(2)), "id"), T(";", "p")],
      },
    ];
  }
  if (h === 4 && w.length >= 4) {
    return [
      {
        indent: 1,
        tokens: [
          T(w[0], "id"), T(".", "p"), T(w[1], "fn"), T("(", "p"), T(j(w.slice(2)), "id"), T(")", "p"),
          T(".", "p"), T("await", "kw"), T(";", "p"),
        ],
      },
    ];
  }

  const methodWords = w.length >= 5 ? 2 : 1;
  const method = w.slice(1, 1 + methodWords);
  const rest = w.slice(1 + methodWords);
  return [
    {
      indent: 1,
      tokens: [T(w[0], "id"), T(".", "p"), T(j(method), "fn"), T("(", "p"), T(j(rest), "id"), T(")", "p"), T(";", "p")],
    },
  ];
}

function buildScript({ lyrics, title, artist, durationSec }) {
  const fnName = slug(title).split(" ").filter(Boolean).slice(0, 5).join("_") || "lyrics";
  const comment = `// ${[title, artist].filter(Boolean).join(" - ")}`.slice(0, 60);
  const lines = [
    { header: true, indent: 0, tokens: [T("use", "kw"), T(" lyrics::{", "p"), T("Song", "type"), T(", ", "p"), T("Artist", "type"), T("};", "p")] },
    { header: true, indent: 0, tokens: [T(comment, "cm")] },
    {
      header: true,
      indent: 0,
      tokens: [
        T("async", "kw"), T(" ", "plain"), T("fn", "kw"), T(" ", "plain"), T(fnName, "fn"), T("()", "p"),
        T(" -> ", "p"), T("Result", "type"), T("<()> {", "p"),
      ],
    },
  ];

  const entries = [];
  for (const lyric of lyrics) {
    const code = lyricToCode(lyric.text);
    if (!code.length) continue;
    const first = lines.length;
    for (const line of code) lines.push({ header: false, ...line });
    const total = code.reduce((n, l) => n + l.tokens.reduce((c, t) => c + t.text.length, 0), 0);
    const gap = Math.max(0.25, lyric.end - lyric.start);

    const typeSeconds = clamp(gap * 0.85, Math.min(0.6, gap * 0.92), 6);
    entries.push({ first, last: lines.length - 1, total, start: lyric.start, typeSeconds });
  }

  const closeIndex = lines.length;
  lines.push({ header: false, indent: 0, tokens: [T("}", "p")] });
  const lastDone = entries.length ? Math.max(...entries.map((e) => e.start + e.typeSeconds)) : 0;

  for (const line of lines) {
    line.text = line.tokens.map((t) => t.text).join("");
    line.length = line.text.length;
  }

  const enterTimes = lines.map(() => -Infinity);
  for (const entry of entries) {
    let offset = 0;
    for (let L = entry.first; L <= entry.last; L += 1) {
      enterTimes[L] = entry.start + entry.typeSeconds * (offset / entry.total);
      offset += lines[L].length;
    }
  }
  const zoomSeconds = clamp(durationSec * 0.06, 0.7, 1.2);
  const closeTime = Math.min(durationSec - 0.35, Math.max(lastDone, durationSec - zoomSeconds));
  enterTimes[closeIndex] = closeTime;

  return { lines, entries, enterTimes, closeIndex, closeTime, zoomSeconds: durationSec - closeTime, durationSec, title, artist };
}

function revealedAt(script, t) {
  const { lines, entries, closeIndex, closeTime } = script;
  const revealed = lines.map((l) => (l.header ? l.length : 0));
  for (const entry of entries) {
    if (t < entry.start) continue;
    const progress = clamp((t - entry.start) / entry.typeSeconds, 0, 1);
    let remaining = Math.min(entry.total, 1 + Math.floor(progress * entry.total));
    for (let L = entry.first; L <= entry.last && remaining > 0; L += 1) {
      revealed[L] = Math.min(lines[L].length, remaining);
      remaining -= revealed[L];
    }
  }
  revealed[closeIndex] = t >= closeTime ? 1 : 0;
  return revealed;
}

function activeLineAt(script, t) {
  let active = 0;
  for (let L = 0; L < script.lines.length; L += 1) {
    if (script.enterTimes[L] <= t) active = L;
  }
  return active;
}

function rgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function createRenderer(ctx, script, options = {}) {
  const width = options.width || WIDTH;
  const height = options.height || HEIGHT;
  const blurEnabled = options.blur !== false;
  const { lines, durationSec, zoomSeconds } = script;

  ctx.font = `bold ${FONT_SIZE}px ${FONT_FAMILY}`;
  const charW = ctx.measureText("M").width || FONT_SIZE * 0.6;

  const gutterW = Math.round(charW * 2.4);
  const maxChars = Math.max(...lines.map((l) => l.indent * 4 + l.length));
  const docW = PAD_X * 2 + gutterW + maxChars * charW;
  const finalZoom = Math.min((width * 0.9) / docW, (height * 0.78) / (lines.length * LINE_H), 0.6);
  const zoomStart = durationSec - zoomSeconds;

  const allFnSet = new Set();
  for (const line of lines) for (const tok of line.tokens) if (tok.type === "fn") allFnSet.add(tok.text);
  const allFnWords = [...allFnSet];

  const titleText = script.title || "Lyrics Motion";
  const artistText = script.artist || "";

  const bgGradient = ctx.createRadialGradient(width / 2, height * 0.45, 80, width / 2, height * 0.5, height * 0.8);
  bgGradient.addColorStop(0, "#121624");
  bgGradient.addColorStop(0.55, "#0a0d16");
  bgGradient.addColorStop(1, "#040508");

  const glowGradient = ctx.createRadialGradient(width * 0.5, height * 0.46, 20, width * 0.5, height * 0.46, width * 0.65);
  glowGradient.addColorStop(0, "rgba(130,170,255,0.14)");
  glowGradient.addColorStop(0.5, "rgba(199,146,234,0.06)");
  glowGradient.addColorStop(1, "rgba(0,0,0,0)");

  const barGradient = ctx.createLinearGradient(0, 0, width, 0);
  barGradient.addColorStop(0, "#82aaff");
  barGradient.addColorStop(0.5, "#c792ea");
  barGradient.addColorStop(1, "#c3e88d");

  let camX = null;
  let camLine = null;

  const lineY = (L) => L * LINE_H;
  const textX = (chars) => PAD_X + gutterW + chars * charW;

  function drawText(text, x, y, color, alpha, blur, z) {
    if (blur > 0.4) {
      ctx.shadowColor = rgba(color, alpha);
      ctx.shadowBlur = blur * z;
      ctx.shadowOffsetX = -BLUR_SHIFT * Math.sin(ROTATION);
      ctx.shadowOffsetY = BLUR_SHIFT * Math.cos(ROTATION);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y - BLUR_SHIFT / z);
      ctx.shadowColor = "rgba(0,0,0,0)";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    } else {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
      ctx.globalAlpha = 1;
    }
  }

  function drawLine(L, revealed, blur, alpha, z, withSquiggle, isActive = false, showLineNum = true) {
    const line = lines[L];
    const baseline = lineY(L) + FONT_SIZE * 0.34;
    if (showLineNum) {
      const numStr = String(L + 1).padStart(2, "0");
      drawText(numStr, PAD_X, baseline, isActive ? "#82aaff" : "#4a5375", alpha * (isActive ? 0.95 : 0.65), blur, z);
    }
    let x = textX(line.indent * 4);
    let left = revealed;
    for (const token of line.tokens) {
      if (left <= 0) break;
      const gTok = splitGraphemes(token.text);
      const shown = gTok.slice(0, left).join("");
      left -= Math.min(gTok.length, left);
      drawText(shown, x, baseline, COLORS[token.type] || COLORS.plain, alpha, blur, z);
      if (token.type === "str" && withSquiggle && blur < 1) {
        const y0 = baseline + 16;
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 4;
        ctx.beginPath();
        const end = x + shown.length * charW;
        for (let sx = x, k = 0; sx < end; sx += 9, k += 1) {
          const sy = y0 + (k % 2 ? 6 : 0);
          if (sx === x) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      x += shown.length * charW;
    }
  }

  function roundedRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawPopup(line, L, revealed, strength) {
    let pos = 0;
    let target = null;
    for (const token of line.tokens) {
      if (revealed > pos && revealed < pos + token.text.length && (token.type === "fn" || token.type === "id")) {
        target = { token, typed: revealed - pos, start: pos };
      }
      pos += token.text.length;
    }
    if (!target || target.typed < 2 || strength <= 0.01) return;
    const suffix = target.token.type === "fn" ? "()" : "";
    const decoyPool = allFnWords.filter((word) => word !== target.token.text);
    const decoy = decoyPool.length ? decoyPool[hashString(target.token.text) % decoyPool.length] : "let_go";
    const rows = [target.token.text + suffix, decoy + (suffix || "()")];
    const popupFont = Math.round(FONT_SIZE * 0.5);
    ctx.font = `${popupFont}px ${FONT_FAMILY}`;
    const rowH = 64;
    const innerW = Math.max(...rows.map((r) => ctx.measureText(r).width));
    const w = innerW + 100;
    const x = textX(line.indent * 4 + target.start) - 8;
    const y = lineY(L) + LINE_H * 0.5 + 6;

    ctx.globalAlpha = strength;
    ctx.shadowColor = "rgba(0,0,0,0.72)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = "#151821";
    roundedRect(x, y, w, rowH * 2 + 12, 10);
    ctx.fill();
    ctx.shadowColor = "rgba(0,0,0,0)";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = "#222838";
    roundedRect(x + 6, y + 6, w - 12, rowH, 8);
    ctx.fill();
    rows.forEach((row, i) => {
      const ry = y + 6 + i * rowH;
      ctx.fillStyle = i === 0 ? "#82aaff" : "#697098";
      ctx.fillRect(x + 26, ry + rowH / 2 - 9, 18, 18);
      ctx.fillStyle = i === 0 ? "#e6edf3" : "#a6accd";
      ctx.fillText(row, x + 62, ry + rowH / 2 + popupFont * 0.34);
    });
    ctx.globalAlpha = 1;
    ctx.font = `bold ${FONT_SIZE}px ${FONT_FAMILY}`;
  }

  function drawFrame(t, dt = 1 / FPS) {
    const revealed = revealedAt(script, t);
    const active = activeLineAt(script, t);

    camLine = camLine === null ? active : camLine + (active - camLine) * (1 - Math.exp(-dt * 3.0));

    const caretWorldX = textX(lines[active].indent * 4 + revealed[active]);
    const targetX = Math.max(0, caretWorldX + 10 - width * CARET_X);
    camX = camX === null ? targetX : camX + (targetX - camX) * (1 - Math.exp(-dt * 3.0));

    const e = t <= zoomStart ? 0 : easeInOutCubic(clamp((t - zoomStart) / zoomSeconds, 0, 1));
    const endZoom = Math.max(0.84, finalZoom);
    const zoom = Math.exp(lerp(0, Math.log(endZoom), e));
    const sx = width / 2;
    const sy = lerp(height * ANCHOR_Y, height * 0.48, e);
    const cx = lerp(camX + width / 2, Math.max(width / 2, camX + width / 2 - 40), e);
    const cy = lerp(lineY(camLine), lineY(Math.max(0, active - 0.5)), e);
    const focus = 1 - e * 0.45;

    ctx.fillStyle = bgGradient;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t * 1.4);
    ctx.fillStyle = glowGradient;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ROTATION * (0.35 + 0.65 * focus));
    ctx.scale(zoom, zoom);
    ctx.translate(-cx, -cy);
    ctx.textBaseline = "alphabetic";
    ctx.font = `bold ${FONT_SIZE}px ${FONT_FAMILY}`;

    if (focus > 0.01) {
      const bandY = lineY(camLine) - LINE_H * 0.5;
      ctx.globalAlpha = focus;
      ctx.fillStyle = "rgba(130,170,255,0.11)";
      ctx.fillRect(cx - 4000, bandY, 8000, LINE_H);
      ctx.fillStyle = "rgba(130,170,255,0.45)";
      ctx.fillRect(cx - 4000, bandY, 8000, 3);
      ctx.fillRect(cx - 4000, bandY + LINE_H - 3, 8000, 3);
      ctx.fillStyle = "#c792ea";
      ctx.fillRect(PAD_X - 24, bandY + 10, 6, LINE_H - 20);
      ctx.globalAlpha = 1;
    }

    for (let L = 0; L < lines.length; L += 1) {
      if (revealed[L] <= 0) continue;
      const d = Math.abs(L - camLine);
      if (focus > 0.5 && d > 6) continue;
      const blur = blurEnabled ? clamp((d - 0.3) * 6.5, 0, 15) * focus : 0;
      const alpha = lerp(1, clamp(1 - d * 0.16, 0.35, 1), focus);
      drawLine(L, revealed[L], blur, alpha, zoom, true, L === active);
    }

    if (focus > 0.01) {
      const activeLine = lines[active];

      const flipY = lineY(camLine) + LINE_H * 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - 3000, flipY, 6000, LINE_H * 0.85);
      ctx.clip();
      ctx.translate(0, flipY);
      ctx.scale(1, -1);
      ctx.translate(0, -flipY);
      drawLine(active, revealed[active], 0, 0.13 * focus, zoom, false, false, false);
      ctx.restore();

      drawPopup(activeLine, active, revealed[active], focus);

      const blink = revealed[active] < activeLine.length || Math.floor(t * 2) % 2 === 0;
      if (blink) {
        ctx.save();
        ctx.fillStyle = "#c3e88d";
        ctx.shadowColor = "#c3e88d";
        ctx.shadowBlur = 14;
        ctx.globalAlpha = focus;
        ctx.fillRect(caretWorldX + 2, lineY(active) - FONT_SIZE * 0.62, 7, FONT_SIZE * 1.0);
        ctx.restore();
      }
    }

    ctx.restore();

    const hudW = width - 72;
    const hudH = 74;
    const hudX = 36;
    const hudY = 38;
    ctx.save();
    ctx.fillStyle = "rgba(16, 20, 34, 0.78)";
    roundedRect(hudX, hudY, hudW, hudH, 20);
    ctx.fill();
    ctx.strokeStyle = "rgba(130, 170, 255, 0.28)";
    ctx.lineWidth = 2;
    roundedRect(hudX, hudY, hudW, hudH, 20);
    ctx.stroke();

    const eqColors = ["#82aaff", "#c792ea", "#c3e88d", "#ffcb6b"];
    for (let b = 0; b < 4; b += 1) {
      const hFrac = 0.28 + 0.72 * Math.abs(Math.sin(t * (4.2 + b * 1.1) + b * 1.3));
      const bh = Math.round(30 * hFrac);
      ctx.fillStyle = eqColors[b];
      roundedRect(hudX + 22 + b * 9, hudY + 37 - bh / 2, 5, bh, 2.5);
      ctx.fill();
    }

    ctx.textBaseline = "middle";
    ctx.font = `bold 23px ${FONT_FAMILY}`;
    const label = artistText ? `${titleText} — ${artistText}` : titleText;
    const maxLabelW = hudW - 104;
    let shownLabel = label;
    while (shownLabel.length > 4 && ctx.measureText(shownLabel).width > maxLabelW) {
      shownLabel = `${shownLabel.slice(0, -2)}…`;
    }
    ctx.fillStyle = "#e6edf3";
    ctx.fillText(shownLabel, hudX + 74, hudY + hudH / 2 + 1);
    ctx.restore();

    const prog = clamp(t / Math.max(0.1, durationSec), 0, 1);
    const barW = width - 72;
    const barX = 36;
    const barY = height - 62;
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
    roundedRect(barX, barY, barW, 6, 3);
    ctx.fill();
    if (prog > 0.005) {
      ctx.fillStyle = barGradient;
      ctx.shadowColor = "rgba(130, 170, 255, 0.65)";
      ctx.shadowBlur = 10;
      roundedRect(barX, barY, Math.max(8, barW * prog), 6, 3);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.textBaseline = "top";
    ctx.font = `bold 20px ${FONT_FAMILY}`;
    ctx.fillStyle = "#82aaff";
    ctx.fillText(formatClock(t), barX, barY + 14);
    ctx.fillStyle = "#697098";
    const totalStr = formatClock(durationSec);
    const totalW = ctx.measureText(totalStr).width;
    ctx.fillText(totalStr, barX + barW - totalW, barY + 14);
    ctx.restore();

    if (t < 0.4) {
      ctx.globalAlpha = 1 - t / 0.4;
      ctx.fillStyle = "#050608";
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    } else if (t > durationSec - 0.6) {
      ctx.globalAlpha = clamp((t - (durationSec - 0.6)) / 0.6, 0, 1);
      ctx.fillStyle = "#050608";
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    }
  }

  return { drawFrame, charW, finalZoom };
}

function rawPixels(canvas, ctx) {
  if (typeof canvas.data === "function") {
    const data = canvas.data();
    return Buffer.isBuffer(data) ? data : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  }
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return Buffer.from(image.data.buffer, image.data.byteOffset, image.data.byteLength);
}

async function loadAnimatedGifFrames(mkCanvas, gifPath) {
  const frames = [];
  if (!gifPath || !fs.existsSync(gifPath)) return frames;
  const { execFileSync } = require("child_process");
  const firstImg = await loadImage(await fs.promises.readFile(gifPath));
  const gw = firstImg.width;
  const gh = firstImg.height;
  if (!(gw > 0 && gh > 0)) return frames;
  const rawRgba = execFileSync(
    "ffmpeg",
    ["-hide_banner", "-loglevel", "error", "-i", gifPath, "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1"],
    { maxBuffer: 140 * 1024 * 1024 }
  );
  const frameBytes = gw * gh * 4;
  const total = Math.floor(rawRgba.length / frameBytes);
  for (let f = 0; f < total; f += 1) {
    const fc = mkCanvas(gw, gh);
    const fctx = fc.getContext("2d");
    const imgData = fctx.createImageData(gw, gh);
    imgData.data.set(rawRgba.subarray(f * frameBytes, (f + 1) * frameBytes));
    fctx.putImageData(imgData, 0, 0);
    frames.push(fc);
  }
  return frames;
}

function computeGfxConfig(bgImage, style = "gfxanime") {
  if (style === "gfxanime7" || style === "gfxanime8" || style === "gfxanime9") {
    return { outW: 960, outH: 720, layoutMode: "landscape", fgW: 960, fgH: 720 };
  }
  if (style === "gfxanime6") {
    return { outW: 960, outH: 720, layoutMode: "landscape", fgW: 534, fgH: 720 };
  }
  if (style === "gfxanime4") {
    return { outW: 720, outH: 1280, layoutMode: "portrait", fgW: 416, fgH: 596 };
  }
  const ar = bgImage && bgImage.width && bgImage.height ? bgImage.width / bgImage.height : (style === "gfxanime3" || style === "gfxanime5" ? 736 / 980 : 4 / 3);
  const roundEven = (n) => Math.max(2, Math.round(n / 2) * 2);
  if (style === "gfxanime5") {
    let outW, outH, layoutMode, fgH;
    if (ar >= 1.22) {
      outW = 960;
      outH = roundEven(clamp(outW / ar, 540, 740));
      layoutMode = "landscape";
      fgH = roundEven(outH * 0.88);
    } else if (ar >= 0.82) {
      outW = 720;
      outH = 720;
      layoutMode = "square";
      fgH = roundEven(outH * 0.78);
    } else {
      // Portrait default 3:4 -> 720x1080 gives crisp headroom for progressive lyrics above her head
      outW = 720;
      outH = roundEven(clamp(outW / ar, 1080, 1280));
      layoutMode = "portrait";
      fgH = roundEven(outH * 0.66);
    }
    const fgW = roundEven(fgH * (864 / 1080));
    return { outW, outH, layoutMode, fgW, fgH };
  }
  if (style === "gfxanime3") {
    let outW, outH, layoutMode, fgH;
    if (ar >= 1.22) {
      outW = 960;
      outH = roundEven(clamp(outW / ar, 540, 740));
      layoutMode = "landscape";
      fgH = roundEven(outH * 0.66);
    } else if (ar >= 0.82) {
      outW = 720;
      outH = 720;
      layoutMode = "square";
      fgH = roundEven(outH * 0.56);
    } else {
      outW = 720;
      outH = roundEven(clamp(outW / ar, 900, 1280));
      layoutMode = "portrait";
      fgH = roundEven(outH * 0.40);
    }
    const fgW = roundEven(fgH * (690 / 480));
    return { outW, outH, layoutMode, fgW, fgH };
  }
  const isV2 = style === "gfxanime2";
  let outW, outH, layoutMode, fgFrac;
  if (ar >= 1.22) {
    outW = 960;
    outH = roundEven(clamp(outW / ar, 540, 740));
    layoutMode = "landscape";
    fgFrac = isV2 ? 0.88 : 0.80;
  } else if (ar >= 0.82) {
    outW = 720;
    outH = 720;
    layoutMode = "square";
    fgFrac = isV2 ? 0.72 : 0.64;
  } else {
    outW = 720;
    outH = roundEven(clamp(outW / ar, 900, 1280));
    layoutMode = "portrait";
    fgFrac = isV2 ? 0.50 : 0.44;
  }
  const srcRatio = isV2 ? (708 / 1070) : (432 / 512);
  const fgH = roundEven(outH * fgFrac);
  const fgW = roundEven(fgH * srcRatio);
  return { outW, outH, layoutMode, fgW, fgH };
}

function createChromaMp4FrameStream(mp4Path, fgW, fgH, durationSec, streamFps = FPS, variant = "gfxanime", scenes = null) {
  const { spawn } = require("child_process");
  const frameBytes = fgW * fgH * 4;
  let vf;
  if (variant === "gfxanime6") {
    vf = `fps=${streamFps},scale=${fgW}:${fgH}:flags=lanczos,format=rgba,chromakey=0x00FF00:0.15:0.045,despill=type=green:mix=0.55:expand=0,eq=saturation=0.90:contrast=1.08:brightness=-0.03,format=rgba`;
  } else if (variant === "anime") {
    vf = `fps=${streamFps},scale=${fgW}:${fgH}:flags=lanczos,unsharp=5:5:0.75:5:5:0.0,chromakey=0x00AF42:0.14:0.04,despill=type=green:mix=0.45:expand=0,eq=brightness=-0.10:contrast=1.08:saturation=0.72,format=rgba`;
  } else if (variant === "gfxanime2") {
    vf = `fps=${streamFps},crop=708:1070:0:0,hflip,scale=${fgW}:${fgH}:flags=lanczos,unsharp=5:5:0.85:5:5:0.0,eq=contrast=1.07:saturation=1.12:brightness=0.015,chromakey=0x74DF3F:0.12:0.03,despill=type=green:mix=0.28:expand=0,format=rgba`;
  } else if (variant === "gfxanime3") {
    vf = `fps=${streamFps},crop=690:480:80:0,hflip,scale=${fgW}:${fgH}:flags=lanczos,unsharp=5:5:0.80:5:5:0.0,chromakey=0x00b848:0.13:0.035,despill=type=green:mix=0.42:expand=0,eq=contrast=1.05:saturation=1.05:brightness=-0.03:gamma_r=1.06:gamma_b=0.92,format=rgba`;
  } else if (variant === "gfxanime4") {
    vf = `fps=${streamFps},crop=510:730:105:138,scale=${fgW}:${fgH}:flags=lanczos,unsharp=5:5:0.75:5:5:0.0,chromakey=0x00af3f:0.13:0.035,despill=type=green:mix=0.55:expand=0,format=rgba`;
  } else if (variant === "gfxanime5") {
    vf = `fps=${streamFps},hflip,scale=${fgW}:${fgH}:flags=lanczos,unsharp=5:5:0.70:5:5:0.0,chromakey=0x0bae3e:0.125:0.032,despill=type=green:mix=0.58:expand=0,format=rgba`;
  } else {
    vf = `fps=${streamFps},crop=432:512:70:64,scale=${fgW}:${fgH}:flags=lanczos,unsharp=5:5:0.85:5:5:0.0,eq=contrast=1.08:saturation=1.15:brightness=0.015,chromakey=0x0044BA:0.13:0.03,despill=type=blue:mix=0.45:expand=0,format=rgba`;
  }
  let inputArgs = ["-stream_loop", "-1", "-i", mp4Path, "-t", String(durationSec + 1), "-vf", vf];
  if (scenes && !scenes.nextPath) {
    // Satu klip latar penuh yang diulang
    inputArgs = ["-stream_loop", "-1", "-i", mp4Path, "-t", String(durationSec + 1), "-vf", `scale=${fgW}:${fgH}:flags=lanczos,fps=${streamFps},format=rgba`];
  } else if (scenes) {
    // Dua klip latar yang dilebur di detik pindah adegan, tetap satu proses ffmpeg.
    // fps harus paling akhir: di ffmpeg 7 setpts menghapus info frame rate dan xfade menolaknya.
    const fade = 1;
    const at = Math.max(0.1, scenes.switchSec - 0.75);
    const prep = (i) => `[${i}:v]setpts=PTS-STARTPTS,scale=${fgW}:${fgH}:flags=lanczos,format=yuv420p,fps=${streamFps}[s${i}]`;
    inputArgs = [
      "-stream_loop", "-1", "-t", (at + fade + 0.2).toFixed(3), "-i", mp4Path,
      "-stream_loop", "-1", "-t", (durationSec - at + 2).toFixed(3), "-i", scenes.nextPath,
      "-filter_complex", `${prep(0)};${prep(1)};[s0][s1]xfade=transition=fade:duration=${fade}:offset=${at.toFixed(3)},format=rgba[v]`,
      "-map", "[v]", "-t", String(durationSec + 1),
    ];
  }
  const proc = spawn(
    "ffmpeg",
    [
      "-hide_banner", "-loglevel", "error",
      ...inputArgs,
      "-f", "rawvideo",
      "pipe:1",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  let ended = false;
  let streamErr = null;
  let errText = "";
  const chunks = [];
  let buffered = 0;
  let waiter = null;
  proc.stderr.on("data", (d) => { if (errText.length < 600) errText += d; });

  const tryFulfill = () => {
    if (!waiter) return;
    if (buffered >= frameBytes) {
      const w = waiter;
      waiter = null;
      const out = Buffer.concat(chunks, buffered);
      const frame = out.subarray(0, frameBytes);
      const rest = out.subarray(frameBytes);
      chunks.length = 0;
      if (rest.length) chunks.push(rest);
      buffered = rest.length;
      if (buffered < frameBytes * 4) proc.stdout.resume();
      w.resolve(frame);
    } else if (ended || streamErr) {
      const w = waiter;
      waiter = null;
      w.resolve(null);
    }
  };

  proc.stdout.on("data", (chunk) => {
    chunks.push(chunk);
    buffered += chunk.length;
    if (buffered >= frameBytes * 8) proc.stdout.pause();
    tryFulfill();
  });
  proc.stdout.on("end", () => { ended = true; tryFulfill(); });
  proc.on("error", (err) => { streamErr = err; ended = true; tryFulfill(); });
  proc.on("close", () => { ended = true; tryFulfill(); });

  return {
    nextFrame: () => new Promise((resolve) => {
      waiter = { resolve };
      tryFulfill();
    }),
    errorText: () => String(streamErr?.message || errText).trim(),
    close: () => { try { proc.kill("SIGKILL"); } catch {} }
  };
}

async function computeAudioEnvelope(audioPath, startSec, durationSec, fps) {
  try {
    const { execFile } = require("child_process");
    const sampleRate = 1800;
    const pcm = await new Promise((resolve, reject) => {
      execFile(
        "ffmpeg",
        [
          "-hide_banner", "-loglevel", "error",
          "-accurate_seek", "-ss", String(startSec),
          "-t", String(durationSec + 0.25),
          "-i", audioPath,
          "-ac", "1",
          "-ar", String(sampleRate),
          "-f", "s16le",
          "pipe:1",
        ],
        { encoding: "buffer", maxBuffer: 32 * 1024 * 1024, timeout: 15000 },
        (err, stdout) => (err ? reject(err) : resolve(stdout))
      );
    });
    const totalSamples = Math.floor(pcm.length / 2);
    const totalFrames = Math.max(1, Math.round(durationSec * fps));
    const samplesPerFrame = Math.max(1, Math.floor(sampleRate / fps));
    const raw = new Float32Array(totalFrames);
    for (let f = 0; f < totalFrames; f += 1) {
      const s0 = Math.min(totalSamples - 1, Math.floor((f / fps) * sampleRate));
      const s1 = Math.min(totalSamples, s0 + samplesPerFrame * 2);
      let sumSq = 0;
      let count = 0;
      for (let s = s0; s < s1; s += 1) {
        const v = pcm.readInt16LE(s * 2) / 32768;
        sumSq += v * v;
        count += 1;
      }
      raw[f] = count > 0 ? Math.sqrt(sumSq / count) : 0;
    }
    const sorted = Array.from(raw).sort((a, b) => a - b);
    const refPeak = Math.max(0.05, sorted[Math.floor(sorted.length * 0.92)] || 0.25);
    const smoothed = new Float32Array(totalFrames);
    let prev = 0.25;
    for (let f = 0; f < totalFrames; f += 1) {
      const norm = clamp(Math.pow(raw[f] / refPeak, 0.85), 0.08, 1.0);
      prev = prev * 0.56 + norm * 0.44;
      smoothed[f] = prev;
    }
    return smoothed;
  } catch {
    return null;
  }
}

function countSyllablesShared(raw) {
  const clean = String(raw || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!clean) return 1;
  if (clean.length <= 3) return 1;
  let w = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "");
  w = w.replace(/^y/, "");
  const groups = w.match(/[aeiouy]{1,2}/g);
  let count = groups ? groups.length : 1;
  if (String(raw).includes("-")) count += 0.6;
  return Math.max(1, Math.min(6, count));
}

function buildAutoWordsForLine(line, audioLevels, fps) {
  const rawWords = String(line.text || "").trim().split(/\s+/).filter(Boolean);
  if (!rawWords.length) return [];
  const start = Math.max(0, Number(line.start || 0));
  const rawEnd = Number.isFinite(Number(line.sungEnd)) ? Number(line.sungEnd) : Number(line.end || start + 1);
  const sungEnd = Math.max(start + 0.25, rawEnd);
  const sungSpan = Math.max(0.25, sungEnd - start);

  const weights = rawWords.map((w, wi) => {
    let wt = countSyllablesShared(w);
    if (wi < rawWords.length - 1) {
      if (/[,;:]/.test(w)) wt += 0.35;
      else if (/[.!?]$/.test(w)) wt += 0.45;
    } else {
      wt += 0.20;
    }
    return Math.max(0.85, wt);
  });
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;

  const snapWordOnset = (sec) => {
    if (!audioLevels || audioLevels.length < 8) return sec;
    const iFrom = Math.max(2, Math.floor((sec - 0.032) * fps));
    const iTo = Math.min(audioLevels.length - 1, Math.ceil((sec + 0.024) * fps));
    let best = sec;
    let bestScore = 0.062;
    for (let idx = iFrom; idx <= iTo; idx += 1) {
      const jump = Number(audioLevels[idx] || 0) - Number(audioLevels[idx - 2] || 0);
      const penalty = Math.abs(idx / fps - sec) * 0.22;
      if (jump - penalty > bestScore) {
        bestScore = jump - penalty;
        best = idx / fps;
      }
    }
    return Math.max(sec - 0.03, Math.min(sec + 0.025, best));
  };

  let cur = start;
  const out = [];
  for (let wi = 0; wi < rawWords.length; wi += 1) {
    const dur = (weights[wi] / totalW) * sungSpan;
    const wStart = wi === 0 ? start : snapWordOnset(cur);
    const wEnd = Math.min(sungEnd, Math.max(wStart + 0.06, wStart + dur));
    out.push({ text: rawWords[wi], start: wStart, end: wEnd });
    cur += dur;
  }
  return out;
}

async function computeVocalOnsetEnvelope(audioPath, startSec, durationSec, fps = 50) {
  try {
    const { execFile } = require("child_process");
    const sampleRate = 2000;
    const pcm = await new Promise((resolve, reject) => {
      execFile(
        "ffmpeg",
        [
          "-nostdin", "-hide_banner", "-loglevel", "error",
          "-accurate_seek", "-ss", String(startSec),
          "-t", String(durationSec + 0.3),
          "-i", audioPath,
          "-af", "highpass=f=300,lowpass=f=3400",
          "-ac", "1",
          "-ar", String(sampleRate),
          "-f", "s16le",
          "pipe:1",
        ],
        { encoding: "buffer", maxBuffer: 32 * 1024 * 1024, timeout: 15000 },
        (err, stdout) => (err ? reject(err) : resolve(stdout))
      );
    });
    const totalSamples = Math.floor(pcm.length / 2);
    const hop = Math.max(1, Math.floor(sampleRate / fps));
    const win = hop * 2;
    const totalFrames = Math.max(1, Math.floor(totalSamples / hop));
    const env = new Float32Array(totalFrames);
    for (let f = 0; f < totalFrames; f += 1) {
      const s0 = f * hop;
      const s1 = Math.min(totalSamples, s0 + win);
      let sumSq = 0;
      let count = 0;
      for (let s = s0; s < s1; s += 1) {
        const v = pcm.readInt16LE(s * 2) / 32768;
        sumSq += v * v;
        count += 1;
      }
      env[f] = count > 0 ? Math.sqrt(sumSq / count) : 0;
    }
    const sorted = Array.from(env).sort((a, b) => a - b);
    const refPeak = Math.max(0.02, sorted[Math.floor(sorted.length * 0.95)] || 0.12);
    for (let f = 0; f < totalFrames; f += 1) {
      env[f] = Math.min(1, env[f] / refPeak);
    }
    const flux = new Float32Array(totalFrames);
    for (let f = 3; f < totalFrames; f += 1) {
      flux[f] = Math.max(0, env[f] - (env[f - 2] + env[f - 3]) * 0.5);
    }
    return { env, flux, fps };
  } catch {
    return null;
  }
}


function normalizeLyricSpacing(str) {
  return String(str || "")
    .replace(/\s+/g, " ")
    .replace(/([\p{L}\p{N}])\s*-\s+([\p{L}\p{N}])/gu, "$1-$2")
    .replace(/([\p{L}\p{N}])\s+-\s*([\p{L}\p{N}])/gu, "$1-$2")
    .replace(/\s+([.,!?;:'"â€™)\]}])/g, "$1")
    .replace(/([(\[{â€œâ€˜])\s+/g, "$1")
    .trim();
}

function mergeWordTokens(rawWords) {
  if (!Array.isArray(rawWords) || !rawWords.length) return [];
  const merged = [];
  for (const item of rawWords) {
    const txt = String(item?.text || "").trim();
    if (!txt) continue;
    const prev = merged[merged.length - 1];
    if (prev && (prev.text.endsWith("-") || /^['â€™.,!?;:]+/.test(txt))) {
      prev.text = prev.text + txt;
      prev.end = Math.max(prev.end, Number(item.end || prev.end));
    } else {
      merged.push({ ...item, text: txt });
    }
  }
  return merged;
}

function alignLyricsToAudio(lyrics, audioLevels, fps, durationSec, vocalOnset = null) {
  if (!Array.isArray(lyrics) || !lyrics.length) return lyrics;
  const safeDur = Math.max(1, Number(durationSec || 30));

  // NOTE: Do NOT run blind global cross-correlation across periodic pop/R&B drum mixes,
  // because snare/hi-hat hits can falsely shift lyrics by +-0.5s..0.9s (verified on bloodline).
  // Instead, preserve verified provider timestamps (BetterLyrics/TTML/Unison/LRCLIB) exactly,
  // and build tempo-adaptive syllable-weighted autoWords locked strictly to [start, sungEnd].
  // Human-tagged line-synced LRC/non-TTML lyrics consistently carry ~180ms reaction lag
  // behind the true vocal attack (verified across bloodline & Here With Me).
  // Studio-aligned TTML WordSync (hasWordTiming=true) stays untouched at 0ms offset!
  const LRC_LEAD_COMP_SEC = 0.20;

  return lyrics.map((ln) => {
    const hasNativeWords = Boolean(ln.hasWordTiming && Array.isArray(ln.words) && ln.words.length > 0);
    const leadComp = hasNativeWords ? 0 : LRC_LEAD_COMP_SEC;
    const start = clamp(Number(ln.start || 0) - leadComp, 0, Math.max(0, safeDur - 0.22));
    const end = clamp(Number(ln.end || start + 1) - leadComp, start + 0.22, safeDur);
    const rawSungEnd = Number.isFinite(Number(ln.sungEnd)) ? Number(ln.sungEnd) - leadComp : end;
    const sungEnd = clamp(rawSungEnd, start + 0.20, end);
    const words = mergeWordTokens(
      Array.isArray(ln.words)
        ? ln.words.map((w) => ({
            ...w,
            start: clamp(Number(w.start || 0), 0, safeDur),
            end: clamp(Number(w.end || 0), 0, safeDur),
          }))
        : []
    );

    const cleanText = normalizeLyricSpacing(ln.text);
    const copy = { ...ln, text: cleanText, start, sungEnd, end, words, appliedGlobalShift: -leadComp };
    if (!(copy.hasWordTiming && words.length > 0)) {
      const snapLevels = vocalOnset ? vocalOnset.flux : audioLevels;
      const snapFps = vocalOnset ? vocalOnset.fps : fps;
      copy.autoWords = buildAutoWordsForLine(copy, snapLevels, snapFps);
    }
    const wc = Math.max(1, String(copy.text || "").trim().split(/\s+/).filter(Boolean).length);
    const avgWordSec = Math.max(0.12, (copy.sungEnd - copy.start) / wc);
    copy.avgWordSec = avgWordSec;
    copy.tempoMode = avgWordSec <= 0.275 ? "fast" : (avgWordSec >= 0.46 ? "slow" : "medium");
    return copy;
  });
}

async function renderLyricsVideo({
  createCanvas: mkCanvas,
  audioPath,
  outputPath,
  startSec,
  durationSec,
  script,
  lyrics = [],
  title = "",
  artist = "",
  searchQuery = "",
  thumbBuffer = null,
  bgBuffer = null,
  hasCustomBg = false,
  watermark = "",
  style = "code",
  blur = true,
  timeoutMs = 4 * 60 * 1000,
}) {
  const { spawn } = require("child_process");
  const isGfxStyle = style === "gfxanime" || style === "gfxanime2" || style === "gfxanime3" || style === "gfxanime4" || style === "gfxanime5" || style === "gfxanime6" || style === "gfxanime7" || style === "gfxanime8" || style === "gfxanime9";
  const isFotoStyle = style === "foto" || style === "foto2";
  const isSadStyle = style === "sad";
  const isSmoothStyle = isGfxStyle || style === "anime" || isFotoStyle || isSadStyle;
  const renderFps = isSmoothStyle ? 60 : FPS;
  const fgStreamFps = style === "anime" ? 15 : Math.min(30, renderFps);
  const fgStepMod = Math.max(1, Math.round(renderFps / fgStreamFps));
  const [audioLevels, vocalOnset] = await Promise.all([
    computeAudioEnvelope(audioPath, startSec, durationSec, renderFps),
    computeVocalOnsetEnvelope(audioPath, startSec, durationSec, 50),
  ]);
  const alignedLyrics = alignLyricsToAudio(lyrics, audioLevels, renderFps, durationSec, vocalOnset);
  let thumbImage = null;
  if (thumbBuffer && Buffer.isBuffer(thumbBuffer)) {
    try { thumbImage = await loadImage(thumbBuffer); } catch {}
  }
  let bgImage = null;
  if (bgBuffer && Buffer.isBuffer(bgBuffer)) {
    try {
      bgImage = await loadImage(bgBuffer);
    } catch (err) {
      throw new UserError(`Gagal memproses gambar latar (${err?.message || "format tidak didukung"}). Coba kirim foto JPG/PNG biasa.`);
    }
  } else if (style === "gfxanime6") {
    const cityBgPath = path.join(LIRIK_MEDIA_DIR, "gfxanime6-bg.jpg");
    if (fs.existsSync(cityBgPath)) {
      try { bgImage = await loadImage(await fs.promises.readFile(cityBgPath)); } catch {}
    }
  } else if (style === "gfxanime3") {
    const cafeBgPath = path.join(LIRIK_MEDIA_DIR, "gfx3-cafe-bg.jpg");
    if (fs.existsSync(cafeBgPath)) {
      try { bgImage = await loadImage(await fs.promises.readFile(cafeBgPath)); } catch {}
    }
  } else if (style === "gfxanime5") {
    const sunsetBgPath = path.join(LIRIK_MEDIA_DIR, "gfxanime5-default-bg.jpg");
    if (fs.existsSync(sunsetBgPath)) {
      try { bgImage = await loadImage(await fs.promises.readFile(sunsetBgPath)); } catch {}
    }
  } else if (isSadStyle) {
    const sadBgPath = path.join(LIRIK_MEDIA_DIR, "liriksad-default-bg.jpg");
    if (fs.existsSync(sadBgPath)) {
      try { bgImage = await loadImage(await fs.promises.readFile(sadBgPath)); } catch {}
    }
  } else if (isFotoStyle) {
    const fotoBgPath = path.join(LIRIK_MEDIA_DIR, "lirikfoto-default-bg.jpg");
    if (fs.existsSync(fotoBgPath)) {
      try { bgImage = await loadImage(await fs.promises.readFile(fotoBgPath)); } catch {}
    }
  }

  let tableImage = null;
  if (style === "gfxanime3") {
    const tblPath = path.join(LIRIK_MEDIA_DIR, "gfx3-cafe-table.png");
    if (fs.existsSync(tblPath)) {
      try { tableImage = await loadImage(await fs.promises.readFile(tblPath)); } catch {}
    }
  }

  let outW = WIDTH;
  let outH = HEIGHT;
  let layoutMode = "portrait";
  let fgW = 0;
  let fgH = 0;
  if (isGfxStyle) {
    ({ outW, outH, layoutMode, fgW, fgH } = computeGfxConfig(bgImage, style));
  } else if (isSadStyle) {
    outW = 720;
    outH = 960;
    layoutMode = "portrait";
  } else if (isFotoStyle) {
    outW = 720;
    outH = 1280;
    layoutMode = "portrait";
  }

  const canvas = mkCanvas(outW, outH);
  const ctx = canvas.getContext("2d");

  let animeFrames = [];
  let fgStream = null;
  let fgFrameCanvas = null;
  let switchSec = null;
  if (style === "anime") {
    const gabPath = path.join(LIRIK_MEDIA_DIR, "anime-gab.mp4");
    if (fs.existsSync(gabPath)) {
      fgW = WIDTH + 20;
      fgH = 556;
      fgFrameCanvas = mkCanvas(fgW, fgH);
      fgStream = createChromaMp4FrameStream(gabPath, fgW, fgH, durationSec, fgStreamFps, "anime");
    } else {
      try {
        const gifPath = path.join(LIRIK_MEDIA_DIR, "anime-manga-anim.gif");
        const fgPath = path.join(LIRIK_MEDIA_DIR, "anime-manga-fg.png");
        animeFrames = await loadAnimatedGifFrames(mkCanvas, gifPath);
        if (!animeFrames.length && fs.existsSync(fgPath)) {
          animeFrames.push(await loadImage(await fs.promises.readFile(fgPath)));
        }
      } catch {}
    }
  } else if (style === "gfxanime9") {
    const cityPath = path.join(LIRIK_MEDIA_DIR, "gfxanime9-city.mp4");
    if (!fs.existsSync(cityPath)) throw new Error("Klip latar gfxanime9 tidak ditemukan.");
    fgFrameCanvas = mkCanvas(fgW, fgH);
    fgStream = createChromaMp4FrameStream(cityPath, fgW, fgH, durationSec, fgStreamFps, style, {});
  } else if (style === "gfxanime7" || style === "gfxanime8") {
    const nightPath = path.join(LIRIK_MEDIA_DIR, `${style}-night.mp4`);
    const crushPath = path.join(LIRIK_MEDIA_DIR, `${style}-crush.mp4`);
    if (!fs.existsSync(nightPath) || !fs.existsSync(crushPath)) throw new Error(`Klip latar ${style} tidak ditemukan.`);
    switchSec = pickGfx7SwitchSec(alignedLyrics, durationSec);
    fgFrameCanvas = mkCanvas(fgW, fgH);
    fgStream = createChromaMp4FrameStream(nightPath, fgW, fgH, durationSec, fgStreamFps, style, { nextPath: crushPath, switchSec });
  } else if (style === "gfxanime6") {
    const mp46Path = path.join(LIRIK_MEDIA_DIR, "gfxanime6-char.mp4");
    const char6Path = path.join(LIRIK_MEDIA_DIR, "gfxanime6-char.png");
    if (fs.existsSync(mp46Path) && fgW > 0 && fgH > 0) {
      fgFrameCanvas = mkCanvas(fgW, fgH);
      fgStream = createChromaMp4FrameStream(mp46Path, fgW, fgH, durationSec, fgStreamFps, "gfxanime6");
    } else if (fs.existsSync(char6Path)) {
      try { animeFrames = [await loadImage(await fs.promises.readFile(char6Path))]; } catch {}
    }
  } else if (style === "gfxanime4") {
    const mp44Path = path.join(LIRIK_MEDIA_DIR, "gfxanime4-char.mp4");
    const char4Path = path.join(LIRIK_MEDIA_DIR, "gfxanime4-char.png");
    if (fs.existsSync(mp44Path) && fgW > 0 && fgH > 0) {
      fgFrameCanvas = mkCanvas(fgW, fgH);
      fgStream = createChromaMp4FrameStream(mp44Path, fgW, fgH, durationSec, fgStreamFps, "gfxanime4");
    } else if (fs.existsSync(char4Path)) {
      try { animeFrames = [await loadImage(await fs.promises.readFile(char4Path))]; } catch {}
    }
  } else if (style === "gfxanime5") {
    const mp45Path = path.join(LIRIK_MEDIA_DIR, "gfxanime5-char.mp4");
    const char5Path = path.join(LIRIK_MEDIA_DIR, "gfxanime5-char.png");
    if (fs.existsSync(mp45Path) && fgW > 0 && fgH > 0) {
      fgFrameCanvas = mkCanvas(fgW, fgH);
      fgStream = createChromaMp4FrameStream(mp45Path, fgW, fgH, durationSec, fgStreamFps, "gfxanime5");
    } else if (fs.existsSync(char5Path)) {
      try { animeFrames = [await loadImage(await fs.promises.readFile(char5Path))]; } catch {}
    }
  } else if (isGfxStyle) {
    const charMap = {
      gfxanime2: "gfxanime2-char.mp4",
      gfxanime3: "gfx3-char.mp4",
      gfxanime: "gfxanime-hiroi.mp4",
    };
    const mp4Path = path.join(LIRIK_MEDIA_DIR, charMap[style] || "gfxanime-hiroi.mp4");
    const gifPath = path.join(LIRIK_MEDIA_DIR, "gfxanime-hiroi.gif");
    if (fs.existsSync(mp4Path) && fgW > 0 && fgH > 0) {
      fgFrameCanvas = mkCanvas(fgW, fgH);
      fgStream = createChromaMp4FrameStream(mp4Path, fgW, fgH, durationSec, fgStreamFps, style);
    } else if (style === "gfxanime" && fs.existsSync(gifPath)) {
      try { animeFrames = await loadAnimatedGifFrames(mkCanvas, gifPath); } catch {}
    }
  }

  const renderer =
    style !== "code"
      ? createStyleRenderer(style, {
          createCanvas: mkCanvas,
          ctx,
          width: outW,
          height: outH,
          fps: renderFps,
          layoutMode,
          lyrics: alignedLyrics,
          title,
          artist,
          searchQuery,
          durationSec,
          thumbImage,
          bgImage,
          tableImage,
          hasCustomBg,
          watermark,
          animeFrames,
          fgFrameCanvas,
          switchSec,
          audioLevels,
        }) || createRenderer(ctx, script, { blur })
      : createRenderer(ctx, buildScript({ lyrics: alignedLyrics, title, artist, durationSec }), { blur });
  const totalFrames = Math.round(durationSec * renderFps);
  const fadeOutStart = Math.max(0, durationSec - 1);

  const ffmpeg = spawn(
    "ffmpeg",
    [
      "-hide_banner", "-loglevel", "error", "-y",
      "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${outW}x${outH}`, "-r", String(renderFps), "-i", "pipe:0",
      "-accurate_seek", "-ss", String(startSec), "-t", String(durationSec), "-i", audioPath,
      "-map", "0:v:0", "-map", "1:a:0",
      "-threads", "2",
      "-c:v", "libx264", "-preset", "superfast", "-crf", renderFps >= 60 ? "23" : "24", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "128k",
      "-af", `afade=t=in:d=0.3,afade=t=out:st=${fadeOutStart}:d=1`,
      "-t", String(durationSec), "-movflags", "+faststart", outputPath,
    ],
    { stdio: ["pipe", "ignore", "pipe"] },
  );

  let stderr = "";
  let ffmpegExited = false;
  ffmpeg.stderr.on("data", (chunk) => {
    stderr = (stderr + chunk).slice(-4000);
  });
  const finished = new Promise((resolve, reject) => {
    ffmpeg.on("error", (err) => {
      ffmpegExited = true;
      if (err?.code === "ENOENT") {
        reject(new Error("ffmpeg is not installed or not in PATH"));
      } else {
        reject(err);
      }
    });
    ffmpeg.on("close", (code) => {
      ffmpegExited = true;
      return code === 0 ? resolve() : reject(new Error(`ffmpeg exited with code ${code}: ${stderr.trim()}`));
    });
  });
  finished.catch(() => {});
  ffmpeg.stdin.on("error", () => {});

  const timer = setTimeout(() => { try { ffmpeg.kill("SIGKILL"); } catch {} }, timeoutMs);
  try {
    const fgCtx = fgFrameCanvas ? fgFrameCanvas.getContext("2d") : null;
    const fgImgData = fgCtx ? fgCtx.createImageData(fgW, fgH) : null;
    for (let i = 0; i < totalFrames; i += 1) {
      if (ffmpegExited) break;
      let fgUpdated = false;
      if (fgStream && fgCtx && fgImgData && (i % fgStepMod === 0)) {
        const raw = await fgStream.nextFrame();
        if (!raw && /^gfxanime[789]$/.test(style) && i === 0) throw new Error(`Latar ${style} gagal dibaca: ${(fgStream.errorText?.() || "tanpa keterangan").slice(0, 200)}`);
        if (raw && raw.length === fgImgData.data.length) {
          fgImgData.data.set(raw);
          fgCtx.putImageData(fgImgData, 0, 0);
          fgUpdated = true;
        }
      }
      renderer.drawFrame(i / renderFps, 1 / renderFps, fgUpdated);
      if (!ffmpeg.stdin.write(rawPixels(canvas, ctx))) {
        await Promise.race([new Promise((resolve) => ffmpeg.stdin.once("drain", resolve)), finished]);
      }
      if (i % 15 === 14) await new Promise((resolve) => setImmediate(resolve));
    }
    if (!ffmpegExited) ffmpeg.stdin.end();
    await finished;
  } catch (err) {
    try { ffmpeg.kill("SIGKILL"); } catch {}
    throw err;
  } finally {
    clearTimeout(timer);
    if (fgStream) fgStream.close();
  }
}

const motion = {
  WIDTH, HEIGHT, FPS, MAX_CLIP_SECONDS, MIN_CLIP_SECONDS, formatClock, parseClipRange,
  checkClipLength, selectLyricLines, buildScript, renderLyricsVideo,
};

const DEFAULT_CLIP_SECONDS = 30;
const LYRICS_LOOKUP_TIMEOUT = 25_000;

const play = (() => {
const axios = require("axios");
const crypto = require("crypto");
const https = require("https");
const logger = console;
const ipv4Agent = new https.Agent({ family: 4 });

function getNeoxrConfig() {
  const endpoint = String(process.env.API_ENDPOINT || "https://api.neoxr.eu/api").replace(/\/+$/, "");
  const apikey = String(process.env.API_KEY || "").trim();
  return { endpoint, apikey };
}

const YT_URL_RE = /(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})/i;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const SEARCH_TIMEOUT = 15_000;
const PROVIDER_TIMEOUT = 40_000;
const DOWNLOAD_TIMEOUT = 60_000;
const RETRY_COUNT = 2;
const RETRY_DELAY = 900;
const MAX_DURATION_SECONDS = 22 * 60;
const LYRICS_TIMEOUT = 10_000;
const LYRICS_AUDIO_TOLERANCE = 2;
const LYRICS_END_SLACK_SECONDS = 3;
const LRCLIB_URL = "https://lrclib.net/api";
const YTM_URL = "https://music.youtube.com/youtubei/v1";
const YTM_HL = process.env.YTM_HL || "en";
const YTM_GL = process.env.YTM_GL || "US";
const YTM_COOKIE = process.env.YTM_COOKIE || "";
const BETTERLYRICS_URL = "https://lyrics-api.boidu.dev/getLyrics";
const UNISON_URL = "https://unison.boidu.dev/lyrics";
const LYRICS_PROVIDER_TIMEOUT = 15_000;
const SAVETUBE_AES_KEY = "C5D58EF67A7584E4A29F6C35BBC4EB12";

const http = axios.create({
  headers: { "user-agent": UA },
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function durationToSeconds(text) {
  if (!text) return null;
  const parts = text.split(":").map(Number);
  if (!parts.length || parts.some((n) => Number.isNaN(n))) return null;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

function normalizeForMatch(text) {
  return String(text || "")
    .normalize("NFKD")
    .toLocaleLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function withRetry(fn, signal, retries = RETRY_COUNT) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new Error("aborted");
    try {
      return await fn(signal);
    } catch (err) {
      lastErr = err;
      if (signal?.aborted) throw err;
      if (attempt < retries) await sleep(RETRY_DELAY * (attempt + 1));
    }
  }
  throw lastErr;
}

function normalizeSearchMatch(text) {
  return String(text || "")
    .normalize("NFKD")
    .toLocaleLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[‘’'`]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function editDistanceAtMostOne(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 5) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      if (i + 1 < a.length && j + 1 < b.length && a[i] === b[j + 1] && a[i + 1] === b[j]) {
        i += 2;
        j += 2;
      } else {
        i++;
        j++;
      }
    }
  }
  if (i < a.length || j < b.length) edits++;
  return edits <= 1;
}

function hasMatchingToken(token, tokens) {
  return tokens.some((item) => editDistanceAtMostOne(token, item));
}

function scoreSearchCandidate(query, candidate) {
  const q = normalizeSearchMatch(query);
  const title = normalizeSearchMatch(candidate?.title || "");
  const artist = normalizeSearchMatch(candidate?.artist || candidate?.channel || "");
  if (!q || !title) return -1;

  const qTokens = [...new Set(q.split(" ").filter((x) => x.length > 1))];
  const titleTokens = [...new Set(title.split(" ").filter(Boolean))];
  const allTokens = [...new Set(`${title} ${artist}`.split(" ").filter(Boolean))];
  if (!qTokens.length) return -1;

  const titleHits = qTokens.filter((token) => hasMatchingToken(token, titleTokens)).length;
  const allHits = qTokens.filter((token) => hasMatchingToken(token, allTokens)).length;
  const titleCoverage = titleHits / qTokens.length;
  const totalCoverage = allHits / qTokens.length;

  if (titleCoverage < 0.50 || totalCoverage < 0.95) return -1;

  const exactTitle = title === q ? 1 : 0;
  const artistBonus = artist && qTokens.some((token) => hasMatchingToken(token, artist.split(" "))) ? 0.08 : 0;
  const durationBonus = candidate?.durationSec ? 0.01 : 0;
  return totalCoverage * 0.7 + titleCoverage * 0.2 + exactTitle * 0.09 + artistBonus + durationBonus;
}

async function searchYoutube(query, signal, returnAll = false) {
  const directId = query.match(YT_URL_RE)?.[1];
  if (directId) {
    return {
      id: directId,
      url: `https://www.youtube.com/watch?v=${directId}`,
      title: null,
      channel: null,
      duration: null,
      thumbnail: null,
    };
  }

  const { data: html } = await http.get("https://www.youtube.com/results", {
    params: { search_query: query, hl: "en", gl: "US" },
    timeout: SEARCH_TIMEOUT,
    signal,
    headers: {
      accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
      "accept-language": "en-US,en;q=0.9",
      cookie: "CONSENT=YES+1; PREF=hl=en&gl=US;",
    },
  });

  const match =
    html.match(/var ytInitialData\s*=\s*(\{.+?\});\s*<\/script>/s) ||
    html.match(/var ytInitialData\s*=\s*(\{.+?\});/s) ||
    html.match(/window\["ytInitialData"\]\s*=\s*(\{.+?\});/s);

  if (!match) {
    if (/consent\.youtube\.com|Before you continue/i.test(html)) {
      throw new Error("blocked by YouTube consent page");
    }
    throw new Error("failed to load YouTube search results");
  }

  let json;
  try {
    json = JSON.parse(match[1]);
  } catch {
    throw new Error("failed to parse YouTube search results");
  }

  const contents =
    json?.contents?.twoColumnSearchResultsRenderer?.primaryContents
      ?.sectionListRenderer?.contents?.[0]?.itemSectionRenderer?.contents || [];

  const candidates = [];
  for (const c of contents) {
    const d = c?.videoRenderer;
    if (!d?.videoId) continue;
    const title = d.title?.runs?.map((r) => r.text).join("") || "";
    candidates.push({
      id: d.videoId,
      url: `https://www.youtube.com/watch?v=${d.videoId}`,
      title: title || null,
      channel: d.ownerText?.runs?.[0]?.text || null,
      duration: d.lengthText?.simpleText || null,
      thumbnail: d.thumbnail?.thumbnails?.slice(-1)[0]?.url || null,
    });
    if (candidates.length >= 10) break;
  }

  if (!candidates.length) {
    throw new Error(`no YouTube results found for "${query}"`);
  }

  const withinLimit = candidates.filter((c) => {
    const seconds = durationToSeconds(c.duration);
    return seconds === null || seconds <= MAX_DURATION_SECONDS;
  });

  if (!withinLimit.length) {
    throw new Error("all results exceed duration limit");
  }

  const ranked = withinLimit
    .map((candidate) => ({ candidate, score: scoreSearchCandidate(query, candidate) }))
    .filter((item) => item.score >= 0)
    .sort((a, b) => b.score - a.score);

  if (!ranked.length) {
    throw new Error(`no confidently matching YouTube result for "${query}"`);
  }
  return returnAll ? ranked.slice(0, 8).map((item) => item.candidate) : ranked[0].candidate;
}

function ytmPageType(run) {
  return run?.navigationEndpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs
    ?.browseEndpointContextMusicConfig?.pageType;
}

function parseYtmItem(item) {
  const runsOf = (col) => col?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
  const flex = item.flexColumns || [];
  const titleRuns = runsOf(flex[0]);
  const title = titleRuns.map((r) => r.text).join("").trim();

  const videoId =
    item.playlistItemData?.videoId ||
    titleRuns.find((r) => r.navigationEndpoint?.watchEndpoint?.videoId)?.navigationEndpoint
      .watchEndpoint.videoId ||
    item.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
      ?.playNavigationEndpoint?.watchEndpoint?.videoId;
  if (!videoId || !title) return null;

  const metaRuns = flex.slice(1).flatMap(runsOf);
  const artists = metaRuns
    .filter((r) => ["MUSIC_PAGE_TYPE_ARTIST", "MUSIC_PAGE_TYPE_USER_CHANNEL"].includes(ytmPageType(r)))
    .map((r) => r.text.trim())
    .filter(Boolean);
  const album = metaRuns.find((r) => ytmPageType(r) === "MUSIC_PAGE_TYPE_ALBUM")?.text?.trim() || null;

  if (!artists.length) {
    const first = [];
    for (const r of metaRuns) {
      if (/^\s*[•·‧]\s*$/.test(r.text)) break;
      first.push(r.text);
    }
    const text = first.join("").trim();
    if (text && !/^(song|video|episode)$/i.test(text)) artists.push(...text.split(/\s*(?:,|&)\s*/).filter(Boolean));
  }

  const durationText =
    [...metaRuns].reverse().map((r) => r.text.trim()).find((t) => /^\d{1,2}:\d{2}(?::\d{2})?$/.test(t)) || null;

  let thumbnail =
    item.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url || null;
  if (thumbnail && /googleusercontent\.com|ggpht\.com/.test(thumbnail)) {
    thumbnail = thumbnail.replace(/=w\d+-h\d+[^/]*$/, "=w544-h544-l90-rj");
  }

  return {
    id: videoId,
    url: `https://www.youtube.com/watch?v=${videoId}`,
    title,
    channel: artists.join(", ") || null,
    artist: artists[0] || null,
    album,
    duration: durationText,
    durationSec: durationText ? durationToSeconds(durationText) : null,
    thumbnail,
    source: "ytmusic",
  };
}

const YTM_ARTIST_PAGES = ["MUSIC_PAGE_TYPE_ARTIST", "MUSIC_PAGE_TYPE_USER_CHANNEL"];

function ytmRunsText(runs) {
  return (runs || []).map((r) => r.text).join("").trim();
}

function ytmSections(json) {
  return (
    json?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer
      ?.contents ||
    json?.contents?.sectionListRenderer?.contents ||
    []
  );
}

function ytmNavPageType(nav) {
  return nav?.browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig
    ?.pageType;
}

function ytmCardNav(card) {
  return card?.onTap || card?.title?.runs?.[0]?.navigationEndpoint;
}

function ytmCardIsArtist(card) {
  return YTM_ARTIST_PAGES.includes(ytmNavPageType(ytmCardNav(card)));
}

function ytmThumb(url) {
  if (url && /googleusercontent\.com|ggpht\.com/.test(url)) {
    return url.replace(/=w\d+-h\d+[^/]*$/, "=w544-h544-l90-rj");
  }
  return url || null;
}

function parseYtmCard(card) {
  const title = ytmRunsText(card.title?.runs);
  const videoId = ytmCardNav(card)?.watchEndpoint?.videoId;
  if (!videoId || !title) return null;

  const runs = card.subtitle?.runs || [];
  const artists = runs
    .filter((r) => YTM_ARTIST_PAGES.includes(ytmPageType(r)))
    .map((r) => r.text.trim())
    .filter(Boolean);
  const album = runs.find((r) => ytmPageType(r) === "MUSIC_PAGE_TYPE_ALBUM")?.text?.trim() || null;

  if (!artists.length) {
    const segments = [[]];
    for (const r of runs) {
      if (/^\s*[•·‧]\s*$/.test(r.text)) segments.push([]);
      else segments[segments.length - 1].push(r.text);
    }
    const guess = (segments[1] || []).join("").trim();
    if (guess && !/^\d{1,2}:\d{2}/.test(guess)) artists.push(...guess.split(/\s*(?:,|&)\s*/).filter(Boolean));
  }

  const durationText =
    [...runs].reverse().map((r) => r.text.trim()).find((t) => /^\d{1,2}:\d{2}(?::\d{2})?$/.test(t)) || null;
  const thumbnail = ytmThumb(
    card.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]?.url,
  );

  return {
    id: videoId,
    url: `https://www.youtube.com/watch?v=${videoId}`,
    title,
    channel: artists.join(", ") || null,
    artist: artists[0] || null,
    album,
    duration: durationText,
    durationSec: durationText ? durationToSeconds(durationText) : null,
    thumbnail,
    source: "ytmusic",
  };
}

function ytmSearchHeaders() {
  const headers = {
    "content-type": "application/json",
    origin: "https://music.youtube.com",
    referer: "https://music.youtube.com/",
    "x-origin": "https://music.youtube.com",
    cookie: "CONSENT=YES+1; SOCS=CAI",
  };
  if (YTM_COOKIE) {
    const sapisid =
      YTM_COOKIE.match(/(?:^|;\s*)SAPISID=([^;]+)/)?.[1] ||
      YTM_COOKIE.match(/(?:^|;\s*)__Secure-3PAPISID=([^;]+)/)?.[1];
    headers.cookie = YTM_COOKIE;
    if (sapisid) {
      const ts = Math.floor(Date.now() / 1000);
      const hash = crypto
        .createHash("sha1")
        .update(`${ts} ${sapisid} https://music.youtube.com`)
        .digest("hex");
      headers.authorization = `SAPISIDHASH ${ts}_${hash}`;
      headers["x-goog-authuser"] = "0";
    }
  }
  return headers;
}

function findStringByKey(node, key) {
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findStringByKey(n, key);
      if (r) return r;
    }
  } else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      if (k === key && typeof v === "string") return v;
      const r = findStringByKey(v, key);
      if (r) return r;
    }
  }
  return null;
}

function ytmItemKind(entry, shelfTitle) {
  if (/^(songs?|tracks?)$/i.test(shelfTitle)) return "song";
  if (/^videos?$/i.test(shelfTitle)) return "video";
  if (shelfTitle) return null;
  const label = entry?.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text?.trim();
  if (/^song$/i.test(label || "")) return "song";
  if (/^video$/i.test(label || "")) return "video";
  const type = findStringByKey(entry, "musicVideoType") || "";
  if (/_ATV$/.test(type)) return "song";
  if (/_(OMV|UGC|OFFICIAL_SOURCE_MUSIC)$/.test(type)) return "video";
  return null;
}

async function searchYtMusic(query, signal) {
  const d = new Date(Date.now() - 24 * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  const clientVersion = `1.${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}.01.00`;

  const { data: json } = await http.post(
    `${YTM_URL}/search`,
    {
      context: { client: { clientName: "WEB_REMIX", clientVersion, hl: YTM_HL, gl: YTM_GL }, user: {} },
      query,
    },
    {
      params: { prettyPrint: false },
      timeout: SEARCH_TIMEOUT,
      signal,
      headers: ytmSearchHeaders(),
    },
  );

  const songsShelf = [];
  const videosShelf = [];
  const cardRelated = [];
  let topCard = null;

  const walk = (node, shelfTitle = "") => {
    if (Array.isArray(node)) return node.forEach((n) => walk(n, shelfTitle));
    if (!node || typeof node !== "object") return undefined;
    for (const [key, value] of Object.entries(node)) {
      if (key === "musicCardShelfRenderer") {
        const top = parseYtmCard(value);
        if (top) topCard = { ...top, pickedFrom: "top-card" };
        const cardArtist = ytmCardIsArtist(value) ? ytmRunsText(value.title?.runs) : null;
        for (const entry of value.contents || []) {
          const item = parseYtmItem(entry?.musicResponsiveListItemRenderer || {});
          if (!item) continue;
          if (!item.artist && cardArtist) {
            item.artist = cardArtist;
            item.channel = cardArtist;
          }
          cardRelated.push({ ...item, pickedFrom: "top-related" });
        }
      } else if (key === "musicShelfRenderer") {
        walk(value?.contents, ytmRunsText(value?.title?.runs));
      } else if (key === "musicResponsiveListItemRenderer") {
        const kind = ytmItemKind(value, shelfTitle);
        const item = kind ? parseYtmItem(value) : null;
        if (item) {
          const list = kind === "song" ? songsShelf : videosShelf;
          list.push({ ...item, pickedFrom: `${kind === "song" ? "songs" : "videos"}-shelf #${list.length + 1}` });
        }
      } else {
        walk(value, shelfTitle);
      }
    }
    return undefined;
  };
  walk(ytmSections(json));

  if (!songsShelf.length) {
    throw new Error(`no matching item in the YouTube Music Tracks shelf for "${query}"`);
  }
  const candidates = [
    ...(topCard?.id ? [topCard] : []),
    ...songsShelf,
    ...cardRelated,
  ];

  const seen = new Set();
  const playable = candidates
    .filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)))
    .filter((c) => c.durationSec === null || c.durationSec <= MAX_DURATION_SECONDS)
    .map((candidate) => {
      let score = scoreSearchCandidate(query, candidate);
      if (score >= 0 && candidate.pickedFrom === "top-card") score += 0.15;
      return { candidate, score };
    })
    .filter((item) => item.score >= 0)
    .sort((a, b) => b.score - a.score);

  if (!playable.length) throw new Error(`no confidently matching YouTube Music Tracks item for "${query}"`);
  return playable.slice(0, 8).map(({ candidate }) => candidate);
}

async function getYoutubeSuggestions(query, signal) {
  try {
    const { data } = await http.get("https://suggestqueries.google.com/complete/search", {
      params: { client: "firefox", ds: "yt", q: query }, timeout: 5000, signal,
    });
    return Array.isArray(data?.[1]) ? data[1].filter((x) => typeof x === "string" && x.trim()).slice(0, 4) : [];
  } catch (_) { return []; }
}

async function searchYtMusicCandidates(query, signal) {
  const noiseRe = /\b(live|karaoke|instrumental|cover|sped up|slowed|reverb|nightcore|remix|8d)\b/i;
  const userWantsNoise = noiseRe.test(query);
  const suggestions = (await getYoutubeSuggestions(query, signal))
    .filter((s) => userWantsNoise || !noiseRe.test(s))
    .slice(0, 2);
  const queries = [...new Set([query, ...suggestions, `${query} lyrics`])].slice(0, 4);
  const unique = new Map();
  for (const q of queries) {
    try {
      const items = await searchYtMusic(q, signal);
      for (const item of items) if (!unique.has(item.id)) unique.set(item.id, { ...item, searchQuery: q });
    } catch (_) {}
  }
  for (const q of queries.slice(1, 3)) {
    try {
      const items = await searchYoutube(q, signal, true);
      for (const item of items) if (item?.id && !unique.has(item.id)) {
        unique.set(item.id, { ...item, artist: item.channel || null, source: "youtube-search", pickedFrom: "YouTube suggestion search", searchQuery: q });
      }
    } catch (_) {}
  }
  return [...unique.values()]
    .map((candidate) => ({ candidate, score: Math.max(scoreSearchCandidate(query, candidate), scoreSearchCandidate(`${query} lyrics`, candidate)) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((x) => x.candidate);
}

async function azbryRequest(rawQuery, signal) {
  const { data: json } = await http.get(
    "https://api.azbry.com/api/download/ytplay2",
    {
      params: { q: rawQuery },
      timeout: PROVIDER_TIMEOUT,
      signal,
    },
  );
  if (!json?.status || !json?.result?.download) {
    throw new Error(json?.result?.message || json?.message || "no result");
  }
  const r = json.result;
  return {
    title: r.title || null,
    channel: r.channel || null,
    thumbnail: r.thumbnail || null,
    duration: r.duration || null,
    downloadUrl: r.download,
    format: r.format || "mp3",
  };
}

function azbryProvider(rawQuery, signal) {
  return withRetry((s) => azbryRequest(rawQuery, s), signal);
}

async function neoxrYoutubeRequest(videoUrl, signal) {
  const { endpoint, apikey } = getNeoxrConfig();
  if (!apikey) throw new Error("missing neoxr API_KEY");
  const { data } = await http.get(`${endpoint}/youtube`, {
    params: { url: videoUrl, type: "audio", quality: "128kbps", apikey },
    httpsAgent: ipv4Agent,
    timeout: PROVIDER_TIMEOUT,
    signal,
  });
  const dl = data?.data?.url;
  if (!data?.status || !dl) {
    throw new Error(data?.msg || data?.message || "neoxr /youtube failed");
  }
  return {
    title: data.title || null,
    channel: data.channel || null,
    thumbnail: data.thumbnail || null,
    duration: data.duration || null,
    downloadUrl: dl,
    format: "mp3",
  };
}

function neoxrYoutubeProvider(videoUrl, signal) {
  return neoxrYoutubeRequest(videoUrl, signal);
}

async function neoxrPlayRequest(rawQuery, signal) {
  const { endpoint, apikey } = getNeoxrConfig();
  if (!apikey) throw new Error("missing neoxr API_KEY");
  const { data } = await http.get(`${endpoint}/play`, {
    params: { q: rawQuery, apikey },
    httpsAgent: ipv4Agent,
    timeout: PROVIDER_TIMEOUT,
    signal,
  });
  const dl = data?.data?.url;
  if (!data?.status || !dl) {
    throw new Error(data?.msg || data?.message || "neoxr /play failed");
  }
  return {
    title: data.title || null,
    channel: data.channel || null,
    thumbnail: data.thumbnail || null,
    duration: data.duration || null,
    downloadUrl: dl,
    format: "mp3",
  };
}

function neoxrPlayProvider(rawQuery, signal) {
  return withRetry((s) => neoxrPlayRequest(rawQuery, s), signal, 1);
}

async function apiFaaPlayRequest(rawQuery, signal) {
  const { data } = await http.get("https://api-faa.my.id/faa/ytplay", {
    params: { query: rawQuery },
    timeout: PROVIDER_TIMEOUT,
    signal,
  });
  const body = data?.result || data?.data;
  const dl = body?.mp3 || body?.audio || body?.download_url || body?.downloadUrl || body?.url;
  if (!data?.status || !dl) {
    throw new Error(data?.message || data?.msg || "api-faa ytplay failed");
  }
  return {
    title: body.title || body.judul || null,
    channel: body.author || body.channel || null,
    thumbnail: body.thumbnail || body.thumb || null,
    duration: body.duration_timestamp || body.duration || null,
    downloadUrl: dl,
    format: "mp3",
  };
}

function apiFaaPlayProvider(rawQuery, signal) {
  return withRetry((s) => apiFaaPlayRequest(rawQuery, s), signal, 1);
}

function decryptSavetube(base64) {
  const raw = Buffer.from(base64, "base64");
  const iv = raw.subarray(0, 16);
  const encrypted = raw.subarray(16);
  const key = Buffer.from(SAVETUBE_AES_KEY, "hex");
  const decipher = crypto.createDecipheriv("aes-128-cbc", key, iv);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return JSON.parse(decrypted.toString("utf8"));
}

async function savetubeRequest(videoUrl, signal, quality = "128") {
  const { data: cdnData } = await http.get(
    "https://media.savetube.vip/api/random-cdn",
    { timeout: SEARCH_TIMEOUT, signal },
  );
  const cdn = cdnData?.cdn;
  if (!cdn) throw new Error("no CDN available");

  const { data: infoRes } = await http.post(
    `https://${cdn}/v2/info`,
    { url: videoUrl },
    { timeout: PROVIDER_TIMEOUT, signal },
  );
  if (!infoRes?.status) throw new Error(infoRes?.message || "failed to fetch info");

  const info = decryptSavetube(infoRes.data);
  const { data: dl } = await http.post(
    `https://${cdn}/download`,
    { downloadType: "audio", quality, key: info.key },
    { timeout: PROVIDER_TIMEOUT, signal },
  );
  const downloadUrl = dl?.data?.downloadUrl;
  if (!downloadUrl) throw new Error("no download URL returned");

  return {
    title: info.title || null,
    thumbnail: info.thumbnail || null,
    duration: info.durationLabel || null,
    downloadUrl,
    format: "mp3",
  };
}

function savetubeProvider(videoUrl, signal) {
  return withRetry((s) => savetubeRequest(videoUrl, s), signal);
}

async function ytmp3ingRequest(videoUrl, signal) {
  const homeRes = await http.get("https://ytmp3.ing/", {
    timeout: SEARCH_TIMEOUT,
    signal,
    validateStatus: () => true,
  });
  if (homeRes.status !== 200) {
    throw new Error(`homepage returned status ${homeRes.status}`);
  }
  const cookie = (homeRes.headers["set-cookie"] || []).join("; ");
  const csrf = homeRes.data.match(/value="([^"]+)"/)?.[1];
  if (!csrf) throw new Error("failed to get CSRF token");

  const boundary = "----WebKitFormBoundaryAzbry";
  const body = `${boundary}\r\nContent-Disposition: form-data; name="url"\r\n\r\n${videoUrl}\r\n${boundary}--\r\n`;

  const audioRes = await http.post("https://ytmp3.ing/audio", body, {
    headers: {
      "content-type": `multipart/form-data; boundary=${boundary}`,
      "x-csrftoken": csrf,
      cookie,
    },
    timeout: PROVIDER_TIMEOUT,
    signal,
    validateStatus: () => true,
  });
  if (audioRes.status !== 200) {
    throw new Error(`/audio endpoint status ${audioRes.status}`);
  }
  const res = audioRes.data;
  if (!res?.url) throw new Error("no result returned");
  const downloadUrl = Buffer.from(res.url, "base64").toString("utf-8");

  return {
    title: res.filename || null,
    downloadUrl,
    format: "mp3",
  };
}

function ytmp3ingProvider(videoUrl, signal) {
  return withRetry((s) => ytmp3ingRequest(videoUrl, s), signal);
}

async function raceProviders(tasks) {
  if (!tasks.length) throw new Error("no providers available");
  const controllers = tasks.map((task) => task.controller || new AbortController());
  const errors = [];
  let settledIndex = -1;

  const attempts = tasks.map((task, i) =>
    task
      .fn(controllers[i].signal)
      .then((result) => {
        if (!result?.downloadUrl) throw new Error("empty download URL");
        if (settledIndex === -1) {
          settledIndex = i;
          controllers.forEach((c, j) => {
            if (j !== i) c.abort();
          });
        }
        return { provider: task.name, ...result };
      })
      .catch((err) => {
        errors.push(`${task.name}: ${err.message}`);
        throw err;
      }),
  );

  try {
    return await Promise.any(attempts);
  } catch {
    throw new Error(`All providers failed:\n- ${errors.join("\n- ")}`);
  }
}

function toSeconds(value) {
  if (value == null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? Math.round(value) : null;
  const text = String(value).trim();
  if (text.includes(":")) return durationToSeconds(text);
  const n = Number(text);
  return Number.isFinite(n) ? Math.round(n) : null;
}

function cleanTrackText(text) {
  return (text || "")
    .replace(/\s*\|.*$/, "")
    .replace(/\(.*?\)|\[.*?\]|【.*?】/g, " ")
    .replace(/\b(official|lyrics?|lyric video|music video|video|audio|mv|hd|4k|visualizer)\b/gi, " ")
    .replace(/\s+(?:feat|ft)\.?\s.*$/i, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function guessArtistAndTrack(rawTitle, channel) {
  const cleanedTitle = cleanTrackText(rawTitle);
  const cleanChannel = (channel || "")
    .replace(/\s*-\s*Topic$/i, "")
    .replace(/VEVO$/i, "")
    .replace(/\s*official$/i, "")
    .trim();

  const m = cleanedTitle.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (m) return { artist: m[1].trim(), track: m[2].trim() };
  return { artist: cleanChannel === "-" ? "" : cleanChannel, track: cleanedTitle };
}

function lyricsHaveContent(item) {
  return !!item && !item.instrumental && !!(item.syncedLyrics || item.plainLyrics);
}

function lyricsCoreTitle(value) {
  return normalizeForMatch(
    String(value || "")
      .replace(/[\(\[]\s*(?:feat\.?|ft\.?|featuring|with)\b[^)\]]*[)\]]/gi, " ")
      .replace(/\s+\b(?:feat\.?|ft\.?|featuring)\b.*$/i, " ")
      .replace(/\s+-\s+(?:remaster(?:ed)?|live|acoustic|radio edit|extended mix).*$/i, " ")
  );
}

function splitArtistTokens(value) {
  return normalizeForMatch(value)
    .split(/[,/&+]|\b(?:feat\.?|ft\.?|featuring|with|and|x)\b/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function lyricsArtistMatches(target, candidate) {
  const a = normalizeForMatch(target);
  const b = normalizeForMatch(candidate);
  if (!a) return true;
  if (!b) return false;
  if (a === b) return true;
  const left = splitArtistTokens(target);
  const right = splitArtistTokens(candidate);
  return left.some((x) => right.some((y) =>
    x === y || (x.length >= 4 && y.length >= 4 && (x.includes(y) || y.includes(x)))
  ));
}

function lyricsTitleMatches(target, candidate) {
  const a = normalizeForMatch(target);
  const b = normalizeForMatch(candidate);
  if (!a || !b) return false;
  return a === b || (!!lyricsCoreTitle(target) && lyricsCoreTitle(target) === lyricsCoreTitle(candidate));
}

function pickBestLyrics(list, durationSec, opts = {}) {
  const { track = null, artist = null, album = null } = opts;
  const candidates = (list || []).filter((item) => {
    if (!lyricsHaveContent(item) || item.instrumental) return false;
    const candidateTitle = item.trackName || item.name || "";
    const candidateArtist = item.artistName || "";
    if (track && !lyricsTitleMatches(track, candidateTitle)) return false;
    if (artist && !lyricsArtistMatches(artist, candidateArtist)) return false;
    if (durationSec) {
      if (typeof item.duration !== "number" || !Number.isFinite(item.duration)) return false;
      const toleranceSec = Number.isFinite(opts.toleranceSec) ? opts.toleranceSec : LYRICS_AUDIO_TOLERANCE;
      if (Math.abs(item.duration - durationSec) > toleranceSec) return false;
    }
    return true;
  });
  candidates.sort((a, b) => {
    const titleA = normalizeForMatch(a.trackName || a.name) === normalizeForMatch(track || "");
    const titleB = normalizeForMatch(b.trackName || b.name) === normalizeForMatch(track || "");
    if (titleA !== titleB) return titleA ? -1 : 1;
    const artistA = normalizeForMatch(a.artistName) === normalizeForMatch(artist || "");
    const artistB = normalizeForMatch(b.artistName) === normalizeForMatch(artist || "");
    if (artistA !== artistB) return artistA ? -1 : 1;
    const albumA = album && normalizeForMatch(a.albumName) === normalizeForMatch(album);
    const albumB = album && normalizeForMatch(b.albumName) === normalizeForMatch(album);
    if (albumA !== albumB) return albumA ? -1 : 1;
    const syncedDiff = Number(!!b.syncedLyrics) - Number(!!a.syncedLyrics);
    if (syncedDiff !== 0) return syncedDiff;
    const diffA = durationSec && typeof a.duration === "number" ? Math.abs(a.duration - durationSec) : 0;
    const diffB = durationSec && typeof b.duration === "number" ? Math.abs(b.duration - durationSec) : 0;
    return diffA - diffB;
  });
  return candidates[0] || null;
}

function syncedFitsAudio(synced, audioSec) {
  if (!synced || !audioSec) return true;
  const lines = parseLrc(synced);
  if (!lines.length) return true;
  const lastSec = Math.max(...lines.map((l) => l.timeStamp)) / 1000;
  if (lastSec > audioSec + LYRICS_END_SLACK_SECONDS) return false;
  if (audioSec >= 60 && lastSec < audioSec * 0.45) return false;
  return true;
}

function formatLrcTime(ms) {
  const totalCs = Math.round(ms / 10);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(Math.floor(totalSec / 60))}:${pad(totalSec % 60)}.${pad(cs)}`;
}

function parseLrc(lrc) {
  const out = [];
  const offsetTags = [...String(lrc || "").matchAll(/^[ \t]*\[offset:[ \t]*([+-]?\d+)[ \t]*\][ \t]*\r?$/gim)];
  const offsetMs = offsetTags.length ? Number(offsetTags[offsetTags.length - 1][1]) : 0;
  for (const line of String(lrc || "").split(/\r?\n/)) {
    const stamps = [...line.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (!stamps.length) continue;
    const text = line.replace(/\[[^\]]*\]/g, "").trim();
    for (const m of stamps) {
      const frac = m[3] ? Number(m[3].padEnd(3, "0").slice(0, 3)) : 0;
      const base = (Number(m[1]) * 60 + Number(m[2])) * 1000 + frac;
      out.push({ text, timeStamp: Math.max(0, base + offsetMs) });
    }
  }
  return out.sort((a, b) => a.timeStamp - b.timeStamp);
}

async function fetchLrcLib({ title, channel, duration, artist: knownArtist, track: knownTrack, album, tolerance }) {
  try {
    const exact = !!(knownArtist && knownTrack);
    const guess = exact ? null : guessArtistAndTrack(title, channel);
    const artist = exact ? knownArtist : guess.artist;
    const track = exact ? knownTrack : guess.track;
    const durationSec = toSeconds(duration);
    const request = (ep, params) => http.get(`${LRCLIB_URL}/${ep}`, {
      params,
      timeout: LYRICS_TIMEOUT,
      headers: { "user-agent": "play-bot (LrcLib client)" },
      validateStatus: (status) => status === 200 || status === 404
    });

    const variants = [...new Set([track, cleanTrackText(track)].filter(Boolean))];
    let hit = null;

    for (const candidateTitle of variants) {
      const params = {
        track_name: candidateTitle,
        ...(artist ? { artist_name: artist } : {}),
        ...(exact && album ? { album_name: album } : {}),
        ...(durationSec ? { duration: durationSec } : {})
      };
      try {
        const res = await request("search", params);
        if (res.status === 200 && Array.isArray(res.data)) {
          hit = pickBestLyrics(res.data, durationSec, {
            track: candidateTitle,
            artist,
            album: exact ? album : null,
            toleranceSec: tolerance ?? LYRICS_AUDIO_TOLERANCE
          });
          if (hit) break;
        }
      } catch (_) {}
    }

    if (!hit) {
      const qFallback = exact ? `${track} ${splitArtistTokens(artist)[0] || artist}`.trim() : (cleanTrackText(title) || track);
      try {
        const res = await request("search", {
          q: qFallback,
          ...(durationSec ? { duration: durationSec } : {})
        });
        if (res.status === 200 && Array.isArray(res.data)) {
          hit = pickBestLyrics(res.data, durationSec, {
            track,
            artist,
            toleranceSec: tolerance ?? LYRICS_AUDIO_TOLERANCE
          });
        }
      } catch (_) {}
    }

    if (!hit) return null;
    const synced = hit.syncedLyrics || null;
    const plain = hit.plainLyrics ||
      (synced ? parseLrc(synced).map((line) => line.text).join("\n") : null);
    return { synced, plain, source: "LrcLib" };
  } catch (e) {
    logger.error("[play] lyrics lookup failed:", e.message);
    return null;
  }
}

function decodeXmlEntities(text) {
  return text.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (m, e) => {
    const l = e.toLowerCase();
    if (l === "amp") return "&";
    if (l === "lt") return "<";
    if (l === "gt") return ">";
    if (l === "quot") return '"';
    if (l === "apos") return "'";
    const code = l[1] === "x" ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : m;
  });
}

function parseTtmlTime(value) {
  const t = String(value || "").trim();
  const num = (x) => (Number.isFinite(parseFloat(x)) ? parseFloat(x) : 0);
  const c1 = t.indexOf(":");
  if (c1 !== -1) {
    const c2 = t.lastIndexOf(":");
    return c1 === c2
      ? (parseInt(t.slice(0, c1), 10) || 0) * 60 + num(t.slice(c1 + 1))
      : (parseInt(t.slice(0, c1), 10) || 0) * 3600 +
          (parseInt(t.slice(c1 + 1, c2), 10) || 0) * 60 +
          num(t.slice(c2 + 1));
  }
  if (t.endsWith("ms")) return num(t) / 1000;
  const v = num(t.replace(/[smh]$/, ""));
  return t.endsWith("m") ? v * 60 : t.endsWith("h") ? v * 3600 : v;
}

function ttmlAttr(attrs, name) {
  const m = attrs.match(new RegExp(`(?:^|\\s)(?:[\\w-]+:)?${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));
  return m ? (m[1] ?? m[2] ?? "") : "";
}

function ttmlToLyrics(ttml) {
  const offset = parseFloat((String(ttml).match(/lyricOffset\s*=\s*"([^"]*)"/) || [])[1]) || 0;
  const bodyAt = String(ttml).search(/<body[\s>]/i);
  const src = bodyAt >= 0 ? String(ttml).slice(bodyAt) : String(ttml);

  const lines = [];
  const plainParts = [];
  const tokenRe = /<(\/?)([A-Za-z][\w:.-]*)([^>]*?)(\/?)>|([^<]+)/g;
  let cur = null;

  const toMs = (val) => Math.max(0, Math.round((parseTtmlTime(val) + offset) * 1000));

  const pushSpanWord = (rawText, beginStr, endStr, wsBefore = true) => {
    const wordText = decodeXmlEntities(rawText).replace(/\s+/g, " ").trim();
    if (!wordText || !beginStr) return;
    const startMs = toMs(beginStr);
    const endMs = endStr ? Math.max(startMs + 60, toMs(endStr)) : null;
    cur.words.push({ text: wordText, startMs, endMs, wsBefore });
  };

  const finish = () => {
    if (cur && !cur.skipAll) {
      const text = decodeXmlEntities(cur.text).replace(/\s+/g, " ").trim();
      if (text) {
        plainParts.push(text);
        const begin = cur.begin || cur.firstSpan;
        if (begin) {
          const timeStamp = toMs(begin);
          // Fill any missing word endMs with the next word's startMs or line endMs
          const cleanWords = cur.words.filter((w) => w.text);
          const lastWordEnd = cleanWords.length
            ? (cleanWords[cleanWords.length - 1].endMs || (cleanWords[cleanWords.length - 1].startMs + 320))
            : null;
          const endTimeStamp = cur.end
            ? Math.max(timeStamp + 200, toMs(cur.end))
            : (lastWordEnd ? Math.max(timeStamp + 200, lastWordEnd) : null);

          for (let wi = 0; wi < cleanWords.length; wi += 1) {
            if (!Number.isFinite(cleanWords[wi].endMs)) {
              const nxt = cleanWords[wi + 1];
              cleanWords[wi].endMs = nxt
                ? Math.max(cleanWords[wi].startMs + 60, nxt.startMs)
                : (endTimeStamp ? Math.max(cleanWords[wi].startMs + 80, endTimeStamp) : cleanWords[wi].startMs + 320);
            }
          }

          lines.push({
            timeStamp,
            endTimeStamp,
            text,
            words: cleanWords,
          });
        }
      }
    }
    cur = null;
  };

  let m;
  while ((m = tokenRe.exec(src))) {
    if (m[5] !== undefined) {
      if (cur && cur.skipDepth === 0) {
        cur.text += m[5];
        if (cur.activeSpan) cur.activeSpan.text += m[5];
      }
      continue;
    }
    const closing = m[1] === "/";
    const name = m[2].replace(/^.*:/, "").toLowerCase();
    const attrs = m[3] || "";
    const selfClose = m[4] === "/";

    if (name === "p") {
      if (!closing) {
        finish();
        cur = {
          begin: ttmlAttr(attrs, "begin"),
          end: ttmlAttr(attrs, "end"),
          firstSpan: "",
          text: "",
          words: [],
          activeSpan: null,
          skipDepth: 0,
          skipAll: ttmlAttr(attrs, "role") === "x-bg",
        };
        if (selfClose) finish();
      } else {
        finish();
      }
      continue;
    }
    if (!cur) continue;

    if (name === "span") {
      if (!closing) {
        const spBegin = ttmlAttr(attrs, "begin");
        const spEnd = ttmlAttr(attrs, "end");
        if (!cur.firstSpan && spBegin) cur.firstSpan = spBegin;
        if (cur.skipDepth > 0) {
          if (!selfClose) cur.skipDepth++;
        } else if (["x-bg", "x-translation", "x-roman"].includes(ttmlAttr(attrs, "role"))) {
          if (!selfClose) cur.skipDepth = 1;
        } else if (spBegin && !selfClose) {
          const wsBefore = cur.words.length === 0 || /\s$/.test(cur.text);
          cur.activeSpan = { begin: spBegin, end: spEnd, text: "", wsBefore };
        }
      } else if (cur.skipDepth > 0) {
        cur.skipDepth--;
      } else if (cur.activeSpan) {
        pushSpanWord(cur.activeSpan.text, cur.activeSpan.begin, cur.activeSpan.end, cur.activeSpan.wsBefore);
        cur.activeSpan = null;
      }
    } else if (name === "br" && cur.skipDepth === 0) {
      cur.text += " ";
    }
  }
  finish();

  lines.sort((a, b) => a.timeStamp - b.timeStamp);
  return {
    synced: lines.length ? lines.map((l) => `[${formatLrcTime(l.timeStamp)}]${l.text}`).join("\n") : null,
    plain: plainParts.length ? plainParts.join("\n") : null,
    linesMeta: lines.length ? lines : null,
    hasWordTiming: lines.some((l) => Array.isArray(l.words) && l.words.length >= 2),
  };
}

function lrcToPlain(lrc) {
  return parseLrc(lrc).map((l) => l.text).join("\n");
}

async function lyricsApiGet(url, params) {
  const res = await http.get(url, {
    params,
    timeout: LYRICS_TIMEOUT,
    headers: { accept: "application/json", "user-agent": "play-bot (lyrics client)" },
    maxContentLength: 1024 * 1024,
    validateStatus: (status) => status >= 200 && status < 500,
  });
  if (res.status !== 200) return null;
  if (typeof res.data === "string") {
    try { return JSON.parse(res.data); } catch (_) { return null; }
  }
  return res.data;
}

async function fetchBetterLyrics({ title, artist, durationSec, album }) {
  if (!title) return null;
  for (const alb of album ? [album, null] : [null]) {
    try {
      const data = await lyricsApiGet(BETTERLYRICS_URL, {
        s: title,
        a: artist || "",
        ...(durationSec ? { d: durationSec } : {}),
        ...(alb ? { al: alb } : {}),
      });
      if (data?.ttml) {
        const { synced, plain, linesMeta, hasWordTiming } = ttmlToLyrics(data.ttml);
        if (synced || plain) return { synced, plain, linesMeta, hasWordTiming, source: hasWordTiming ? "BetterLyrics (WordSync)" : "BetterLyrics" };
      }
    } catch (_) {}
  }
  return null;
}

function unisonResult(data) {
  const body = data?.data;
  const text = body?.lyrics;
  if (!data?.success || !text || !String(text).trim()) return null;
  const format = String(body.format || "").toLowerCase();
  if (format === "ttml") {
    const { synced, plain, linesMeta, hasWordTiming } = ttmlToLyrics(text);
    return synced || plain ? { synced, plain, linesMeta, hasWordTiming, source: hasWordTiming ? "Unison (WordSync)" : "Unison" } : null;
  }
  if (format === "lrc" || /\[\d{1,2}:\d{2}/.test(text)) {
    const synced = parseLrc(text).length ? text : null;
    const plain = synced ? lrcToPlain(text) : String(text).trim();
    return { synced, plain, source: "Unison" };
  }
  return { synced: null, plain: String(text).trim(), source: "Unison" };
}

async function fetchUnison({ title, artist, durationSec, album, videoId }) {
  if (videoId) {
    try {
      const r = unisonResult(await lyricsApiGet(UNISON_URL, { v: videoId }));
      if (r) return r;
    } catch (_) {}
  }
  if (title) {
    try {
      return unisonResult(
        await lyricsApiGet(UNISON_URL, {
          song: title,
          ...(artist ? { artist } : {}),
          ...(album ? { album } : {}),
          ...(durationSec ? { duration: durationSec } : {}),
        }),
      );
    } catch (_) {}
  }
  return null;
}

async function fetchLyrics(ctx) {
  try {
    const { title, channel, duration, artist: knownArtist, track: knownTrack, album, artists, videoId, audioSec } = ctx;
    const exact = !!(knownArtist && knownTrack);
    const guess = exact ? null : guessArtistAndTrack(title, channel);
    const shared = {
      title: exact ? knownTrack : guess.track,
      artist: exact ? artists || knownArtist : guess.artist,
      durationSec: audioSec || toSeconds(duration),
      album: exact ? album : null,
      videoId: videoId || null
    };

    const providers = [
      () => fetchBetterLyrics(shared),
      () => fetchUnison(shared),
      () => fetchLrcLib(audioSec
        ? { ...ctx, duration: audioSec, tolerance: LYRICS_AUDIO_TOLERANCE }
        : ctx)
    ];

    const results = await Promise.all(providers.map(async (fetchProvider) => {
      try {
        return await Promise.race([
          fetchProvider(),
          sleep(LYRICS_PROVIDER_TIMEOUT).then(() => null),
        ]);
      } catch (_) {
        return null;
      }
    }));

    const validSynced = results.filter((result) =>
      result?.synced && syncedFitsAudio(result.synced, audioSec)
    );
    const wordSynced = validSynced.find((result) => result.hasWordTiming && Array.isArray(result.linesMeta) && result.linesMeta.length);
    if (wordSynced) return wordSynced;
    if (validSynced.length) return validSynced[0];

    const plainMatch = results.find((result) => result?.plain);
    return plainMatch ? { ...plainMatch, synced: null, linesMeta: null, hasWordTiming: false } : null;
  } catch (e) {
    logger.error("[play] lyrics lookup failed:", e.message);
    return null;
  }
}

function lyricsContextForCandidate(candidate) {
  const rawTitle = cleanTrackText(candidate.title || "");
  const isYoutubeVideo = candidate.source === "youtube-search";
  const channel = isYoutubeVideo ? "-" : (candidate.channel || candidate.artist || "-");
  const suffix = ` - ${candidate.channel || ""}`;
  const trackTitle = isYoutubeVideo && candidate.channel &&
    rawTitle.toLowerCase().endsWith(suffix.toLowerCase())
      ? rawTitle.slice(0, -suffix.length).trim()
      : rawTitle;
  return {
    title: trackTitle,
    channel,
    artist: isYoutubeVideo ? null : (candidate.artist || null),
    track: isYoutubeVideo ? null : (trackTitle || null),
    album: isYoutubeVideo ? null : (candidate.album || null),
    artists: isYoutubeVideo ? null : (candidate.channel || candidate.artist || null),
    videoId: candidate.id || null,
    duration: candidate.duration || null,
  };
}

function normalizeChosenCandidate(candidate) {
  if (!candidate || candidate.source !== "youtube-search") return candidate;
  const context = lyricsContextForCandidate(candidate);
  return { ...candidate, title: context.title, uploader: candidate.channel || candidate.uploader || null, channel: null, artist: null, album: null };
}

const NON_LATIN_RE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\u0400-\u04ff\u0600-\u06ff]/;
const hasNonLatinScript = (text) => NON_LATIN_RE.test(String(text || ""));
const INSTRUMENTAL_TITLE_RE = /\b(instrumental|karaoke|off[\s-]*vocal|minus[\s-]*one|no[\s-]*vocal|backing\s*track|type\s*beat|piano\s*(?:cover|version|ver)|music\s*box|bgm|8d\s*audio)\b/i;

async function findBestCandidateWithLyrics(candidates, maxConcurrent = 3, query = "") {
  const userWantsInstrumental = INSTRUMENTAL_TITLE_RE.test(String(query || ""));
  const rawList = (candidates || []).slice(0, 12);
  // Filter out obvious instrumental/karaoke/no-vocal candidates unless user explicitly asked for them
  const vocalPreferred = userWantsInstrumental
    ? rawList
    : rawList.filter((c) => !INSTRUMENTAL_TITLE_RE.test(`${c?.title || ""} ${c?.channel || ""}`));
  const queue = (vocalPreferred.length ? vocalPreferred : rawList).slice(0, 8);
  if (!queue.length) return { candidate: null, lyrics: null };
  const preferLatin = !hasNonLatinScript(query);
  const results = new Array(queue.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < queue.length) {
      const index = cursor++;
      const candidate = queue[index];
      try {
        const lyrics = await fetchLyrics(lyricsContextForCandidate(candidate));
        results[index] = { candidate, lyrics };
      } catch (_) { results[index] = { candidate, lyrics: null }; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(maxConcurrent, queue.length) }, worker));
  const withLyrics = results.map((x, index) => ({ ...x, index }))
    .filter((x) => x.lyrics && (x.lyrics.synced || x.lyrics.plain))
    .sort((a, b) => {
      const aInst = !userWantsInstrumental && INSTRUMENTAL_TITLE_RE.test(`${a.candidate?.title || ""} ${a.candidate?.channel || ""}`);
      const bInst = !userWantsInstrumental && INSTRUMENTAL_TITLE_RE.test(`${b.candidate?.title || ""} ${b.candidate?.channel || ""}`);
      if (aInst !== bInst) return aInst ? 1 : -1;
      const syncDiff = Number(!!b.lyrics.synced) - Number(!!a.lyrics.synced);
      if (syncDiff !== 0) return syncDiff;
      if (preferLatin) {
        const aLatin = !hasNonLatinScript(a.lyrics.synced || a.lyrics.plain);
        const bLatin = !hasNonLatinScript(b.lyrics.synced || b.lyrics.plain);
        if (aLatin !== bLatin) return bLatin ? 1 : -1;
      }
      return a.index - b.index;
    });
  if (withLyrics.length) return { candidate: normalizeChosenCandidate(withLyrics[0].candidate), lyrics: withLyrics[0].lyrics };
  return { candidate: normalizeChosenCandidate(results[0]?.candidate || queue[0]), lyrics: null };
}

function mp3DurationSeconds(buf) {
  try {
    let pos = 0;
    if (buf.length > 10 && buf.toString("latin1", 0, 3) === "ID3") {
      pos = 10 + (((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f));
    }
    const limit = Math.min(buf.length - 4, pos + 65536);
    for (; pos < limit; pos++) {
      if (buf[pos] !== 0xff || (buf[pos + 1] & 0xe0) !== 0xe0) continue;
      const verBits = (buf[pos + 1] >> 3) & 3;
      const layer = (buf[pos + 1] >> 1) & 3;
      const brIdx = buf[pos + 2] >> 4;
      const srIdx = (buf[pos + 2] >> 2) & 3;
      if (verBits === 1 || layer !== 1 || brIdx === 0 || brIdx === 15 || srIdx === 3) continue;
      const mpeg1 = verBits === 3;
      const bitrate = (mpeg1
        ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
        : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[brIdx] * 1000;
      const sampleRate = ({ 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] })[verBits][srIdx];
      const spf = mpeg1 ? 1152 : 576;
      const mono = ((buf[pos + 3] >> 6) & 3) === 3;
      const tagAt = pos + 4 + (mpeg1 ? (mono ? 17 : 32) : mono ? 9 : 17);
      const marker = buf.toString("latin1", tagAt, tagAt + 4);
      if ((marker === "Xing" || marker === "Info") && buf.readUInt32BE(tagAt + 4) & 1) {
        return (buf.readUInt32BE(tagAt + 8) * spf) / sampleRate;
      }
      return ((buf.length - pos) * 8) / bitrate;
    }
  } catch (_) {}
  return null;
}

async function downloadBuffer(url, signal, timeout = DOWNLOAD_TIMEOUT) {
  const res = await http.get(url, {
    responseType: "arraybuffer",
    timeout,
    maxContentLength: 50 * 1024 * 1024,
    signal,
  });
  const contentType = String(res.headers?.["content-type"] || "").toLowerCase();
  if (contentType.includes("text/html")) {
    throw new Error("provider returned HTML instead of audio");
  }
  const buf = Buffer.from(res.data);
  if (!buf.length) throw new Error("downloaded audio is empty");
  return buf;
}

async function fetchThumbnailBuffer(url) {
  if (!url) return null;
  try {
    const res = await http.get(url, {
      responseType: "arraybuffer",
      timeout: 7000,
      maxContentLength: 8 * 1024 * 1024,
      validateStatus: () => true,
    });
    if (res.status >= 200 && res.status < 300 && res.data) {
      return Buffer.from(res.data);
    }
  } catch (_) {}
  return null;
}

function buildTextFallbacks(input, { minCoverage = 0.55 } = {}) {
  const providers = [
    ...(getNeoxrConfig().apikey ? [{ name: "neoxr-play", fn: (s) => neoxrPlayProvider(input, s) }] : []),
    { name: "api-faa", fn: (s) => apiFaaPlayProvider(input, s) },
    { name: "azbry", fn: (s) => azbryProvider(input, s) },
  ];
  return async () => {
    const errors = [];
    for (const p of providers) {
      try {
        const r = await p.fn();
        if (!r?.downloadUrl) throw new Error("empty download URL");
        if (r.title) {
          if (!INSTRUMENTAL_TITLE_RE.test(String(input || "")) && INSTRUMENTAL_TITLE_RE.test(`${r.title} ${r.channel || ""}`)) {
            throw new Error(`skipping instrumental/karaoke track: ${r.title}`);
          }
          const strict = scoreSearchCandidate(input, r);
          const q = normalizeSearchMatch(input);
          const t = normalizeSearchMatch(`${r.title} ${r.channel || ""}`);
          const qTokens = [...new Set(q.split(" ").filter((x) => x.length > 1))];
          const tTokens = [...new Set(t.split(" ").filter(Boolean))];
          const coverage = qTokens.length ? qTokens.filter((tk) => hasMatchingToken(tk, tTokens)).length / qTokens.length : 1;
          if (strict < 0 && coverage < minCoverage) {
            throw new Error(`result did not match requested song: ${r.title} - ${r.channel || "?"}`);
          }
        }
        return {
          result: { provider: p.name, ...r },
          fallbackFound: { ...r, source: p.name, id: null, pickedFrom: `${p.name} fallback` },
        };
      } catch (err) {
        errors.push(`${p.name}: ${err.message}`);
      }
    }
    throw new Error(errors.join("\n- "));
  };
}

async function resolveSource(input) {
  const isUrl = YT_URL_RE.test(input);
  let found = null;
  let selectedLyrics = null;
  let ytmError = null;

  if (!isUrl) {
    try {
      const candidates = await withRetry((signal) => searchYtMusicCandidates(input, signal), undefined, 1);
      if (candidates.length) {
        const picked = await findBestCandidateWithLyrics(candidates, 3, input);
        found = picked.candidate;
        selectedLyrics = picked.lyrics;
      }
    } catch (e) {
      ytmError = String(e.message || e).split("\n")[0].slice(0, 80);
    }
  } else {
    found = await searchYoutube(input);
  }
  if (!found && !isUrl) {
    try { found = await withRetry((signal) => searchYoutube(input, signal), undefined, 1); }
    catch (_) { found = null; }
  }

  let result;
  let exactError = null;
  if (found?.url) {
    try {
      const exactProviders = [
        { name: "savetube", fn: (signal) => savetubeProvider(found.url, signal) },
        { name: "ytmp3ing", fn: (signal) => ytmp3ingProvider(found.url, signal) },
      ];
      if (getNeoxrConfig().apikey) {
        exactProviders.push({ name: "neoxr-youtube", fn: (signal) => neoxrYoutubeProvider(found.url, signal) });
      }
      result = await raceProviders(exactProviders);
    } catch (err) {
      exactError = err;
    }
  }

  if (!result) {
    try {
      if (isUrl) {
        throw new Error("exact-video download providers failed; refusing a text search that could download a different video");
      }
      const fb = await buildTextFallbacks(input)();
      result = fb.result;
      if (!found) {
        found = fb.fallbackFound;
        selectedLyrics = null;
      }
    } catch (err) {
      throw new Error(exactError ? `${exactError.message}\n- fallback: ${err.message}` : `fallback: ${err.message}`);
    }
  }

  return { found, result, selectedLyrics, ytmError, isUrl };
}

function describeTrack(found, result) {
  const useFound = !!found;
  const sources = useFound ? [found, result] : [result];
  const pickMeta = (key) => sources.map((src) => src?.[key]).find(Boolean) || null;

  let title = pickMeta("title") || "Audio Track";
  let channel = pickMeta("channel") || "-";
  if (channel === "-") {
    const uploader = found?.uploader || found?.channel || result?.uploader || result?.channel || null;
    if (uploader) channel = String(uploader).trim();
  }
  const official = useFound && found?.source === "ytmusic";
  if (!official) {
    const splitMatch = String(title).match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if (splitMatch && (!channel || channel === "-" || /lirik|lyric|topic|music|official|channel|vevo|indie|sub/i.test(channel))) {
      channel = splitMatch[1].trim();
      title = cleanTrackText(splitMatch[2]) || splitMatch[2].trim();
    }
  }
  return {
    useFound,
    title,
    channel,
    official,
    thumbnailUrl: pickMeta("thumbnail"),
    durationText: pickMeta("duration"),
    officialSec: useFound ? toSeconds(found?.duration) : null,
  };
}

async function resolveLyrics({ found, result, useFound, audioBuffer, selectedLyrics }) {
  const { title, channel, official, durationText } = describeTrack(found, result);
  const audioSec = mp3DurationSeconds(audioBuffer);
  const candidateSec = toSeconds(durationText);
  const preflightMatchesAudio = !!selectedLyrics &&
    (!audioSec || !candidateSec || Math.abs(audioSec - candidateSec) <= LYRICS_AUDIO_TOLERANCE);

  let lyrics = preflightMatchesAudio
    ? selectedLyrics
    : await Promise.race([
        fetchLyrics({
          title,
          channel,
          artist: official ? (found.artist || channel) : (channel !== "-" ? channel : null),
          track: official ? found.title : title,
          album: official ? found.album : null,
          artists: official ? (found.channel || channel) : (channel !== "-" ? channel : null),
          videoId: useFound ? found?.id : null,
          duration: durationText,
          ...(audioSec ? { audioSec } : {}),
        }),
        sleep(25_000).then(() => null),
      ]);
  if (lyrics?.synced && !syncedFitsAudio(lyrics.synced, audioSec)) {
    lyrics = lyrics.plain ? { ...lyrics, synced: null } : null;
  }
  return { lyrics, audioSec, lyricsRematched: !!audioSec && !preflightMatchesAudio };
}

return { YT_URL_RE, resolveSource, describeTrack, resolveLyrics, downloadBuffer, fetchThumbnailBuffer, buildTextFallbacks, parseLrc, ttmlToLyrics, fetchLrcLib, cleanTrackText, syncedFitsAudio, toSeconds, sleep };
})();

class UserError extends Error {}

async function resolveTrack(query, { needThumbnail = false } = {}) {
  let source;
  try {
    source = await play.resolveSource(query);
  } catch (err) {
    throw new UserError(`Lagu tidak ditemukan:\n${err.message || err}`);
  }
  let { found, result, selectedLyrics, isUrl } = source;
  let info = play.describeTrack(found, result);

  let audio;
  try {
    audio = await play.downloadBuffer(result.downloadUrl);
  } catch (err) {
    if (!isUrl && !String(result.provider || "").includes("api-faa") && !String(result.provider || "").includes("azbry")) {
      try {
        const fb = await play.buildTextFallbacks(query)();
        result = fb.result;
        if (!found) {
          found = fb.fallbackFound;
          selectedLyrics = null;
        }
        info = play.describeTrack(found, result);
        audio = await play.downloadBuffer(result.downloadUrl);
      } catch (fbErr) {
        throw new UserError(`Gagal mengunduh audio lagu (${result.provider}): ${err.message || err} | Fallback: ${fbErr.message || fbErr}`);
      }
    } else {
      throw new UserError(`Gagal mengunduh audio lagu (${result.provider}): ${err.message || err}`);
    }
  }

  const thumbPromise = needThumbnail ? play.fetchThumbnailBuffer(info.thumbnailUrl) : Promise.resolve(null);
  let { lyrics, audioSec } = await play.resolveLyrics({ found, result, useFound: info.useFound, audioBuffer: audio, selectedLyrics });
  const artist = info.official ? found.artist || info.channel : info.channel !== "-" ? info.channel : "";

  if (!lyrics?.synced) {
    const retry = await Promise.race([
      play.fetchLrcLib({
        title: play.cleanTrackText(info.title),
        channel: artist,
        duration: audioSec || info.durationText,
        tolerance: 8,
      }),
      play.sleep(LYRICS_LOOKUP_TIMEOUT).then(() => null),
    ]);
    if (retry?.synced && play.syncedFitsAudio(retry.synced, audioSec)) lyrics = { ...retry, source: `${retry.source || "LrcLib"} (approx)` };
  }
  if (!lyrics?.synced) {
    throw new UserError(`Lagu "${info.title}" ditemukan, tapi tidak ada lirik sinkron (LRC) untuk versi ini. Coba sertakan nama artis.`);
  }

  const parsedLrc = Array.isArray(lyrics.linesMeta) && lyrics.linesMeta.length
    ? lyrics.linesMeta
    : play.parseLrc(lyrics.synced);
  const thumbBuffer = await thumbPromise;
  return { title: info.title, artist, audio, audioSec, lyrics, parsedLrc, thumbBuffer, provider: result.provider };
}

async function generateLyricsMotionVideo({ input, outputPath = "", blur = true, style = "code", bgPath = "", watermark = "" }) {
  const { query, start, end } = motion.parseClipRange(input);
  if (!query) throw new UserError("Masukkan judul lagu.");

  if (start !== null) {
    const lengthError = motion.checkClipLength(start, end);
    if (lengthError) throw new UserError(lengthError);
  }

  let bgBuffer = null;
  if (bgPath) {
    if (!fs.existsSync(bgPath)) throw new UserError("File gambar latar tidak ditemukan.");
    bgBuffer = await fs.promises.readFile(bgPath);
  }

  const audioPath = getTempFile("lyricsmotion", "audio", "mp3");
  const finalOutPath = outputPath ? path.resolve(outputPath) : getTempFile("lyricsmotion", "video", "mp4");
  try {
    const track = await resolveTrack(query, { needThumbnail: style !== "code" });

    let clipStart = start;
    let clipEnd = end;
    if (clipStart === null) {
      const first = track.parsedLrc.find((line) => /[\p{L}\p{N}]/u.test(line.text));
      clipStart = Math.max(0, Math.floor((first ? first.timeStamp : 0) / 1000 - 0.5));
      if (style === "gfxanime" || style === "gfxanime2" || style === "gfxanime3" || style === "gfxanime4" || style === "gfxanime5" || style === "gfxanime6" || style === "gfxanime7" || style === "gfxanime8" || style === "gfxanime9") {
        // Snap cleanly to natural lyric phrase end (~28-38s) so full animation & final lyric complete cleanly
        const targetLen = 32;
        const maxLen = 38;
        const targetMs = (clipStart + targetLen) * 1000;
        const maxMs = (clipStart + maxLen) * 1000;
        const spokenLines = track.parsedLrc.filter((l) => /[\p{L}\p{N}]/u.test(l.text) && l.timeStamp >= clipStart * 1000);
        let chosenEndSec = clipStart + targetLen;
        for (let idx = 0; idx < spokenLines.length; idx += 1) {
          const curLine = spokenLines[idx];
          const nextLine = spokenLines[idx + 1];
          const lineEndSec = nextLine
            ? Math.min(curLine.timeStamp / 1000 + 4.5, nextLine.timeStamp / 1000)
            : curLine.timeStamp / 1000 + 3.0;
          if (lineEndSec >= clipStart + 25 && curLine.timeStamp <= maxMs) {
            chosenEndSec = Math.ceil(lineEndSec + 0.8);
            if (curLine.timeStamp >= targetMs) break;
          }
        }
        if (track.audioSec) {
          chosenEndSec = Math.min(chosenEndSec, Math.floor(track.audioSec));
          if (chosenEndSec - clipStart < 24) {
            clipStart = Math.max(0, chosenEndSec - targetLen);
          }
        }
        clipEnd = clipStart + clamp(chosenEndSec - clipStart, motion.MIN_CLIP_SECONDS, motion.MAX_CLIP_SECONDS);
      } else {
        if (track.audioSec) {
          const maxAutoStart = Math.max(0, Math.floor(track.audioSec) - DEFAULT_CLIP_SECONDS);
          clipStart = Math.min(clipStart, maxAutoStart);
        }
        clipEnd = clipStart + DEFAULT_CLIP_SECONDS;
      }
    }
    if (track.audioSec) {
      if (clipStart >= track.audioSec - motion.MIN_CLIP_SECONDS) {
        throw new UserError(`Waktu mulai melewati akhir lagu (durasi lagu ${motion.formatClock(track.audioSec)}).`);
      }
      clipEnd = Math.min(clipEnd, Math.floor(track.audioSec));
    }
    const lengthError = motion.checkClipLength(clipStart, clipEnd);
    if (lengthError) throw new UserError(lengthError);

    let lyrics = motion.selectLyricLines(track.parsedLrc, clipStart, clipEnd);
    if (!lyrics.length) {
      const hasText = (line) => /[\p{L}\p{N}]/u.test(line.text);
      const next = track.parsedLrc.find((line) => hasText(line) && line.timeStamp / 1000 >= clipStart) ||
        track.parsedLrc.find(hasText);
      if (next) {
        const length = clipEnd - clipStart;
        clipStart = Math.max(0, Math.floor(next.timeStamp / 1000 - 0.5));
        clipEnd = clipStart + length;
        if (track.audioSec) clipEnd = Math.min(clipEnd, Math.floor(track.audioSec));
        if (clipEnd - clipStart < motion.MIN_CLIP_SECONDS) clipStart = Math.max(0, clipEnd - length);
        lyrics = motion.selectLyricLines(track.parsedLrc, clipStart, clipEnd);
      }
    }
    if (!lyrics.length) {
      throw new UserError("Tidak menemukan baris lirik yang cocok pada rentang waktu tersebut.");
    }

    const durationSec = clipEnd - clipStart;
    const script = motion.buildScript({ lyrics, title: track.title, artist: track.artist, durationSec });
    await fs.promises.writeFile(audioPath, track.audio);
    await motion.renderLyricsVideo({
      createCanvas,
      audioPath,
      outputPath: finalOutPath,
      startSec: clipStart,
      durationSec,
      script,
      lyrics,
      title: track.title,
      artist: track.artist,
      searchQuery: query,
      thumbBuffer: track.thumbBuffer,
      bgBuffer,
      hasCustomBg: Boolean(bgPath),
      watermark,
      style,
      blur,
    });

    const stat = await fs.promises.stat(finalOutPath);
    return {
      ok: true,
      outPath: finalOutPath,
      title: track.title,
      artist: track.artist,
      style,
      provider: track.provider || "unknown",
      startClock: motion.formatClock(clipStart),
      endClock: motion.formatClock(clipEnd),
      durationSec: Math.round(durationSec),
      lyricsSource: track.lyrics.source || "synced",
      wordSynced: Boolean(track.lyrics.hasWordTiming),
      sizeBytes: stat.size,
      ...(process.env.LIRIK_DEBUG_TIMING === "1"
        ? {
            clipStartSec: clipStart,
            audioSec: track.audioSec || null,
            lyricCount: lyrics.length,
            lyricsDebug: lyrics.slice(0, 12).map((l) => ({
              text: l.text,
              start: Number(l.start.toFixed(3)),
              sungEnd: Number((l.sungEnd ?? l.end).toFixed(3)),
              end: Number(l.end.toFixed(3)),
              hasWordTiming: Boolean(l.hasWordTiming),
              words: (l.words || []).map((w) => [w.text, Number(w.start.toFixed(3)), Number(w.end.toFixed(3))]),
            })),
          }
        : {}),
    };
  } catch (err) {
    safeUnlink(finalOutPath);
    throw err;
  } finally {
    safeUnlink(audioPath);
  }
}

if (require.main === module) {
  (async () => {
    const argv = process.argv.slice(2);
    let output = "";
    let blur = true;
    let jsonMode = false;
    let style = "code";
    let bgPath = "";
    let watermark = "";
    const rest = [];
    for (let i = 0; i < argv.length; i += 1) {
      const a = argv[i];
      if (a === "--no-blur") blur = false;
      else if (a === "--json") jsonMode = true;
      else if (a === "-o" || a === "--output") { output = argv[i + 1] || ""; i += 1; }
      else if (a.startsWith("--output=")) output = a.slice("--output=".length);
      else if (a === "--style") { style = argv[i + 1] || "code"; i += 1; }
      else if (a.startsWith("--style=")) style = a.slice("--style=".length);
      else if (a === "--bg") { bgPath = argv[i + 1] || ""; i += 1; }
      else if (a.startsWith("--bg=")) bgPath = a.slice("--bg=".length);
      else if (a === "--watermark") { watermark = argv[i + 1] || ""; i += 1; }
      else if (a.startsWith("--watermark=")) watermark = a.slice("--watermark=".length);
      else rest.push(a);
    }
    const input = rest.join(" ").trim();
    try {
      const result = await generateLyricsMotionVideo({ input, outputPath: output, blur, style, bgPath, watermark });
      if (jsonMode) process.stdout.write(JSON.stringify(result) + "\n");
      else console.log(`[done] ${result.outPath} (${result.sizeBytes} bytes)`);
      process.exit(0);
    } catch (err) {
      const msg = err?.message || String(err);
      if (jsonMode) process.stdout.write(JSON.stringify({ ok: false, userError: err instanceof UserError, error: msg }) + "\n");
      else console.error(`[error] ${msg}`);
      process.exit(1);
    }
  })();
}

module.exports = {
  generateLyricsMotionVideo,
  resolveTrack,
  UserError,
  _motion: { ...motion, lyricToCode, revealedAt, activeLineAt, createRenderer, parseTimeToken },
  LIRIK_MEDIA_DIR,
  LIRIK_FONTS_DIR,
  _play: play
};
