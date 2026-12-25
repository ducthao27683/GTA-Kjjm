import * as THREE from 'three';
import { HouseId } from './types';

/**
 * Blender-inspired procedural PBR material & texture library.
 * Generates high-resolution sRGB albedo + linear bump/roughness maps via 2D Canvas.
 * Zero external image URLs.
 */

export interface MaterialLibrary {
  // Architectural surfaces
  marbleFloor: THREE.MeshPhysicalMaterial;
  calacattaMarbleFloor: THREE.MeshPhysicalMaterial;
  oakParquet: THREE.MeshStandardMaterial;
  darkBedroomWood: THREE.MeshStandardMaterial;
  glossyBlackWood: THREE.MeshPhysicalMaterial;
  walnutWood: THREE.MeshStandardMaterial;
  walnutDark: THREE.MeshStandardMaterial;
  ebonyBlackWood: THREE.MeshStandardMaterial;
  diningSwirlWood: THREE.MeshStandardMaterial;
  teakDeck: THREE.MeshStandardMaterial;
  plasterWall: THREE.MeshStandardMaterial;
  champagnePlasterWall: THREE.MeshStandardMaterial;
  plasterAccent: THREE.MeshStandardMaterial;
  crimsonRoofTrim: THREE.MeshStandardMaterial;
  concreteExterior: THREE.MeshStandardMaterial;
  travertineTile: THREE.MeshStandardMaterial;
  terrazzoKitchen: THREE.MeshStandardMaterial;
  ceilingWhite: THREE.MeshStandardMaterial;
  grassGround: THREE.MeshStandardMaterial;
  stonePaver: THREE.MeshStandardMaterial;
  perimeterStone: THREE.MeshStandardMaterial;
  // cs_italy Mediterranean village & courtyard materials
  cobblestone: THREE.MeshStandardMaterial;
  italianTerracottaWall: THREE.MeshStandardMaterial;
  italianStoneWall: THREE.MeshStandardMaterial;
  terracottaRoof: THREE.MeshStandardMaterial;
  awningRed: THREE.MeshStandardMaterial;
  awningGreen: THREE.MeshStandardMaterial;

  // Luxury metals, glass & crystal
  brushedBrass: THREE.MeshPhysicalMaterial;
  polishedGold: THREE.MeshPhysicalMaterial;
  matteBlackMetal: THREE.MeshStandardMaterial;
  stainlessSteel: THREE.MeshPhysicalMaterial;
  chrome: THREE.MeshPhysicalMaterial;
  architecturalGlass: THREE.MeshPhysicalMaterial;
  frostedGlass: THREE.MeshPhysicalMaterial;
  mirrorSurface: THREE.MeshPhysicalMaterial;
  crystalPrism: THREE.MeshPhysicalMaterial;
  reddishWoodBaseboard: THREE.MeshStandardMaterial;

  // Textiles & upholstery (raised patterned weave)
  linenCream: THREE.MeshPhysicalMaterial;
  linenSand: THREE.MeshPhysicalMaterial;
  velvetEmerald: THREE.MeshPhysicalMaterial;
  velvetCrimson: THREE.MeshPhysicalMaterial;
  velvetCharcoal: THREE.MeshPhysicalMaterial;
  velvetGold: THREE.MeshPhysicalMaterial;
  velvetTerracotta: THREE.MeshPhysicalMaterial;
  leatherCognac: THREE.MeshPhysicalMaterial;
  rugWoven: THREE.MeshStandardMaterial;
  rugOrnateCrimson: THREE.MeshStandardMaterial;
  rugCharcoalStriped: THREE.MeshStandardMaterial;
  rugChampagneGold: THREE.MeshStandardMaterial;
  terracottaFloorTile: THREE.MeshPhysicalMaterial;
  patternedWoodFloor: THREE.MeshStandardMaterial;
  calacattaGoldMarble: THREE.MeshPhysicalMaterial;
  courtyardLawnGrass: THREE.MeshStandardMaterial;
  pergolaCedarWood: THREE.MeshStandardMaterial;
  gardenSteppingStone: THREE.MeshStandardMaterial;
  earthyBrownPlanter: THREE.MeshStandardMaterial;
  planterSoil: THREE.MeshStandardMaterial;
  carraraWhiteStone: THREE.MeshPhysicalMaterial;
  doveGreyCabinet: THREE.MeshStandardMaterial;
  champagneCabinet: THREE.MeshStandardMaterial;
  bedDuvet: THREE.MeshPhysicalMaterial;
  bedThrow: THREE.MeshPhysicalMaterial;
  curtainDrape: THREE.MeshPhysicalMaterial;
  curtainSheer: THREE.MeshPhysicalMaterial;
  garmentMaterials: THREE.MeshStandardMaterial[];

  // Porcelain, ceramics, planters, doors, foliage
  doorFauxWood: THREE.MeshStandardMaterial;
  mahoganyOrnateDoor: THREE.MeshPhysicalMaterial;
  potWood: THREE.MeshStandardMaterial;
  potTerracotta: THREE.MeshStandardMaterial;
  potCeramic: THREE.MeshPhysicalMaterial;
  ceramicWhite: THREE.MeshPhysicalMaterial;
  ceramicOrnamental: THREE.MeshPhysicalMaterial;
  ceramicMatteDark: THREE.MeshStandardMaterial;
  foliageDeep: THREE.MeshStandardMaterial;
  foliageBright: THREE.MeshStandardMaterial;
  leafBladeDark: THREE.MeshPhysicalMaterial;
  leafBladeBright: THREE.MeshPhysicalMaterial;
  barkWood: THREE.MeshStandardMaterial;
  waterPool: THREE.MeshPhysicalMaterial;

  // Dynamic screens
  tvCanvas: HTMLCanvasElement;
  tvTexture: THREE.CanvasTexture;
  pcCanvas: HTMLCanvasElement;
  pcTexture: THREE.CanvasTexture;

  // Gallery artwork textures
  artTextures: THREE.CanvasTexture[];
  artTexturesH2: THREE.CanvasTexture[];
  artTexturesH3: THREE.CanvasTexture[];
  artTexturesH4: THREE.CanvasTexture[];

  // Shared Blender-style soft contact shadow, lamp halo & volumetric beam helpers
  contactShadowTex: THREE.CanvasTexture;
  lightHaloTex: THREE.CanvasTexture;
  createVolumetricBeamMat: (colorHex: number, intensity: number) => THREE.ShaderMaterial;

  // Utility
  isSharedMaterial: (m: THREE.Material) => boolean;
  isSharedTexture: (t: THREE.Texture) => boolean;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTex(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale height/bump canvas into a true tangent-space RGB Normal Map
 * using a Sobel gradient filter so every texture exhibits rich 3D directional shading!
 */
function heightCanvasToNormalTex(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const [outC, outCtx] = makeCanvas(w, h);
  const out = outCtx.createImageData(w, h);

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1.0;
      const invLen = 1 / Math.hypot(dX, dY, dZ);

      const idx = (y * w + x) * 4;
      out.data[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      out.data[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      out.data[idx + 2] = Math.round((dZ * invLen * 0.5 + 0.5) * 255);
      out.data[idx + 3] = 255;
    }
  }
  outCtx.putImageData(out, 0, 0);
  return configureTex(outC, repeatX, repeatY, false, maxAniso);
}

/** Smooth multi-stop radial contact ambient-occlusion shadow disc for grounding furniture */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0.0, 'rgba(8, 6, 4, 0.96)');
  grad.addColorStop(0.34, 'rgba(12, 9, 6, 0.78)');
  grad.addColorStop(0.64, 'rgba(16, 12, 8, 0.42)');
  grad.addColorStop(0.85, 'rgba(20, 15, 10, 0.13)');
  grad.addColorStop(1.0, 'rgba(20, 15, 10, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Ethereal soft radial lamp glow halo for subtle atmospheric bloom around light sources */
function createLightHaloTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 248, 224, 0.92)');
  grad.addColorStop(0.22, 'rgba(255, 226, 168, 0.45)');
  grad.addColorStop(0.55, 'rgba(255, 202, 122, 0.14)');
  grad.addColorStop(0.82, 'rgba(255, 185, 96, 0.03)');
  grad.addColorStop(1.0, 'rgba(255, 180, 90, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Directional brushed metal normal + roughness maps for realistic anisotropic light streaks */
function createBrushedMetalMaps(maxAniso: number): { normal: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  const size = 256;
  const [cH, ctxH] = makeCanvas(size, size);
  const [cR, ctxR] = makeCanvas(size, size);
  const imgH = ctxH.createImageData(size, size);
  const imgR = ctxR.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const rowScratch = (hash2(y * 1.37, 4.1) - 0.5) * 44;
    for (let x = 0; x < size; x++) {
      const fine = Math.sin(y * 1.9 + hash2(x * 0.06, y * 0.7) * 3.0) * 14 + rowScratch;
      const micro = (hash2(x * 0.25, y * 1.4) - 0.5) * 18;
      const hVal = Math.max(0, Math.min(255, 128 + fine + micro));
      const rVal = Math.max(150, Math.min(255, 210 + fine * 0.65));
      const idx = (y * size + x) * 4;
      imgH.data[idx] = hVal;
      imgH.data[idx + 1] = hVal;
      imgH.data[idx + 2] = hVal;
      imgH.data[idx + 3] = 255;

      imgR.data[idx] = rVal;
      imgR.data[idx + 1] = rVal;
      imgR.data[idx + 2] = rVal;
      imgR.data[idx + 3] = 255;
    }
  }
  ctxH.putImageData(imgH, 0, 0);
  ctxR.putImageData(imgR, 0, 0);

  return {
    normal: heightCanvasToNormalTex(cH, 0.9, 2, 2, maxAniso),
    roughness: configureTex(cR, 2, 2, false, maxAniso),
  };
}

/** Botanical foliage leaf venation color + normal shading maps */
function createFoliageTextures(
  baseRgb: [number, number, number],
  maxAniso: number,
): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 256;
  const [cC, ctxC] = makeCanvas(size, size);
  const [cH, ctxH] = makeCanvas(size, size);
  const imgC = ctxC.createImageData(size, size);
  const imgH = ctxH.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size - 0.5;
      const v = y / size;
      // Central midrib + diagonal lateral leaf veins
      const midrib = Math.exp(-Math.abs(u) * 38);
      const latVein = Math.pow(Math.abs(Math.sin((v * 10 - Math.abs(u) * 7.5) * Math.PI)), 10);
      const cell = fbm(u * 12 + 3, v * 12 + 1, 3);
      const shade = (cell - 0.5) * 26 + midrib * 22 + latVein * 14;
      const idx = (y * size + x) * 4;
      imgC.data[idx] = Math.max(0, Math.min(255, baseRgb[0] + shade * 0.85));
      imgC.data[idx + 1] = Math.max(0, Math.min(255, baseRgb[1] + shade * 1.1));
      imgC.data[idx + 2] = Math.max(0, Math.min(255, baseRgb[2] + shade * 0.7));
      imgC.data[idx + 3] = 255;

      const hv = Math.max(0, Math.min(255, 118 + midrib * 72 + latVein * 46 + (cell - 0.5) * 24));
      imgH.data[idx] = hv;
      imgH.data[idx + 1] = hv;
      imgH.data[idx + 2] = hv;
      imgH.data[idx + 3] = 255;
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxH.putImageData(imgH, 0, 0);
  return {
    map: configureTex(cC, 1, 1, true, maxAniso),
    normal: heightCanvasToNormalTex(cH, 1.8, 1, 1, maxAniso),
  };
}

/** High-detail alpha-cutout tropical botanical leaf texture with pointed tip, luminous midrib & arching lateral veins */
function createBotanicalLeafTextures(
  baseRgb: [number, number, number],
  veinRgb: [number, number, number],
  maxAniso: number,
): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 256;
  const [cC, ctxC] = makeCanvas(size, size);
  const [cH, ctxH] = makeCanvas(size, size);
  const imgC = ctxC.createImageData(size, size);
  const imgH = ctxH.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    // v = 0 at petiole base (bottom), v = 1 at pointed leaf apex (top)
    const v = 1 - y / (size - 1);
    // Natural lanceolate-elliptic tropical leaf width profile with subtle wavy margin
    const baseCurve = Math.sin(Math.pow(Math.max(0.001, v), 0.72) * Math.PI);
    const marginWave = 1 + Math.sin(v * Math.PI * 11) * 0.032;
    const halfWidth = 0.43 * baseCurve * marginWave;
    const isStem = v < 0.095;

    for (let x = 0; x < size; x++) {
      const u = x / (size - 1) - 0.5;
      const absU = Math.abs(u);
      const idx = (y * size + x) * 4;

      // Crisp silhouette alpha: either petiole stem at bottom or leaf blade
      const inBlade = !isStem && v <= 0.98 && absU <= halfWidth;
      const inPetiole = isStem && absU <= 0.028 * (1.2 - v * 2.0);
      if (!inBlade && !inPetiole) {
        imgC.data[idx] = baseRgb[0];
        imgC.data[idx + 1] = baseRgb[1];
        imgC.data[idx + 2] = baseRgb[2];
        imgC.data[idx + 3] = 0;
        imgH.data[idx] = 128;
        imgH.data[idx + 1] = 128;
        imgH.data[idx + 2] = 128;
        imgH.data[idx + 3] = 255;
        continue;
      }

      // Central midrib ridge (strongest near base, tapers toward apex)
      const midribThickness = 0.022 * (1 - v * 0.65) + 0.005;
      const midrib = Math.exp(-Math.pow(absU / midribThickness, 2));

      // 9 pairs of arching lateral veins sweeping outward & upward from midrib
      const veinPhase = (v * 9.5 - Math.pow(absU * 1.9, 0.85) * 2.2) * Math.PI;
      const latRaw = Math.pow(Math.abs(Math.cos(veinPhase)), 14);
      const edgeFade = Math.max(0, 1 - absU / Math.max(0.04, halfWidth));
      const latVein = inBlade ? latRaw * (0.35 + 0.65 * edgeFade) * (1 - midrib * 0.6) : 0;

      // Organic micro-cellular variation & sunlit tip brightening
      const cell = (fbm(u * 16 + 2.1, v * 16 + 4.3, 3) - 0.5) * 18;
      const tipBright = v * 20;
      const edgeShade = inBlade ? (1 - edgeFade) * -14 : -10;
      const veinMix = Math.min(1, midrib * 0.85 + latVein * 0.52);

      const r = baseRgb[0] * (1 - veinMix) + veinRgb[0] * veinMix + cell * 0.7 + tipBright * 0.55 + edgeShade;
      const g = baseRgb[1] * (1 - veinMix) + veinRgb[1] * veinMix + cell * 1.05 + tipBright * 0.9 + edgeShade;
      const b = baseRgb[2] * (1 - veinMix) + veinRgb[2] * veinMix + cell * 0.55 + tipBright * 0.35 + edgeShade;

      imgC.data[idx] = Math.max(0, Math.min(255, r));
      imgC.data[idx + 1] = Math.max(0, Math.min(255, g));
      imgC.data[idx + 2] = Math.max(0, Math.min(255, b));
      imgC.data[idx + 3] = 255;

      // Vein relief height for specular leaf highlights & directional shading
      const hv = Math.max(0, Math.min(255, 114 + midrib * 92 + latVein * 54 + cell * 1.1));
      imgH.data[idx] = hv;
      imgH.data[idx + 1] = hv;
      imgH.data[idx + 2] = hv;
      imgH.data[idx + 3] = 255;
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxH.putImageData(imgH, 0, 0);

  const map = new THREE.CanvasTexture(cC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(maxAniso, 8);
  map.needsUpdate = true;
  const normal = heightCanvasToNormalTex(cH, 2.2, 1, 1, maxAniso);
  normal.wrapS = THREE.ClampToEdgeWrapping;
  normal.wrapT = THREE.ClampToEdgeWrapping;
  return { map, normal };
}

/** Fine artisanal ceramic / leather micro-grain shading normal & roughness map */
function createMicroGrainNormal(
  scale: number,
  strength: number,
  repeat: number,
  maxAniso: number,
): THREE.CanvasTexture {
  const size = 256;
  const [cH, ctxH] = makeCanvas(size, size);
  const imgH = ctxH.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm((x / size) * scale, (y / size) * scale, 4);
      const m = (hash2(x * 0.9, y * 0.9) - 0.5) * 0.14;
      const hv = Math.max(0, Math.min(255, Math.round((n + m) * 255)));
      const idx = (y * size + x) * 4;
      imgH.data[idx] = hv;
      imgH.data[idx + 1] = hv;
      imgH.data[idx + 2] = hv;
      imgH.data[idx + 3] = 255;
    }
  }
  ctxH.putImageData(imgH, 0, 0);
  return heightCanvasToNormalTex(cH, strength, repeat, repeat, maxAniso);
}

/** Realistic Faux-Wood Door Grain Texture (họa tiết vân gỗ giả tự nhiên với vân sóng & rãnh pano cửa!) */
function createFauxWoodDoorTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const [cC, ctxC] = makeCanvas(w, h);
  const [cH, ctxH] = makeCanvas(w, h);
  const imgC = ctxC.createImageData(w, h);
  const imgH = ctxH.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const v = y / h;
      // Arched cathedral wood rings + vertical elongated wood pores
      const dx = (u - 0.5) * 2.2;
      const dy = (v - 0.38) * 0.62;
      const warp = fbm(u * 3.8 + 1.1, v * 1.9 + 0.4, 4) * 0.55;
      const dist = Math.sqrt(dx * dx + dy * dy) * 7.5 + warp * 5.2;
      const ring = Math.sin(dist * Math.PI * 2) * 0.5 + 0.5;
      const finePore = Math.sin(u * 190 + warp * 18) * 0.5 + 0.5;
      const grain = Math.pow(ring, 1.35) * 0.72 + finePore * 0.28;

      // Subtle faux-wood satin plank shading & warm chestnut-teak colorway
      const plankTone = Math.sin(u * Math.PI * 3) * 7;
      const r = 112 + grain * 44 + plankTone;
      const g = 69 + grain * 29 + plankTone * 0.65;
      const b = 41 + grain * 18 + plankTone * 0.4;

      const idx = (y * w + x) * 4;
      imgC.data[idx] = Math.max(0, Math.min(255, r));
      imgC.data[idx + 1] = Math.max(0, Math.min(255, g));
      imgC.data[idx + 2] = Math.max(0, Math.min(255, b));
      imgC.data[idx + 3] = 255;

      const hv = Math.max(0, Math.min(255, 110 + grain * 95));
      imgH.data[idx] = hv;
      imgH.data[idx + 1] = hv;
      imgH.data[idx + 2] = hv;
      imgH.data[idx + 3] = 255;
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxH.putImageData(imgH, 0, 0);

  // Subtle decorative vertical wood-grain sheen & chamfer groove lines
  ctxC.strokeStyle = 'rgba(42, 22, 10, 0.34)';
  ctxC.lineWidth = 4;
  ctxC.strokeRect(24, 24, w - 48, h - 48);
  ctxH.strokeStyle = '#383838';
  ctxH.lineWidth = 5;
  ctxH.strokeRect(24, 24, w - 48, h - 48);

  return {
    map: configureTex(cC, 1, 1, true, maxAniso),
    normal: heightCanvasToNormalTex(cH, 2.2, 1, 1, maxAniso),
  };
}

/** Richly Blended Artisanal Planter Pot PBR Textures (slatted wood/rattan, carved terracotta, fluted ceramic) */
function createPlanterPotTextures(
  style: 'wood' | 'terracotta' | 'ceramic',
  maxAniso: number,
): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 512;
  const [cC, ctxC] = makeCanvas(size, size);
  const [cH, ctxH] = makeCanvas(size, size);
  const imgC = ctxC.createImageData(size, size);
  const imgH = ctxH.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const idx = (y * size + x) * 4;
      const n = fbm(u * 10, v * 10, 3);
      const vAO = 0.82 + 0.24 * Math.sin(v * Math.PI); // darker grounding near bottom & lip

      let r = 160;
      let g = 140;
      let b = 120;
      let hv = 128;

      if (style === 'wood') {
        // Woven slatted rattan & walnut stave barrel planter with dark vertical grooves & horizontal decorative hoops
        const slat = Math.sin(u * Math.PI * 36) * 0.5 + 0.5;
        const slatSeam = slat < 0.14 ? 0.58 : 1.0;
        const grain = Math.sin(v * 58 + n * 10) * 0.5 + 0.5;
        const hoop = Math.abs(v - 0.22) < 0.032 || Math.abs(v - 0.78) < 0.032;
        if (hoop) {
          r = 74 + grain * 18;
          g = 52 + grain * 12;
          b = 34 + grain * 8;
          hv = 215;
        } else {
          r = (116 + slat * 34 + grain * 18) * slatSeam * vAO;
          g = (80 + slat * 24 + grain * 12) * slatSeam * vAO;
          b = (50 + slat * 15 + grain * 8) * slatSeam * vAO;
          hv = 60 + slat * 145 + grain * 18;
        }
      } else if (style === 'terracotta') {
        // Hand-thrown Mediterranean clay with potter's wheel lathe rings, carved chevron ornament & chalky mineral patina
        const wheelRib = Math.sin(v * Math.PI * 44) * 0.5 + 0.5;
        const mineral = fbm(u * 8 + 2.1, v * 6 + 3.4, 4);
        const patina = mineral > 0.62 ? (mineral - 0.62) * 85 : 0;
        const inBand = v > 0.24 && v < 0.42;
        const chevron = inBand
          ? Math.abs(((u * 14) % 1) - 0.5) * 2 - Math.abs(((v - 0.33) * 11))
          : -1;
        const carved = inBand && Math.abs(chevron) < 0.14 ? 1 : 0;
        const borderLine = Math.abs(v - 0.235) < 0.009 || Math.abs(v - 0.425) < 0.009;
        const groove = carved || borderLine ? 0.72 : 1.0;
        r = (176 + wheelRib * 14 + patina) * groove * vAO;
        g = (98 + wheelRib * 10 + patina * 0.85) * groove * vAO;
        b = (64 + wheelRib * 7 + patina * 0.75) * groove * vAO;
        hv = (128 + wheelRib * 38 + (n - 0.5) * 28) * (carved || borderLine ? 0.48 : 1.0);
      } else {
        // Fluted artisanal glazed stoneware with vertical ribs, speckled mineral flecks & warm sand-to-ivory ombre
        const flute = Math.sin(u * Math.PI * 48) * 0.5 + 0.5;
        const ombre = 0.88 + (1 - v) * 0.14;
        const speck = hash2(x * 0.9, y * 0.9) > 0.972 ? -34 : 0;
        const goldBand = Math.abs(v - 0.18) < 0.012 || Math.abs(v - 0.84) < 0.01;
        if (goldBand) {
          r = 198;
          g = 162;
          b = 96;
          hv = 190;
        } else {
          r = (224 + flute * 18 + speck) * ombre * vAO;
          g = (216 + flute * 17 + speck) * ombre * vAO;
          b = (202 + flute * 15 + speck) * ombre * vAO;
          hv = 82 + flute * 126 + (n - 0.5) * 18;
        }
      }

      imgC.data[idx] = Math.max(0, Math.min(255, r));
      imgC.data[idx + 1] = Math.max(0, Math.min(255, g));
      imgC.data[idx + 2] = Math.max(0, Math.min(255, b));
      imgC.data[idx + 3] = 255;

      const ch = Math.max(0, Math.min(255, hv));
      imgH.data[idx] = ch;
      imgH.data[idx + 1] = ch;
      imgH.data[idx + 2] = ch;
      imgH.data[idx + 3] = 255;
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxH.putImageData(imgH, 0, 0);

  return {
    map: configureTex(cC, 1, 1, true, maxAniso),
    normal: heightCanvasToNormalTex(cH, style === 'ceramic' ? 2.0 : 2.6, 1, 1, maxAniso),
  };
}

/** Deterministic pseudo-noise helper for natural veining and wood grain */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

function createMarbleTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const size = 512;
  const [cColor, ctxC] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);

  const imgC = ctxC.createImageData(size, size);
  const imgB = ctxB.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const nx = u * 3.2;
      const ny = v * 3.2;

      // Multi-layered soft flowing smoky veins on deep obsidian-black granite (đá hoa cương đen vân khói mềm mại!)
      const warp1 = fbm(nx + 1.4, ny + 2.3, 4);
      const warp2 = fbm(nx * 2.1 + warp1 * 1.9, ny * 2.1 - warp1 * 1.5, 4);
      const smokeWave = Math.sin((nx * 1.15 + ny * 0.72 + warp1 * 2.8 + warp2 * 0.9) * Math.PI);
      const softSmoke = Math.pow(Math.max(0, 1 - Math.abs(smokeWave)), 2.8);
      const wispWave = Math.sin((nx * 2.3 - ny * 1.4 + warp2 * 3.4) * Math.PI);
      const fineWisp = Math.pow(Math.max(0, 1 - Math.abs(wispWave)), 5.2);
      const cloudMist = Math.max(0, fbm(nx * 1.6 + 5.2, ny * 1.6 + 1.8, 4) - 0.44) * 1.45;

      // Subtle mineral depth in black granite
      const mineral = (fbm(u * 26, v * 26, 2) - 0.5) * 9;

      // Crisp dark rectified tile grout seam (2x2 large black granite slabs)
      const isSeam = x % 256 < 2 || y % 256 < 2;

      // Deep charcoal-black granite base with misty silver-warm smoky swirls
      const smokeLift = cloudMist * 24 + softSmoke * 42 + fineWisp * 58;
      let r = 24 + smokeLift * 0.96 + mineral;
      let g = 26 + smokeLift * 0.98 + mineral;
      let b = 30 + smokeLift * 1.04 + mineral;

      let bumpVal = 236 - fineWisp * 10;
      if (isSeam) {
        r *= 0.55;
        g *= 0.55;
        b *= 0.55;
        bumpVal = 115;
      }

      const idx = (y * size + x) * 4;
      imgC.data[idx] = Math.max(0, Math.min(255, r));
      imgC.data[idx + 1] = Math.max(0, Math.min(255, g));
      imgC.data[idx + 2] = Math.max(0, Math.min(255, b));
      imgC.data[idx + 3] = 255;

      imgB.data[idx] = bumpVal;
      imgB.data[idx + 1] = bumpVal;
      imgB.data[idx + 2] = bumpVal;
      imgB.data[idx + 3] = 255;
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxB.putImageData(imgB, 0, 0);

  return {
    map: configureTex(cColor, 4, 4, true, maxAniso),
    bump: configureTex(cBump, 4, 4, false, maxAniso),
    normal: heightCanvasToNormalTex(cBump, 0.85, 4, 4, maxAniso),
  };
}

/** Ornate Swirling Filigree / Marquetry Walnut Wood Texture for Dining Tabletop (bàn ăn hoa văn uốn lượn!) */
function createSwirlWoodTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const size = 512;
  const [cC, ctxC] = makeCanvas(size, size);
  const [cH, ctxH] = makeCanvas(size, size);
  const imgC = ctxC.createImageData(size, size);
  const imgH = ctxH.createImageData(size, size);

  // 1. Rich dark walnut burl wood grain base
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const warp = fbm(u * 4.5, v * 4.5, 4);
      const burl = Math.sin((u * 3.5 + warp * 4.2) * Math.PI * 2) * 0.5 + 0.5;
      const fine = Math.sin(u * 130 + warp * 12) * 0.5 + 0.5;
      const gVal = burl * 0.65 + fine * 0.35;
      const idx = (y * size + x) * 4;
      imgC.data[idx] = Math.max(0, Math.min(255, 74 + gVal * 38));
      imgC.data[idx + 1] = Math.max(0, Math.min(255, 46 + gVal * 26));
      imgC.data[idx + 2] = Math.max(0, Math.min(255, 29 + gVal * 16));
      imgC.data[idx + 3] = 255;

      const hv = Math.max(0, Math.min(255, 118 + gVal * 55));
      imgH.data[idx] = hv;
      imgH.data[idx + 1] = hv;
      imgH.data[idx + 2] = hv;
      imgH.data[idx + 3] = 255;
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxH.putImageData(imgH, 0, 0);

  // 2. Graceful flowing golden-oak & ebony inlaid swirling arabesque filigree across the tabletop
  const drawSwirlLayer = (ctx: CanvasRenderingContext2D, stroke: string, lineW: number) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineW;
    ctx.lineCap = 'round';

    // Double inlaid perimeter border frame with curved corner flourishes
    ctx.strokeRect(22, 22, size - 44, size - 44);
    ctx.lineWidth = lineW * 0.65;
    ctx.strokeRect(34, 34, size - 68, size - 68);

    // Symmetrical flowing S-scroll ribbon waves running lengthwise down the dining table
    ctx.lineWidth = lineW;
    for (let strand = -1; strand <= 1; strand += 2) {
      ctx.beginPath();
      for (let t = 0; t <= 160; t++) {
        const py = 54 + (t / 160) * (size - 108);
        const wave = Math.sin((t / 160) * Math.PI * 4) * 58 * strand;
        const px = size / 2 + wave + strand * 44;
        if (t === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Delicate curling spiral tendrils branching off each wave crest
      for (let k = 0; k < 5; k++) {
        const cy = 96 + k * 80;
        const cx = size / 2 + strand * (k % 2 === 0 ? 112 : 66);
        ctx.beginPath();
        for (let a = 0; a < Math.PI * 2.4; a += 0.14) {
          const rad = 5 + a * 4.4;
          const sx = cx + Math.cos(a * strand) * rad;
          const sy = cy + Math.sin(a * strand) * rad;
          if (a === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
    }

    // Center ornamental curved medallion rosette
    for (let p = 0; p < 8; p++) {
      const ang = (p / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(
        size / 2 + Math.cos(ang) * 34,
        size / 2 + Math.sin(ang) * 34,
        24,
        10,
        ang,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }
  };

  drawSwirlLayer(ctxC, 'rgba(32, 18, 10, 0.55)', 6.5);
  drawSwirlLayer(ctxC, 'rgba(208, 168, 104, 0.72)', 3.2);
  drawSwirlLayer(ctxH, '#e8e8e8', 4.0);

  return {
    map: configureTex(cC, 1, 1, true, maxAniso),
    normal: heightCanvasToNormalTex(cH, 2.0, 1, 1, maxAniso),
  };
}

function createWoodTextures(
  baseHex: [number, number, number],
  grainDelta: number,
  planks: number,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 512;
  const [cColor, ctxC] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);

  const imgC = ctxC.createImageData(size, size);
  const imgB = ctxB.createImageData(size, size);
  const plankH = size / planks;

  for (let y = 0; y < size; y++) {
    const plankIdx = Math.floor(y / plankH);
    const localY = y % plankH;
    const plankOffset = hash2(plankIdx, 7.3) * 18;
    const plankTint = (hash2(plankIdx, 19.1) - 0.5) * 18;

    for (let x = 0; x < size; x++) {
      const gx = (x / size) * 2.2 + plankOffset;
      const gy = (y / size) * 26;
      const n = fbm(gx, gy * 0.25, 3);
      const ring = Math.sin((gy + n * 7.5) * 0.9) * 0.5 + 0.5;
      const fine = (hash2(x * 0.5, y * 0.15) - 0.5) * 8;

      const isHSeam = localY < 2;
      const staggerX = (x + Math.floor(plankOffset * 40)) % 256;
      const isVSeam = planks > 1 && staggerX < 2;

      let r = baseHex[0] + plankTint + (ring - 0.5) * grainDelta + fine;
      let g = baseHex[1] + plankTint * 0.8 + (ring - 0.5) * grainDelta * 0.85 + fine * 0.8;
      let b = baseHex[2] + plankTint * 0.6 + (ring - 0.5) * grainDelta * 0.7 + fine * 0.6;
      let bumpV = 140 + ring * 55;

      if (isHSeam || isVSeam) {
        r *= 0.62;
        g *= 0.62;
        b *= 0.62;
        bumpV = 50;
      }

      const idx = (y * size + x) * 4;
      imgC.data[idx] = Math.max(0, Math.min(255, r));
      imgC.data[idx + 1] = Math.max(0, Math.min(255, g));
      imgC.data[idx + 2] = Math.max(0, Math.min(255, b));
      imgC.data[idx + 3] = 255;

      imgB.data[idx] = bumpV;
      imgB.data[idx + 1] = bumpV;
      imgB.data[idx + 2] = bumpV;
      imgB.data[idx + 3] = 255;
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxB.putImageData(imgB, 0, 0);

  return {
    map: configureTex(cColor, repeatX, repeatY, true, maxAniso),
    bump: configureTex(cBump, repeatX, repeatY, false, maxAniso),
    normal: heightCanvasToNormalTex(cBump, 2.2, repeatX, repeatY, maxAniso),
  };
}

function createPlasterTextures(
  baseRgb: [number, number, number],
  maxAniso: number,
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 256;
  const [cColor, ctxC] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);
  const imgC = ctxC.createImageData(size, size);
  const imgB = ctxB.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm((x / size) * 8, (y / size) * 8, 3);
      const trowel = fbm((x / size) * 3.5 + 2.1, (y / size) * 3.5 + 0.4, 3);
      const micro = (hash2(x, y) - 0.5) * 7;
      const delta = (n - 0.5) * 14 + (trowel - 0.5) * 9 + micro;
      const idx = (y * size + x) * 4;
      imgC.data[idx] = Math.max(0, Math.min(255, baseRgb[0] + delta));
      imgC.data[idx + 1] = Math.max(0, Math.min(255, baseRgb[1] + delta));
      imgC.data[idx + 2] = Math.max(0, Math.min(255, baseRgb[2] + delta * 0.9));
      imgC.data[idx + 3] = 255;

      const bVal = Math.max(0, Math.min(255, 128 + delta * 2.8));
      imgB.data[idx] = bVal;
      imgB.data[idx + 1] = bVal;
      imgB.data[idx + 2] = bVal;
      imgB.data[idx + 3] = 255;
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxB.putImageData(imgB, 0, 0);
  return {
    map: configureTex(cColor, 3, 2, true, maxAniso),
    bump: configureTex(cBump, 3, 2, false, maxAniso),
    normal: heightCanvasToNormalTex(cBump, 1.45, 3, 2, maxAniso),
  };
}

function createTravertineTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const size = 512;
  const [cColor, ctxC] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);
  const imgC = ctxC.createImageData(size, size);
  const imgB = ctxB.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const strata = fbm((x / size) * 2.5, (y / size) * 14, 4);
      const pore = fbm((x / size) * 28, (y / size) * 28, 2);
      const isGrout = x % 256 < 3 || y % 128 < 3;
      let r = 216 + (strata - 0.5) * 26 - (pore < 0.25 ? 24 : 0);
      let g = 204 + (strata - 0.5) * 24 - (pore < 0.25 ? 24 : 0);
      let b = 186 + (strata - 0.5) * 22 - (pore < 0.25 ? 22 : 0);
      let bump = 165 + (strata - 0.5) * 40 - (pore < 0.25 ? 70 : 0);
      if (isGrout) {
        r = 162;
        g = 154;
        b = 142;
        bump = 70;
      }
      const idx = (y * size + x) * 4;
      imgC.data[idx] = Math.max(0, Math.min(255, r));
      imgC.data[idx + 1] = Math.max(0, Math.min(255, g));
      imgC.data[idx + 2] = Math.max(0, Math.min(255, b));
      imgC.data[idx + 3] = 255;

      imgB.data[idx] = bump;
      imgB.data[idx + 1] = bump;
      imgB.data[idx + 2] = bump;
      imgB.data[idx + 3] = 255;
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxB.putImageData(imgB, 0, 0);
  return {
    map: configureTex(cColor, 3, 3, true, maxAniso),
    bump: configureTex(cBump, 3, 3, false, maxAniso),
    normal: heightCanvasToNormalTex(cBump, 2.0, 3, 3, maxAniso),
  };
}

function createTerrazzoTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#e7e1d7';
  ctx.fillRect(0, 0, size, size);

  const chipColors = ['#c9beae', '#8d8376', '#d8cab7', '#5d5852', '#b8966e', '#f5f2eb'];
  for (let i = 0; i < 650; i++) {
    const cx = hash2(i, 1.1) * size;
    const cy = hash2(i, 2.3) * size;
    const rad = 2 + hash2(i, 3.7) * 9;
    ctx.fillStyle = chipColors[i % chipColors.length];
    ctx.beginPath();
    const sides = 4 + (i % 3);
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + hash2(i, s + 5);
      const r = rad * (0.65 + hash2(i + s, 9.2) * 0.55);
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Subtle tile grout lines
  ctx.strokeStyle = 'rgba(130, 120, 108, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  return configureTex(c, 4, 4, true, maxAniso);
}

function createFabricBump(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = Math.sin(x * 1.45) * 0.5 + 0.5;
      const weft = Math.sin(y * 1.45) * 0.5 + 0.5;
      const weave = ((x + y) % 4 < 2 ? warp : weft) * 90 + 110;
      const idx = (y * size + x) * 4;
      img.data[idx] = weave;
      img.data[idx + 1] = weave;
      img.data[idx + 2] = weave;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTex(c, 8, 8, false, maxAniso);
}

/**
 * Blended Blender-style Cushion & Bedding Texture:
 * Combines fine woven yarn, organic draped fabric wrinkles/creases, and subtle damask/herringbone weave motifs.
 */
function createWrinkledFabricTextures(
  baseRgb: [number, number, number],
  motifTint: number,
  wrinkleStrength: number,
  repeat: number,
  maxAniso: number,
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 512;
  const [cC, ctxC] = makeCanvas(size, size);
  const [cB, ctxB] = makeCanvas(size, size);
  const imgC = ctxC.createImageData(size, size);
  const imgB = ctxB.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;

      // 1. Soft organic cushion folds & fabric creases (domain-warped sine ridges)
      const warp = fbm(u * 4.5 + 1.2, v * 4.5 + 0.7, 3);
      const fold1 = Math.sin((u * 3.0 + v * 2.0 + warp * 1.8) * Math.PI * 2);
      const fold2 = Math.cos((u * 5.0 - v * 4.0 + warp * 2.2) * Math.PI * 2) * 0.55;
      const wrinkle = (fold1 * 0.65 + fold2 * 0.35) * wrinkleStrength;

      // 2. Fine woven textile herringbone / twill motif
      const zig = ((x + ((y >> 2) % 2 === 0 ? y : -y)) & 7) < 4 ? 1 : -1;
      const yarn = (Math.sin(x * 1.15) * Math.cos(y * 1.15)) * 0.5 + zig * 0.35;

      // 3. Subtle tonal diamond embroidery motif
      const du = Math.abs(((u * 6) % 1) - 0.5);
      const dv = Math.abs(((v * 6) % 1) - 0.5);
      const diamond = Math.abs(du + dv - 0.34) < 0.028 ? motifTint : 0;

      // Albedo blend (subtle crease ambient occlusion + highlight along fold crests)
      const shade = wrinkle * 18 + yarn * 5 + diamond;
      const idx = (y * size + x) * 4;
      imgC.data[idx] = Math.max(0, Math.min(255, baseRgb[0] + shade));
      imgC.data[idx + 1] = Math.max(0, Math.min(255, baseRgb[1] + shade * 0.96));
      imgC.data[idx + 2] = Math.max(0, Math.min(255, baseRgb[2] + shade * 0.92));
      imgC.data[idx + 3] = 255;

      // Bump height blend (folds + micro-weave + raised embroidery stitch)
      const bVal = Math.max(0, Math.min(255, 128 + wrinkle * 68 + yarn * 22 + diamond * 2.2));
      imgB.data[idx] = bVal;
      imgB.data[idx + 1] = bVal;
      imgB.data[idx + 2] = bVal;
      imgB.data[idx + 3] = 255;
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxB.putImageData(imgB, 0, 0);

  return {
    map: configureTex(cC, repeat, repeat, true, maxAniso),
    bump: configureTex(cB, repeat, repeat, false, maxAniso),
    normal: heightCanvasToNormalTex(cB, 2.4, repeat, repeat, maxAniso),
  };
}

/** Luxury Ornamental Woven Area Rug with Border Frame, Geometric Medallion Lattice & Fiber Bump */
function createPatternedRugTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const size = 512;
  const [cC, ctxC] = makeCanvas(size, size);
  const [cB, ctxB] = makeCanvas(size, size);

  // Base warm cream woven wool field
  ctxC.fillStyle = '#e5dac7';
  ctxC.fillRect(0, 0, size, size);

  ctxB.fillStyle = '#808080';
  ctxB.fillRect(0, 0, size, size);

  // Subtle woven fiber streaks across rug
  for (let y = 0; y < size; y += 2) {
    const tone = 222 + Math.floor(Math.sin(y * 0.6) * 8 + (hash2(y, 3.1) - 0.5) * 10);
    ctxC.fillStyle = `rgb(${tone}, ${tone - 11}, ${tone - 26})`;
    ctxC.fillRect(0, y, size, 1);

    const b = 115 + Math.floor(hash2(y, 7.7) * 45);
    ctxB.fillStyle = `rgb(${b},${b},${b})`;
    ctxB.fillRect(0, y, size, 1);
  }

  // Outer double geometric border in muted gold-ochre & deep sage
  ctxC.strokeStyle = '#9f8760';
  ctxC.lineWidth = 10;
  ctxC.strokeRect(24, 24, size - 48, size - 48);

  ctxC.strokeStyle = '#3c5e44';
  ctxC.lineWidth = 3;
  ctxC.strokeRect(42, 42, size - 84, size - 84);

  // Subtle geometric diamond trellis & floral corner ornaments in center field
  ctxC.strokeStyle = 'rgba(145, 124, 92, 0.42)';
  ctxC.lineWidth = 2;
  const step = 48;
  for (let y = 64; y <= size - 64; y += step) {
    for (let x = 64; x <= size - 64; x += step) {
      ctxC.beginPath();
      ctxC.moveTo(x, y - 16);
      ctxC.lineTo(x + 16, y);
      ctxC.lineTo(x, y + 16);
      ctxC.lineTo(x - 16, y);
      ctxC.closePath();
      ctxC.stroke();

      // Tiny sage botanical dot at lattice nodes
      ctxC.fillStyle = 'rgba(56, 94, 66, 0.36)';
      ctxC.beginPath();
      ctxC.arc(x, y, 3.2, 0, Math.PI * 2);
      ctxC.fill();

      // Raised weave bump along diamond motif
      ctxB.strokeStyle = '#c8c8c8';
      ctxB.lineWidth = 2;
      ctxB.beginPath();
      ctxB.moveTo(x, y - 16);
      ctxB.lineTo(x + 16, y);
      ctxB.lineTo(x, y + 16);
      ctxB.lineTo(x - 16, y);
      ctxB.closePath();
      ctxB.stroke();
    }
  }

  // Central ornamental rosette medallion
  ctxC.strokeStyle = 'rgba(160, 128, 72, 0.52)';
  ctxC.lineWidth = 2.5;
  ctxC.beginPath();
  ctxC.arc(size / 2, size / 2, 54, 0, Math.PI * 2);
  ctxC.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctxC.beginPath();
    ctxC.ellipse(
      size / 2 + Math.cos(a) * 26,
      size / 2 + Math.sin(a) * 26,
      14,
      6,
      a,
      0,
      Math.PI * 2,
    );
    ctxC.stroke();
  }

  const map = new THREE.CanvasTexture(cC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(maxAniso, 8);
  const bump = new THREE.CanvasTexture(cB);
  bump.colorSpace = THREE.NoColorSpace;
  bump.anisotropy = Math.min(maxAniso, 8);
  const normal = heightCanvasToNormalTex(cB, 2.6, 1, 1, maxAniso);
  return { map, bump, normal };
}

/** Glazed Ivory Porcelain with Hand-Painted Gold & Emerald Botanical Filigree Band */
function createOrnamentalCeramicTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#f6f3ec';
  ctx.fillRect(0, 0, 512, 256);

  // Gold rim lines
  ctx.fillStyle = '#cfa866';
  ctx.fillRect(0, 22, 512, 5);
  ctx.fillRect(0, 228, 512, 5);

  // Repeating botanical leaf & gold wave motif band across center
  ctx.strokeStyle = '#c9a059';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= 512; x += 4) {
    const y = 128 + Math.sin((x / 512) * Math.PI * 10) * 26;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  for (let i = 0; i < 10; i++) {
    const cx = i * 51.2 + 25.6;
    ctx.fillStyle = '#2c5c3a';
    ctx.beginPath();
    ctx.ellipse(cx, 102, 10, 5, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 12, 154, 10, 5, 0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#d4ae6a';
    ctx.beginPath();
    ctx.arc(cx - 10, 128, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  return configureTex(c, 1, 1, true, maxAniso);
}

/** Warm Luxury Curtain Drape Texture: vertical linen slub weave, soft drapery crease shading, and subtle embroidered gold trim near hem */
function createCurtainDrapeTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
} {
  const size = 512;
  const [cC, ctxC] = makeCanvas(size, size);
  const [cB, ctxB] = makeCanvas(size, size);
  const imgC = ctxC.createImageData(size, size);
  const imgB = ctxB.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;

      // Soft vertical curtain pleat shading + fine cross-linen slub weave
      const pleat = Math.sin(u * Math.PI * 10) * 0.5 + 0.5;
      const slubH = Math.sin(y * 0.85 + fbm(u * 4, v * 12, 2) * 3) * 0.5;
      const slubV = Math.cos(x * 1.15) * 0.4;
      const weave = (slubH + slubV) * 5;

      // Warm champagne-oatmeal linen tone (very cozy against sunlight!)
      let r = 236 - (1 - pleat) * 18 + weave;
      let g = 224 - (1 - pleat) * 19 + weave * 0.95;
      let b = 204 - (1 - pleat) * 20 + weave * 0.88;

      // Subtle embroidered gold-sage ornamental band near lower hem
      if (v > 0.84 && v < 0.89) {
        const bandPat = Math.sin(u * Math.PI * 24) * Math.cos(v * Math.PI * 40);
        if (Math.abs(v - 0.865) < 0.005 || bandPat > 0.35) {
          r = 188 + bandPat * 14;
          g = 158 + bandPat * 12;
          b = 104 + bandPat * 8;
        }
      }

      const idx = (y * size + x) * 4;
      imgC.data[idx] = Math.max(0, Math.min(255, r));
      imgC.data[idx + 1] = Math.max(0, Math.min(255, g));
      imgC.data[idx + 2] = Math.max(0, Math.min(255, b));
      imgC.data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, 115 + pleat * 55 + weave * 4));
      imgB.data[idx] = bv;
      imgB.data[idx + 1] = bv;
      imgB.data[idx + 2] = bv;
      imgB.data[idx + 3] = 255;
    }
  }

  ctxC.putImageData(imgC, 0, 0);
  ctxB.putImageData(imgB, 0, 0);
  return {
    map: configureTex(cC, 1, 1, true, maxAniso),
    bump: configureTex(cB, 1, 1, false, maxAniso),
    normal: heightCanvasToNormalTex(cB, 2.3, 1, 1, maxAniso),
  };
}

/** cs_italy Weathered European Cobblestone Courtyard Texture */
function createCobblestoneTextures(maxAniso: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [cC, ctxC] = makeCanvas(size, size);
  const [cB, ctxB] = makeCanvas(size, size);

  // Dark earthy mortar base
  ctxC.fillStyle = '#5a5349';
  ctxC.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#383838';
  ctxB.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 8;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const stagger = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const h1 = hash2(c * 3.1 + r * 7.7, r * 1.9);
      const h2 = hash2(r * 5.3, c * 2.7 + 4.1);
      const x = c * colW + stagger + 3;
      const y = r * rowH + 3;
      const w = colW - 6;
      const h = rowH - 6;

      // Warm sun-baked Italian stone variations (warm grey, sandstone ochre, dusty tan)
      const base = 152 + Math.floor((h1 - 0.5) * 44);
      const warm = Math.floor(h2 * 22);
      ctxC.fillStyle = `rgb(${base + warm}, ${base + Math.floor(warm * 0.65) - 4}, ${base - 14})`;
      ctxC.beginPath();
      ctxC.roundRect(x, y, w, h, 8);
      ctxC.fill();

      // Subtle top-edge highlight
      ctxC.fillStyle = 'rgba(255,244,225,0.16)';
      ctxC.fillRect(x + 4, y + 2, w - 8, 4);

      const bv = 175 + Math.floor((h1 - 0.5) * 45);
      ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
      ctxB.beginPath();
      ctxB.roundRect(x, y, w, h, 8);
      ctxB.fill();
    }
  }

  return {
    map: configureTex(cC, 22, 22, true, maxAniso),
    bump: configureTex(cB, 22, 22, false, maxAniso),
  };
}

/** cs_italy Weathered Limestone Block Masonry for Archways, Ground Floors & Fountain */
function createItalianStoneWallTextures(maxAniso: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [cC, ctxC] = makeCanvas(size, size);
  const [cB, ctxB] = makeCanvas(size, size);

  ctxC.fillStyle = '#8b7f6e';
  ctxC.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#404040';
  ctxB.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const rh = size / rows;
  const cw = size / cols;

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const h = hash2(c * 4.7, r * 9.1);
      const x = c * cw + off + 3;
      const y = r * rh + 3;
      const rr = 196 + Math.floor((h - 0.5) * 34);
      const gg = 180 + Math.floor((h - 0.5) * 30);
      const bb = 152 + Math.floor((h - 0.5) * 26);
      ctxC.fillStyle = `rgb(${rr},${gg},${bb})`;
      ctxC.fillRect(x, y, cw - 6, rh - 6);

      const bv = 178 + Math.floor((h - 0.5) * 40);
      ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
      ctxB.fillRect(x, y, cw - 6, rh - 6);
    }
  }

  return {
    map: configureTex(cC, 3, 2, true, maxAniso),
    bump: configureTex(cB, 3, 2, false, maxAniso),
  };
}

/** cs_italy Curved Mediterranean Clay Terracotta Barrel Roof Tiles */
function createTerracottaRoofTextures(maxAniso: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 256;
  const [cC, ctxC] = makeCanvas(size, size);
  const [cB, ctxB] = makeCanvas(size, size);
  const imgC = ctxC.createImageData(size, size);
  const imgB = ctxB.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const col = Math.sin((x / size) * Math.PI * 16) * 0.5 + 0.5;
      const rowSeam = y % 32 < 3 ? 0.58 : 1.0;
      const tileVar = (hash2(Math.floor(x / 16), Math.floor(y / 32)) - 0.5) * 26;
      const r = (176 + col * 32 + tileVar) * rowSeam;
      const g = (84 + col * 22 + tileVar * 0.6) * rowSeam;
      const b = (52 + col * 14 + tileVar * 0.4) * rowSeam;
      const idx = (y * size + x) * 4;
      imgC.data[idx] = Math.max(0, Math.min(255, r));
      imgC.data[idx + 1] = Math.max(0, Math.min(255, g));
      imgC.data[idx + 2] = Math.max(0, Math.min(255, b));
      imgC.data[idx + 3] = 255;

      const bv = (90 + col * 130) * rowSeam;
      imgB.data[idx] = bv;
      imgB.data[idx + 1] = bv;
      imgB.data[idx + 2] = bv;
      imgB.data[idx + 3] = 255;
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxB.putImageData(imgB, 0, 0);
  return {
    map: configureTex(cC, 6, 4, true, maxAniso),
    bump: configureTex(cB, 6, 4, false, maxAniso),
  };
}

/** cs_italy Classic Striped Canvas Market Stall Awning Texture */
function createStripedAwningTexture(stripeColor: string, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? stripeColor : '#efe4cf';
    ctx.fillRect(i * sw, 0, sw, 256);
  }
  // Subtle canvas weave shading
  ctx.fillStyle = 'rgba(40, 28, 16, 0.08)';
  for (let y = 0; y < 256; y += 4) {
    ctx.fillRect(0, y, 256, 1);
  }
  return configureTex(c, 2, 1, true, maxAniso);
}

function createGrassTextures(maxAniso: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [cC, ctxC] = makeCanvas(size, size);
  const [cB, ctxB] = makeCanvas(size, size);
  const imgC = ctxC.createImageData(size, size);
  const imgB = ctxB.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const patch = fbm((x / size) * 5, (y / size) * 5, 3);
      const blade = hash2(x * 0.7, y * 0.7);
      const r = 64 + patch * 32 + blade * 16;
      const g = 108 + patch * 42 + blade * 24;
      const b = 52 + patch * 18 + blade * 10;
      const idx = (y * size + x) * 4;
      imgC.data[idx] = r;
      imgC.data[idx + 1] = g;
      imgC.data[idx + 2] = b;
      imgC.data[idx + 3] = 255;

      const bv = 90 + blade * 120;
      imgB.data[idx] = bv;
      imgB.data[idx + 1] = bv;
      imgB.data[idx + 2] = bv;
      imgB.data[idx + 3] = 255;
    }
  }
  ctxC.putImageData(imgC, 0, 0);
  ctxB.putImageData(imgB, 0, 0);
  return {
    map: configureTex(cC, 22, 22, true, maxAniso),
    bump: configureTex(cB, 22, 22, false, maxAniso),
  };
}

function createGalleryArtwork(variant: number, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 640);
  if (variant === 0) {
    // Minimalist architectural gold & charcoal composition
    ctx.fillStyle = '#efe9de';
    ctx.fillRect(0, 0, 512, 640);
    ctx.fillStyle = '#25292e';
    ctx.beginPath();
    ctx.arc(210, 340, 155, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c49b57';
    ctx.fillRect(240, 130, 185, 290);
    ctx.strokeStyle = '#efe9de';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(90, 490);
    ctx.lineTo(420, 180);
    ctx.stroke();
  } else if (variant === 1) {
    // Warm tropical terracotta & sand sunset abstraction
    const grad = ctx.createLinearGradient(0, 0, 0, 640);
    grad.addColorStop(0, '#ead9c4');
    grad.addColorStop(0.55, '#c98862');
    grad.addColorStop(1, '#4c3e38');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 640);
    ctx.fillStyle = '#f6eedf';
    ctx.beginPath();
    ctx.arc(256, 250, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c3c36';
    ctx.beginPath();
    ctx.moveTo(0, 450);
    ctx.quadraticCurveTo(180, 360, 512, 430);
    ctx.lineTo(512, 640);
    ctx.lineTo(0, 640);
    ctx.closePath();
    ctx.fill();
  } else if (variant === 2) {
    // Deep emerald botanical architectural print
    ctx.fillStyle = '#14261f';
    ctx.fillRect(0, 0, 512, 640);
    ctx.strokeStyle = '#d3b278';
    ctx.lineWidth = 4;
    ctx.strokeRect(42, 42, 428, 556);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2b5542' : '#c8a363';
      ctx.beginPath();
      ctx.ellipse(256 + (i - 3) * 32, 320 + Math.sin(i) * 65, 28, 120, (i - 3) * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (variant === 3) {
    // Mediterranean sunlit archway & Tuscan cypress courtyard painting
    const sky = ctx.createLinearGradient(0, 0, 0, 640);
    sky.addColorStop(0, '#cfe0ea');
    sky.addColorStop(0.55, '#f2d9b2');
    sky.addColorStop(1, '#c89b6d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 640);
    // Warm sunlit terracotta wall arch framing cypress silhouettes
    ctx.fillStyle = '#d89b72';
    ctx.fillRect(0, 0, 96, 640);
    ctx.fillRect(416, 0, 96, 640);
    ctx.fillRect(0, 0, 512, 130);
    ctx.fillStyle = '#f2dec0';
    ctx.beginPath();
    ctx.arc(256, 250, 160, Math.PI, 0);
    ctx.lineTo(416, 640);
    ctx.lineTo(96, 640);
    ctx.closePath();
    ctx.fill();
    // Rolling golden hills & dark green cypresses inside arch
    ctx.fillStyle = '#8b9b64';
    ctx.beginPath();
    ctx.moveTo(96, 460);
    ctx.quadraticCurveTo(256, 390, 416, 450);
    ctx.lineTo(416, 640);
    ctx.lineTo(96, 640);
    ctx.fill();
    [185, 232, 318].forEach((cx, i) => {
      ctx.fillStyle = i === 1 ? '#1e422b' : '#2c5838';
      ctx.beginPath();
      ctx.ellipse(cx, 380 + i * 12, 16, 86 - i * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (variant === 4) {
    // Modern deep-emerald & brushed gold-leaf organic brushstrokes on cream linen
    ctx.fillStyle = '#f2ede2';
    ctx.fillRect(0, 0, 512, 640);
    ctx.fillStyle = '#183c28';
    ctx.beginPath();
    ctx.ellipse(190, 290, 125, 195, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cfa255';
    ctx.beginPath();
    ctx.ellipse(320, 380, 105, 145, 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#25292d';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(265, 310, 140, 0.4, Math.PI * 1.45);
    ctx.stroke();
  } else {
    // Minimalist olive & monstera botanical leaf study on warm ivory parchment
    ctx.fillStyle = '#efe9dc';
    ctx.fillRect(0, 0, 512, 640);
    ctx.strokeStyle = '#b99762';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 36, 440, 568);
    ctx.strokeStyle = '#2b4735';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(256, 540);
    ctx.quadraticCurveTo(230, 340, 285, 130);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const ly = 180 + i * 42;
      ctx.fillStyle = i % 3 === 0 ? '#1b442c' : '#356347';
      ctx.beginPath();
      ctx.ellipse(256 + side * 66, ly, 58, 22, side * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (variant === 6) {
    // Dark-toned Living Room Gallery Piece 1: Obsidian charcoal, smoked bronze & muted gold chiaroscuro
    const bg = ctx.createLinearGradient(0, 0, 512, 640);
    bg.addColorStop(0, '#121417');
    bg.addColorStop(0.55, '#1d2126');
    bg.addColorStop(1, '#0d0f11');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 640);
    ctx.fillStyle = '#2a241d';
    ctx.beginPath();
    ctx.arc(230, 355, 165, 0, Math.PI * 2);
    ctx.fill();
    // Soft smoky bronze & gold-leaf curved strokes
    ctx.strokeStyle = 'rgba(182, 142, 76, 0.72)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(280, 290, 130, -0.6, Math.PI * 1.15);
    ctx.stroke();
    ctx.fillStyle = 'rgba(204, 164, 92, 0.35)';
    ctx.beginPath();
    ctx.ellipse(295, 225, 78, 34, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(225, 210, 180, 0.25)';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 36, 440, 568);
  } else if (variant === 7) {
    // Dark-toned Living Room Gallery Piece 2: Midnight obsidian-emerald & warm copper nocturnal waves
    const bg = ctx.createLinearGradient(0, 0, 0, 640);
    bg.addColorStop(0, '#0e1413');
    bg.addColorStop(0.6, '#152520');
    bg.addColorStop(1, '#0b0e0f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 640);
    for (let w = 0; w < 5; w++) {
      ctx.fillStyle = w % 2 === 0 ? 'rgba(24, 58, 42, 0.55)' : 'rgba(154, 112, 62, 0.32)';
      ctx.beginPath();
      ctx.moveTo(0, 260 + w * 68);
      ctx.quadraticCurveTo(256, 175 + w * 62, 512, 285 + w * 56);
      ctx.lineTo(512, 640);
      ctx.lineTo(0, 640);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(218, 184, 118, 0.62)';
    ctx.beginPath();
    ctx.arc(330, 175, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(182, 146, 86, 0.38)';
    ctx.lineWidth = 3;
    ctx.strokeRect(38, 38, 436, 564);
  }
  // Subtle woven linen canvas shading & warm gallery vignette over every painting
  ctx.fillStyle = 'rgba(255, 250, 238, 0.045)';
  for (let y = 0; y < 640; y += 4) ctx.fillRect(0, y, 512, 1);
  for (let x = 0; x < 512; x += 4) ctx.fillRect(x, 0, 1, 640);
  const vig = ctx.createRadialGradient(256, 260, 110, 256, 320, 400);
  vig.addColorStop(0, 'rgba(255, 245, 225, 0.06)');
  vig.addColorStop(1, 'rgba(18, 14, 10, 0.22)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 512, 640);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAniso, 8);
  tex.needsUpdate = true;
  return tex;
}

export function createMaterialLibrary(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
): MaterialLibrary {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const marble = createMarbleTextures(maxAniso);
  trackTex(marble.map);
  trackTex(marble.bump);
  trackTex(marble.normal);

  const oak = createWoodTextures([178, 140, 98], 34, 8, 4, 4, maxAniso);
  trackTex(oak.map);
  trackTex(oak.bump);
  trackTex(oak.normal);

  const walnut = createWoodTextures([98, 66, 44], 30, 4, 2, 2, maxAniso);
  trackTex(walnut.map);
  trackTex(walnut.bump);
  trackTex(walnut.normal);

  const ebony = createWoodTextures([26, 27, 30], 14, 3, 2, 2, maxAniso);
  trackTex(ebony.map);
  trackTex(ebony.bump);
  trackTex(ebony.normal);

  // Dark espresso-walnut hardwood planks for all bedroom floors (nền các phòng ngủ lát gỗ tối màu!)
  const darkBedroom = createWoodTextures([52, 34, 23], 28, 8, 5, 5, maxAniso);
  trackTex(darkBedroom.map);
  trackTex(darkBedroom.bump);
  trackTex(darkBedroom.normal);

  // Rich crimson-red velvet upholstery map for House 02 sofas, dining chairs & bed runners
  const crimsonVelvetTex = createWrinkledFabricTextures([148, 22, 26], 8, 1.12, 2, maxAniso);
  trackTex(crimsonVelvetTex.map);
  trackTex(crimsonVelvetTex.bump);
  trackTex(crimsonVelvetTex.normal);

  // Detailed alpha-cutout botanical leaf textures for realistic indoor potted plants
  const leafDarkTex = createBotanicalLeafTextures([26, 74, 34], [86, 146, 72], maxAniso);
  trackTex(leafDarkTex.map);
  trackTex(leafDarkTex.normal);

  const leafBrightTex = createBotanicalLeafTextures([46, 112, 48], [134, 188, 92], maxAniso);
  trackTex(leafBrightTex.map);
  trackTex(leafBrightTex.normal);

  const diningSwirl = createSwirlWoodTextures(maxAniso);
  trackTex(diningSwirl.map);
  trackTex(diningSwirl.normal);

  const teak = createWoodTextures([142, 98, 64], 28, 10, 5, 5, maxAniso);
  trackTex(teak.map);
  trackTex(teak.bump);
  trackTex(teak.normal);

  // Soft pastel lemon-yellow interior wall paint (tường sơn vàng chanh nhạt có shading mịn!)
  const plaster = createPlasterTextures([244, 241, 198], maxAniso);
  trackTex(plaster.map);
  trackTex(plaster.bump);
  trackTex(plaster.normal);

  // Rich reddish-brown mahogany wood texture for wall baseboards (ốp gỗ nâu đỏ ở chân tường!)
  const reddishWood = createWoodTextures([102, 42, 26], 24, 2, 4, 1, maxAniso);
  trackTex(reddishWood.map);
  trackTex(reddishWood.bump);
  trackTex(reddishWood.normal);

  const plasterTerracotta = createPlasterTextures([202, 134, 96], maxAniso);
  trackTex(plasterTerracotta.map);
  trackTex(plasterTerracotta.bump);
  trackTex(plasterTerracotta.normal);

  const plasterDark = createPlasterTextures([78, 82, 86], maxAniso);
  trackTex(plasterDark.map);
  trackTex(plasterDark.bump);
  trackTex(plasterDark.normal);

  const cobbleTex = createCobblestoneTextures(maxAniso);
  trackTex(cobbleTex.map);
  trackTex(cobbleTex.bump);

  const stoneWallTex = createItalianStoneWallTextures(maxAniso);
  trackTex(stoneWallTex.map);
  trackTex(stoneWallTex.bump);

  const roofTex = createTerracottaRoofTextures(maxAniso);
  trackTex(roofTex.map);
  trackTex(roofTex.bump);

  const awningRedMap = trackTex(createStripedAwningTexture('#9f2c24', maxAniso));
  const awningGreenMap = trackTex(createStripedAwningTexture('#2c5e3a', maxAniso));

  const travertine = createTravertineTextures(maxAniso);
  trackTex(travertine.map);
  trackTex(travertine.bump);
  trackTex(travertine.normal);

  const terrazzo = trackTex(createTerrazzoTexture(maxAniso));
  const fabricBump = trackTex(createFabricBump(maxAniso));

  // Dedicated micro-shading normal & roughness maps for metals, leather, ceramic, ceiling & foliage!
  const brushedMetal = createBrushedMetalMaps(maxAniso);
  trackTex(brushedMetal.normal);
  trackTex(brushedMetal.roughness);

  const leatherNormal = trackTex(createMicroGrainNormal(22, 1.5, 4, maxAniso));
  const ceramicNormal = trackTex(createMicroGrainNormal(7, 0.45, 2, maxAniso));
  const ceilingNormal = trackTex(createMicroGrainNormal(10, 0.55, 6, maxAniso));

  const foliageDeepTex = createFoliageTextures([44, 88, 56], maxAniso);
  trackTex(foliageDeepTex.map);
  trackTex(foliageDeepTex.normal);

  const foliageBrightTex = createFoliageTextures([72, 122, 70], maxAniso);
  trackTex(foliageBrightTex.map);
  trackTex(foliageBrightTex.normal);

  // Blended wrinkled & patterned textile maps (deeper, richer dark forest-emerald upholstery with stronger fold shadows!)
  const emeraldVelvetTex = createWrinkledFabricTextures([17, 50, 30], 7, 1.18, 2, maxAniso);
  trackTex(emeraldVelvetTex.map);
  trackTex(emeraldVelvetTex.bump);
  trackTex(emeraldVelvetTex.normal);

  const doorFauxTex = createFauxWoodDoorTextures(maxAniso);
  trackTex(doorFauxTex.map);
  trackTex(doorFauxTex.normal);

  const potWoodTex = createPlanterPotTextures('wood', maxAniso);
  trackTex(potWoodTex.map);
  trackTex(potWoodTex.normal);

  const potTerracottaTex = createPlanterPotTextures('terracotta', maxAniso);
  trackTex(potTerracottaTex.map);
  trackTex(potTerracottaTex.normal);

  const potCeramicTex = createPlanterPotTextures('ceramic', maxAniso);
  trackTex(potCeramicTex.map);
  trackTex(potCeramicTex.normal);

  const terracottaVelvetTex = createWrinkledFabricTextures([182, 120, 72], 12, 0.8, 2, maxAniso);
  trackTex(terracottaVelvetTex.map);
  trackTex(terracottaVelvetTex.bump);
  trackTex(terracottaVelvetTex.normal);

  const linenWrinkleTex = createWrinkledFabricTextures([238, 232, 222], 7, 0.9, 2, maxAniso);
  trackTex(linenWrinkleTex.map);
  trackTex(linenWrinkleTex.bump);
  trackTex(linenWrinkleTex.normal);

  const duvetWrinkleTex = createWrinkledFabricTextures([244, 240, 233], 5, 1.05, 1.5, maxAniso);
  trackTex(duvetWrinkleTex.map);
  trackTex(duvetWrinkleTex.bump);
  trackTex(duvetWrinkleTex.normal);

  const rugTex = createPatternedRugTextures(maxAniso);
  trackTex(rugTex.map);
  trackTex(rugTex.bump);
  trackTex(rugTex.normal);

  const ornamentalCeramicMap = trackTex(createOrnamentalCeramicTexture(maxAniso));
  const curtainTex = createCurtainDrapeTextures(maxAniso);
  trackTex(curtainTex.map);
  trackTex(curtainTex.bump);
  trackTex(curtainTex.normal);

  const grass = createGrassTextures(maxAniso);
  trackTex(grass.map);
  trackTex(grass.bump);

  // Shared Contact Shadow + Soft Lamp Halo textures + Fresnel Volumetric Beam factory
  const contactShadowTex = trackTex(createContactShadowTexture());
  const lightHaloTex = trackTex(createLightHaloTexture());

  const createVolumetricBeamMat = (colorHex: number, intensity: number): THREE.ShaderMaterial =>
    trackMat(
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(colorHex) },
          uIntensity: { value: intensity },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewDir;
          varying float vViewDist;
          void main() {
            vUv = uv;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            vViewDist = length(mvPosition.xyz);
            vNormalView = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPosition.xyz);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uIntensity;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewDir;
          varying float vViewDist;
          void main() {
            // NaN-safe vertical falloff (never pass 0.0 into pow() in GLSL ES!)
            float topSoft = smoothstep(1.0, 0.86, vUv.y);
            float baseGrad = clamp(smoothstep(0.0, 0.96, vUv.y), 0.0001, 1.0);
            float verticalFade = pow(baseGrad, 1.8) * topSoft;
            // NaN-safe view-dependent Fresnel edge feathering
            float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0001, 1.0);
            float edgeSoft = pow(ndotv, 2.2);
            // Smooth near-camera dissolve so stepping underneath or near a lamp NEVER blinds the viewport!
            float camFade = smoothstep(0.95, 2.35, vViewDist);
            float alpha = clamp(verticalFade * edgeSoft * camFade * uIntensity, 0.0, 0.12);
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
      }),
    );

  // Dynamic TV Canvas
  const [tvCanvas] = makeCanvas(512, 288);
  const tvTexture = trackTex(new THREE.CanvasTexture(tvCanvas));
  tvTexture.colorSpace = THREE.SRGBColorSpace;

  // Dynamic Study PC Canvas
  const [pcCanvas] = makeCanvas(512, 256);
  const pcTexture = trackTex(new THREE.CanvasTexture(pcCanvas));
  pcTexture.colorSpace = THREE.SRGBColorSpace;

  const artTextures = [0, 1, 2, 3, 4, 5, 6, 7].map((v) => trackTex(createGalleryArtwork(v, maxAniso)));

  // Distinct warm crimson/terracotta/gold/cream gallery artworks exclusively for House 02
  const artTexturesH2 = [0, 1, 2, 3, 4, 5].map((variant) => {
    const [ac, actx] = makeCanvas(512, 640);
    const bgPalettes = ['#f6ebd8', '#3c1414', '#f2e3ce', '#2b1912', '#f7ece0', '#4f1e18'];
    actx.fillStyle = bgPalettes[variant % bgPalettes.length];
    actx.fillRect(0, 0, 512, 640);

    // Subtle linen canvas grain
    actx.fillStyle = 'rgba(0,0,0,0.03)';
    for (let i = 0; i < 640; i += 4) actx.fillRect(0, i, 512, 1);

    if (variant === 0) {
      // Crimson Tuscan Arch & Gold Sun
      actx.fillStyle = '#9e2626';
      actx.beginPath();
      actx.arc(256, 320, 165, Math.PI, 0);
      actx.lineTo(421, 560);
      actx.lineTo(91, 560);
      actx.closePath();
      actx.fill();
      actx.fillStyle = '#e0a94f';
      actx.beginPath();
      actx.arc(256, 290, 68, 0, Math.PI * 2);
      actx.fill();
      actx.fillStyle = '#f6ebd8';
      actx.fillRect(150, 420, 212, 140);
    } else if (variant === 1) {
      // Golden Medallion Abstract on Burgundy
      actx.strokeStyle = '#e6b85c';
      actx.lineWidth = 6;
      actx.beginPath();
      actx.arc(256, 320, 150, 0, Math.PI * 2);
      actx.stroke();
      actx.beginPath();
      actx.arc(256, 320, 105, 0, Math.PI * 2);
      actx.stroke();
      actx.fillStyle = '#c43e2d';
      actx.fillRect(110, 295, 292, 50);
      actx.fillStyle = '#f5d27a';
      actx.beginPath();
      actx.moveTo(256, 175);
      actx.lineTo(310, 320);
      actx.lineTo(256, 465);
      actx.lineTo(202, 320);
      actx.closePath();
      actx.fill();
    } else if (variant === 2) {
      // Terracotta Horizon Landscape
      const g = actx.createLinearGradient(0, 0, 0, 640);
      g.addColorStop(0, '#f4d9b5');
      g.addColorStop(0.5, '#d67848');
      g.addColorStop(0.51, '#8c2b22');
      g.addColorStop(1, '#4a1714');
      actx.fillStyle = g;
      actx.fillRect(36, 36, 440, 568);
      actx.fillStyle = '#fff0c4';
      actx.beginPath();
      actx.arc(256, 268, 52, 0, Math.PI * 2);
      actx.fill();
    } else if (variant === 3) {
      // Gold Calligraphy Curves on Espresso
      actx.strokeStyle = '#dca94e';
      actx.lineWidth = 10;
      for (let k = 0; k < 4; k++) {
        actx.beginPath();
        actx.moveTo(80, 140 + k * 95);
        actx.bezierCurveTo(200, 60 + k * 110, 310, 260 + k * 80, 430, 150 + k * 100);
        actx.stroke();
      }
      actx.fillStyle = '#b52b2b';
      actx.beginPath();
      actx.arc(385, 515, 28, 0, Math.PI * 2);
      actx.fill();
    } else if (variant === 4) {
      // Botanical Olive & Pomegranate Study
      actx.strokeStyle = '#5c3c24';
      actx.lineWidth = 8;
      actx.beginPath();
      actx.moveTo(140, 560);
      actx.quadraticCurveTo(240, 360, 320, 110);
      actx.stroke();
      [
        [200, 410, 42],
        [285, 310, 38],
        [240, 210, 34],
      ].forEach(([px, py, pr]) => {
        actx.fillStyle = '#a82626';
        actx.beginPath();
        actx.arc(px, py, pr, 0, Math.PI * 2);
        actx.fill();
        actx.fillStyle = '#e0aa50';
        actx.beginPath();
        actx.arc(px - 10, py - 10, pr * 0.25, 0, Math.PI * 2);
        actx.fill();
      });
    } else {
      // Geometric Art Deco Crimson Fan
      for (let r = 240; r >= 40; r -= 40) {
        actx.fillStyle = r % 80 === 0 ? '#8c2020' : '#d49d46';
        actx.beginPath();
        actx.arc(256, 510, r, Math.PI, 0);
        actx.closePath();
        actx.fill();
      }
      actx.strokeStyle = '#f8e6bd';
      actx.lineWidth = 3;
      actx.strokeRect(44, 44, 424, 552);
    }

    const t = new THREE.CanvasTexture(ac);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(maxAniso, 8);
    return trackTex(t);
  });

  // Distinct Monochrome Architectural / Minimalist Charcoal-Ivory Gallery Artworks exclusively for House 03
  const artTexturesH3 = [0, 1, 2, 3, 4, 5].map((variant) => {
    const [ac, actx] = makeCanvas(512, 640);
    actx.fillStyle = variant % 2 === 0 ? '#f0eee9' : '#25282d';
    actx.fillRect(0, 0, 512, 640);
    if (variant === 0) {
      actx.fillStyle = '#202226';
      actx.beginPath();
      actx.arc(256, 360, 155, Math.PI, 0);
      actx.lineTo(411, 560);
      actx.lineTo(101, 560);
      actx.closePath();
      actx.fill();
      actx.fillStyle = '#d4d2cd';
      actx.beginPath();
      actx.arc(256, 230, 58, 0, Math.PI * 2);
      actx.fill();
    } else if (variant === 1) {
      actx.strokeStyle = '#e5e2dc';
      actx.lineWidth = 10;
      for (let i = 0; i < 6; i++) {
        actx.beginPath();
        actx.moveTo(80 + i * 56, 90);
        actx.lineTo(80 + i * 56, 550);
        actx.stroke();
      }
      actx.fillStyle = '#c46f4e';
      actx.beginPath();
      actx.arc(256, 320, 74, 0, Math.PI * 2);
      actx.fill();
    } else if (variant === 2) {
      actx.fillStyle = '#33363c';
      actx.fillRect(72, 95, 175, 450);
      actx.fillStyle = '#8b8e94';
      actx.fillRect(265, 220, 175, 325);
      actx.strokeStyle = '#181a1d';
      actx.lineWidth = 6;
      actx.beginPath();
      actx.arc(256, 320, 128, 0, Math.PI * 2);
      actx.stroke();
    } else if (variant === 3) {
      actx.strokeStyle = '#d6d4cf';
      actx.lineWidth = 5;
      for (let r = 45; r <= 215; r += 34) {
        actx.beginPath();
        actx.arc(256, 320, r, 0, Math.PI * 2);
        actx.stroke();
      }
      actx.fillStyle = '#1c1e22';
      actx.fillRect(248, 70, 16, 500);
    } else if (variant === 4) {
      actx.fillStyle = '#1f2226';
      actx.beginPath();
      actx.moveTo(60, 560);
      actx.lineTo(256, 120);
      actx.lineTo(452, 560);
      actx.closePath();
      actx.fill();
      actx.fillStyle = '#eae8e2';
      actx.beginPath();
      actx.arc(256, 400, 62, 0, Math.PI * 2);
      actx.fill();
    } else {
      actx.strokeStyle = '#c7c5c0';
      actx.lineWidth = 8;
      for (let k = 0; k < 5; k++) {
        actx.beginPath();
        actx.moveTo(75, 150 + k * 82);
        actx.bezierCurveTo(200, 90 + k * 82, 310, 210 + k * 82, 435, 150 + k * 82);
        actx.stroke();
      }
    }
    const t = new THREE.CanvasTexture(ac);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(maxAniso, 8);
    return trackTex(t);
  });

  // Distinct Warm Champagne-Gold, Sand & Caramel Minimalist Organic Artworks exclusively for House 04
  const artTexturesH4 = [0, 1, 2, 3, 4, 5].map((variant) => {
    const [ac, actx] = makeCanvas(512, 640);
    actx.fillStyle = '#f4ede1';
    actx.fillRect(0, 0, 512, 640);
    if (variant === 0) {
      actx.fillStyle = '#d4b483';
      actx.beginPath();
      actx.arc(256, 360, 150, Math.PI, 0);
      actx.lineTo(406, 565);
      actx.lineTo(106, 565);
      actx.closePath();
      actx.fill();
      actx.fillStyle = '#8b5e34';
      actx.beginPath();
      actx.arc(256, 235, 62, 0, Math.PI * 2);
      actx.fill();
    } else if (variant === 1) {
      actx.fillStyle = '#c89e64';
      actx.beginPath();
      actx.ellipse(215, 340, 128, 175, -0.18, 0, Math.PI * 2);
      actx.fill();
      actx.strokeStyle = '#6e4722';
      actx.lineWidth = 8;
      actx.beginPath();
      actx.arc(295, 290, 118, 0, Math.PI * 2);
      actx.stroke();
    } else if (variant === 2) {
      actx.fillStyle = '#e2ceb0';
      actx.fillRect(68, 86, 376, 220);
      actx.fillStyle = '#9c6b3b';
      actx.fillRect(68, 332, 220, 220);
      actx.fillStyle = '#d4aa62';
      actx.beginPath();
      actx.arc(365, 442, 82, 0, Math.PI * 2);
      actx.fill();
    } else if (variant === 3) {
      actx.strokeStyle = '#a4723e';
      actx.lineWidth = 10;
      for (let k = 0; k < 4; k++) {
        actx.beginPath();
        actx.arc(256, 540, 120 + k * 78, Math.PI * 1.12, Math.PI * 1.88);
        actx.stroke();
      }
      actx.fillStyle = '#d9b574';
      actx.beginPath();
      actx.arc(256, 220, 56, 0, Math.PI * 2);
      actx.fill();
    } else if (variant === 4) {
      actx.fillStyle = '#ba8e54';
      actx.beginPath();
      actx.moveTo(85, 550);
      actx.quadraticCurveTo(185, 220, 290, 320);
      actx.quadraticCurveTo(370, 390, 430, 130);
      actx.lineTo(430, 550);
      actx.closePath();
      actx.fill();
    } else {
      actx.fillStyle = '#7c532c';
      actx.beginPath();
      actx.arc(256, 320, 136, 0, Math.PI * 2);
      actx.fill();
      actx.fillStyle = '#f4ede1';
      actx.beginPath();
      actx.arc(298, 286, 108, 0, Math.PI * 2);
      actx.fill();
    }
    const t = new THREE.CanvasTexture(ac);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(maxAniso, 8);
    return trackTex(t);
  });

  // Luxury polished black granite floor with soft smoky veins (Căn số 01: đá hoa cương đen vân khói mềm mại)
  const marbleFloor = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: marble.map,
      normalMap: marble.normal,
      normalScale: new THREE.Vector2(0.04, 0.04),
      roughness: 0.21,
      metalness: 0.04,
      clearcoat: 0.62,
      clearcoatRoughness: 0.16,
      envMapIntensity: 0.82,
    }),
  );

  // Sunlit bright Calacatta ivory-cream marble floor with soft warm-grey veins (Căn số 02 chuẩn sơ đồ!)
  const [cCal, ctxCal] = makeCanvas(512, 512);
  const imgCal = ctxCal.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const u = x / 512;
      const v = y / 512;
      const tileU = (u * 2) % 1;
      const tileV = (v * 2) % 1;
      const grout = tileU < 0.007 || tileV < 0.007 ? 1 : 0;
      const warp = fbm(u * 4.2 + 1.3, v * 4.2 + 2.7, 4) * 1.4;
      const vein1 = Math.pow(Math.max(0, 1 - Math.abs(Math.sin((u * 3.2 + v * 2.4 + warp) * Math.PI))), 7.5);
      const vein2 = Math.pow(Math.max(0, 1 - Math.abs(Math.sin((u * 5.8 - v * 3.6 + warp * 0.8) * Math.PI))), 11);
      const cloud = (fbm(u * 6.5, v * 6.5, 3) - 0.5) * 10;
      const idx = (y * 512 + x) * 4;
      const r = 240 + cloud - vein1 * 34 - vein2 * 18 - grout * 24;
      const g = 236 + cloud - vein1 * 32 - vein2 * 16 - grout * 24;
      const b = 228 + cloud - vein1 * 28 - vein2 * 13 - grout * 22;
      imgCal.data[idx] = Math.max(0, Math.min(255, r));
      imgCal.data[idx + 1] = Math.max(0, Math.min(255, g));
      imgCal.data[idx + 2] = Math.max(0, Math.min(255, b));
      imgCal.data[idx + 3] = 255;
    }
  }
  ctxCal.putImageData(imgCal, 0, 0);
  const calacattaMap = trackTex(configureTex(cCal, 3.2, 3.2, true, maxAniso));
  const calacattaMarbleFloor = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: calacattaMap,
      normalMap: marble.normal,
      normalScale: new THREE.Vector2(0.035, 0.035),
      roughness: 0.22,
      metalness: 0.02,
      clearcoat: 0.52,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.68,
    }),
  );

  // Natural matte wood finishes — directional grain normal shading with ZERO plastic gloss!
  const oakParquet = trackMat(
    new THREE.MeshStandardMaterial({
      map: oak.map,
      normalMap: oak.normal,
      normalScale: new THREE.Vector2(0.52, 0.52),
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.28,
    }),
  );

  // Rich dark espresso-walnut hardwood planks for all bedroom floors (nền phòng ngủ gỗ tối màu)
  const darkBedroomWood = trackMat(
    new THREE.MeshStandardMaterial({
      map: darkBedroom.map,
      normalMap: darkBedroom.normal,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughness: 0.66,
      metalness: 0.02,
      envMapIntensity: 0.34,
    }),
  );

  // High-gloss black engineered lacquer wood for luxury wardrobes (gỗ công nghiệp màu đen bóng)
  const glossyBlackWood = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#111418'),
      normalMap: ebony.normal,
      normalScale: new THREE.Vector2(0.14, 0.14),
      roughness: 0.13,
      metalness: 0.08,
      clearcoat: 0.92,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.25,
    }),
  );

  const walnutWood = trackMat(
    new THREE.MeshStandardMaterial({
      map: walnut.map,
      normalMap: walnut.normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.24,
    }),
  );

  const walnutDark = trackMat(
    new THREE.MeshStandardMaterial({
      map: walnut.map,
      color: new THREE.Color('#6b4d38'),
      normalMap: walnut.normal,
      normalScale: new THREE.Vector2(0.52, 0.52),
      roughness: 0.82,
      metalness: 0.0,
      envMapIntensity: 0.26,
    }),
  );

  // Matte ebony black wood for Living Room main coffee tables (bàn gỗ chính phòng khách màu đen)
  const ebonyBlackWood = trackMat(
    new THREE.MeshStandardMaterial({
      map: ebony.map,
      normalMap: ebony.normal,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughness: 0.72,
      metalness: 0.02,
      envMapIntensity: 0.3,
    }),
  );

  // Ornate inlaid swirling filigree walnut wood for Dining Room tabletop (bàn ăn hoa văn uốn lượn)
  const diningSwirlWood = trackMat(
    new THREE.MeshStandardMaterial({
      map: diningSwirl.map,
      normalMap: diningSwirl.normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.64,
      metalness: 0.04,
      envMapIntensity: 0.34,
    }),
  );

  const teakDeck = trackMat(
    new THREE.MeshStandardMaterial({
      map: teak.map,
      normalMap: teak.normal,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.22,
    }),
  );

  const reddishWoodBaseboard = trackMat(
    new THREE.MeshStandardMaterial({
      map: reddishWood.map,
      normalMap: reddishWood.normal,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughness: 0.68,
      metalness: 0.0,
      envMapIntensity: 0.35,
    }),
  );

  // High-shading sculpted Venetian plaster walls (độ shading cao, giảm envMap wash-out để làm nổi bật các luồng lighting!)
  const plasterWall = trackMat(
    new THREE.MeshStandardMaterial({
      map: plaster.map,
      normalMap: plaster.normal,
      normalScale: new THREE.Vector2(0.82, 0.82),
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.14,
    }),
  );

  // Warm champagne-ivory sculpted plaster wall for Căn số 02 (high-shading lighting contrast)
  const champagnePlasterWall = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f2ede2'),
      normalMap: plaster.normal,
      normalScale: new THREE.Vector2(0.84, 0.84),
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.14,
    }),
  );

  const plasterAccent = trackMat(
    new THREE.MeshStandardMaterial({
      map: plasterDark.map,
      normalMap: plasterDark.normal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.82,
      metalness: 0.04,
    }),
  );

  const concreteExterior = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ded9cf'),
      normalMap: plaster.normal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.84,
      metalness: 0.0,
    }),
  );

  const travertineTile = trackMat(
    new THREE.MeshStandardMaterial({
      map: travertine.map,
      normalMap: travertine.normal,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughness: 0.48,
      metalness: 0.02,
    }),
  );

  const terrazzoKitchen = trackMat(
    new THREE.MeshStandardMaterial({
      map: terrazzo,
      normalMap: ceramicNormal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.28,
      metalness: 0.02,
    }),
  );

  const ceilingWhite = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f4f1eb'),
      normalMap: ceilingNormal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const grassGround = trackMat(
    new THREE.MeshStandardMaterial({
      map: grass.map,
      bumpMap: grass.bump,
      bumpScale: 0.06,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  const stonePaver = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c8c1b4'),
      normalMap: travertine.normal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.74,
      metalness: 0.0,
    }),
  );

  const perimeterStone = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#b6aea1'),
      normalMap: plaster.normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const cobblestone = trackMat(
    new THREE.MeshStandardMaterial({
      map: cobbleTex.map,
      bumpMap: cobbleTex.bump,
      bumpScale: 0.045,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );

  const italianTerracottaWall = trackMat(
    new THREE.MeshStandardMaterial({
      map: plasterTerracotta.map,
      normalMap: plasterTerracotta.normal,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const italianStoneWall = trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneWallTex.map,
      bumpMap: stoneWallTex.bump,
      bumpScale: 0.038,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );

  const terracottaRoof = trackMat(
    new THREE.MeshStandardMaterial({
      map: roofTex.map,
      bumpMap: roofTex.bump,
      bumpScale: 0.045,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );

  const awningRed = trackMat(
    new THREE.MeshStandardMaterial({
      map: awningRedMap,
      bumpMap: fabricBump,
      bumpScale: 0.02,
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
  );

  const awningGreen = trackMat(
    new THREE.MeshStandardMaterial({
      map: awningGreenMap,
      bumpMap: fabricBump,
      bumpScale: 0.02,
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
  );

  const crimsonRoofTrim = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9c191b'),
      normalMap: plaster.normal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.28,
    }),
  );

  // Luxury metals with fine brushed micro-shading normals & roughness variation!
  const brushedBrass = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#cfa866'),
      normalMap: brushedMetal.normal,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: brushedMetal.roughness,
      metalness: 0.92,
      roughness: 0.24,
      anisotropy: isSoftwareGl ? 0 : 0.7,
      clearcoat: 0.22,
    }),
  );

  // Gleaming shimmering 24K plated gold for wardrobe trim moldings & gilded handles (viền vàng óng ánh & tay cầm mạ vàng)
  const polishedGold = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f4c85b'),
      emissive: new THREE.Color('#473108'),
      emissiveIntensity: 0.12,
      normalMap: brushedMetal.normal,
      normalScale: new THREE.Vector2(0.08, 0.08),
      metalness: 0.96,
      roughness: 0.14,
      clearcoat: 0.68,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.55,
    }),
  );

  const matteBlackMetal = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#22252a'),
      normalMap: brushedMetal.normal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: brushedMetal.roughness,
      metalness: 0.78,
      roughness: 0.38,
    }),
  );

  // Mirror-shiny stainless steel & chrome finishes with subtle anisotropic brushed micro-shading
  const stainlessSteel = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#dfe6ee'),
      normalMap: brushedMetal.normal,
      normalScale: new THREE.Vector2(0.1, 0.1),
      metalness: 0.96,
      roughness: 0.085,
      clearcoat: 0.82,
      clearcoatRoughness: 0.05,
      anisotropy: isSoftwareGl ? 0 : 0.45,
      envMapIntensity: 2.05,
    }),
  );

  const chrome = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f0f5fa'),
      metalness: 0.99,
      roughness: 0.035,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 2.35,
    }),
  );

  const crystalPrism = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#fff9ee'),
      emissive: new THREE.Color('#ffe4a8'),
      emissiveIntensity: 0.48,
      metalness: 0.12,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.86,
      envMapIntensity: 2.4,
    }),
  );

  const architecturalGlass = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#d9eef5'),
      metalness: 0.05,
      roughness: 0.06,
      transmission: isSoftwareGl ? 0 : 0.82,
      transparent: true,
      opacity: isSoftwareGl ? 0.28 : 1.0,
      ior: 1.5,
      thickness: 0.12,
      depthWrite: false,
    }),
  );

  const frostedGlass = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e8eff2'),
      normalMap: ceramicNormal,
      normalScale: new THREE.Vector2(0.16, 0.16),
      metalness: 0.0,
      roughness: 0.45,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    }),
  );

  // Non-reflecting clean architectural mirror glass (no real-time reflection per user preference)
  const mirrorSurface = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#cfd8e0'),
      metalness: 0.14,
      roughness: 0.34,
      clearcoat: 0.08,
      envMapIntensity: 0.16,
    }),
  );

  // Tactile embossed / raised patterned fabrics with full tangent-space normal shading!
  const linenCream = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: linenWrinkleTex.map,
      normalMap: linenWrinkleTex.normal,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.58,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color('#f9f6ef'),
    }),
  );

  const linenSand = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#cbbba4'),
      normalMap: linenWrinkleTex.normal,
      normalScale: new THREE.Vector2(0.68, 0.68),
      roughness: 0.86,
      metalness: 0.0,
      sheen: 0.52,
      sheenRoughness: 0.72,
    }),
  );

  const velvetEmerald = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: emeraldVelvetTex.map,
      normalMap: emeraldVelvetTex.normal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.74,
      metalness: 0.0,
      sheen: 0.88,
      sheenRoughness: 0.42,
      sheenColor: new THREE.Color('#2c6b42'),
      envMapIntensity: 0.65,
    }),
  );

  const velvetTerracotta = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: terracottaVelvetTex.map,
      normalMap: terracottaVelvetTex.normal,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughness: 0.74,
      metalness: 0.0,
      sheen: 0.78,
      sheenRoughness: 0.44,
      sheenColor: new THREE.Color('#e6b68a'),
    }),
  );

  // Rich crimson-red velvet for House 02 sofa, dining chairs & bed textiles
  const velvetCrimson = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: crimsonVelvetTex.map,
      normalMap: crimsonVelvetTex.normal,
      normalScale: new THREE.Vector2(0.76, 0.76),
      roughness: 0.72,
      metalness: 0.0,
      sheen: 0.86,
      sheenRoughness: 0.42,
      sheenColor: new THREE.Color('#e04f56'),
      envMapIntensity: 0.62,
    }),
  );

  const leatherCognac = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#8e5a34'),
      normalMap: leatherNormal,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughness: 0.42,
      metalness: 0.02,
      clearcoat: 0.24,
      clearcoatRoughness: 0.36,
    }),
  );

  const rugWoven = trackMat(
    new THREE.MeshStandardMaterial({
      map: rugTex.map,
      normalMap: rugTex.normal,
      normalScale: new THREE.Vector2(0.88, 0.88),
      roughness: 0.96,
      metalness: 0.0,
    }),
  );

  // Ornate Crimson-Cream-Gold Persian/Medallion Area Rug exclusively for House 02
  const [cRug2, ctxR2] = makeCanvas(512, 512);
  ctxR2.fillStyle = '#5e1419';
  ctxR2.fillRect(0, 0, 512, 512);
  // Outer ornate cream & gold borders
  ctxR2.strokeStyle = '#d4a652';
  ctxR2.lineWidth = 14;
  ctxR2.strokeRect(20, 20, 472, 472);
  ctxR2.fillStyle = '#ede0c7';
  ctxR2.fillRect(42, 42, 428, 428);
  ctxR2.fillStyle = '#6c181d';
  ctxR2.fillRect(72, 72, 368, 368);
  ctxR2.strokeStyle = '#d9ae5a';
  ctxR2.lineWidth = 6;
  ctxR2.strokeRect(86, 86, 340, 340);
  // Corner diamond rosettes
  ctxR2.fillStyle = '#e5be70';
  [
    [118, 118],
    [394, 118],
    [118, 394],
    [394, 394],
  ].forEach(([dx, dy]) => {
    ctxR2.beginPath();
    ctxR2.moveTo(dx, dy - 26);
    ctxR2.lineTo(dx + 26, dy);
    ctxR2.lineTo(dx, dy + 26);
    ctxR2.lineTo(dx - 26, dy);
    ctxR2.closePath();
    ctxR2.fill();
  });
  // Central floral medallion
  ctxR2.fillStyle = '#ead9ba';
  ctxR2.beginPath();
  ctxR2.moveTo(256, 136);
  ctxR2.lineTo(356, 256);
  ctxR2.lineTo(256, 376);
  ctxR2.lineTo(156, 256);
  ctxR2.closePath();
  ctxR2.fill();
  ctxR2.strokeStyle = '#c89a46';
  ctxR2.lineWidth = 6;
  ctxR2.stroke();
  ctxR2.fillStyle = '#7d1c22';
  ctxR2.beginPath();
  ctxR2.arc(256, 256, 54, 0, Math.PI * 2);
  ctxR2.fill();
  ctxR2.fillStyle = '#e2b862';
  ctxR2.beginPath();
  ctxR2.arc(256, 256, 24, 0, Math.PI * 2);
  ctxR2.fill();
  const rugOrnateTex = trackTex(configureTex(cRug2, 1, 1, true, maxAniso));
  const rugOrnateCrimson = trackMat(
    new THREE.MeshStandardMaterial({
      map: rugOrnateTex,
      normalMap: rugTex.normal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  // House 03 Modern Charcoal & Silver-Cream Striped Woven Area Rug
  const [cRug3, ctxR3] = makeCanvas(512, 512);
  ctxR3.fillStyle = '#cbc9c4';
  ctxR3.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 8) {
    const band = Math.sin(y * 0.055) * 0.5 + 0.5;
    const tone = Math.round(115 + band * 95 + (y % 16 === 0 ? -28 : 0));
    ctxR3.fillStyle = `rgb(${tone},${tone},${tone - 3})`;
    ctxR3.fillRect(0, y, 512, 6);
  }
  ctxR3.strokeStyle = '#3b3e44';
  ctxR3.lineWidth = 10;
  ctxR3.strokeRect(14, 14, 484, 484);
  const rugCharcoalTex = trackTex(configureTex(cRug3, 1, 1, true, maxAniso));
  const rugCharcoalStriped = trackMat(
    new THREE.MeshStandardMaterial({
      map: rugCharcoalTex,
      normalMap: rugTex.normal,
      normalScale: new THREE.Vector2(0.84, 0.84),
      roughness: 0.95,
      metalness: 0.0,
    }),
  );

  // House 03 Deep Charcoal Slate Velvet Upholstery
  const velvetCharcoal = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#3c4047'),
      normalMap: linenWrinkleTex.normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.65,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color('#6f7580'),
    }),
  );

  // House 04 Warm Champagne-Gold / Caramel Velvet Upholstery
  const velvetGold = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#b68642'),
      normalMap: linenWrinkleTex.normal,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughness: 0.78,
      metalness: 0.02,
      sheen: 0.82,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color('#f0d49b'),
      envMapIntensity: 0.55,
    }),
  );

  // House 04 Warm Abstract Champagne-Sand-Gold Woven Area Rug (refined organic weave matching reference)
  const [cRug4, ctxR4] = makeCanvas(512, 512);
  ctxR4.fillStyle = '#ddd2be';
  ctxR4.fillRect(0, 0, 512, 512);
  // Subtle horizontal & vertical woven textile yarns
  for (let y = 0; y < 512; y += 4) {
    ctxR4.fillStyle = y % 8 === 0 ? 'rgba(130, 108, 78, 0.08)' : 'rgba(255, 250, 240, 0.09)';
    ctxR4.fillRect(0, y, 512, 2);
  }
  // Soft organic marbled abstract gold-taupe watercolor clouds across rug
  for (let i = 0; i < 28; i++) {
    const gx = ((i * 89 + 45) % 420) + 46;
    const gy = ((i * 113 + 38) % 420) + 46;
    const gr = 55 + (i % 4) * 28;
    const rg = ctxR4.createRadialGradient(gx, gy, 4, gx, gy, gr);
    if (i % 3 === 0) {
      rg.addColorStop(0, 'rgba(186, 146, 82, 0.28)');
      rg.addColorStop(1, 'rgba(186, 146, 82, 0)');
    } else if (i % 3 === 1) {
      rg.addColorStop(0, 'rgba(146, 126, 102, 0.24)');
      rg.addColorStop(1, 'rgba(146, 126, 102, 0)');
    } else {
      rg.addColorStop(0, 'rgba(246, 240, 228, 0.36)');
      rg.addColorStop(1, 'rgba(246, 240, 228, 0)');
    }
    ctxR4.fillStyle = rg;
    ctxR4.beginPath();
    ctxR4.arc(gx, gy, gr, 0, Math.PI * 2);
    ctxR4.fill();
  }
  // Crisp double taupe-gold woven border frame
  ctxR4.strokeStyle = '#b4925e';
  ctxR4.lineWidth = 6;
  ctxR4.strokeRect(14, 14, 484, 484);
  ctxR4.strokeStyle = 'rgba(120, 96, 66, 0.38)';
  ctxR4.lineWidth = 2;
  ctxR4.strokeRect(26, 26, 460, 460);
  const rugChampagneTex = trackTex(configureTex(cRug4, 1, 1, true, maxAniso));
  const rugChampagneGold = trackMat(
    new THREE.MeshStandardMaterial({
      map: rugChampagneTex,
      normalMap: rugTex.normal,
      normalScale: new THREE.Vector2(0.84, 0.84),
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.14,
    }),
  );

  // House 03 Large Square Glossy Dark Reddish-Brown Ceramic Floor Tiles (gạch bóng vuông to màu nâu đỏ đậm!)
  const [cTerra, ctxTerra] = makeCanvas(512, 512);
  const tilesPerSide = 2; // Large square tiles (~0.9m x 0.9m in world space)
  const tilePx = 512 / tilesPerSide;
  ctxTerra.fillStyle = '#33120c'; // Tight dark burgundy grout lines
  ctxTerra.fillRect(0, 0, 512, 512);
  for (let ty = 0; ty < tilesPerSide; ty++) {
    for (let tx = 0; tx < tilesPerSide; tx++) {
      const shade = ((tx * 7 + ty * 13) % 4) * 4 - 6;
      const r = 104 + shade;
      const g = 38 + Math.round(shade * 0.5);
      const b = 27 + Math.round(shade * 0.4);
      ctxTerra.fillStyle = `rgb(${r},${g},${b})`;
      ctxTerra.fillRect(tx * tilePx + 3, ty * tilePx + 3, tilePx - 6, tilePx - 6);
      // Subtle glossy ceramic glaze depth & natural mineral mottling
      const grad = ctxTerra.createLinearGradient(tx * tilePx, ty * tilePx, (tx + 1) * tilePx, (ty + 1) * tilePx);
      grad.addColorStop(0, 'rgba(180, 92, 66, 0.16)');
      grad.addColorStop(0.5, 'rgba(120, 44, 30, 0.06)');
      grad.addColorStop(1, 'rgba(42, 12, 8, 0.22)');
      ctxTerra.fillStyle = grad;
      ctxTerra.fillRect(tx * tilePx + 3, ty * tilePx + 3, tilePx - 6, tilePx - 6);
      // Delicate ceramic vein wisp
      ctxTerra.strokeStyle = 'rgba(195, 118, 92, 0.14)';
      ctxTerra.lineWidth = 2;
      ctxTerra.beginPath();
      ctxTerra.moveTo(tx * tilePx + 24, ty * tilePx + 40 + ty * 18);
      ctxTerra.bezierCurveTo(
        tx * tilePx + 100,
        ty * tilePx + 110,
        tx * tilePx + 165,
        ty * tilePx + 95,
        tx * tilePx + 225,
        ty * tilePx + 210,
      );
      ctxTerra.stroke();
    }
  }
  const terraMap = trackTex(configureTex(cTerra, 3.4, 4.4, true, maxAniso));
  const terraNormal = trackTex(heightCanvasToNormalTex(cTerra, 0.45, 3.4, 4.4, maxAniso));
  const terracottaFloorTile = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: terraMap,
      normalMap: terraNormal,
      normalScale: new THREE.Vector2(0.1, 0.1),
      roughness: 0.13,
      metalness: 0.04,
      clearcoat: 0.92,
      clearcoatRoughness: 0.07,
      envMapIntensity: 0.92,
    }),
  );

  // House 03 Matte Patterned Herringbone/Parquet Wood Flooring (gỗ lát có hoa văn, không bóng loáng!)
  const [cPatWood, ctxPW] = makeCanvas(512, 512);
  ctxPW.fillStyle = '#5a3a24';
  ctxPW.fillRect(0, 0, 512, 512);
  const cell = 128;
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const cx = gx * cell;
      const cy = gy * cell;
      const diag = (gx + gy) % 2 === 0;
      const strips = 4;
      const sw = cell / strips;
      for (let s = 0; s < strips; s++) {
        const shade = ((gx * 5 + gy * 7 + s * 11) % 5) * 6 - 12;
        const r = Math.max(60, Math.min(155, 114 + shade));
        const g = Math.max(38, Math.min(110, 74 + Math.round(shade * 0.7)));
        const b = Math.max(22, Math.min(72, 46 + Math.round(shade * 0.5)));
        ctxPW.fillStyle = `rgb(${r},${g},${b})`;
        if (diag) {
          ctxPW.fillRect(cx + s * sw + 1, cy + 1, sw - 2, cell - 2);
        } else {
          ctxPW.fillRect(cx + 1, cy + s * sw + 1, cell - 2, sw - 2);
        }
        // Subtle matte wood grain fibers
        ctxPW.strokeStyle = 'rgba(42, 24, 12, 0.22)';
        ctxPW.lineWidth = 1;
        for (let k = 0; k < 4; k++) {
          ctxPW.beginPath();
          if (diag) {
            ctxPW.moveTo(cx + s * sw + 4 + k * 7, cy + 2);
            ctxPW.lineTo(cx + s * sw + 5 + k * 7, cy + cell - 2);
          } else {
            ctxPW.moveTo(cx + 2, cy + s * sw + 4 + k * 7);
            ctxPW.lineTo(cx + cell - 2, cy + s * sw + 5 + k * 7);
          }
          ctxPW.stroke();
        }
      }
      // Decorative inlaid dark-wood parquet diamond border per tile
      ctxPW.strokeStyle = '#3a2214';
      ctxPW.lineWidth = 3;
      ctxPW.strokeRect(cx + 1.5, cy + 1.5, cell - 3, cell - 3);
      ctxPW.strokeStyle = 'rgba(182, 134, 82, 0.34)';
      ctxPW.lineWidth = 2;
      ctxPW.beginPath();
      ctxPW.moveTo(cx + cell / 2, cy + 12);
      ctxPW.lineTo(cx + cell - 12, cy + cell / 2);
      ctxPW.lineTo(cx + cell / 2, cy + cell - 12);
      ctxPW.lineTo(cx + 12, cy + cell / 2);
      ctxPW.closePath();
      ctxPW.stroke();
    }
  }
  const patWoodMap = trackTex(configureTex(cPatWood, 3.6, 4.6, true, maxAniso));
  const patWoodNormal = trackTex(heightCanvasToNormalTex(cPatWood, 0.55, 3.6, 4.6, maxAniso));
  const patternedWoodFloor = trackMat(
    new THREE.MeshStandardMaterial({
      map: patWoodMap,
      normalMap: patWoodNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.16,
    }),
  );

  // House 04 Bright Ivory-White Calacatta Gold Marble Floor with Bold Dramatic Gold & Grey Veins!
  const [cCalGold, ctxCG] = makeCanvas(512, 512);
  const imgCG = ctxCG.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const u = x / 512;
      const v = y / 512;
      const tileU = (u * 2) % 1;
      const tileV = (v * 2) % 1;
      const grout = tileU < 0.009 || tileV < 0.009 ? 1 : 0;
      const warp = fbm(u * 3.8 + 0.7, v * 3.8 + 1.9, 4) * 1.65;
      // Bold diagonal golden-amber primary vein
      const goldVein = Math.pow(Math.max(0, 1 - Math.abs(Math.sin((u * 2.4 + v * 2.1 + warp) * Math.PI))), 9.5);
      // Crisp secondary charcoal-grey branching vein
      const greyVein = Math.pow(Math.max(0, 1 - Math.abs(Math.sin((u * 3.9 - v * 2.8 + warp * 0.9) * Math.PI))), 11.5);
      // Soft mineral clouding
      const cloud = (fbm(u * 5.2 + 2.1, v * 5.2 + 0.4, 3) - 0.5) * 14;
      const idx = (y * 512 + x) * 4;
      const r = 247 + cloud - goldVein * 44 - greyVein * 68 - grout * 38;
      const g = 244 + cloud - goldVein * 76 - greyVein * 72 - grout * 38;
      const b = 238 + cloud - goldVein * 138 - greyVein * 74 - grout * 36;
      imgCG.data[idx] = Math.max(0, Math.min(255, r));
      imgCG.data[idx + 1] = Math.max(0, Math.min(255, g));
      imgCG.data[idx + 2] = Math.max(0, Math.min(255, b));
      imgCG.data[idx + 3] = 255;
    }
  }
  ctxCG.putImageData(imgCG, 0, 0);
  const calGoldMap = trackTex(configureTex(cCalGold, 3.0, 4.4, true, maxAniso));
  const calGoldNormal = trackTex(heightCanvasToNormalTex(cCalGold, 0.25, 3.0, 4.4, maxAniso));
  const calacattaGoldMarble = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: calGoldMap,
      normalMap: calGoldNormal,
      normalScale: new THREE.Vector2(0.08, 0.08),
      roughness: 0.26,
      metalness: 0.02,
      clearcoat: 0.38,
      clearcoatRoughness: 0.24,
      envMapIntensity: 0.36,
    }),
  );

  // House 04 Vibrant Lush Matte Emerald-Green Manicured Courtyard Lawn Grass (zero glossy sheen!)
  const [cLawn, ctxLawn] = makeCanvas(512, 512);
  const lawnImg = ctxLawn.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const n1 = fbm((x / 512) * 5.2 + 1.3, (y / 512) * 5.2 + 0.7, 4);
      const n2 = fbm((x / 512) * 14.0 + 3.1, (y / 512) * 14.0 + 2.4, 3);
      const idx = (y * 512 + x) * 4;
      lawnImg.data[idx] = Math.max(26, Math.min(125, Math.round(44 + n1 * 34 + (n2 - 0.5) * 20)));
      lawnImg.data[idx + 1] = Math.max(68, Math.min(176, Math.round(96 + n1 * 48 + (n2 - 0.5) * 26)));
      lawnImg.data[idx + 2] = Math.max(14, Math.min(72, Math.round(22 + n1 * 20 + (n2 - 0.5) * 12)));
      lawnImg.data[idx + 3] = 255;
    }
  }
  ctxLawn.putImageData(lawnImg, 0, 0);
  for (let i = 0; i < 9200; i++) {
    const gx = (i * 97 + (i % 17) * 13) % 512;
    const gy = (i * 151 + Math.floor(i / 512) * 37) % 512;
    const len = 5 + (i % 8);
    const lean = ((i % 7) - 3) * 1.15;
    ctxLawn.strokeStyle =
      i % 5 === 0
        ? '#65ab32'
        : i % 5 === 1
          ? '#4c8c24'
          : i % 5 === 2
            ? '#336716'
            : i % 5 === 3
              ? '#78be41'
              : '#3e781c';
    ctxLawn.lineWidth = 1.35;
    ctxLawn.beginPath();
    ctxLawn.moveTo(gx, gy);
    ctxLawn.lineTo(gx + lean, gy - len);
    ctxLawn.stroke();
  }
  const lawnMap = trackTex(configureTex(cLawn, 3.8, 5.2, true, maxAniso));
  const lawnNormal = trackTex(heightCanvasToNormalTex(cLawn, 0.92, 3.8, 5.2, maxAniso));
  const courtyardLawnGrass = trackMat(
    new THREE.MeshStandardMaterial({
      map: lawnMap,
      normalMap: lawnNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.97,
      metalness: 0.0,
      envMapIntensity: 0.08,
    }),
  );

  // House 04 Rich Warm Honey-Cedar Wood for Courtyard Slatted Pergola
  const [cCedar, ctxCedar] = makeCanvas(256, 256);
  ctxCedar.fillStyle = '#8b5229';
  ctxCedar.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const wave = Math.sin(y * 0.14) * 10 + Math.cos(y * 0.05) * 8;
    const r = Math.max(96, Math.min(176, 144 + wave));
    const g = Math.max(52, Math.min(112, 86 + wave * 0.6));
    const b = Math.max(24, Math.min(64, 44 + wave * 0.35));
    ctxCedar.fillStyle = `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
    ctxCedar.fillRect(0, y, 256, 2);
  }
  const cedarMap = trackTex(configureTex(cCedar, 1.5, 2.5, true, maxAniso));
  const pergolaCedarWood = trackMat(
    new THREE.MeshStandardMaterial({
      map: cedarMap,
      normalMap: walnut.normal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.68,
      metalness: 0.0,
      envMapIntensity: 0.24,
    }),
  );

  // House 04 Clean Natural Cream-Ivory Garden Stepping Stone Paver (ZERO black or dark edge border!)
  const [cPaver, ctxPaver] = makeCanvas(256, 256);
  ctxPaver.fillStyle = '#f2ede3';
  ctxPaver.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 460; i++) {
    const px = (i * 67) % 256;
    const py = (i * 103) % 256;
    ctxPaver.fillStyle = i % 3 === 0 ? 'rgba(208, 198, 180, 0.24)' : 'rgba(255, 253, 248, 0.36)';
    ctxPaver.fillRect(px, py, 14 + (i % 12), 5 + (i % 6));
  }
  // Delicate warm limestone mineral veins (no dark border!)
  ctxPaver.strokeStyle = 'rgba(186, 174, 154, 0.28)';
  ctxPaver.lineWidth = 1.8;
  ctxPaver.beginPath();
  ctxPaver.moveTo(18, 52);
  ctxPaver.bezierCurveTo(95, 108, 162, 84, 238, 182);
  ctxPaver.stroke();
  ctxPaver.strokeStyle = 'rgba(204, 190, 166, 0.24)';
  ctxPaver.lineWidth = 1.4;
  ctxPaver.beginPath();
  ctxPaver.moveTo(42, 206);
  ctxPaver.bezierCurveTo(114, 158, 168, 174, 226, 118);
  ctxPaver.stroke();
  const paverMap = trackTex(configureTex(cPaver, 1, 1, true, maxAniso));
  const paverNormal = trackTex(heightCanvasToNormalTex(cPaver, 0.38, 1, 1, maxAniso));
  const gardenSteppingStone = trackMat(
    new THREE.MeshStandardMaterial({
      map: paverMap,
      normalMap: paverNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.16,
    }),
  );

  // House 04 Matte Earthy-Brown Painted Flower Planter Masonry (sơn màu nâu đất ấm áp, tự nhiên!)
  const [cEarthPlanter, ctxEP] = makeCanvas(256, 256);
  ctxEP.fillStyle = '#784a31';
  ctxEP.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const ex = (i * 79) % 256;
    const ey = (i * 113) % 256;
    ctxEP.fillStyle =
      i % 3 === 0
        ? 'rgba(142, 91, 61, 0.24)'
        : i % 3 === 1
          ? 'rgba(98, 58, 37, 0.22)'
          : 'rgba(162, 108, 76, 0.18)';
    ctxEP.fillRect(ex, ey, 10 + (i % 14), 3 + (i % 5));
  }
  const earthPlanterMap = trackTex(configureTex(cEarthPlanter, 2.0, 1.2, true, maxAniso));
  const earthPlanterNormal = trackTex(heightCanvasToNormalTex(cEarthPlanter, 0.55, 2.0, 1.2, maxAniso));
  const earthyBrownPlanter = trackMat(
    new THREE.MeshStandardMaterial({
      map: earthPlanterMap,
      normalMap: earthPlanterNormal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughness: 0.88,
      metalness: 0.0,
      envMapIntensity: 0.15,
    }),
  );

  // Rich textured dark mulched planter soil for Courtyard Flower Planters
  const [cSoil, ctxSoil] = makeCanvas(256, 256);
  ctxSoil.fillStyle = '#332419';
  ctxSoil.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const sx = (i * 73) % 256;
    const sy = (i * 119) % 256;
    ctxSoil.fillStyle = i % 3 === 0 ? '#4d3726' : i % 3 === 1 ? '#241810' : '#5e4530';
    ctxSoil.fillRect(sx, sy, 3 + (i % 4), 2 + (i % 3));
  }
  const soilMap = trackTex(configureTex(cSoil, 2.5, 2.5, true, maxAniso));
  const soilNormal = trackTex(heightCanvasToNormalTex(cSoil, 0.9, 2.5, 2.5, maxAniso));
  const planterSoil = trackMat(
    new THREE.MeshStandardMaterial({
      map: soilMap,
      normalMap: soilNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.96,
      metalness: 0.0,
    }),
  );

  // House 03 & 04 Crisp White Carrara Quartz/Marble Stone for Kitchen Island, Dining Table & Countertops
  const carraraWhiteStone = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: calacattaMap,
      color: new THREE.Color('#fbfbfa'),
      normalMap: marble.normal,
      normalScale: new THREE.Vector2(0.05, 0.05),
      roughness: 0.22,
      metalness: 0.02,
      clearcoat: 0.48,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.6,
    }),
  );

  // House 03 Pale Dove-Grey Satin Upper Kitchen Cabinets
  const doveGreyCabinet = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c9cdd2'),
      roughness: 0.38,
      metalness: 0.05,
      envMapIntensity: 0.45,
    }),
  );

  // House 04 Warm Champagne-Beige Satin Kitchen Cabinetry
  const champagneCabinet = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d8c6aa'),
      roughness: 0.36,
      metalness: 0.04,
      envMapIntensity: 0.45,
    }),
  );

  const bedDuvet = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: duvetWrinkleTex.map,
      normalMap: duvetWrinkleTex.normal,
      normalScale: new THREE.Vector2(0.82, 0.82),
      roughness: 0.86,
      sheen: 0.55,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color('#ffffff'),
    }),
  );

  const bedThrow = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#7c6955'),
      normalMap: linenWrinkleTex.normal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.9,
      sheen: 0.52,
    }),
  );

  const curtainDrape = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: curtainTex.map,
      normalMap: curtainTex.normal,
      normalScale: new THREE.Vector2(0.76, 0.76),
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.68,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color('#fff4df'),
      side: THREE.DoubleSide,
    }),
  );

  const curtainSheer = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#fff6e8'),
      emissive: new THREE.Color('#ffdfad'),
      emissiveIntensity: 0.14,
      bumpMap: fabricBump,
      bumpScale: 0.022,
      roughness: 0.9,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
      sheen: 0.55,
      sheenColor: new THREE.Color('#fff9ef'),
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  // Detailed procedural garment textures with woven patterns + soft hanging drapery fold shading!
  const garmentSpecs: { bg: string; accent: string; style: 'stripe' | 'plaid' | 'floral' | 'rib' | 'herringbone' | 'dots' }[] = [
    { bg: '#265336', accent: '#3d7850', style: 'herringbone' }, // Emerald tailored blazer
    { bg: '#f1ebe0', accent: '#bfa584', style: 'stripe' }, // Ivory striped silk shirt
    { bg: '#7b2c32', accent: '#c9a66b', style: 'plaid' }, // Burgundy tartan tweed coat
    { bg: '#2d3b4e', accent: '#7b93b0', style: 'stripe' }, // Navy pinstripe dress shirt
    { bg: '#e8d7c5', accent: '#c87368', style: 'floral' }, // Floral cream sundress
    { bg: '#b47b54', accent: '#8c5a38', style: 'rib' }, // Camel ribbed cashmere knit
    { bg: '#384640', accent: '#d9ccb4', style: 'dots' }, // Sage polka silk blouse
    { bg: '#1e2736', accent: '#566985', style: 'plaid' }, // Midnight navy check suit
    { bg: '#c9888c', accent: '#f2d9da', style: 'dots' }, // Dusty rose satin blouse
    { bg: '#c2922b', accent: '#7a5812', style: 'rib' }, // Mustard gold ribbed sweater
    { bg: '#4e5938', accent: '#87946a', style: 'herringbone' }, // Olive wool trench coat
    { bg: '#2b2d30', accent: '#62666d', style: 'herringbone' }, // Charcoal tailored jacket
    { bg: '#5a1e2e', accent: '#a84a62', style: 'floral' }, // Deep wine silk dress
    { bg: '#5c6b78', accent: '#b7c7d4', style: 'plaid' }, // Slate grey windowpane shirt
  ];
  const garmentMaterials = garmentSpecs.map((spec) => {
    const [cg, ctxG] = makeCanvas(128, 128);
    ctxG.fillStyle = spec.bg;
    ctxG.fillRect(0, 0, 128, 128);
    ctxG.strokeStyle = spec.accent;
    ctxG.fillStyle = spec.accent;
    if (spec.style === 'stripe') {
      ctxG.lineWidth = 3;
      for (let x = 0; x < 128; x += 10) {
        ctxG.beginPath();
        ctxG.moveTo(x, 0);
        ctxG.lineTo(x, 128);
        ctxG.stroke();
      }
    } else if (spec.style === 'plaid') {
      ctxG.globalAlpha = 0.55;
      for (let i = 0; i < 128; i += 16) {
        ctxG.fillRect(i, 0, 4, 128);
        ctxG.fillRect(0, i, 128, 4);
      }
      ctxG.globalAlpha = 1;
    } else if (spec.style === 'floral') {
      for (let y = 12; y < 128; y += 24) {
        for (let x = 12; x < 128; x += 24) {
          const ox = x + ((y / 24) % 2) * 10;
          ctxG.fillStyle = spec.accent;
          ctxG.beginPath();
          ctxG.arc(ox, y, 4.5, 0, Math.PI * 2);
          ctxG.fill();
          ctxG.fillStyle = '#4e7a52';
          ctxG.fillRect(ox + 3, y + 2, 5, 2.5);
        }
      }
    } else if (spec.style === 'rib') {
      ctxG.lineWidth = 2;
      for (let x = 0; x < 128; x += 5) {
        ctxG.beginPath();
        ctxG.moveTo(x, 0);
        ctxG.lineTo(x, 128);
        ctxG.stroke();
      }
    } else if (spec.style === 'herringbone') {
      ctxG.lineWidth = 2;
      for (let y = 0; y < 128; y += 8) {
        for (let x = 0; x < 128; x += 16) {
          ctxG.beginPath();
          ctxG.moveTo(x, y + 6);
          ctxG.lineTo(x + 8, y);
          ctxG.lineTo(x + 16, y + 6);
          ctxG.stroke();
        }
      }
    } else {
      for (let y = 8; y < 128; y += 16) {
        for (let x = 8; x < 128; x += 16) {
          ctxG.beginPath();
          ctxG.arc(x + ((y / 16) % 2) * 8, y, 2.2, 0, Math.PI * 2);
          ctxG.fill();
        }
      }
    }
    // Soft vertical hanging drapery fold shading across garment
    const foldGrad = ctxG.createLinearGradient(0, 0, 128, 0);
    foldGrad.addColorStop(0.0, 'rgba(0,0,0,0.16)');
    foldGrad.addColorStop(0.25, 'rgba(255,255,255,0.08)');
    foldGrad.addColorStop(0.55, 'rgba(0,0,0,0.12)');
    foldGrad.addColorStop(0.82, 'rgba(255,255,255,0.07)');
    foldGrad.addColorStop(1.0, 'rgba(0,0,0,0.16)');
    ctxG.fillStyle = foldGrad;
    ctxG.fillRect(0, 0, 128, 128);

    const gTex = trackTex(configureTex(cg, 2, 2, true, maxAniso));
    return trackMat(
      new THREE.MeshStandardMaterial({
        map: gTex,
        normalMap: linenWrinkleTex.normal,
        normalScale: new THREE.Vector2(0.48, 0.48),
        roughness: 0.85,
        metalness: 0.0,
      }),
    );
  });

  const doorFauxWood = trackMat(
    new THREE.MeshStandardMaterial({
      map: doorFauxTex.map,
      normalMap: doorFauxTex.normal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.56,
      metalness: 0.02,
      envMapIntensity: 0.42,
    }),
  );

  // Rich carved dark reddish-brown mahogany door material for House 02's grand double entrance door
  const [cMah, ctxMah] = makeCanvas(512, 512);
  ctxMah.fillStyle = '#471a12';
  ctxMah.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 2) {
    const wave = Math.sin(x * 0.07) * 8 + Math.cos(x * 0.021) * 14;
    const tone = Math.sin((x + wave) * 0.19) * 14;
    const r = Math.max(38, Math.min(110, 74 + tone));
    const g = Math.max(12, Math.min(48, 25 + tone * 0.45));
    const b = Math.max(8, Math.min(34, 17 + tone * 0.35));
    ctxMah.fillStyle = `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
    ctxMah.fillRect(x, 0, 2, 512);
  }
  const mahTex = trackTex(configureTex(cMah, 1, 1.5, true, maxAniso));
  const mahoganyOrnateDoor = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: mahTex,
      normalMap: doorFauxTex.normal,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughness: 0.34,
      metalness: 0.05,
      clearcoat: 0.48,
      clearcoatRoughness: 0.24,
      envMapIntensity: 0.65,
    }),
  );

  const potWood = trackMat(
    new THREE.MeshStandardMaterial({
      map: potWoodTex.map,
      normalMap: potWoodTex.normal,
      normalScale: new THREE.Vector2(0.82, 0.82),
      roughness: 0.82,
      metalness: 0.0,
    }),
  );

  const potTerracotta = trackMat(
    new THREE.MeshStandardMaterial({
      map: potTerracottaTex.map,
      normalMap: potTerracottaTex.normal,
      normalScale: new THREE.Vector2(0.86, 0.86),
      roughness: 0.84,
      metalness: 0.0,
    }),
  );

  const potCeramic = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: potCeramicTex.map,
      normalMap: potCeramicTex.normal,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughness: 0.26,
      metalness: 0.04,
      clearcoat: 0.62,
      clearcoatRoughness: 0.16,
    }),
  );

  const ceramicWhite = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f7f6f2'),
      normalMap: ceramicNormal,
      normalScale: new THREE.Vector2(0.14, 0.14),
      roughness: 0.14,
      metalness: 0.0,
      clearcoat: 0.78,
      clearcoatRoughness: 0.09,
    }),
  );

  const ceramicOrnamental = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: ornamentalCeramicMap,
      normalMap: ceramicNormal,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughness: 0.15,
      metalness: 0.06,
      clearcoat: 0.82,
      clearcoatRoughness: 0.08,
    }),
  );

  const ceramicMatteDark = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#35383c'),
      normalMap: ceramicNormal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.62,
      metalness: 0.05,
    }),
  );

  const foliageDeep = trackMat(
    new THREE.MeshStandardMaterial({
      map: foliageDeepTex.map,
      normalMap: foliageDeepTex.normal,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughness: 0.62,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );

  const foliageBright = trackMat(
    new THREE.MeshStandardMaterial({
      map: foliageBrightTex.map,
      normalMap: foliageBrightTex.normal,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughness: 0.56,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );

  const barkWood = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#5a4635'),
      normalMap: walnut.normal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const waterPool = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1ea4b0'),
      normalMap: ceramicNormal,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.82,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    }),
  );

  const leafBladeDark = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: leafDarkTex.map,
      normalMap: leafDarkTex.normal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.42,
      clearcoatRoughness: 0.24,
      envMapIntensity: 0.75,
    }),
  );

  const leafBladeBright = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: leafBrightTex.map,
      normalMap: leafBrightTex.normal,
      normalScale: new THREE.Vector2(0.82, 0.82),
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.32,
      metalness: 0.0,
      clearcoat: 0.44,
      clearcoatRoughness: 0.22,
      envMapIntensity: 0.78,
    }),
  );

  return {
    marbleFloor,
    calacattaMarbleFloor,
    oakParquet,
    darkBedroomWood,
    glossyBlackWood,
    walnutWood,
    walnutDark,
    ebonyBlackWood,
    diningSwirlWood,
    teakDeck,
    plasterWall,
    champagnePlasterWall,
    plasterAccent,
    crimsonRoofTrim,
    concreteExterior,
    travertineTile,
    terrazzoKitchen,
    ceilingWhite,
    grassGround,
    stonePaver,
    perimeterStone,
    cobblestone,
    italianTerracottaWall,
    italianStoneWall,
    terracottaRoof,
    awningRed,
    awningGreen,
    brushedBrass,
    polishedGold,
    matteBlackMetal,
    stainlessSteel,
    chrome,
    architecturalGlass,
    frostedGlass,
    mirrorSurface,
    crystalPrism,
    reddishWoodBaseboard,
    linenCream,
    linenSand,
    velvetEmerald,
    velvetCrimson,
    velvetCharcoal,
    velvetGold,
    velvetTerracotta,
    leatherCognac,
    rugWoven,
    rugOrnateCrimson,
    rugCharcoalStriped,
    rugChampagneGold,
    terracottaFloorTile,
    patternedWoodFloor,
    calacattaGoldMarble,
    courtyardLawnGrass,
    pergolaCedarWood,
    gardenSteppingStone,
    earthyBrownPlanter,
    planterSoil,
    carraraWhiteStone,
    doveGreyCabinet,
    champagneCabinet,
    bedDuvet,
    bedThrow,
    curtainDrape,
    curtainSheer,
    garmentMaterials,
    doorFauxWood,
    mahoganyOrnateDoor,
    potWood,
    potTerracotta,
    potCeramic,
    ceramicWhite,
    ceramicOrnamental,
    ceramicMatteDark,
    foliageDeep,
    foliageBright,
    leafBladeDark,
    leafBladeBright,
    barkWood,
    waterPool,
    tvCanvas,
    tvTexture,
    pcCanvas,
    pcTexture,
    artTextures,
    artTexturesH2,
    artTexturesH3,
    artTexturesH4,
    contactShadowTex,
    lightHaloTex,
    createVolumetricBeamMat,
    isSharedMaterial: (() => {
      const matSet = new Set<THREE.Material>(materials);
      return (m: THREE.Material) => matSet.has(m);
    })(),
    isSharedTexture: (() => {
      const texSet = new Set<THREE.Texture>(textures);
      return (t: THREE.Texture) => texSet.has(t);
    })(),
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export interface TvMusicOverlayState {
  title: string;
  subtitle: string;
  mode: 'waves' | 'disc';
}

let activeTvMusicOverlay: TvMusicOverlayState | null = null;

export function setActiveTvMusicOverlay(state: TvMusicOverlayState | null): void {
  activeTvMusicOverlay = state;
}

export function getActiveTvMusicOverlay(): TvMusicOverlayState | null {
  return activeTvMusicOverlay;
}

/**
 * Generates a fresh, random, intricately blended procedural porcelain material
 * (albedo + normal relief) for each house's living room tea set (ấm chén pha trà).
 */
export function createBlendedTeaPorcelainMaterial(maxAniso = 8): {
  mat: THREE.MeshPhysicalMaterial;
  tex: THREE.CanvasTexture;
  normalTex: THREE.CanvasTexture;
  styleName: string;
} {
  const styles = [
    {
      name: 'Lam Ngọc Sen Mây',
      baseTop: '#fbfcfd',
      baseMid: '#eef4fa',
      baseBot: '#dbe8f5',
      primary: '#1d4f91',
      secondary: '#4b82c4',
      gold: '#d4ab5c',
      motif: 'lotus',
    },
    {
      name: 'Bích Ngọc Hoa Cúc Vàng',
      baseTop: '#f5faf6',
      baseMid: '#dfeee3',
      baseBot: '#c7dfd0',
      primary: '#2c6b56',
      secondary: '#5b9e84',
      gold: '#dfb45b',
      motif: 'chrysanthemum',
    },
    {
      name: 'Anh Đào Phấn Tuyết',
      baseTop: '#fffafb',
      baseMid: '#faecef',
      baseBot: '#f0d8df',
      primary: '#a3395b',
      secondary: '#d87a96',
      gold: '#cfa355',
      motif: 'blossom',
    },
    {
      name: 'Hoàng Kim Mẫu Đơn',
      baseTop: '#fffdf7',
      baseMid: '#f7efe0',
      baseBot: '#eadbc2',
      primary: '#8e2429',
      secondary: '#c75b46',
      gold: '#d9aa4e',
      motif: 'peony',
    },
    {
      name: 'Thanh Trúc Mặc Thủy',
      baseTop: '#f8faf8',
      baseMid: '#eaefe9',
      baseBot: '#d6dfd5',
      primary: '#294238',
      secondary: '#587a6b',
      gold: '#c8a15a',
      motif: 'bamboo',
    },
  ] as const;

  const chosen = styles[Math.floor(Math.random() * styles.length)];
  const [c, ctx] = makeCanvas(512, 256);
  const [hc, hctx] = makeCanvas(512, 256);

  // Smooth multi-stop translucent porcelain glaze gradient
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, chosen.baseTop);
  bg.addColorStop(0.55, chosen.baseMid);
  bg.addColorStop(1, chosen.baseBot);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, 512, 256);

  // Subtle blended celadon/cloud wash clouds
  for (let i = 0; i < 14; i++) {
    const cx = (i / 14) * 512 + Math.sin(i * 2.3) * 22;
    const cy = 70 + Math.cos(i * 1.7) * 55;
    const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 68);
    rg.addColorStop(0, `${chosen.secondary}26`);
    rg.addColorStop(0.6, `${chosen.primary}10`);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, cy, 68, 0, Math.PI * 2);
    ctx.fill();
  }

  // Delicate ice-crackle porcelain glaze micro-veins
  ctx.strokeStyle = 'rgba(130, 145, 160, 0.10)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 36; i++) {
    let px = (i * 47) % 512;
    let py = (i * 29) % 256;
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let s = 0; s < 4; s++) {
      px += (Math.sin(i * 3.1 + s) * 26);
      py += (Math.cos(i * 2.7 + s) * 22);
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Upper & lower gilded filigree borders with Greek-key / lotus scroll accents
  const drawFiligreeBand = (y: number, hBand: number) => {
    const gg = ctx.createLinearGradient(0, y, 0, y + hBand);
    gg.addColorStop(0, chosen.gold);
    gg.addColorStop(0.5, '#fff0c2');
    gg.addColorStop(1, chosen.gold);
    ctx.fillStyle = gg;
    ctx.fillRect(0, y, 512, hBand);

    hctx.fillStyle = '#a8a8a8';
    hctx.fillRect(0, y, 512, hBand);
  };
  drawFiligreeBand(14, 5);
  drawFiligreeBand(24, 2);
  drawFiligreeBand(230, 2);
  drawFiligreeBand(236, 6);

  // Flowing vine stem around vessel equator
  ctx.strokeStyle = chosen.primary;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let x = 0; x <= 512; x += 4) {
    const y = 132 + Math.sin((x / 512) * Math.PI * 6) * 24;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // 6 Hand-painted blended floral / bamboo medallions around circumference
  for (let m = 0; m < 6; m++) {
    const mx = 42 + m * 85;
    const my = 132 + Math.sin(((mx / 512) * Math.PI * 6)) * 18;

    // Soft ink-wash aura behind flower
    const halo = ctx.createRadialGradient(mx, my, 3, mx, my, 36);
    halo.addColorStop(0, `${chosen.primary}38`);
    halo.addColorStop(0.65, `${chosen.secondary}18`);
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, 36, 0, Math.PI * 2);
    ctx.fill();

    if (chosen.motif === 'bamboo') {
      // Ink-wash bamboo stalks & pointed leaves
      ctx.strokeStyle = chosen.primary;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(mx - 10, my + 34);
      ctx.quadraticCurveTo(mx - 4, my, mx + 6, my - 34);
      ctx.stroke();
      for (let lf = 0; lf < 5; lf++) {
        const ang = -0.7 + lf * 0.36;
        ctx.save();
        ctx.translate(mx, my - 6 + (lf % 2) * 14);
        ctx.rotate(ang);
        const lg = ctx.createLinearGradient(0, 0, 26, 0);
        lg.addColorStop(0, chosen.primary);
        lg.addColorStop(1, `${chosen.secondary}22`);
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.ellipse(13, 0, 13, 3.3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else {
      const petals = chosen.motif === 'chrysanthemum' ? 14 : chosen.motif === 'peony' ? 10 : 8;
      const pLen = chosen.motif === 'chrysanthemum' ? 23 : 20;
      const pWid = chosen.motif === 'chrysanthemum' ? 4.2 : 7.5;
      for (let p = 0; p < petals; p++) {
        const ang = (p / petals) * Math.PI * 2 + m * 0.25;
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(ang);
        const pg = ctx.createLinearGradient(2, 0, pLen, 0);
        pg.addColorStop(0, chosen.primary);
        pg.addColorStop(0.65, chosen.secondary);
        pg.addColorStop(1, chosen.baseTop);
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.ellipse(pLen * 0.55, 0, pLen * 0.5, pWid, 0, 0, Math.PI * 2);
        ctx.fill();

        // Fine gold outline vein
        ctx.strokeStyle = `${chosen.gold}aa`;
        ctx.lineWidth = 0.85;
        ctx.stroke();
        ctx.restore();

        // Subtle relief in height map
        hctx.save();
        hctx.translate(mx, my);
        hctx.rotate(ang);
        hctx.fillStyle = '#9a9a9a';
        hctx.beginPath();
        hctx.ellipse(pLen * 0.55, 0, pLen * 0.45, pWid * 0.8, 0, 0, Math.PI * 2);
        hctx.fill();
        hctx.restore();
      }
      // Gilded stamen center
      ctx.fillStyle = chosen.gold;
      ctx.beginPath();
      ctx.arc(mx, my, 4.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = configureTex(c, 1, 1, true, maxAniso);
  const normalTex = heightCanvasToNormalTex(hc, 0.85, 1, 1, maxAniso);
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
  });

  return { mat, tex, normalTex, styleName: chosen.name };
}

/** Draws dynamic animated screen content onto the 75" Smart OLED TV */
export function drawTvFrame(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  isOn: boolean,
  channel: number,
  time: number,
  houseTheme: HouseId = 'house_01',
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  if (!isOn && !activeTvMusicOverlay) {
    ctx.fillStyle = '#0d1014';
    ctx.fillRect(0, 0, w, h);
    // Subtle power standby LED indicator
    ctx.fillStyle = '#5c2828';
    ctx.beginPath();
    ctx.arc(w / 2, h - 10, 2.5, 0, Math.PI * 2);
    ctx.fill();
    texture.needsUpdate = true;
    return;
  }

  // Music Player Visualizer Mode: Animated Audio Spectrum Waves OR Slowly Rotating Vinyl/Gold Disc!
  if (activeTvMusicOverlay) {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0d111a');
    bg.addColorStop(0.5, '#171c2b');
    bg.addColorStop(1, '#0b0e14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (activeTvMusicOverlay.mode === 'waves') {
      // Multi-layered glowing harmonic sound waves + bottom spectrum bars
      const colors = ['#f5c26b', '#56ccf2', '#eb5757', '#bb6bd9'];
      colors.forEach((col, cIdx) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = cIdx === 0 ? 3.2 : 2.0;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 6) {
          const norm = x / w;
          const env = Math.sin(norm * Math.PI);
          const y =
            h * 0.52 +
            env *
              (Math.sin(norm * 14 + time * (3.4 + cIdx * 0.7) + cIdx) * (36 - cIdx * 5) +
                Math.cos(norm * 25 - time * (2.2 + cIdx * 0.5)) * 16);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      // Symmetrical EQ bars along lower deck
      const barCount = 32;
      const bw = (w - 96) / barCount;
      for (let b = 0; b < barCount; b++) {
        const bh =
          12 +
          Math.abs(Math.sin(time * 4.2 + b * 0.45) * Math.cos(time * 2.1 - b * 0.22)) * 58;
        ctx.fillStyle = b % 2 === 0 ? 'rgba(245, 194, 107, 0.82)' : 'rgba(86, 204, 242, 0.75)';
        ctx.fillRect(48 + b * bw, h - 24 - bh, bw - 3, bh);
      }
    } else {
      // Slowly rotating audiophile vinyl & gold master disc + gentle ambient ring pulse
      const cx = w * 0.34;
      const cy = h * 0.55;
      const pulse = 1 + Math.sin(time * 2.8) * 0.03;

      ctx.strokeStyle = 'rgba(245, 194, 107, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 96 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(time * 0.65); // Slow graceful turntable spin

      // Outer vinyl disc
      const dg = ctx.createRadialGradient(0, 0, 12, 0, 0, 86);
      dg.addColorStop(0, '#2b241d');
      dg.addColorStop(0.45, '#131519');
      dg.addColorStop(0.85, '#22262e');
      dg.addColorStop(1, '#0c0d10');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(0, 0, 86, 0, Math.PI * 2);
      ctx.fill();

      // Concentric micro-grooves + diagonal sheen highlight
      ctx.strokeStyle = 'rgba(240, 210, 150, 0.22)';
      ctx.lineWidth = 1.2;
      for (let r = 36; r <= 80; r += 7) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 240, 200, 0.09)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 85, -0.35, 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 85, Math.PI - 0.35, Math.PI + 0.35);
      ctx.closePath();
      ctx.fill();

      // Gold & crimson center record label
      ctx.fillStyle = '#a62c2b';
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f2c97d';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#f5d796';
      ctx.font = '700 8px sans-serif';
      ctx.fillText('HI-FI DISC', -20, -8);
      ctx.fillStyle = '#0d1014';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Right-side track info & gentle level bars
      ctx.fillStyle = '#f5d287';
      ctx.font = '700 20px sans-serif';
      ctx.fillText(activeTvMusicOverlay.title, w * 0.58, h * 0.44);
      ctx.fillStyle = 'rgba(225, 232, 245, 0.78)';
      ctx.font = '500 12px sans-serif';
      ctx.fillText(activeTvMusicOverlay.subtitle, w * 0.58, h * 0.53);

      for (let b = 0; b < 12; b++) {
        const bh = 10 + Math.abs(Math.sin(time * 3.6 + b * 0.6)) * 42;
        ctx.fillStyle = '#e8be6b';
        ctx.fillRect(w * 0.58 + b * 15, h * 0.76 - bh, 9, bh);
      }
    }

    // Header badge
    ctx.fillStyle = '#f6d48f';
    ctx.font = '600 13px sans-serif';
    ctx.fillText(
      `HI-FI AUDIO · ĐANG PHÁT: ${activeTvMusicOverlay.title.toUpperCase()}`,
      20,
      26,
    );
    texture.needsUpdate = true;
    return;
  }

  // Distinct cohesive TV content theme for House 02 (all TVs inside House 02 share this!)
  if (houseTheme === 'house_02') {
    if (channel === 0) {
      // Tuscan Crimson Coast Sunset
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3a1426');
      g.addColorStop(0.45, '#b83c32');
      g.addColorStop(0.64, '#f5c26b');
      g.addColorStop(0.65, '#3b1f1c');
      g.addColorStop(1, '#1a0c0a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const sunY = h * 0.56 + Math.sin(time * 0.45) * 4;
      ctx.fillStyle = '#ffe9b8';
      ctx.beginPath();
      ctx.arc(w * 0.5, sunY, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(30, 12, 12, 0.88)';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.65);
      ctx.quadraticCurveTo(w * 0.25, h * 0.52, w * 0.48, h * 0.65);
      ctx.quadraticCurveTo(w * 0.78, h * 0.54, w, h * 0.66);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,235,205,0.9)';
      ctx.font = '600 14px sans-serif';
      ctx.fillText('TUSCANY CINEMA · HOÀNG HÔN ĐỎ', 20, 28);
    } else if (channel === 1) {
      // Golden Jazz Vinyl Lounge
      ctx.fillStyle = '#1c1210';
      ctx.fillRect(0, 0, w, h);
      const vx = w * 0.34;
      const vy = h * 0.54;
      ctx.save();
      ctx.translate(vx, vy);
      ctx.rotate(time * 0.9);
      ctx.fillStyle = '#111111';
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(220,175,90,0.35)';
      ctx.lineWidth = 2;
      for (let r = 34; r < 70; r += 8) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#9e2626';
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5d27a';
      ctx.fillRect(-10, -3, 20, 6);
      ctx.restore();
      ctx.fillStyle = '#e5be70';
      for (let b = 0; b < 8; b++) {
        const bh = 24 + Math.abs(Math.sin(time * 4.5 + b * 0.9)) * 78;
        ctx.fillRect(w * 0.58 + b * 22, h * 0.72 - bh, 12, bh);
      }
      ctx.fillStyle = 'rgba(255,225,165,0.9)';
      ctx.font = '600 14px sans-serif';
      ctx.fillText('MILANO JAZZ LOUNGE · ĐĨA THAN VÀNG', 20, 28);
    } else {
      // Italian Opera Gallery Showcase
      ctx.fillStyle = '#261414';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#dca94e';
      ctx.lineWidth = 4;
      ctx.strokeRect(48, 42, w - 96, h - 84);
      ctx.fillStyle = '#f5e6cc';
      ctx.fillRect(88, 68, w - 176, h - 136);
      ctx.fillStyle = '#8f1f24';
      ctx.beginPath();
      ctx.arc(w * 0.5 + Math.sin(time * 0.5) * 12, h * 0.5, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,232,190,0.9)';
      ctx.font = '600 14px sans-serif';
      ctx.fillText('OPERA GALLERY · NGHỆ THUẬT Ý', 20, 28);
    }
    texture.needsUpdate = true;
    return;
  }

  // Distinct cohesive TV content theme for House 03 (Nordic Architecture / Monochrome Rain / Modern Skyline)
  if (houseTheme === 'house_03') {
    if (channel === 0) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1e242b');
      g.addColorStop(0.55, '#46525e');
      g.addColorStop(1, '#12161b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Minimalist glass pavilion silhouette with warm interior glow
      ctx.fillStyle = '#0f1216';
      ctx.fillRect(72, 118, 368, 125);
      ctx.fillStyle = '#f2cfa0';
      ctx.fillRect(92, 138, 140, 88);
      ctx.fillRect(252, 138, 168, 88);
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.font = '600 14px sans-serif';
      ctx.fillText('NORDIC DESIGN · KIẾN TRÚC HIỆN ĐẠI', 20, 28);
    } else if (channel === 1) {
      ctx.fillStyle = '#181c22';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(180,210,235,0.45)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 34; i++) {
        const rx = ((i * 37 + time * 45) % w);
        const ry = ((i * 53 + time * 140) % h);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + 18);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(235,240,245,0.88)';
      ctx.font = '600 14px sans-serif';
      ctx.fillText('LOFT RAIN AMBIENCE · THƯ GIÃN TỐI GIẢN', 20, 28);
    } else {
      ctx.fillStyle = '#11151c';
      ctx.fillRect(0, 0, w, h);
      const heights = [95, 140, 110, 175, 125, 160, 105, 145, 90];
      heights.forEach((bh, idx) => {
        const bx = 34 + idx * 50;
        ctx.fillStyle = '#1e2633';
        ctx.fillRect(bx, h - bh, 38, bh);
        ctx.fillStyle = (Math.floor(time * 2 + idx) % 2 === 0) ? '#f0c97d' : '#8ec4e8';
        for (let wy = h - bh + 12; wy < h - 18; wy += 16) {
          ctx.fillRect(bx + 7, wy, 8, 6);
          ctx.fillRect(bx + 22, wy, 8, 6);
        }
      });
      ctx.fillStyle = 'rgba(235,240,245,0.88)';
      ctx.font = '600 14px sans-serif';
      ctx.fillText('METROPOLIS NIGHT · THÀNH PHỐ ĐÊM 4K', 20, 28);
    }
    texture.needsUpdate = true;
    return;
  }

  // Distinct cohesive TV content theme for House 04 (Mediterranean Courtyard / Golden Dunes / Champagne Botanical)
  if (houseTheme === 'house_04') {
    if (channel === 0) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#5a3f28');
      g.addColorStop(0.45, '#cfa062');
      g.addColorStop(0.66, '#f6e1b8');
      g.addColorStop(1, '#3b2817');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Sweeping golden desert dunes
      ctx.fillStyle = '#9a6b39';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.68);
      ctx.quadraticCurveTo(w * 0.32, h * 0.48 + Math.sin(time * 0.4) * 5, w * 0.62, h * 0.68);
      ctx.quadraticCurveTo(w * 0.85, h * 0.56, w, h * 0.65);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,248,232,0.92)';
      ctx.font = '600 14px sans-serif';
      ctx.fillText('GOLDEN DUNES · THƯ GIÃN ÁNH VÀNG 4K', 20, 28);
    } else if (channel === 1) {
      ctx.fillStyle = '#1f2b1e';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) {
        const bx = 48 + i * 52;
        const sway = Math.sin(time * 1.4 + i * 0.7) * 8;
        ctx.strokeStyle = '#73a858';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(bx, h);
        ctx.quadraticCurveTo(bx + sway, h * 0.52, bx + sway * 1.4, h * 0.18);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(242,248,230,0.9)';
      ctx.font = '600 14px sans-serif';
      ctx.fillText('BOTANICAL COURTYARD · VƯỜN XANH YÊN TĨNH', 20, 28);
    } else {
      ctx.fillStyle = '#241c15';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#e5c17b';
      ctx.lineWidth = 3;
      for (let r = 30; r <= 120; r += 28) {
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.54, r + Math.sin(time * 1.2 + r) * 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(250,235,205,0.9)';
      ctx.font = '600 14px sans-serif';
      ctx.fillText('CHAMPAGNE LOUNGE · ÂM THANH THIỀN', 20, 28);
    }
    texture.needsUpdate = true;
    return;
  }

  if (channel === 0) {
    // Channel 1: Golden Ocean Horizon Sunset
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1e3557');
    grad.addColorStop(0.45, '#c96f4a');
    grad.addColorStop(0.62, '#f2b86d');
    grad.addColorStop(0.63, '#1e384b');
    grad.addColorStop(1, '#0e1d2b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Sun reflection shimmer
    const sunY = h * 0.52 + Math.sin(time * 0.4) * 4;
    ctx.fillStyle = '#fff0cc';
    ctx.beginPath();
    ctx.arc(w * 0.5, sunY, 34, 0, Math.PI * 2);
    ctx.fill();

    // Water shimmer lines
    ctx.fillStyle = 'rgba(255, 224, 155, 0.45)';
    for (let i = 0; i < 14; i++) {
      const y = h * 0.65 + i * 7;
      const shimmerW = 70 - i * 3 + Math.sin(time * 3 + i) * 14;
      ctx.fillRect(w * 0.5 - shimmerW / 2 + Math.cos(time * 2 + i) * 6, y, shimmerW, 2.5);
    }

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '600 14px sans-serif';
    ctx.fillText('VILLA AMBIENT · HOÀNG HÔN BIỂN', 20, 28);
  } else if (channel === 1) {
    // Channel 2: Cozy Hearth Fireplace
    ctx.fillStyle = '#180d0a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) {
      const fx = w * 0.25 + (i / 11) * (w * 0.5);
      const fh = 75 + Math.sin(time * 7 + i * 1.3) * 32 + Math.cos(time * 11 + i) * 18;
      const g = ctx.createRadialGradient(fx, h - 30, 8, fx, h - 30 - fh * 0.4, fh);
      g.addColorStop(0, 'rgba(255, 240, 170, 0.95)');
      g.addColorStop(0.4, 'rgba(245, 130, 35, 0.7)');
      g.addColorStop(1, 'rgba(180, 30, 10, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(fx, h - 35 - fh * 0.25, 36, fh * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#382115';
    ctx.fillRect(w * 0.22, h - 32, w * 0.56, 16);
    ctx.fillStyle = 'rgba(255,235,205,0.85)';
    ctx.font = '600 14px sans-serif';
    ctx.fillText('LÒ SƯỞI ẤM ÁP · 4K HDR', 20, 28);
  } else {
    // Channel 3: Architectural Blueprint Showcase
    ctx.fillStyle = '#102030';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(120, 195, 240, 0.16)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < w; gx += 24) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 0; gy < h; gy += 24) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }
    ctx.strokeStyle = '#7cd4ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(70, 48, 372, 192);
    ctx.strokeRect(70, 48, 120, 96);
    ctx.strokeRect(70, 144, 120, 96);
    ctx.strokeRect(330, 48, 112, 192);
    ctx.strokeRect(190, 48, 140, 88);

    const pulseX = 70 + ((time * 55) % 372);
    ctx.strokeStyle = 'rgba(250, 210, 120, 0.7)';
    ctx.beginPath();
    ctx.moveTo(pulseX, 44);
    ctx.lineTo(pulseX, 244);
    ctx.stroke();

    ctx.fillStyle = '#d7effc';
    ctx.font = '600 13px monospace';
    ctx.fillText('VILLA LUMIÈRE · MẶT BẰNG KIẾN TRÚC 1:100', 22, 26);
  }

  texture.needsUpdate = true;
}

/** Draws dynamic 3D architectural CAD screen for the Study Desktop Monitor */
export function drawPcFrame(
  canvas: HTMLCanvasElement,
  texture: THREE.CanvasTexture,
  isOn: boolean,
  time: number,
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  if (!isOn) {
    ctx.fillStyle = '#0c0f13';
    ctx.fillRect(0, 0, w, h);
    texture.needsUpdate = true;
    return;
  }

  ctx.fillStyle = '#181c22';
  ctx.fillRect(0, 0, w, h);

  // CAD Top bar
  ctx.fillStyle = '#232933';
  ctx.fillRect(0, 0, w, 26);
  ctx.fillStyle = '#d4aa63';
  ctx.font = '600 11px monospace';
  ctx.fillText('ARCHI-STUDIO 3D  |  VILLA LUMIERE.BLEND', 14, 17);

  // Left viewport grid & rotating wireframe house
  ctx.fillStyle = '#14181e';
  ctx.fillRect(10, 34, 340, 210);
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.moveTo(10 + i * 30, 34);
    ctx.lineTo(10 + i * 30, 244);
    ctx.stroke();
  }

  // Wireframe isometric villa projection
  const cx = 180;
  const cy = 148;
  const rot = time * 0.5;
  const pts: [number, number, number][] = [
    [-65, -24, -40],
    [65, -24, -40],
    [65, -24, 40],
    [-65, -24, 40],
    [-65, 28, -40],
    [65, 28, -40],
    [65, 28, 40],
    [-65, 28, 40],
  ];
  const proj = pts.map(([x, y, z]) => {
    const rx = x * Math.cos(rot) - z * Math.sin(rot);
    const rz = x * Math.sin(rot) + z * Math.cos(rot);
    return [cx + rx * 1.15, cy - y * 1.15 + rz * 0.38];
  });
  const edges = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  ctx.strokeStyle = '#6ec8ff';
  ctx.lineWidth = 1.6;
  edges.forEach(([a, b]) => {
    ctx.beginPath();
    ctx.moveTo(proj[a][0], proj[a][1]);
    ctx.lineTo(proj[b][0], proj[b][1]);
    ctx.stroke();
  });

  // Right inspector panel
  ctx.fillStyle = '#202630';
  ctx.fillRect(360, 34, 142, 210);
  ctx.fillStyle = '#b9c4d0';
  ctx.font = '500 10px monospace';
  const rows = [
    'SHADER: PRINCIPLED',
    'ROUGHNESS: 0.14',
    'CLEARCOAT: 0.45',
    'SUN ELEV: 34.2°',
    'EXPOSURE: 1.10',
    'ROOMS: 6 ZONES',
  ];
  rows.forEach((txt, idx) => {
    ctx.fillText(txt, 370, 58 + idx * 24);
  });

  texture.needsUpdate = true;
}
