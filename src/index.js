import { registerFonts, queueRender, normalizeAvatar, formatRupiah, getAssetPath } from './common.js'
import { renderIQC } from './iqc.js'
import { renderIQS } from './iqs.js'
import { renderIQontact } from './iqontact.js'
import { renderFakeCH } from './fakechios.js'
import { renderFakeGC } from './fakegcios.js'
import { renderBikinQRIS } from './bikinqris.js'
import { renderBikinStokAkun } from './bikinstokakun.js'
import { renderBikinTesti } from './bikintesti.js'
import { renderSetupGaming } from './setupgaming.js'
import { renderFakeTTVT } from './fakettvt.js'
import { renderClubQuotes } from './clubquotes.js'
import { renderFakeMlCouple, renderFakeMlCoupleApi, buildFakeMlCouplePreviewBuffer, FAKE_ML_COUPLE_TEMPLATES } from './fakemlcouple.js'
import { renderMlbbSs, renderMlbbSsApi, buildMlbbSsPreviewBuffer, buildMlbbSsBoard2PreviewBuffer, buildMlbbSsBoard3PreviewBuffer, buildBoardPreviewBuffer, MLBB_SS_BOARD2_URL, MLBB_SS_BOARD3_URL, MLBB_SS_TEMPLATES } from './mlbbss.js'
import { renderMlbbCouple, renderMlbbCoupleApi, buildMlbbCouplePreviewBuffer, MLBB_COUPLE_TEMPLATES } from './mlbbcouple.js'
import {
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
} from './lirik/index.js'

registerFonts()

export {
  renderIQC,
  renderIQS,
  renderIQontact,
  renderFakeCH,
  renderFakeGC,
  renderBikinQRIS,
  renderBikinStokAkun,
  renderBikinTesti,
  renderSetupGaming,
  renderFakeTTVT,
  renderClubQuotes,
  renderFakeMlCouple,
  renderFakeMlCoupleApi,
  buildFakeMlCouplePreviewBuffer,
  FAKE_ML_COUPLE_TEMPLATES,
  renderMlbbSs,
  renderMlbbSsApi,
  buildMlbbSsPreviewBuffer,
  buildMlbbSsBoard2PreviewBuffer,
  buildMlbbSsBoard3PreviewBuffer,
  buildBoardPreviewBuffer,
  MLBB_SS_BOARD2_URL,
  MLBB_SS_BOARD3_URL,
  MLBB_SS_TEMPLATES,
  renderMlbbCouple,
  renderMlbbCoupleApi,
  buildMlbbCouplePreviewBuffer,
  MLBB_COUPLE_TEMPLATES,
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
  lirikEngine,
  registerFonts,
  queueRender,
  normalizeAvatar,
  formatRupiah,
  getAssetPath
}

export default {
  renderIQC,
  renderIQS,
  renderIQontact,
  renderFakeCH,
  renderFakeGC,
  renderBikinQRIS,
  renderBikinStokAkun,
  renderBikinTesti,
  renderSetupGaming,
  renderFakeTTVT,
  renderClubQuotes,
  renderFakeMlCouple,
  renderFakeMlCoupleApi,
  buildFakeMlCouplePreviewBuffer,
  FAKE_ML_COUPLE_TEMPLATES,
  renderMlbbSs,
  renderMlbbSsApi,
  buildMlbbSsPreviewBuffer,
  buildMlbbSsBoard2PreviewBuffer,
  buildMlbbSsBoard3PreviewBuffer,
  buildBoardPreviewBuffer,
  MLBB_SS_BOARD2_URL,
  MLBB_SS_BOARD3_URL,
  MLBB_SS_TEMPLATES,
  renderMlbbCouple,
  renderMlbbCoupleApi,
  buildMlbbCouplePreviewBuffer,
  MLBB_COUPLE_TEMPLATES,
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
  lirikEngine,
  registerFonts,
  queueRender,
  normalizeAvatar,
  formatRupiah,
  getAssetPath
}
