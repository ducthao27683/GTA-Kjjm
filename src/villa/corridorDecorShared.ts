import * as THREE from 'three';

/**
 * X positions along Z = 0 for the center row of luxury black-pedestal botanical planters
 * down the Floor 4 Penthouse Corridor (staggered cleanly away from apartment doorways at X = -8.2, +0.8, +9.8).
 */
export const FLOOR4_CENTER_PLANTER_XS = [-10.9, -6.4, -1.9, 2.6, 7.1, 11.6, 16.1] as const;

/**
 * Generates a high-resolution repeating runner carpet texture featuring a rich royal burgundy
 * velvet field framed on both sides by ornate classical 24K gold borders (Greek-key & baroque acanthus scrolls).
 */
export function createClassicalGoldBorderCarpetTexture(repeatX = 11): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // 1. Deep royal burgundy-crimson woven velvet pile base
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#3a0b13');
  bg.addColorStop(0.16, '#581320');
  bg.addColorStop(0.5, '#661726');
  bg.addColorStop(0.84, '#581320');
  bg.addColorStop(1, '#3a0b13');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle velvet weave micro-texture
  for (let y = 0; y < h; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255, 225, 180, 0.025)' : 'rgba(12, 2, 5, 0.08)';
    ctx.fillRect(0, y, w, 2);
  }
  for (let x = 0; x < w; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? 'rgba(255, 210, 140, 0.02)' : 'rgba(15, 3, 6, 0.05)';
    ctx.fillRect(x, 0, 2, h);
  }

  // Gold metallic gradient brush for classical borders
  const goldGradTop = ctx.createLinearGradient(0, 0, 0, 118);
  goldGradTop.addColorStop(0, '#cfa043');
  goldGradTop.addColorStop(0.35, '#fef08a');
  goldGradTop.addColorStop(0.65, '#e5b857');
  goldGradTop.addColorStop(1, '#b68428');

  const goldGradBot = ctx.createLinearGradient(0, h - 118, 0, h);
  goldGradBot.addColorStop(0, '#b68428');
  goldGradBot.addColorStop(0.35, '#e5b857');
  goldGradBot.addColorStop(0.65, '#fef08a');
  goldGradBot.addColorStop(1, '#cfa043');

  // Helper to draw one full-width ornate classical gold border strip (mirrored for top & bottom)
  const drawClassicalBorderBand = (flipY: boolean) => {
    ctx.save();
    if (flipY) {
      ctx.translate(0, h);
      ctx.scale(1, -1);
    }

    // Dark crimson-ebony guard band behind gold scrollwork for high contrast
    ctx.fillStyle = 'rgba(26, 5, 9, 0.72)';
    ctx.fillRect(0, 6, w, 102);

    // Outer solid 24K gold satin edging & double rules
    ctx.fillStyle = '#f5d07a';
    ctx.fillRect(0, 4, w, 8);
    ctx.fillStyle = '#b88628';
    ctx.fillRect(0, 12, w, 3);

    // Classical Greek-Key Meander sub-band (y = 18..38)
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 3.2;
    const keyStep = 64;
    for (let kx = 0; kx < w; kx += keyStep) {
      ctx.beginPath();
      ctx.moveTo(kx, 37);
      ctx.lineTo(kx, 20);
      ctx.lineTo(kx + 46, 20);
      ctx.lineTo(kx + 46, 32);
      ctx.lineTo(kx + 18, 32);
      ctx.lineTo(kx + 18, 25);
      ctx.lineTo(kx + 34, 25);
      ctx.moveTo(kx + 46, 37);
      ctx.lineTo(kx + keyStep, 37);
      ctx.stroke();
    }

    // Divider rule between Greek-key and Baroque Acanthus Scroll band
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 42, w, 2.5);

    // Ornate Baroque Acanthus S-Scroll & Fleur-de-Lis Palmette Band (y = 47..96)
    const motifW = 128;
    for (let mx = 0; mx < w; mx += motifW) {
      const cx = mx + motifW * 0.5;
      const cy = 71;

      // Drop shadow for embossed gold depth
      for (const pass of ['shadow', 'gold'] as const) {
        ctx.save();
        if (pass === 'shadow') {
          ctx.translate(2, 2.5);
          ctx.strokeStyle = 'rgba(18, 4, 6, 0.82)';
          ctx.fillStyle = 'rgba(18, 4, 6, 0.82)';
        } else {
          ctx.strokeStyle = goldGradTop;
          ctx.fillStyle = '#fef08a';
        }

        // Left & Right S-curve Baroque Scrolls
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        for (const dir of [-1, 1] as const) {
          ctx.beginPath();
          ctx.moveTo(cx + dir * 10, cy + 8);
          ctx.bezierCurveTo(
            cx + dir * 24,
            cy - 22,
            cx + dir * 52,
            cy - 18,
            cx + dir * 54,
            cy + 4
          );
          ctx.bezierCurveTo(
            cx + dir * 55,
            cy + 18,
            cx + dir * 36,
            cy + 20,
            cx + dir * 34,
            cy + 7
          );
          ctx.stroke();

          // Secondary leaf curl
          ctx.lineWidth = 3.0;
          ctx.beginPath();
          ctx.moveTo(cx + dir * 26, cy - 4);
          ctx.quadraticCurveTo(cx + dir * 38, cy - 21, cx + dir * 58, cy - 15);
          ctx.stroke();
        }

        // Central Royal Palmette / Fleur-de-lis Crown
        ctx.beginPath();
        ctx.moveTo(cx, cy - 21);
        ctx.quadraticCurveTo(cx + 11, cy - 6, cx, cy + 16);
        ctx.quadraticCurveTo(cx - 11, cy - 6, cx, cy - 21);
        ctx.fill();

        // Connecting diamond jewel at motif seam
        ctx.beginPath();
        ctx.moveTo(mx, cy - 9);
        ctx.lineTo(mx + 8, cy);
        ctx.lineTo(mx, cy + 9);
        ctx.lineTo(mx - 8, cy);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }
    }

    // Inner gold fillet + pearl-gold beaded border (y = 100..114)
    ctx.fillStyle = '#f5d07a';
    ctx.fillRect(0, 100, w, 4);
    ctx.fillStyle = '#fef08a';
    for (let bx = 8; bx < w; bx += 16) {
      ctx.beginPath();
      ctx.arc(bx, 111, 3.1, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  drawClassicalBorderBand(false);
  drawClassicalBorderBand(true);

  // 3. Subtle Classical Gold Damask Medallions woven down the center burgundy field
  const medStep = 256;
  for (let mx = medStep * 0.5; mx < w; mx += medStep) {
    const cy = h * 0.5;
    ctx.strokeStyle = 'rgba(245, 208, 122, 0.24)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(mx, cy - 58);
    ctx.quadraticCurveTo(mx + 34, cy - 28, mx + 68, cy);
    ctx.quadraticCurveTo(mx + 34, cy + 28, mx, cy + 58);
    ctx.quadraticCurveTo(mx - 34, cy + 28, mx - 68, cy);
    ctx.quadraticCurveTo(mx - 34, cy - 28, mx, cy - 58);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.30)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(mx, cy, 24, 0, Math.PI * 2);
    ctx.stroke();

    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(mx + Math.cos(a) * 34, cy + Math.sin(a) * 34, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an extra-large, ultra-legible high-contrast luxury apartment room number sign texture
 * ("Bảng hiệu số phòng cần làm to, rõ nhìn hơn": e.g. 401..406).
 */
export function createLargeRoomPlaqueTexture(code: string): THREE.CanvasTexture {
  const w = 640;
  const h = 384;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Deep obsidian-onyx background for maximum contrast
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 24, w * 0.5, h * 0.5, w * 0.62);
  bg.addColorStop(0, '#221c15');
  bg.addColorStop(0.65, '#120f0c');
  bg.addColorStop(1, '#080706');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Bold outer 24K gold frame + inner classical corner-accented border
  ctx.strokeStyle = '#f6d365';
  ctx.lineWidth = 16;
  ctx.strokeRect(12, 12, w - 24, h - 24);

  ctx.strokeStyle = '#d4a338';
  ctx.lineWidth = 4;
  ctx.strokeRect(32, 32, w - 64, h - 64);

  // Classical gold corner flourishes
  const corners = [
    [42, 42, 1, 1],
    [w - 42, 42, -1, 1],
    [42, h - 42, 1, -1],
    [w - 42, h - 42, -1, -1]
  ] as const;
  ctx.fillStyle = '#fde68a';
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.arc(cx + sx * 8, cy + sy * 8, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp top crown label
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f5d07a';
  ctx.font = '800 28px "Georgia", serif';
  ctx.fillText('✦ ROYAL SUITE ✦', w * 0.5, 74);

  // Giant, crystal-clear room number digits ("401".."406")
  ctx.save();
  ctx.shadowColor = 'rgba(253, 224, 71, 0.65)';
  ctx.shadowBlur = 22;
  const numGrad = ctx.createLinearGradient(0, 115, 0, 320);
  numGrad.addColorStop(0, '#ffffff');
  numGrad.addColorStop(0.45, '#fef9c3');
  numGrad.addColorStop(1, '#f5c451');
  ctx.font = '900 206px "Georgia", "Times New Roman", serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#3b2606';
  ctx.strokeText(code, w * 0.5, 228);
  ctx.fillStyle = numGrad;
  ctx.fillText(code, w * 0.5, 228);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates multi-tone shaded & veined botanical leaf color + bump textures
 * ("lá cây blend chi tiết": emerald-to-jade-to-sunlit-lime gradient, crisp midrib & lateral veins).
 */
export function createBlendedLeafTextures(): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;
  const cCol = document.createElement('canvas');
  cCol.width = w;
  cCol.height = h;
  const ctx = cCol.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = w;
  cBump.height = h;
  const btx = cBump.getContext('2d')!;

  // Rich longitudinal leaf chlorophyll gradient (base -> mid -> sunlit tip)
  const baseGrad = ctx.createLinearGradient(0, h, 0, 0);
  baseGrad.addColorStop(0, '#12381e');
  baseGrad.addColorStop(0.28, '#1d5b2e');
  baseGrad.addColorStop(0.68, '#2f7f3e');
  baseGrad.addColorStop(0.92, '#4ea348');
  baseGrad.addColorStop(1, '#6ec052');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Lateral center-to-margin shading blend (brighter center rib, lush deep green margins)
  const sideGrad = ctx.createLinearGradient(0, 0, w, 0);
  sideGrad.addColorStop(0, 'rgba(9, 32, 16, 0.36)');
  sideGrad.addColorStop(0.22, 'rgba(36, 98, 46, 0.08)');
  sideGrad.addColorStop(0.5, 'rgba(170, 232, 118, 0.22)');
  sideGrad.addColorStop(0.78, 'rgba(36, 98, 46, 0.08)');
  sideGrad.addColorStop(1, 'rgba(9, 32, 16, 0.36)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, w, h);

  btx.fillStyle = '#7c7c7c';
  btx.fillRect(0, 0, w, h);

  // Central midrib vein (tapering from base y=h to tip y=0)
  for (const [tCtx, stroke, wBase] of [
    [ctx, 'rgba(196, 240, 136, 0.82)', 7.5],
    [btx, '#d8d8d8', 8.5]
  ] as const) {
    tCtx.strokeStyle = stroke;
    tCtx.lineCap = 'round';
    for (let s = 0; s < 16; s++) {
      const y0 = h - (s / 16) * h;
      const y1 = h - ((s + 1) / 16) * h;
      tCtx.lineWidth = Math.max(1.2, wBase * (1 - s / 17));
      tCtx.beginPath();
      tCtx.moveTo(w * 0.5, y0);
      tCtx.lineTo(w * 0.5, y1);
      tCtx.stroke();
    }
  }

  // Feathered curved lateral secondary & tertiary veins
  const veinPairs = 15;
  for (let i = 1; i <= veinPairs; i++) {
    const t = i / (veinPairs + 1);
    const yStart = h * (1 - t * 0.92);
    const yEnd = yStart - 46 * (1 - t * 0.35);

    for (const dir of [-1, 1] as const) {
      ctx.strokeStyle = 'rgba(178, 228, 118, 0.48)';
      ctx.lineWidth = Math.max(1.1, 2.8 * (1 - t * 0.5));
      ctx.beginPath();
      ctx.moveTo(w * 0.5, yStart);
      ctx.quadraticCurveTo(w * 0.5 + dir * 68, yStart - 12, w * 0.5 + dir * 122, yEnd);
      ctx.stroke();

      btx.strokeStyle = '#b4b4b4';
      btx.lineWidth = Math.max(1.2, 3.2 * (1 - t * 0.5));
      btx.beginPath();
      btx.moveTo(w * 0.5, yStart);
      btx.quadraticCurveTo(w * 0.5 + dir * 68, yStart - 12, w * 0.5 + dir * 122, yEnd);
      btx.stroke();
    }
  }

  const colorMap = new THREE.CanvasTexture(cCol);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(cBump);
  return { colorMap, bumpMap };
}

/**
 * Builds a 3D Blender-style sculpted tropical leaf blade geometry:
 * - Graceful petiole stem transitioning into an arched, V-cupped broad botanical leaf with wavy margins.
 */
export function createSculptedTropicalLeafGeometry(
  length = 0.52,
  maxHalfWidth = 0.145,
  droop = 0.12
): THREE.BufferGeometry {
  const segL = 12;
  const segW = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segL; i++) {
    const v = i / segL; // 0 = base at stem, 1 = pointed leaf tip
    // First 16% is slender petiole stem, then swells smoothly into heart/lanceolate blade and tapers to acute tip
    let env: number;
    if (v < 0.16) {
      env = 0.07 + (v / 0.16) * 0.09;
    } else {
      const bv = (v - 0.16) / 0.84;
      env = Math.sin(Math.pow(bv, 0.68) * Math.PI);
    }
    const halfW = maxHalfWidth * env;
    const z = v * length;
    const archY = Math.sin(v * Math.PI * 0.84) * (length * 0.34) - v * v * droop;

    for (let j = 0; j <= segW; j++) {
      const u = j / segW;
      const s = u * 2 - 1; // -1..+1 across leaf width
      const x = s * halfW;
      // Natural V-cup upward fold from midrib + delicate organic margin ripple
      const cupY = Math.abs(s) * 0.022 * Math.sin(v * Math.PI);
      const rippleY = Math.abs(s) > 0.55 ? Math.sin(v * Math.PI * 5.0) * 0.006 * Math.abs(s) : 0;
      positions.push(x, archY + cupY + rippleY, z);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segW; j++) {
      const a = i * (segW + 1) + j;
      const b = a + 1;
      const c = a + (segW + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface CorridorPlanterSharedAssets {
  potPedestalGeo: THREE.BufferGeometry;
  potPlinthGeo: THREE.BufferGeometry;
  potRimGeo: THREE.BufferGeometry;
  soilGeo: THREE.BufferGeometry;
  pebbleGeo: THREE.BufferGeometry;
  stemGeo: THREE.BufferGeometry;
  outerLeafGeo: THREE.BufferGeometry;
  midLeafGeo: THREE.BufferGeometry;
  innerLeafGeo: THREE.BufferGeometry;
  blackPotMat: THREE.MeshPhysicalMaterial;
  darkAccentRimMat: THREE.MeshStandardMaterial;
  soilMat: THREE.MeshStandardMaterial;
  pebbleMat: THREE.MeshStandardMaterial;
  stemMat: THREE.MeshStandardMaterial;
  leafOuterMat: THREE.MeshStandardMaterial;
  leafInnerMat: THREE.MeshStandardMaterial;
  leafTextures: { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  dispose: () => void;
}

/**
 * Creates shared geometries, materials, and veined leaf textures for the Floor 4
 * Black-Base Detailed-Foliage Planters ("chậu cây cảnh (đế đen), lá cây blend chi tiết").
 */
export function createCorridorPlanterSharedAssets(): CorridorPlanterSharedAssets {
  const leafTextures = createBlendedLeafTextures();

  // Sleek tapered architectural obsidian-black pedestal planter
  const potPlinthGeo = new THREE.CylinderGeometry(0.24, 0.26, 0.06, 20);
  const potPedestalGeo = new THREE.CylinderGeometry(0.30, 0.21, 0.54, 24);
  const potRimGeo = new THREE.TorusGeometry(0.295, 0.022, 12, 28);
  const soilGeo = new THREE.CylinderGeometry(0.275, 0.26, 0.04, 20);
  const pebbleGeo = new THREE.DodecahedronGeometry(0.026, 0);
  const stemGeo = new THREE.CylinderGeometry(0.012, 0.02, 0.34, 8);

  const outerLeafGeo = createSculptedTropicalLeafGeometry(0.56, 0.145, 0.17);
  const midLeafGeo = createSculptedTropicalLeafGeometry(0.48, 0.132, 0.09);
  const innerLeafGeo = createSculptedTropicalLeafGeometry(0.38, 0.105, 0.03);

  const blackPotMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#111317'),
    roughness: 0.26,
    metalness: 0.16,
    clearcoat: 0.55,
    clearcoatRoughness: 0.24
  });

  const darkAccentRimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1f232b'),
    roughness: 0.22,
    metalness: 0.45
  });

  const soilMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1c1510'),
    roughness: 0.95
  });

  const pebbleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2a2d34'),
    roughness: 0.48,
    metalness: 0.08
  });

  const stemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#26532b'),
    roughness: 0.62
  });

  const leafOuterMat = new THREE.MeshStandardMaterial({
    map: leafTextures.colorMap,
    bumpMap: leafTextures.bumpMap,
    bumpScale: 0.012,
    color: new THREE.Color('#d9f2cc'),
    roughness: 0.34,
    metalness: 0.04,
    side: THREE.DoubleSide
  });

  const leafInnerMat = new THREE.MeshStandardMaterial({
    map: leafTextures.colorMap,
    bumpMap: leafTextures.bumpMap,
    bumpScale: 0.012,
    color: new THREE.Color('#f0ffd6'),
    roughness: 0.30,
    metalness: 0.03,
    side: THREE.DoubleSide
  });

  return {
    potPedestalGeo,
    potPlinthGeo,
    potRimGeo,
    soilGeo,
    pebbleGeo,
    stemGeo,
    outerLeafGeo,
    midLeafGeo,
    innerLeafGeo,
    blackPotMat,
    darkAccentRimMat,
    soilMat,
    pebbleMat,
    stemMat,
    leafOuterMat,
    leafInnerMat,
    leafTextures,
    dispose: () => {
      potPedestalGeo.dispose();
      potPlinthGeo.dispose();
      potRimGeo.dispose();
      soilGeo.dispose();
      pebbleGeo.dispose();
      stemGeo.dispose();
      outerLeafGeo.dispose();
      midLeafGeo.dispose();
      innerLeafGeo.dispose();
      blackPotMat.dispose();
      darkAccentRimMat.dispose();
      soilMat.dispose();
      pebbleMat.dispose();
      stemMat.dispose();
      leafOuterMat.dispose();
      leafInnerMat.dispose();
      leafTextures.colorMap.dispose();
      leafTextures.bumpMap.dispose();
    }
  };
}

/**
 * Builds one complete Black-Pedestal Detailed-Foliage Planter Group at local origin (0, 0, 0).
 */
export function buildBlackPedestalPlanterInstance(
  assets: CorridorPlanterSharedAssets,
  seed = 0
): THREE.Group {
  const g = new THREE.Group();
  g.name = `floor4-black-planter-${seed}`;

  // 1. Matte-satin black recessed plinth + sculpted black urn pedestal + beveled black rim
  const plinth = new THREE.Mesh(assets.potPlinthGeo, assets.darkAccentRimMat);
  plinth.position.y = 0.03;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  const pedestal = new THREE.Mesh(assets.potPedestalGeo, assets.blackPotMat);
  pedestal.position.y = 0.32;
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  g.add(pedestal);

  const rim = new THREE.Mesh(assets.potRimGeo, assets.darkAccentRimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.59;
  g.add(rim);

  // 2. Dark soil bed & decorative dark river pebbles
  const soil = new THREE.Mesh(assets.soilGeo, assets.soilMat);
  soil.position.y = 0.57;
  g.add(soil);

  for (let p = 0; p < 10; p++) {
    const ang = (p / 10) * Math.PI * 2 + seed * 0.7;
    const rad = 0.12 + (p % 3) * 0.045;
    const peb = new THREE.Mesh(assets.pebbleGeo, assets.pebbleMat);
    peb.position.set(Math.cos(ang) * rad, 0.592, Math.sin(ang) * rad);
    peb.scale.set(1.2, 0.62, 0.95);
    peb.rotation.y = ang * 1.7;
    g.add(peb);
  }

  // 3. Multi-layered 3D blended botanical foliage crown (20 veined arched leaves across 3 tiers + stems)
  const yawOffset = seed * 0.63;

  // Central clustered stems
  for (let s = 0; s < 5; s++) {
    const sa = yawOffset + (s / 5) * Math.PI * 2;
    const stem = new THREE.Mesh(assets.stemGeo, assets.stemMat);
    stem.position.set(Math.cos(sa) * 0.035, 0.72, Math.sin(sa) * 0.035);
    stem.rotation.z = -Math.cos(sa) * 0.14;
    stem.rotation.x = Math.sin(sa) * 0.14;
    g.add(stem);
  }

  // Tier A: 8 Outer lush spreading/drooping broad leaves
  for (let i = 0; i < 8; i++) {
    const yaw = yawOffset + (i / 8) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.position.set(Math.cos(yaw) * 0.055, 0.65 + (i % 2) * 0.03, Math.sin(yaw) * 0.055);
    holder.rotation.y = yaw;
    holder.rotation.x = -0.22 - (i % 3) * 0.06; // pitch outward gracefully
    holder.rotation.z = ((i % 2 === 0 ? 1 : -1) * 0.08);
    const leaf = new THREE.Mesh(assets.outerLeafGeo, assets.leafOuterMat);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    holder.add(leaf);
    g.add(holder);
  }

  // Tier B: 7 Mid-crown elevated tropical leaves
  for (let i = 0; i < 7; i++) {
    const yaw = yawOffset + 0.38 + (i / 7) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.position.set(Math.cos(yaw) * 0.04, 0.79 + (i % 2) * 0.04, Math.sin(yaw) * 0.04);
    holder.rotation.y = yaw;
    holder.rotation.x = -0.52 - (i % 2) * 0.08;
    const leaf = new THREE.Mesh(assets.midLeafGeo, i % 2 === 0 ? assets.leafOuterMat : assets.leafInnerMat);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    holder.add(leaf);
    g.add(holder);
  }

  // Tier C: 5 Inner upright fresh sunlit young shoots
  for (let i = 0; i < 5; i++) {
    const yaw = yawOffset + 0.74 + (i / 5) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.position.set(Math.cos(yaw) * 0.02, 0.91 + (i % 2) * 0.03, Math.sin(yaw) * 0.02);
    holder.rotation.y = yaw;
    holder.rotation.x = -0.88 - (i % 2) * 0.1;
    const leaf = new THREE.Mesh(assets.innerLeafGeo, assets.leafInnerMat);
    leaf.castShadow = true;
    holder.add(leaf);
    g.add(holder);
  }

  return g;
}
