import fs from 'node:fs'
import path from 'node:path'
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas'
import { getAssetPath } from './common.js'

const MEDIA_DIR = getAssetPath('canvas', 'mlbbss')
const PREVIEW_PATH = path.join(MEDIA_DIR, 'preview_menu.png')
const PREVIEW_BOARD2_PATH = path.join(MEDIA_DIR, 'preview_menu_board2.png')
const PREVIEW_BOARD3_PATH = path.join(MEDIA_DIR, 'preview_menu_board3.png')
export const MLBB_SS_BOARD2_URL = 'https://raw.githubusercontent.com/Zireku/zireku-canvas/main/docs/previews/preview-mlbbss-board2.png'
export const MLBB_SS_BOARD3_URL = 'https://raw.githubusercontent.com/Zireku/zireku-canvas/main/docs/previews/preview-mlbbss-board3.png'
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
   },
   '21': {
      id: '21', title: 'Ling X Suyou', subtitle: 'Horn Emote',
      file: path.join(MEDIA_DIR, 'tpl_21.jpg'),
      slots: [
         { x: 211, y: 482, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 563, y: 488, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '22': {
      id: '22', title: 'Suyou X Ling', subtitle: 'Clash Mid',
      file: path.join(MEDIA_DIR, 'tpl_22.jpg'),
      slots: [
         { x: 244, y: 486, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 519, y: 496, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '23': {
      id: '23', title: 'Suyou X Benedetta', subtitle: 'Wlee Emote',
      file: path.join(MEDIA_DIR, 'tpl_23.jpg'),
      slots: [
         { x: 221, y: 478, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 542, y: 482, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '24': {
      id: '24', title: 'Gusion X Benedetta', subtitle: 'Wlee & Horn',
      file: path.join(MEDIA_DIR, 'tpl_24.jpg'),
      slots: [
         { x: 231, y: 439, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 528, y: 486, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '25': {
      id: '25', title: 'Yin X Ling', subtitle: 'Iori & Gojo',
      file: path.join(MEDIA_DIR, 'tpl_25.jpg'),
      slots: [
         { x: 230, y: 475, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 535, y: 475, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '26': {
      id: '26', title: 'Fanny X Angela', subtitle: 'Double Heart',
      file: path.join(MEDIA_DIR, 'tpl_26.jpg'),
      slots: [
         { x: 228, y: 503, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 549, y: 523, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '27': {
      id: '27', title: 'Kagura X Gusion', subtitle: 'Blossom & Laugh',
      file: path.join(MEDIA_DIR, 'tpl_27.jpg'),
      slots: [
         { x: 277, y: 543, align: 'center', maxW: 222, fontSize: 22.6, minSize: 12 },
         { x: 539, y: 507, align: 'center', maxW: 222, fontSize: 22.6, minSize: 12 }
      ]
   },
   '28': {
      id: '28', title: 'Itachi X Kakashi', subtitle: 'Naruto Clash',
      file: path.join(MEDIA_DIR, 'tpl_28.jpg'),
      slots: [
         { x: 226, y: 504, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 547, y: 503, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '29': {
      id: '29', title: 'Gojo X Megumi', subtitle: 'EVOS Emote',
      file: path.join(MEDIA_DIR, 'tpl_29.jpg'),
      slots: [
         { x: 278, y: 493, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 544, y: 502, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '30': {
      id: '30', title: 'Kakashi X Granger', subtitle: 'Geek Fam Emote',
      file: path.join(MEDIA_DIR, 'tpl_30.jpg'),
      slots: [
         { x: 210, y: 501, align: 'center', maxW: 222, fontSize: 22.6, minSize: 12 },
         { x: 559, y: 514, align: 'center', maxW: 222, fontSize: 22.6, minSize: 12 }
      ]
   },
   '31': {
      id: '31', title: 'Ling X Floryn', subtitle: 'Angela & Melon',
      file: path.join(MEDIA_DIR, 'tpl_31.jpg'),
      slots: [
         { x: 262, y: 465, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 540, y: 511, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '32': {
      id: '32', title: 'Hayabusa X Minato', subtitle: 'Naruto Dash',
      file: path.join(MEDIA_DIR, 'tpl_32.jpg'),
      slots: [
         { x: 282, y: 427, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 558, y: 458, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '33': {
      id: '33', title: 'Granger X Lunox', subtitle: 'Pro Emote Clash',
      file: path.join(MEDIA_DIR, 'tpl_33.jpg'),
      slots: [
         { x: 189, y: 485, align: 'center', maxW: 222, fontSize: 22.6, minSize: 12 },
         { x: 608, y: 504, align: 'center', maxW: 222, fontSize: 22.6, minSize: 12 }
      ]
   },
   '34': {
      id: '34', title: 'Rafaela X Argus', subtitle: 'Winged Clash',
      file: path.join(MEDIA_DIR, 'tpl_34.jpg'),
      slots: [
         { x: 240, y: 489, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 510, y: 494, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '35': {
      id: '35', title: 'Kagura X Suyou', subtitle: 'Heart & Love',
      file: path.join(MEDIA_DIR, 'tpl_35.jpg'),
      slots: [
         { x: 276, y: 457, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 492, y: 466, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '36': {
      id: '36', title: 'Gojo X Yin', subtitle: 'Liquid Emote',
      file: path.join(MEDIA_DIR, 'tpl_36.jpg'),
      slots: [
         { x: 247, y: 498, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 534, y: 509, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '37': {
      id: '37', title: 'Lancelot X Yin', subtitle: 'Horn Emotes',
      file: path.join(MEDIA_DIR, 'tpl_37.jpg'),
      slots: [
         { x: 181, y: 478, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 598, y: 473, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '38': {
      id: '38', title: 'Yin X Yi Sun-shin', subtitle: 'Cry & Wlee',
      file: path.join(MEDIA_DIR, 'tpl_38.jpg'),
      slots: [
         { x: 209, y: 475, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 570, y: 475, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '39': {
      id: '39', title: 'Chou X Yu Zhong', subtitle: 'KOF & Dragon',
      file: path.join(MEDIA_DIR, 'tpl_39.jpg'),
      slots: [
         { x: 229, y: 488, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 559, y: 489, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '40': {
      id: '40', title: 'Yu Zhong X Nolan', subtitle: 'Dragon & Void',
      file: path.join(MEDIA_DIR, 'tpl_40.jpg'),
      slots: [
         { x: 209, y: 461, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 569, y: 500, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '41': {
      id: '41', title: 'Benedetta X Fanny', subtitle: 'Horn & Laugh',
      file: path.join(MEDIA_DIR, 'tpl_41.jpg'),
      slots: [
         { x: 198, y: 474, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 531, y: 486, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '42': {
      id: '42', title: 'Angela X Kagura', subtitle: 'Love Emotes',
      file: path.join(MEDIA_DIR, 'tpl_42.jpg'),
      slots: [
         { x: 235, y: 498, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 545, y: 504, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '43': {
      id: '43', title: 'Hayabusa X Fanny', subtitle: 'Slash Clash',
      file: path.join(MEDIA_DIR, 'tpl_43.jpg'),
      slots: [
         { x: 224, y: 473, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 574, y: 471, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '44': {
      id: '44', title: 'Fanny X Lancelot', subtitle: 'Blade Clash',
      file: path.join(MEDIA_DIR, 'tpl_44.jpg'),
      slots: [
         { x: 226, y: 511, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 549, y: 514, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '45': {
      id: '45', title: 'Suyou X Julian', subtitle: 'Sleep & Horn',
      file: path.join(MEDIA_DIR, 'tpl_45.jpg'),
      slots: [
         { x: 262, y: 500, align: 'center', maxW: 222, fontSize: 22.6, minSize: 12 },
         { x: 556, y: 470, align: 'center', maxW: 222, fontSize: 22.6, minSize: 12 }
      ]
   },
   '46': {
      id: '46', title: 'Granger X Fanny', subtitle: 'Iori Emote',
      file: path.join(MEDIA_DIR, 'tpl_46.jpg'),
      slots: [
         { x: 164, y: 501, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 555, y: 503, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '47': {
      id: '47', title: 'Lancelot X Fanny', subtitle: 'Gojo & Sheeesh',
      file: path.join(MEDIA_DIR, 'tpl_47.jpg'),
      slots: [
         { x: 222, y: 480, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 522, y: 448, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '48': {
      id: '48', title: 'Hayabusa X Granger', subtitle: 'Gojo & Guile',
      file: path.join(MEDIA_DIR, 'tpl_48.jpg'),
      slots: [
         { x: 211, y: 477, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 545, y: 466, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '49': {
      id: '49', title: 'Ling X Floryn 2', subtitle: 'Sorry UwU',
      file: path.join(MEDIA_DIR, 'tpl_49.jpg'),
      slots: [
         { x: 249, y: 490, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 521, y: 494, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '50': {
      id: '50', title: 'Kimmy X Lunox', subtitle: 'Aurora Emote',
      file: path.join(MEDIA_DIR, 'tpl_50.jpg'),
      slots: [
         { x: 179, y: 464, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 },
         { x: 593, y: 499, align: 'center', maxW: 216, fontSize: 22.0, minSize: 12 }
      ]
   },
   '51': {
      id: '51', title: 'Suyou Sasuke', subtitle: 'Solo Purple Slash',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_51.jpg'),
      slots: [
         { x: 388, y: 413, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '52': {
      id: '52', title: 'Novaria Starlight', subtitle: 'Solo Crystal Burst',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_52.jpg'),
      slots: [
         { x: 383, y: 479, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '53': {
      id: '53', title: 'Ling Serene Plume', subtitle: 'Solo River Slash',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_53.jpg'),
      slots: [
         { x: 400, y: 486, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '54': {
      id: '54', title: 'Ling Yu Zhong Emote', subtitle: 'Solo Mid Slash',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_54.jpg'),
      slots: [
         { x: 389, y: 486, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '55': {
      id: '55', title: 'Kagura Duck Umbrella', subtitle: 'Solo Rain River',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_55.jpg'),
      slots: [
         { x: 381, y: 504, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '56': {
      id: '56', title: 'Angela Sanrio', subtitle: 'Solo Hello Kitty',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_56.jpg'),
      slots: [
         { x: 383, y: 502, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '57': {
      id: '57', title: 'Angela Sanrio 2', subtitle: 'Solo River Walk',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_57.jpg'),
      slots: [
         { x: 377, y: 483, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '58': {
      id: '58', title: 'Lunox Cosmic', subtitle: 'Solo Dark Portal',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_58.jpg'),
      slots: [
         { x: 378, y: 511, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '59': {
      id: '59', title: 'Fanny Chicken Recall', subtitle: 'Solo Egg Circle',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_59.jpg'),
      slots: [
         { x: 380, y: 488, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '60': {
      id: '60', title: 'Layla Laugh Recall', subtitle: 'Solo Chicken Recall',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_60.jpg'),
      slots: [
         { x: 377, y: 504, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '61': {
      id: '61', title: 'Cici Dog Emote', subtitle: 'Solo Chicken Recall',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_61.jpg'),
      slots: [
         { x: 381, y: 485, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '62': {
      id: '62', title: 'Floryn Shiba Emote', subtitle: 'Solo Chicken Recall',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_62.jpg'),
      slots: [
         { x: 372, y: 528, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '63': {
      id: '63', title: 'Kagura Exorcist Recall', subtitle: 'Solo River Chicken',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_63.jpg'),
      slots: [
         { x: 354, y: 504, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '64': {
      id: '64', title: 'Kagura Golden Fire', subtitle: 'Solo Ultimate Swirl',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_64.jpg'),
      slots: [
         { x: 395, y: 479, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '65': {
      id: '65', title: 'Alice Bye Emote', subtitle: 'Solo River Spell',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_65.jpg'),
      slots: [
         { x: 420, y: 458, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '66': {
      id: '66', title: 'Angela Heart Recall', subtitle: 'Solo Chicken Recall',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_66.jpg'),
      slots: [
         { x: 390, y: 503, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '67': {
      id: '67', title: 'Change Melon Emote', subtitle: 'Solo Mid Lane',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_67.jpg'),
      slots: [
         { x: 392, y: 492, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '68': {
      id: '68', title: 'Lunox Blue Recall', subtitle: 'Solo Chicken Recall',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_68.jpg'),
      slots: [
         { x: 377, y: 505, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '69': {
      id: '69', title: 'Fanny Heart Recall', subtitle: 'Solo Chicken Recall',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_69.jpg'),
      slots: [
         { x: 384, y: 503, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '70': {
      id: '70', title: 'Fanny Cable Clash', subtitle: 'Solo Blade Dash',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_70.jpg'),
      slots: [
         { x: 388, y: 504, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '71': {
      id: '71', title: 'Gusion Fire Ice', subtitle: 'Solo Dual Slash',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_71.jpg'),
      slots: [
         { x: 374, y: 468, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '72': {
      id: '72', title: 'Granger Pixel', subtitle: 'Solo Cyber Skill',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_72.jpg'),
      slots: [
         { x: 380, y: 458, align: 'center', maxW: 211, fontSize: 21.5, minSize: 12 }
      ]
   },
   '73': {
      id: '73', title: 'Julian Red Burst', subtitle: 'Solo Mid Lane',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_73.jpg'),
      slots: [
         { x: 383, y: 469, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '74': {
      id: '74', title: 'Floryn Sakura', subtitle: 'Solo Spring Walk',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_74.jpg'),
      slots: [
         { x: 388, y: 503, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '75': {
      id: '75', title: 'Hayabusa Shura', subtitle: 'Solo Shadow Ult',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_75.jpg'),
      slots: [
         { x: 388, y: 476, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '76': {
      id: '76', title: 'Saber Orange Mech', subtitle: 'Solo Laser Dash',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_76.jpg'),
      slots: [
         { x: 388, y: 358, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '77': {
      id: '77', title: 'Suyou Sasuke Fire', subtitle: 'Solo Dragon Flame',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_77.jpg'),
      slots: [
         { x: 388, y: 414, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '78': {
      id: '78', title: 'Sakura Smash', subtitle: 'Solo Ground Crack',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_78.jpg'),
      slots: [
         { x: 399, y: 469, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '79': {
      id: '79', title: 'Kagura Heart Emote', subtitle: 'Solo River Ult',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_79.jpg'),
      slots: [
         { x: 344, y: 523, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '80': {
      id: '80', title: 'Kagura Exorcist Shield', subtitle: 'Solo Fire Circle',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_80.jpg'),
      slots: [
         { x: 368, y: 503, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '81': {
      id: '81', title: 'Zhuxin Phoenix', subtitle: 'Solo Flame Wing',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_81.jpg'),
      slots: [
         { x: 391, y: 487, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '82': {
      id: '82', title: 'Odette Chicken JP', subtitle: 'Solo Recall River',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_82.jpg'),
      slots: [
         { x: 382, y: 490, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '83': {
      id: '83', title: 'Kalea Water Wave', subtitle: 'Solo Splash Dash',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_83.jpg'),
      slots: [
         { x: 394, y: 516, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '84': {
      id: '84', title: 'Floryn Chicken Recall', subtitle: 'Solo Egg Circle',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_84.jpg'),
      slots: [
         { x: 367, y: 482, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '85': {
      id: '85', title: 'Granger Blue Beam', subtitle: 'Solo Energy Shot',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_85.jpg'),
      slots: [
         { x: 384, y: 438, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '86': {
      id: '86', title: 'Killua Lightning', subtitle: 'Solo Blue Aura',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_86.jpg'),
      slots: [
         { x: 385, y: 480, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '87': {
      id: '87', title: 'Arlott Flower Spear', subtitle: 'Solo 5 Petals',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_87.jpg'),
      slots: [
         { x: 334, y: 482, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '88': {
      id: '88', title: 'Benedetta Violet', subtitle: 'Solo Purple Slash',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_88.jpg'),
      slots: [
         { x: 387, y: 486, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '89': {
      id: '89', title: 'Novaria Crystal 2', subtitle: 'Solo Starlight Burst',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_89.jpg'),
      slots: [
         { x: 388, y: 480, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
      ]
   },
   '90': {
      id: '90', title: 'Hayabusa Red Cape', subtitle: 'Solo Shadow Blade',
      solo: true,
      file: path.join(MEDIA_DIR, 'tpl_90.jpg'),
      slots: [
         { x: 388, y: 486, align: 'center', maxW: 216, fontSize: 22, minSize: 12 }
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
let previewBoard2BufferCache = null
let previewBoard3BufferCache = null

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
   const veryBrightBg = bg.lum > 155
   const brightBg = bg.lum > 125
   const rimAlpha = veryBrightBg ? 0.86 : (brightBg ? 0.80 : 0.62)
   const shadowAlpha = veryBrightBg ? 0.92 : (brightBg ? 0.88 : 0.72)
   const rimW = veryBrightBg ? 1.85 : (brightBg ? 1.65 : 1.25)

   ctx.save()
   ctx.translate(slot.x, slot.y)
   ctx.scale(scaleX, 1)

   // Pass 1: Soft ambient shadow matching local background luminance/color
   ctx.globalAlpha = 0.96
   ctx.shadowColor = `rgba(${rimR}, ${rimG}, ${rimB}, ${shadowAlpha})`
   ctx.shadowBlur = veryBrightBg ? 4.0 : (brightBg ? 3.2 : 2.5)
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
   const tintMix = veryBrightBg ? 0.06 : 0.04
   const tintR = Math.round(255 * (1 - tintMix) + bg.r * tintMix)
   const tintG = Math.round(255 * (1 - tintMix) + bg.g * tintMix)
   const tintB = Math.round(255 * (1 - tintMix) + bg.b * tintMix)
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
   if (tpl.slots[0]) drawInGameName(ctx1, name1, tpl.slots[0], nameFont)
   if (!tpl.solo && tpl.slots[1]) drawInGameName(ctx1, name2, tpl.slots[1], nameFont)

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



export async function buildBoardPreviewBuffer({ ids, filePath, title, subtitle, cols = 6, footerText }) {
   if (filePath && fs.existsSync(filePath)) {
      return fs.readFileSync(filePath)
   }
   const { uiFont } = ensureFonts()
   const rows = Math.ceil(ids.length / cols)
   const W = 1920
   const padX = 36
   const gapX = 18
   const gapY = 20
   const headerH = 116
   const footerH = 64
   const cardW = Math.floor((W - padX * 2 - gapX * (cols - 1)) / cols)
   const imgH = 278
   const cardH = imgH + 68
   const H = headerH + rows * cardH + (rows - 1) * gapY + footerH

   const canvas = createCanvas(W, H)
   const ctx = canvas.getContext('2d')

   const bg = ctx.createLinearGradient(0, 0, 0, H)
   bg.addColorStop(0, '#0f172a')
   bg.addColorStop(1, '#111827')
   ctx.fillStyle = bg
   ctx.fillRect(0, 0, W, H)

   ctx.textAlign = 'center'
   ctx.fillStyle = '#FFD166'
   ctx.font = `700 40px ${uiFont}`
   ctx.fillText(title, W / 2, 56)
   ctx.fillStyle = '#CBD5E1'
   ctx.font = `500 22px ${uiFont}`
   ctx.fillText(subtitle, W / 2, 92)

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
      const id = String(ids[i])
      const tpl = TEMPLATES[id]
      if (!tpl) continue
      const img = await getTemplateImage(id)
      const col = i % cols
      const row = Math.floor(i / cols)
      const x = padX + col * (cardW + gapX)
      const y = headerH + row * (cardH + gapY)

      rr(x, y, cardW, cardH, 16)
      ctx.fillStyle = '#1e293b'
      ctx.fill()
      ctx.lineWidth = 1.5
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.28)'
      ctx.stroke()

      const ix = x + 10, iy = y + 10, iw = cardW - 20, ih = imgH - 12
      ctx.save()
      rr(ix, iy, iw, ih, 12)
      ctx.clip()
      const ir = img.width / img.height, br = iw / ih
      let dw, dh, dx, dy
      if (ir > br) { dh = ih; dw = dh * ir; dx = ix - (dw - iw) / 2; dy = iy }
      else { dw = iw; dh = dw / ir; dx = ix; dy = iy - (dh - ih) / 2 }
      ctx.drawImage(img, dx, dy, dw, dh)
      ctx.restore()

      // Number badge
      const bw = id.length >= 2 ? 42 : 34
      rr(ix + 8, iy + 8, bw, 32, 8)
      ctx.fillStyle = '#FFD166'
      ctx.fill()
      ctx.fillStyle = '#0f172a'
      ctx.font = `700 18px ${uiFont}`
      ctx.textAlign = 'center'
      ctx.fillText(id, ix + 8 + bw / 2, iy + 30)

      // Title & subtitle
      ctx.textAlign = 'center'
      ctx.fillStyle = '#F8FAFC'
      ctx.font = `700 16px ${uiFont}`
      ctx.fillText(`${id}. ${tpl.title}`, x + cardW / 2, y + imgH + 26)
      ctx.fillStyle = '#94A3B8'
      ctx.font = `500 13px ${uiFont}`
      ctx.fillText(tpl.subtitle, x + cardW / 2, y + imgH + 48)
   }

   ctx.textAlign = 'center'
   ctx.fillStyle = '#FBBF24'
   ctx.font = `600 19px ${uiFont}`
   ctx.fillText(footerText || 'Contoh: .mlbbss 21 nama | nama', W / 2, H - 24)

   return canvas.toBuffer('image/png')
}

export async function buildMlbbSsBoard2PreviewBuffer() {
   if (fs.existsSync(PREVIEW_BOARD2_PATH)) {
      if (previewBoard2BufferCache) return previewBoard2BufferCache
      previewBoard2BufferCache = fs.readFileSync(PREVIEW_BOARD2_PATH)
      return previewBoard2BufferCache
   }
   const ids = Object.keys(TEMPLATES).filter(id => Number(id) >= 21 && Number(id) <= 50)
   const buf = await buildBoardPreviewBuffer({
      ids,
      filePath: PREVIEW_BOARD2_PATH,
      title: 'MLBB IN-GAME SCREENSHOT - BOARD 2 (RANDOM DUO)',
      subtitle: 'Pilih nomor 21-50  •  Cukup input 2 nama saja',
      cols: 6,
      footerText: 'Contoh: .mlbbss 21 nama | nama   •   Board 1: ketik .mlbbss (nomor 1-20)'
   })
   previewBoard2BufferCache = buf
   return buf
}


export async function buildMlbbSsBoard3PreviewBuffer() {
   if (fs.existsSync(PREVIEW_BOARD3_PATH)) {
      if (previewBoard3BufferCache) return previewBoard3BufferCache
      previewBoard3BufferCache = fs.readFileSync(PREVIEW_BOARD3_PATH)
      return previewBoard3BufferCache
   }
   const ids = Object.keys(TEMPLATES).filter(id => Number(id) >= 51 && Number(id) <= 90)
   const buf = await buildBoardPreviewBuffer({
      ids,
      filePath: PREVIEW_BOARD3_PATH,
      title: 'MLBB IN-GAME SCREENSHOT - BOARD 3 (SOLO)',
      subtitle: 'Pilih nomor 51-90  •  Cukup input 1 nama saja (tanpa tanda |)',
      cols: 8,
      footerText: 'Contoh: .mlbbss 51 nama   •   Duo: .mlbbss (1-20) atau .mlbbss board 2 (21-50)'
   })
   previewBoard3BufferCache = buf
   return buf
}

export const MLBB_SS_TEMPLATES = TEMPLATES
export const buildMlbbSsPreviewBuffer = buildPreviewMenuBuffer

export async function renderMlbbSsApi(opts = {}) {
  const { id = '1', name1 = 'Player 1', name2 = 'Player 2' } = opts
  return renderMlbbSs(String(id), name1, name2)
}
