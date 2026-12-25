import * as THREE from 'three';
import {
  createLocalCachedProceduralTexture,
  markSharedGpuAsset
} from './staticModelLocalCache';

import vinfastStageImg from '../assets/images/vinfast_stage_backdrop_1797226540795.jpg';
import canifaSaleImg from '../assets/images/canifa_fashion_sale_1797226536051.jpg';
import canifaLookbookImg from '../assets/images/canifa_editorial_lookbook_1797226536701.jpg';
import vascaraLuxuryImg from '../assets/images/vascara_luxury_bags_1797226537864.jpg';
import highlandsCoffeeImg from '../assets/images/highlands_coffee_mural_1797226537894.jpg';
import watchEyewearImg from '../assets/images/watch_eyewear_mural_1797226539101.jpg';
import bbqHotpotImg from '../assets/images/bbq_hotpot_mural_1797226539042.jpg';
import jewelryDiamondImg from '../assets/images/jewelry_diamond_poster_1797226539122.jpg';
import bakeryGelatoImg from '../assets/images/bakery_gelato_poster_1797226566955.jpg';
import pizzaPastaImg from '../assets/images/pizza_pasta_poster_1797226568102.jpg';
import hairSalonImg from '../assets/images/hair_salon_poster_1797226568426.jpg';
import sportPedestalPosterWrapImg from '../assets/images/sport_pedestal_poster_wrap_1797390688796.jpg';
import sportProductsMobilityGymImg from '../assets/images/sport_products_mobility_gym_1797390688733.jpg';
import sportProductsGearApparelImg from '../assets/images/sport_products_gear_apparel_1797390691609.jpg';
import bakeryLaItalioMuralImg from '../assets/images/bakery_la_italio_mural_1797390693570.jpg';
import bakeryGelatoProductsGridImg from '../assets/images/bakery_gelato_products_grid_1797390696179.jpg';
import bakeryBreadCakeGridImg from '../assets/images/bakery_bread_cake_grid_1797390695759.jpg';

export const PHOTO_ASSETS = {
  vinfastStage: vinfastStageImg,
  vinfastVf8Poster: '/assets/Tang1/aistudio/image_5a0b9b00.png',
  vinfastVf8Road: '/assets/Tang1/aistudio/image_b4e03468.png',
  toshikoMassage: '/assets/Tang1/aistudio/IMG_c4e3db66-14f1-40f6-ac00-61737aa6a239_423603f6.jpg',
  canifaSale: canifaSaleImg,
  canifaLookbook: canifaLookbookImg,
  vascaraLuxury: vascaraLuxuryImg,
  highlandsCoffee: highlandsCoffeeImg,
  watchEyewear: watchEyewearImg,
  bbqHotpot: bbqHotpotImg,
  jewelryDiamond: jewelryDiamondImg,
  bakeryGelato: bakeryGelatoImg,
  pizzaPasta: pizzaPastaImg,
  hairSalon: hairSalonImg,
  sportPedestalPosterWrap: sportPedestalPosterWrapImg,
  sportProductsMobilityGym: sportProductsMobilityGymImg,
  sportProductsGearApparel: sportProductsGearApparelImg,
  bakeryLaItalioMural: bakeryLaItalioMuralImg,
  bakeryGelatoProductsGrid: bakeryGelatoProductsGridImg,
  bakeryBreadCakeGrid: bakeryBreadCakeGridImg,
  uniqloLightbox: '/textures/uniqlo/uniqlo_wall_lightbox.png',
  uniqloTotem: '/textures/uniqlo/uniqlo_totem_collection.png',
  uniqloUvBoard: '/textures/uniqlo/uniqlo_uv_board.png',
  beautyArchedMirrors: '/assets/Tang1/aistudio/IMG_3eb8124e-603e-44a5-8c71-d8f4bdcd48f9_638bf95a.jpg',
  beautyLoungeSalon: '/assets/Tang1/aistudio/IMG_ee3748df-2880-42c5-b1d8-1100b85c4afb_228431d9.jpg',
  beautyRoundMirror: '/assets/Tang1/aistudio/IMG_a6a12ee6-0ba6-42bb-82aa-652bd80450eb_6f82bbb9.jpg',
  beautyShampooRoom: '/assets/Tang1/aistudio/IMG_bde017c9-df05-4ea4-af73-8c9ecf91a3e4_381fbad7.jpg',
  beautyWashWood: '/assets/Tang1/aistudio/IMG_f6f5cb0e-929c-456a-bd5e-5e26fa3ea9b2_7d843855.jpg',
  beautySofaArt: '/assets/Tang1/aistudio/IMG_6f98503d-23e6-4490-a851-3ee4f8ee5835_05bf0f1c.jpg',
  beautyStoneWall: '/assets/Tang1/aistudio/IMG_571c7fb1-5009-4499-a707-3bbaa5e8d893_113b0021.jpg',
  beautyMoonSpa: '/assets/Tang1/aistudio/IMG_85b3b018-e187-48cf-a69a-c7cbabc63aac_7aad9c01.webp',
  beautyReceptionDesk: '/assets/Tang1/aistudio/IMG_0774b4dd-a8cd-4c26-aa68-bc2ee864f65a_b046011d.jpg',
  watchRefShowcase: '/assets/Tang1/aistudio/Thiet-ke-tu-trung-bay-dong-ho-kinh-mat-thoi-trang-2_de1fdecb.jpg',
  watchRefRedCabinet: '/assets/Tang1/aistudio/thiet-ke-shop-dong-ho-duc-toan-2_403c9dc6.jpg'
} as const;

const sharedLoader = new THREE.TextureLoader();
const photoTextureCache = new Map<string, THREE.Texture>();

/**
 * Loads and caches a real photographic texture in sRGB space with clean anisotropic filtering.
 * Cached across mounts for zero shader/texture stutter.
 */
export function getSharedPhotoTexture(url: string): THREE.Texture {
  const existing = photoTextureCache.get(url);
  if (existing) return existing;
  const tex = sharedLoader.load(url, (loaded) => {
    loaded.needsUpdate = true;
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  markSharedGpuAsset(tex);
  photoTextureCache.set(url, tex);
  return tex;
}

const wallPatternCache = new Map<string, THREE.Texture>();

/**
 * Dark matte wall background with crisp high-contrast ornamental patterns
 * for Cafe (Highlands), Watch/Eyewear (Đồng hồ & Kính mắt), and BBQ/Hotpot (Golden Gate BBQ, Lẩu Thái).
 */
export function getDarkContrastPatternWallTexture(
  variant: 'cafe' | 'watch' | 'bbq',
  repeatX = 4,
  repeatY = 2
): THREE.Texture {
  const key = `dark_${variant}_${repeatX}_${repeatY}`;
  const cached = wallPatternCache.get(key);
  if (cached) return cached;

  const tex = createLocalCachedProceduralTexture(
    `mall_wall_dark_${variant}`,
    512,
    512,
    (ctx) => {

  if (variant === 'cafe') {
    // Deep espresso-charcoal base with bold warm gold & ivory art-deco arches & botanical accents
    ctx.fillStyle = '#1b1614';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = '#d4a359';
    ctx.lineWidth = 3.5;
    for (let y = 0; y <= 512; y += 128) {
      for (let x = 0; x <= 512; x += 128) {
        const ox = (y / 128) % 2 === 0 ? 0 : 64;
        ctx.beginPath();
        ctx.arc(x + ox, y + 64, 52, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(245, 224, 185, 0.52)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x + ox, y + 64, 36, Math.PI, Math.PI * 2);
        ctx.stroke();
        // Coffee bean diamond center motif
        ctx.fillStyle = '#e2b76e';
        ctx.beginPath();
        ctx.moveTo(x + ox, y + 38);
        ctx.lineTo(x + ox + 10, y + 52);
        ctx.lineTo(x + ox, y + 66);
        ctx.lineTo(x + ox - 10, y + 52);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#d4a359';
        ctx.lineWidth = 3.5;
      }
    }
  } else if (variant === 'watch') {
    // Deep obsidian navy-black with sharp champagne-gold & silver horology sunburst/chevron geometry
    ctx.fillStyle = '#121620';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = '#d8b467';
    ctx.lineWidth = 3;
    for (let y = 0; y < 512; y += 128) {
      for (let x = 0; x < 512; x += 128) {
        const cx = x + 64;
        const cy = y + 64;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 54);
        ctx.lineTo(cx + 54, cy);
        ctx.lineTo(cx, cy + 54);
        ctx.lineTo(cx - 54, cy);
        ctx.closePath();
        ctx.stroke();

        ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(cx, cy, 26, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp watch-dial tick rays
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * 14, cy + Math.sin(ang) * 14);
          ctx.lineTo(cx + Math.cos(ang) * 24, cy + Math.sin(ang) * 24);
          ctx.stroke();
        }
        ctx.strokeStyle = '#d8b467';
        ctx.lineWidth = 3;
      }
    }
  } else {
    // BBQ / Hotpot: deep volcanic charcoal-umber with bold high-contrast bronze-gold Kumiko / lattice pattern
    ctx.fillStyle = '#1d1715';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = '#d98a36';
    ctx.lineWidth = 3.2;
    for (let y = 0; y < 512; y += 128) {
      for (let x = 0; x < 512; x += 128) {
        ctx.strokeRect(x + 8, y + 8, 112, 112);
        ctx.strokeStyle = '#f5cb78';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x + 8, y + 64);
        ctx.lineTo(x + 64, y + 8);
        ctx.lineTo(x + 120, y + 64);
        ctx.lineTo(x + 64, y + 120);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + 64, y + 8);
        ctx.lineTo(x + 64, y + 120);
        ctx.moveTo(x + 8, y + 64);
        ctx.lineTo(x + 120, y + 64);
        ctx.stroke();
        ctx.strokeStyle = '#d98a36';
        ctx.lineWidth = 3.2;
      }
    }
  }

    },
    (t) => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeatX, repeatY);
      t.anisotropy = 4;
    }
  );
  markSharedGpuAsset(tex);
  wallPatternCache.set(key, tex);
  return tex;
}

/**
 * Bright white, soft blush-pink, or warm ivory wall texture with delicate faded ornamental motifs
 * for all non-dark shops (Bakery, Pizza, Jewelry, UNIQLO, Canifa, Hair Salon, Vascara, WinMart).
 */
export function getLightSoftPatternWallTexture(
  variant: 'white' | 'blush' | 'cream',
  repeatX = 4,
  repeatY = 2
): THREE.Texture {
  const key = `light_${variant}_${repeatX}_${repeatY}`;
  const cached = wallPatternCache.get(key);
  if (cached) return cached;

  const tex = createLocalCachedProceduralTexture(
    `mall_wall_light_${variant}`,
    512,
    512,
    (ctx) => {

  const baseHex =
    variant === 'blush' ? '#fbf0f3' : variant === 'cream' ? '#faf6f0' : '#f8f9fb';
  const strokeRgba =
    variant === 'blush'
      ? 'rgba(219, 152, 174, 0.24)'
      : variant === 'cream'
        ? 'rgba(202, 176, 142, 0.22)'
        : 'rgba(176, 186, 200, 0.20)';
  const accentRgba =
    variant === 'blush'
      ? 'rgba(232, 175, 194, 0.16)'
      : variant === 'cream'
        ? 'rgba(216, 192, 160, 0.15)'
        : 'rgba(195, 204, 218, 0.14)';

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical silk sheen bands
  ctx.fillStyle = accentRgba;
  for (let x = 0; x < 512; x += 64) {
    ctx.fillRect(x, 0, 18, 512);
  }

  // Delicate faded floral-diamond filigree pattern
  ctx.strokeStyle = strokeRgba;
  ctx.lineWidth = 2;
  for (let y = 0; y <= 512; y += 128) {
    for (let x = 0; x <= 512; x += 128) {
      const cx = x + 64;
      const cy = y + 64;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 46);
      ctx.quadraticCurveTo(cx + 22, cy - 22, cx + 46, cy);
      ctx.quadraticCurveTo(cx + 22, cy + 22, cx, cy + 46);
      ctx.quadraticCurveTo(cx - 22, cy + 22, cx - 46, cy);
      ctx.quadraticCurveTo(cx - 22, cy - 22, cx, cy - 46);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

    },
    (t) => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeatX, repeatY);
      t.anisotropy = 4;
    }
  );
  markSharedGpuAsset(tex);
  wallPatternCache.set(key, tex);
  return tex;
}

/**
 * Ultra-luxury deep slate blue-grey ("thảm xám lam thẫm màu") woven wool-velvet carpet
 * with large, subtle, low-contrast dark-toned Baroque-Deco damask & ogee-trellis motifs ("hoa văn tối màu mờ nhạt, to")
 * for Clothing (UNIQLO, Canifa), Jewelry (Kim Dung), and Watch (Ô 7) flagship boutiques.
 */
export function getBlueGreyTealCarpetTexture(repeatX = 2.5, repeatY = 2.5): THREE.Texture {
  const key = `carpet_luxury_deep_slate_${repeatX}_${repeatY}`;
  const cached = wallPatternCache.get(key);
  if (cached) return cached;

  const size = 1024;
  const tex = createLocalCachedProceduralTexture(
    'mall_carpet_luxury_deep_slate',
    size,
    size,
    (ctx) => {

  // 1. Deep slate blue-grey plush wool-velvet foundation ("xám lam thẫm màu")
  const baseGrad = ctx.createLinearGradient(0, 0, size, size);
  baseGrad.addColorStop(0, '#2c3a46');
  baseGrad.addColorStop(0.5, '#334350');
  baseGrad.addColorStop(1, '#293642');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // 2. Soft plush tonal velvet sheen clouds (hand-tufted luxury wool depth)
  const clouds: Array<[number, number, number, string]> = [
    [220, 200, 320, 'rgba(66, 84, 99, 0.16)'],
    [780, 310, 340, 'rgba(20, 29, 37, 0.18)'],
    [512, 512, 420, 'rgba(72, 92, 108, 0.13)'],
    [280, 810, 310, 'rgba(18, 27, 35, 0.16)'],
    [820, 820, 300, 'rgba(64, 82, 97, 0.14)']
  ];
  for (const [cx, cy, r, col] of clouds) {
    const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(44, 58, 70, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // 3. Large, seamless sweeping dark ogee-trellis ribbons connecting the monumental medallions
  ctx.save();
  ctx.strokeStyle = 'rgba(16, 24, 31, 0.28)';
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  for (const offset of [-512, 0, 512]) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.bezierCurveTo(offset + 220, 180, offset + 292, 332, offset + 512, 512);
    ctx.bezierCurveTo(offset + 292, 692, offset + 220, 844, offset, 1024);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(offset + 512, 0);
    ctx.bezierCurveTo(offset + 292, 180, offset + 220, 332, offset, 512);
    ctx.bezierCurveTo(offset + 220, 692, offset + 292, 844, offset + 512, 1024);
    ctx.stroke();
  }
  // Whisper-thin muted pewter-slate silk edge along trellis ribbons
  ctx.strokeStyle = 'rgba(116, 138, 154, 0.09)';
  ctx.lineWidth = 3;
  for (const offset of [-512, 0, 512]) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.bezierCurveTo(offset + 220, 180, offset + 292, 332, offset + 512, 512);
    ctx.bezierCurveTo(offset + 292, 692, offset + 220, 844, offset, 1024);
    ctx.stroke();
  }
  ctx.restore();

  // 4. Monumental, low-contrast dark Baroque-Deco damask medallions ("hoa văn tối màu mờ nhạt, to")
  const drawLuxuryDamaskMedallion = (cx: number, cy: number) => {
    ctx.save();
    ctx.translate(cx, cy);

    // Subtle recessed velvet shadow aura
    const halo = ctx.createRadialGradient(0, 0, 40, 0, 0, 370);
    halo.addColorStop(0, 'rgba(14, 21, 28, 0.24)');
    halo.addColorStop(0.62, 'rgba(19, 28, 36, 0.14)');
    halo.addColorStop(1, 'rgba(19, 28, 36, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 370, 0, Math.PI * 2);
    ctx.fill();

    // Outer large subtle scalloped quatrefoil frame
    ctx.strokeStyle = 'rgba(17, 25, 33, 0.30)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(0, -340);
    ctx.quadraticCurveTo(180, -180, 340, 0);
    ctx.quadraticCurveTo(180, 180, 0, 340);
    ctx.quadraticCurveTo(-180, 180, -340, 0);
    ctx.quadraticCurveTo(-180, -180, 0, -340);
    ctx.closePath();
    ctx.stroke();

    // 8 monumental low-contrast dark sculpted damask acanthus petals
    for (let k = 0; k < 8; k++) {
      ctx.save();
      ctx.rotate((k / 8) * Math.PI * 2);

      // Broad outer dark-slate cut-pile petal
      ctx.fillStyle = k % 2 === 0 ? 'rgba(18, 27, 35, 0.31)' : 'rgba(23, 34, 43, 0.23)';
      ctx.beginPath();
      ctx.moveTo(0, -44);
      ctx.bezierCurveTo(72, -108, 86, -238, 0, -304);
      ctx.bezierCurveTo(-86, -238, -72, -108, 0, -44);
      ctx.closePath();
      ctx.fill();

      // Delicate dark contour outline
      ctx.strokeStyle = 'rgba(13, 20, 27, 0.26)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Inner curled Baroque scroll leaf (tonal dark velvet inlay)
      ctx.fillStyle = 'rgba(34, 47, 58, 0.34)';
      ctx.beginPath();
      ctx.moveTo(0, -76);
      ctx.bezierCurveTo(34, -124, 38, -198, 0, -242);
      ctx.bezierCurveTo(-38, -198, -34, -124, 0, -76);
      ctx.closePath();
      ctx.fill();

      // Faint muted silver-slate silk spine vein catching soft gallery reflection
      ctx.strokeStyle = 'rgba(112, 134, 150, 0.11)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -64);
      ctx.lineTo(0, -256);
      ctx.stroke();
      ctx.restore();
    }

    // Concentric delicate dark architectural rings
    ctx.strokeStyle = 'rgba(15, 23, 30, 0.30)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 276, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(110, 132, 148, 0.10)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([22, 16]);
    ctx.beginPath();
    ctx.arc(0, 0, 316, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Center quiet dark compass rosette
    ctx.fillStyle = 'rgba(16, 24, 32, 0.34)';
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(114, 136, 152, 0.13)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = 'rgba(48, 64, 76, 0.42)';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  // Seamless half-drop damask tiling: 1 center medallion + 4 corner quarter-medallions
  drawLuxuryDamaskMedallion(512, 512);
  drawLuxuryDamaskMedallion(0, 0);
  drawLuxuryDamaskMedallion(1024, 0);
  drawLuxuryDamaskMedallion(0, 1024);
  drawLuxuryDamaskMedallion(1024, 1024);

  // 5. Fine woven wool-velvet micro-grain fibers across full 1024x1024 surface
  for (let i = 0; i < 24000; i++) {
    const fx = (i * 2749) % size;
    const fy = (i * 5381) % size;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(138, 160, 178, 0.055)'
        : i % 3 === 1
          ? 'rgba(10, 16, 22, 0.075)'
          : 'rgba(66, 86, 102, 0.045)';
    ctx.fillRect(fx, fy, (i % 3) + 1, 1.5);
  }

    },
    (t) => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeatX, repeatY);
      t.anisotropy = 8;
    }
  );
  markSharedGpuAsset(tex);
  wallPatternCache.set(key, tex);
  return tex;
}

/**
 * Artistic Supergraphic Mural Texture for the 4 outer perimeter walls of AEON Mall:
 * bold colorful geometric vector shapes, stylized varied-size typography
 * (SHOPPING, FASHION, FOODING, SALE OFF, CINEMA, MARKET, LIFESTYLE) & iconic retail brand badges.
 */
export function createOuterMallWallArtTexture(
  variant: 'north' | 'south' | 'east' | 'west'
): THREE.Texture {
  const key = `outer_mall_supergraphic_${variant}`;
  const cached = wallPatternCache.get(key);
  if (cached) return cached;

  const W = 2048;
  const H = 512;
  const tex = createLocalCachedProceduralTexture(
    key,
    W,
    H,
    (ctx) => {

  // Crisp architectural pearl-ivory gallery wall base
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#f4f0f7');
  bgGrad.addColorStop(0.5, '#f8f5fa');
  bgGrad.addColorStop(1, '#eef3f8');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 1. Dynamic artistic geometric vector shapes & ribbons (color-blocked modern mall art)
  const palette =
    variant === 'north'
      ? ['#b81d6f', '#f59e0b', '#0ea5e9', '#14b8a6', '#f43f5e']
      : variant === 'south'
        ? ['#e11d48', '#8b5cf6', '#06b6d4', '#f97316', '#10b981']
        : variant === 'east'
          ? ['#2563eb', '#ec4899', '#eab308', '#14b8a6', '#6366f1']
          : ['#b81d6f', '#0284c7', '#f59e0b', '#10b981', '#ec4899'];

  // Sweeping diagonal architectural ribbon bands
  ctx.save();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = palette[i % palette.length];
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    const x0 = i * 360 - 120;
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 + 210, 0);
    ctx.lineTo(x0 + 90, H);
    ctx.lineTo(x0 - 120, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Overlapping bold circles, half-moons, triangles & chevrons
  const circles: Array<[number, number, number, string, number]> = [
    [160, 120, 115, palette[0], 0.22],
    [470, 390, 140, palette[1], 0.20],
    [880, 110, 125, palette[2], 0.22],
    [1290, 410, 150, palette[3], 0.18],
    [1680, 130, 130, palette[4], 0.22],
    [1940, 380, 115, palette[0], 0.20]
  ];
  circles.forEach(([cx, cy, r, col, alpha]) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = alpha + 0.18;
    ctx.strokeStyle = col;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx + 22, cy - 16, r * 0.72, 0, Math.PI * 1.45);
    ctx.stroke();
    ctx.restore();
  });

  // Crisp vector chevron & zigzag accents
  ctx.save();
  ctx.strokeStyle = palette[0];
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 6;
  for (let gx = 80; gx < W; gx += 480) {
    ctx.beginPath();
    for (let s = 0; s < 5; s++) {
      ctx.lineTo(gx + s * 28, s % 2 === 0 ? 44 : 74);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Pop-art halftone dot clusters
  ctx.save();
  for (let gx = 280; gx < W; gx += 520) {
    ctx.fillStyle = palette[(gx / 520) % palette.length | 0];
    ctx.globalAlpha = 0.22;
    for (let dx = 0; dx < 5; dx++) {
      for (let dy = 0; dy < 4; dy++) {
        ctx.beginPath();
        ctx.arc(gx + dx * 20, 380 + dy * 20, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();

  // 2. Stylized varied-size impressive typography (SHOPPING, FASHION, FOODING, SALE OFF, CINEMA, MARKET...)
  const words: Array<{
    text: string;
    x: number;
    y: number;
    size: number;
    rot: number;
    color: string;
    outline?: boolean;
  }> = [
    { text: 'SHOPPING', x: 220, y: 205, size: 78, rot: -0.08, color: '#b81d6f' },
    { text: 'FASHION', x: 580, y: 155, size: 68, rot: 0.05, color: '#1e293b', outline: true },
    { text: 'SALE OFF 50%', x: 600, y: 318, size: 54, rot: -0.06, color: '#e11d48' },
    { text: 'FOODING', x: 1020, y: 215, size: 76, rot: -0.05, color: '#ea580c' },
    { text: 'CINEMA', x: 1390, y: 155, size: 68, rot: 0.07, color: '#2563eb', outline: true },
    { text: 'MARKET', x: 1410, y: 315, size: 64, rot: -0.04, color: '#0f766e' },
    { text: 'LIFESTYLE', x: 1790, y: 210, size: 62, rot: 0.06, color: '#7c3aed' },
    { text: 'AEON STYLE', x: 235, y: 345, size: 42, rot: 0.03, color: '#0284c7' },
    { text: 'MEGA DEALS', x: 1030, y: 355, size: 44, rot: 0.04, color: '#b81d6f' }
  ];

  words.forEach((w) => {
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(w.rot);
    ctx.font = `900 ${w.size}px "Inter", "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Soft offset graphic drop shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
    ctx.fillText(w.text, 5, 6);
    if (w.outline) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = w.color;
      ctx.strokeText(w.text, 0, 0);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(w.text, 0, 0);
    } else {
      ctx.fillStyle = w.color;
      ctx.fillText(w.text, 0, 0);
    }
    ctx.restore();
  });

  // 3. Crisp Brand Logo Medallions & Pillows along the lower artistic gallery ribbon
  const brands: Array<{ name: string; bg: string; fg: string; x: number; y: number }> = [
    { name: 'AEON', bg: '#b81d6f', fg: '#ffffff', x: 155, y: 448 },
    { name: 'UNIQLO', bg: '#ed1d24', fg: '#ffffff', x: 370, y: 448 },
    { name: 'CANIFA', bg: '#d71920', fg: '#fef08a', x: 585, y: 448 },
    { name: 'HIGHLANDS', bg: '#8b1e24', fg: '#fef3c7', x: 815, y: 448 },
    { name: 'WINMART', bg: '#dc2626', fg: '#ffffff', x: 1050, y: 448 },
    { name: 'VASCARA', bg: '#1e293b', fg: '#f8fafc', x: 1275, y: 448 },
    { name: 'CGV CINEMA', bg: '#b91c1c', fg: '#fde047', x: 1510, y: 448 },
    { name: 'VINFAST', bg: '#1d4ed8', fg: '#ffffff', x: 1745, y: 448 },
    { name: 'ROLEX', bg: '#065f46', fg: '#fcd34d', x: 1945, y: 448 }
  ];

  brands.forEach((b) => {
    ctx.save();
    ctx.fillStyle = b.bg;
    const bw = 186;
    const bh = 54;
    ctx.beginPath();
    ctx.roundRect(b.x - bw * 0.5, b.y - bh * 0.5, bw, bh, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = b.fg;
    ctx.font = '800 22px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.name, b.x, b.y + 1);
    ctx.restore();
  });

    },
    (t) => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.repeat.set(3, 1);
      t.anisotropy = 4;
    }
  );
  markSharedGpuAsset(tex);
  wallPatternCache.set(key, tex);
  return tex;
}

export interface CanvasSignOptions {
  title: string;
  subtitle?: string;
  bg?: string;
  fg?: string;
  accent?: string;
  width?: number;
  height?: number;
}

/**
 * Generates a crisp, high-DPI procedural CanvasTexture for shop fascia signboards,
 * central atrium wayfinding headers, and architectural banners.
 */
export function createCanvasSignTexture({
  title,
  subtitle = '',
  bg = '#1e2430',
  fg = '#ffffff',
  accent = '#f59e0b',
  width = 1024,
  height = 256
}: CanvasSignOptions): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, bg);
    grad.addColorStop(1, bg);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const sheen = ctx.createLinearGradient(0, 0, 0, height * 0.55);
    sheen.addColorStop(0, 'rgba(255,255,255,0.12)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height * 0.55);

    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(4, Math.round(height * 0.032));
    ctx.strokeRect(12, 12, width - 24, height - 24);

    ctx.fillStyle = accent;
    ctx.fillRect(24, height * 0.24, 10, height * 0.52);
    ctx.fillRect(width - 34, height * 0.24, 10, height * 0.52);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const maxTitleW = width - 110;
    let titleSize = Math.round(height * (subtitle ? 0.34 : 0.42));
    ctx.font = `800 ${titleSize}px "Inter", "Segoe UI", Arial, sans-serif`;
    while (ctx.measureText(title).width > maxTitleW && titleSize > 24) {
      titleSize -= 4;
      ctx.font = `800 ${titleSize}px "Inter", "Segoe UI", Arial, sans-serif`;
    }

    ctx.fillStyle = fg;
    ctx.fillText(title, width * 0.5, subtitle ? height * 0.40 : height * 0.52);

    if (subtitle) {
      let subSize = Math.round(height * 0.16);
      ctx.font = `600 ${subSize}px "Inter", "Segoe UI", Arial, sans-serif`;
      while (ctx.measureText(subtitle).width > maxTitleW && subSize > 16) {
        subSize -= 2;
        ctx.font = `600 ${subSize}px "Inter", "Segoe UI", Arial, sans-serif`;
      }
      ctx.fillStyle = accent;
      ctx.fillText(subtitle, width * 0.5, height * 0.74);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

const subtleSurfacePatternCache = new Map<string, THREE.Texture>();

/**
 * Subtle, faint low-contrast architectural motif for planter boxes & ceramic pots
 * ("chậu trồng cây có họa tiết mờ nhạt"). Uses pure-white base so Three.js material
 * `color` tints it naturally while preserving every planter's exact color palette.
 */
export function getSubtlePlanterPatternTexture(repeatX = 2, repeatY = 1): THREE.Texture {
  const key = `planter_subtle_${repeatX}_${repeatY}`;
  const cached = subtleSurfacePatternCache.get(key);
  if (cached) return cached;

  const baseTex = createLocalCachedProceduralTexture(
    'mall_subtle_planter_motif_v1',
    256,
    256,
    (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 256, 256);

      // Faint vertical architectural fluting lines
      for (let x = 0; x < 256; x += 16) {
        ctx.fillStyle = 'rgba(72, 66, 58, 0.055)';
        ctx.fillRect(x, 0, 2, 256);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fillRect(x + 2, 0, 2, 256);
      }

      // Faint horizontal minimalist stoneware band near top & bottom
      ctx.strokeStyle = 'rgba(78, 70, 60, 0.11)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 34);
      ctx.lineTo(256, 34);
      ctx.moveTo(0, 222);
      ctx.lineTo(256, 222);
      ctx.stroke();

      // Delicate faint geometric diamond & botanical leaf watermark across the body
      ctx.strokeStyle = 'rgba(84, 76, 66, 0.095)';
      ctx.lineWidth = 1.5;
      for (let gx = 32; gx < 256; gx += 64) {
        for (let gy = 64; gy <= 192; gy += 64) {
          ctx.beginPath();
          ctx.moveTo(gx, gy - 20);
          ctx.lineTo(gx + 16, gy);
          ctx.lineTo(gx, gy + 20);
          ctx.lineTo(gx - 16, gy);
          ctx.closePath();
          ctx.stroke();

          // Tiny inner botanical vein curve
          ctx.beginPath();
          ctx.arc(gx, gy, 5, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Soft fine terrazzo mineral speckles
      let seed = 4129;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let i = 0; i < 240; i++) {
        const px = rand() * 256;
        const py = rand() * 256;
        const r = 0.7 + rand() * 1.4;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(88, 80, 70, 0.07)' : 'rgba(130, 122, 112, 0.05)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  );

  const tex = repeatX === 1 && repeatY === 1 ? baseTex : baseTex.clone();
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  markSharedGpuAsset(tex);
  subtleSurfacePatternCache.set(key, tex);
  return tex;
}

/**
 * Subtle, faint decorative architectural pattern for shop cabinets, lockers & counters
 * ("tủ đồ cần có họa tiết mờ nhạt"). Pure-white base preserves each cabinet's color while
 * showing faint geometric paneled weave & delicate micro-chevron texture.
 */
export function getSubtleCabinetPatternTexture(repeatX = 2, repeatY = 1): THREE.Texture {
  const key = `cabinet_subtle_${repeatX}_${repeatY}`;
  const cached = subtleSurfacePatternCache.get(key);
  if (cached) return cached;

  const baseTex = createLocalCachedProceduralTexture(
    'mall_subtle_cabinet_motif_v1',
    256,
    256,
    (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 256, 256);

      // Very faint horizontal fine-grain architectural linen/wood strokes
      for (let y = 0; y < 256; y += 6) {
        ctx.fillStyle = y % 12 === 0 ? 'rgba(75, 70, 65, 0.04)' : 'rgba(105, 98, 90, 0.025)';
        ctx.fillRect(0, y, 256, 1.5);
      }

      // Faint subtle quilted/geometric diamond lattice watermark
      ctx.strokeStyle = 'rgba(72, 68, 64, 0.085)';
      ctx.lineWidth = 1.25;
      const step = 64;
      for (let y = 0; y < 256; y += step) {
        for (let x = 0; x < 256; x += step) {
          const cx = x + step * 0.5;
          const cy = y + step * 0.5;
          ctx.beginPath();
          ctx.moveTo(cx, y + 6);
          ctx.lineTo(x + step - 6, cy);
          ctx.lineTo(cx, y + step - 6);
          ctx.lineTo(x + 6, cy);
          ctx.closePath();
          ctx.stroke();

          // Delicate inner corner accent dot
          ctx.fillStyle = 'rgba(85, 78, 70, 0.07)';
          ctx.beginPath();
          ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Faint paneled cabinet frame outline
      ctx.strokeStyle = 'rgba(65, 60, 56, 0.095)';
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 10, 236, 236);
      ctx.strokeStyle = 'rgba(65, 60, 56, 0.05)';
      ctx.lineWidth = 1;
      ctx.strokeRect(18, 18, 220, 220);
    }
  );

  const tex = repeatX === 1 && repeatY === 1 ? baseTex : baseTex.clone();
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  markSharedGpuAsset(tex);
  subtleSurfacePatternCache.set(key, tex);
  return tex;
}

