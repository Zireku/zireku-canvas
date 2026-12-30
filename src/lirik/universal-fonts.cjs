"use strict";

const fs = require("fs");
const path = require("path");
const { GlobalFonts } = require("@napi-rs/canvas");

let initialized = false;
let registeredFallbackFamilies = [];

const graphemeSegmenter =
  typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

function splitGraphemes(str) {
  const s = String(str ?? "");
  if (!s) return [];
  if (graphemeSegmenter) {
    const out = [];
    for (const seg of graphemeSegmenter.segment(s)) {
      out.push(seg.segment);
    }
    return out;
  }
  return Array.from(s);
}

function sanitizeLyricText(str) {
  return String(str ?? "")
    // Strip BOM, replacement char, and non-printable control chars (keep spaces, ZWJ \u200D, VS16 \uFE0F)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uFEFF\uFFFD]/g, "")
    .trim();
}

function truncateGraphemes(ctx, text, maxW, suffix = "...") {
  const clean = sanitizeLyricText(text);
  if (!clean) return "";
  if (ctx.measureText(clean).width <= maxW) return clean;
  const units = splitGraphemes(clean);
  let lo = 0;
  let hi = units.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const candidate = units.slice(0, mid).join("").trimEnd() + suffix;
    if (ctx.measureText(candidate).width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? units.slice(0, lo).join("").trimEnd() + suffix : suffix;
}

function ensureUniversalFonts() {
  if (initialized) return registeredFallbackFamilies;
  initialized = true;

  const cwd = process.cwd();
  const pkgRoot = path.resolve(__dirname, "../..");
  const rootDir = pkgRoot;
  const lirikFontsDir = path.join(pkgRoot, "media/lirik/fonts");
  const pkgFontDir = path.join(pkgRoot, "media/font");

  // Order is intentional:
  // 1. CJK / JP / KR / Droid / Thai cover Mandarin (Simp+Trad), Japanese, Korean, Thai, Indic
  // 2. ZirekuEmoji (NotoColorEmoji) & ZirekuAppleEmoji BEFORE ZirekuDejaVu so emojis render in FULL COLOR
  // 3. ZirekuDejaVu covers Arabic, Cyrillic, Greek, Vietnamese, Music/Math/Arrow symbols
  // 4. ZirekuUnifont + ZirekuUnifontUpper cover full BMP + Plane-1 supplementary Unicode so no box (▯) ever appears
  const candidates = [
    {
      family: "ZirekuCJK",
      paths: [
        "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc",
      ],
    },
    {
      family: "ZirekuJP",
      paths: [
        "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf",
        "/usr/share/fonts/truetype/fonts-japanese-gothic.ttf",
      ],
    },
    {
      family: "ZirekuKR",
      paths: [
        path.join(lirikFontsDir, "NanumGothic-Regular.ttf"),
        path.join(pkgRoot, "media/lirik/NanumGothic-Regular.ttf"),
        path.join(cwd, "media/lirikgenerator-media/NanumGothic-Regular.ttf"),
        "/usr/share/fonts/truetype/nanum/NanumGothic.ttf",
      ],
    },
    {
      family: "ZirekuDroid",
      paths: [
        "/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf",
      ],
    },
    {
      family: "ZirekuThai",
      paths: [
        "/usr/share/fonts/opentype/tlwg/Loma.otf",
        "/usr/share/fonts/truetype/tlwg/Loma.ttf",
      ],
    },
    {
      family: "ZirekuEmoji",
      paths: [
        path.join(pkgFontDir, "NotoColorEmoji.ttf"),
        path.join(cwd, "media/font/NotoColorEmoji.ttf"),
        "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf",
      ],
    },
    {
      family: "ZirekuAppleEmoji",
      paths: [
        path.join(pkgFontDir, "AppleColorEmoji.ttf"),
        path.join(cwd, "node_modules/zireku-canvas/media/font/AppleColorEmoji.ttf"),
      ],
    },
    {
      family: "ZirekuDejaVu",
      paths: [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
      ],
    },
    {
      family: "ZirekuUnifont",
      paths: [
        "/usr/share/fonts/opentype/unifont/unifont.otf",
        "/usr/share/fonts/truetype/unifont/unifont.ttf",
      ],
    },
    {
      family: "ZirekuUnifontUpper",
      paths: [
        "/usr/share/fonts/opentype/unifont/unifont_upper.otf",
        "/usr/share/fonts/truetype/unifont/unifont_upper.ttf",
      ],
    },
  ];

  const loaded = [];
  for (const item of candidates) {
    for (const fp of item.paths) {
      if (fp && fs.existsSync(fp)) {
        try {
          if (GlobalFonts && typeof GlobalFonts.registerFromPath === "function") {
            GlobalFonts.registerFromPath(fp, item.family);
            loaded.push(item.family);
            break;
          }
        } catch {}
      }
    }
  }
  registeredFallbackFamilies = loaded;
  return registeredFallbackFamilies;
}

function getFallbackChainString() {
  const fams = ensureUniversalFonts();
  if (!fams.length) return '"WenQuanYi Zen Hei", "Noto Color Emoji", "DejaVu Sans", "Unifont", "Unifont Upper"';
  return fams.map((f) => `"${f}"`).join(", ");
}

function withUniversalFallback(fontStack) {
  let base = String(fontStack || "sans-serif").trim();
  const chain = getFallbackChainString();
  if (!chain || base.includes("ZirekuUnifont")) {
    return base;
  }
  // If DejaVu is in the primary stack, place ZirekuEmoji before DejaVu so emojis render in full color
  if (registeredFallbackFamilies.includes("ZirekuEmoji") && /"DejaVu (?:Sans|Serif|Sans Mono)"/i.test(base)) {
    base = base.replace(/("DejaVu (?:Sans|Serif|Sans Mono)")/i, '"ZirekuEmoji", "ZirekuAppleEmoji", $1');
  }
  const genericRe = /,\s*(sans-serif|serif|monospace)\s*$/i;
  if (genericRe.test(base)) {
    return base.replace(genericRe, `, ${chain}, $1`);
  }
  return `${base}, ${chain}, sans-serif`;
}

// Fontconfig family stack for node-canvas (Cairo/Pango) plugins like tipswaras.js & tocooking.js
const NODE_CANVAS_FALLBACK =
  '"WenQuanYi Zen Hei", "IPAGothic", "NanumGothic", "Droid Sans Fallback", "Loma", "Noto Color Emoji", "DejaVu Sans", "Unifont", "Unifont Upper"';

function withNodeCanvasFallback(fontStack) {
  let base = String(fontStack || "sans-serif").trim();
  if (base.includes("WenQuanYi Zen Hei")) return base;
  if (/"DejaVu (?:Sans|Serif|Sans Mono)"/i.test(base)) {
    base = base.replace(/("DejaVu (?:Sans|Serif|Sans Mono)")/i, '"Noto Color Emoji", $1');
  }
  const genericRe = /,\s*(sans-serif|serif|monospace)\s*$/i;
  if (genericRe.test(base)) {
    return base.replace(genericRe, `, ${NODE_CANVAS_FALLBACK}, $1`);
  }
  return `${base}, ${NODE_CANVAS_FALLBACK}, sans-serif`;
}

module.exports = {
  ensureUniversalFonts,
  getFallbackChainString,
  withUniversalFallback,
  withNodeCanvasFallback,
  splitGraphemes,
  sanitizeLyricText,
  truncateGraphemes,
};
