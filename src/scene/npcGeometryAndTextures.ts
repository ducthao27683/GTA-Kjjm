import * as THREE from 'three';

/**
 * Shared sculpted organic 3D geometry & procedural fabric-weave texture pool
 * for all Mall Shoppers, Store Staff, WinMart Cashiers, and the Security Guard.
 * Eliminates stiff geometric cylinders/boxes while keeping GPU memory & draw calls lean.
 */

export type NpcTorsoArchetype = 'female_fitted' | 'female_oversize' | 'male_tailored' | 'child';

const _torsoCache = new Map<NpcTorsoArchetype, THREE.BufferGeometry>();
let _sculptedHeadGeo: THREE.BufferGeometry | null = null;
let _sculptedHairCrownGeo: THREE.BufferGeometry | null = null;
let _sculptedThighTrouserGeo: THREE.BufferGeometry | null = null;
let _sculptedThighBareGeo: THREE.BufferGeometry | null = null;
let _sculptedThighShortShortsGeo: THREE.BufferGeometry | null = null;
let _sculptedCalfTrouserGeo: THREE.BufferGeometry | null = null;
let _sculptedCalfBareGeo: THREE.BufferGeometry | null = null;
let _sculptedUpperArmGeo: THREE.BufferGeometry | null = null;
let _sculptedForearmGeo: THREE.BufferGeometry | null = null;
let _sculptedSleeveShortGeo: THREE.BufferGeometry | null = null;
let _sculptedSleeveHalfGeo: THREE.BufferGeometry | null = null;
let _sculptedShoeUpperGeo: THREE.BufferGeometry | null = null;
let _sculptedShoeSoleGeo: THREE.BufferGeometry | null = null;
let _sculptedMidiSkirtGeo: THREE.BufferGeometry | null = null;
let _sculptedMiniSkirtGeo: THREE.BufferGeometry | null = null;
let _cottonWeaveBump: THREE.CanvasTexture | null = null;
let _denimTwillBump: THREE.CanvasTexture | null = null;
let _hairSheenBump: THREE.CanvasTexture | null = null;

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Procedural seamless cotton/linen fabric weave bump map so NPC outfits catch
 * realistic soft cloth micro-shading instead of flat plastic shading.
 */
export function getSharedCottonWeaveBump(): THREE.CanvasTexture {
  if (_cottonWeaveBump) return _cottonWeaveBump;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    // Fine horizontal & vertical warp/weft threads + soft vertical garment drape folds
    for (let y = 0; y < 128; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(215,215,215,0.28)' : 'rgba(55,55,55,0.22)';
      ctx.fillRect(0, y, 128, 1);
    }
    for (let x = 0; x < 128; x += 2) {
      ctx.fillStyle = x % 4 === 0 ? 'rgba(205,205,205,0.24)' : 'rgba(60,60,60,0.20)';
      ctx.fillRect(x, 0, 1, 128);
    }
    // Gentle subtle diagonal cloth creasing
    const grad = ctx.createLinearGradient(0, 0, 128, 128);
    grad.addColorStop(0, 'rgba(255,255,255,0.08)');
    grad.addColorStop(0.35, 'rgba(0,0,0,0.08)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.08)');
    grad.addColorStop(1, 'rgba(0,0,0,0.06)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.needsUpdate = true;
  _cottonWeaveBump = tex;
  return tex;
}

export function getSharedDenimTwillBump(): THREE.CanvasTexture {
  if (_denimTwillBump) return _denimTwillBump;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(220,220,220,0.34)';
    ctx.lineWidth = 1.4;
    for (let d = -128; d < 256; d += 4) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + 128, 128);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.needsUpdate = true;
  _denimTwillBump = tex;
  return tex;
}

export function getSharedHairSheenBump(): THREE.CanvasTexture {
  if (_hairSheenBump) return _hairSheenBump;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 2) {
      const shade = 95 + Math.floor(Math.sin(x * 0.9) * 35 + Math.cos(x * 2.3) * 20);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(x, 0, 1.5, 128);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.needsUpdate = true;
  _hairSheenBump = tex;
  return tex;
}

/**
 * Continuous sculpted organic torso (Y = 0.00 hip base -> 0.475 collar base)
 * replacing stacked flat cylinders with smooth shoulder slope, contoured chest/bust,
 * tapered waist, subtle spine hollow, and soft hip transition.
 */
export function getSharedSculptedTorsoGeometry(archetype: NpcTorsoArchetype): THREE.BufferGeometry {
  const cached = _torsoCache.get(archetype);
  if (cached) return cached;

  const segR = 36;
  const segH = 26;
  const yMin = archetype === 'female_oversize' ? -0.06 : 0.02;
  const yMax = 0.475;
  const height = yMax - yMin;

  const geo = new THREE.CylinderGeometry(1, 1, height, segR, segH, false);
  geo.translate(0, yMin + height * 0.5, 0);
  const pos = geo.attributes.position;

  const isMale = archetype === 'male_tailored';
  const isOversize = archetype === 'female_oversize';
  const isChild = archetype === 'child';

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const y = pos.getY(i);
    const uz = pos.getZ(i);
    const rUnit = Math.hypot(ux, uz);
    if (rUnit < 0.01) continue; // Center cap vertex
    const nx = ux / rUnit;
    const nz = uz / rUnit;

    // Normalized height t in [0..1] from lower hip (0.02) to collar base (0.475)
    const t = THREE.MathUtils.clamp((y - 0.02) / 0.455, 0, 1);

    // Base elliptical half-width (rx) and half-depth (rz) along anatomical height
    let rx = 0.12;
    let rz = 0.095;
    let zShift = 0.0;

    if (isMale) {
      // Broad athletic shoulders, straight tapered waist, balanced chest
      const waistDip = Math.exp(-Math.pow((t - 0.34) / 0.24, 2));
      const shoulderBroad = smoothstep(0.50, 0.88, t) * (1 - 0.48 * smoothstep(0.90, 1.0, t));
      const hipBase = 1 - smoothstep(0.0, 0.28, t);
      rx = 0.130 - 0.014 * waistDip + 0.028 * shoulderBroad + 0.004 * hipBase;
      rz = 0.098 - 0.008 * waistDip + 0.012 * Math.exp(-Math.pow((t - 0.72) / 0.22, 2));
      rx *= 1 - 0.46 * smoothstep(0.91, 1.0, t);
      rz *= 1 - 0.36 * smoothstep(0.91, 1.0, t);
      // Subtle pectoral fullness in front
      if (nz > 0) {
        const pec = Math.exp(-Math.pow((t - 0.72) / 0.16, 2)) * Math.pow(nz, 1.4);
        rz += 0.010 * pec;
      }
    } else if (isChild) {
      rx = 0.112 + 0.010 * smoothstep(0.45, 0.85, t);
      rz = 0.090 + 0.006 * Math.exp(-Math.pow((t - 0.30) / 0.35, 2));
      rx *= 1 - 0.42 * smoothstep(0.90, 1.0, t);
      rz *= 1 - 0.34 * smoothstep(0.90, 1.0, t);
    } else if (isOversize) {
      // Relaxed streetwear tee drape with gentle fabric ripple at hem
      const shoulder = smoothstep(0.55, 0.88, t);
      rx = 0.146 + 0.014 * shoulder - 0.006 * Math.exp(-Math.pow((t - 0.36) / 0.25, 2));
      rz = 0.112 + 0.008 * Math.exp(-Math.pow((t - 0.70) / 0.24, 2));
      rx *= 1 - 0.48 * smoothstep(0.91, 1.0, t);
      rz *= 1 - 0.38 * smoothstep(0.91, 1.0, t);
      // Soft vertical cloth drape folds near hem
      const hemT = 1 - smoothstep(0.0, 0.38, t);
      const ang = Math.atan2(nz, nx);
      const fold = Math.sin(ang * 7) * 0.0045 * hemT;
      rx += fold;
      rz += fold;
    } else {
      // Sculpted feminine fitted hourglass contour (hip -> defined waist -> soft bust -> sloped shoulder)
      const waistDip = Math.exp(-Math.pow((t - 0.36) / 0.20, 2));
      const hipRound = Math.exp(-Math.pow((t - 0.05) / 0.18, 2));
      const chestZone = Math.exp(-Math.pow((t - 0.72) / 0.18, 2));
      const shoulderTop = smoothstep(0.65, 0.88, t);
      rx = 0.124 + 0.014 * hipRound - 0.022 * waistDip + 0.018 * shoulderTop;
      rz = 0.094 + 0.010 * hipRound - 0.014 * waistDip + 0.010 * chestZone;
      // Smooth trapezius taper into neck base at very top (t > 0.88)
      const neckTaper = smoothstep(0.89, 1.0, t);
      rx *= 1 - 0.50 * neckTaper;
      rz *= 1 - 0.40 * neckTaper;

      // Sculpted organic bust contour integrated seamlessly into torso mesh!
      if (nz > 0.15) {
        const bustY = Math.exp(-Math.pow((t - 0.70) / 0.135, 2));
        const bustFront = Math.pow(Math.max(0, nz), 1.6);
        const twinLobe = 0.72 + 0.28 * Math.exp(-Math.pow((Math.abs(nx) - 0.42) / 0.32, 2));
        rz += 0.024 * bustY * bustFront * twinLobe;
      }
    }

    // Subtle anatomical lower-back lumbar hollow & upper-back fullness
    if (nz < -0.2) {
      const lumbar = Math.exp(-Math.pow((t - 0.34) / 0.18, 2)) * Math.pow(-nz, 1.6);
      const gluteTop = Math.exp(-Math.pow((t - 0.04) / 0.14, 2)) * Math.pow(-nz, 1.5);
      rz -= 0.008 * lumbar;
      rz += 0.010 * gluteTop;
    }

    // Slight natural forward ribcage carriage
    zShift = 0.005 * smoothstep(0.35, 0.75, t);

    pos.setXYZ(i, nx * rx * rUnit, y, nz * rz * rUnit + zShift);
  }

  geo.computeVertexNormals();
  _torsoCache.set(archetype, geo);
  return geo;
}

/**
 * Sculpted anatomical head geometry (48x36) with subtle orbital eye sockets,
 * brow ridge, soft zygomatic cheeks, refined nose bridge & tip, philtrum,
 * 3D lip cushions, and smooth tapered oval jawline.
 */
export function getSharedSculptedHeadGeometry(): THREE.BufferGeometry {
  if (_sculptedHeadGeo) return _sculptedHeadGeo;

  const geo = new THREE.SphereGeometry(0.104, 48, 36);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / 0.104;
    const ny = y / 0.104;
    const nz = z / 0.104;
    const absNx = Math.abs(nx);

    // Proportioned natural East-Asian oval cranium
    x *= 0.875;
    y *= 1.075;
    z *= 0.965;

    // Back occipital dome fullness
    if (nz < -0.15) {
      const occ = Math.exp(-Math.pow((ny - 0.10) / 0.55, 2)) * smoothstep(-0.15, -0.70, nz);
      z -= 0.0065 * occ;
    }

    // Taper lower jawline cleanly into a soft U-oval chin
    if (ny < -0.06) {
      const jawT = THREE.MathUtils.clamp((-ny - 0.06) / 0.94, 0, 1);
      x *= 1.0 - 0.22 * Math.pow(jawT, 1.38);
      if (z > 0) z *= 1.0 - 0.08 * Math.pow(jawT, 1.45);
    }

    // Front facial anatomy (orbital sockets, cheekbones, sculpted nose, 3D lips & chin)
    if (z > 0.032) {
      const frontMask = smoothstep(0.032, 0.072, z);

      // Gentle eye-socket recession (gives realistic depth around eyelids)
      const eyeSocket =
        Math.exp(-Math.pow((absNx - 0.30) / 0.16, 2)) *
        Math.exp(-Math.pow((ny - 0.06) / 0.13, 2));
      z -= 0.0046 * eyeSocket * frontMask;

      // Subtle brow ridge right above eye sockets
      const browRidge =
        Math.exp(-Math.pow((absNx - 0.28) / 0.24, 2)) *
        Math.exp(-Math.pow((ny - 0.22) / 0.09, 2));
      z += 0.0032 * browRidge * frontMask;

      // Soft zygomatic apple-cheek fullness below eyes
      const cheekApple =
        Math.exp(-Math.pow((absNx - 0.44) / 0.20, 2)) *
        Math.exp(-Math.pow((ny + 0.16) / 0.18, 2));
      z += 0.0045 * cheekApple * frontMask;
      x += Math.sign(x) * 0.0024 * cheekApple * frontMask;

      // Sculpted nose bridge + delicate rounded nose tip + subtle alar wings
      const bridge =
        Math.exp(-Math.pow(nx / 0.11, 2)) *
        Math.exp(-Math.pow((ny + 0.03) / 0.20, 2));
      const tip =
        Math.exp(-Math.pow(nx / 0.105, 2)) *
        Math.exp(-Math.pow((ny + 0.17) / 0.085, 2));
      const wing =
        Math.exp(-Math.pow((absNx - 0.12) / 0.075, 2)) *
        Math.exp(-Math.pow((ny + 0.19) / 0.06, 2));
      z += (0.0092 * bridge + 0.0072 * tip + 0.0032 * wing) * frontMask;

      // Subtle philtrum valley & distinct 3D upper/lower lip cushions
      const upperLip =
        Math.exp(-Math.pow(nx / 0.22, 2)) *
        Math.exp(-Math.pow((ny + 0.39) / 0.065, 2));
      const lowerLip =
        Math.exp(-Math.pow(nx / 0.20, 2)) *
        Math.exp(-Math.pow((ny + 0.47) / 0.068, 2));
      const lipPart =
        Math.exp(-Math.pow(nx / 0.21, 2)) *
        Math.exp(-Math.pow((ny + 0.43) / 0.022, 2));
      z += (0.0056 * upperLip + 0.0052 * lowerLip - 0.0022 * lipPart) * frontMask;

      // Labiomental crease & soft rounded chin cushion
      const chinCrease =
        Math.exp(-Math.pow(nx / 0.24, 2)) *
        Math.exp(-Math.pow((ny + 0.56) / 0.06, 2));
      const chinPad =
        Math.exp(-Math.pow(nx / 0.22, 2)) *
        Math.exp(-Math.pow((ny + 0.72) / 0.15, 2));
      z += (-0.0024 * chinCrease + 0.0055 * chinPad) * frontMask;
    }

    pos.setXYZ(i, x, y, z);

    if (z > 0.015) {
      const u = THREE.MathUtils.clamp(0.5 + x / 0.176, 0.04, 0.96);
      const v = THREE.MathUtils.clamp(0.51 + y / 0.215, 0.04, 0.96);
      uv.setXY(i, u, v);
    } else {
      uv.setXY(i, 0.02, 0.98);
    }
  }

  geo.computeVertexNormals();
  _sculptedHeadGeo = geo;
  return geo;
}

export function getSharedSculptedHairCrownGeometry(): THREE.BufferGeometry {
  if (_sculptedHairCrownGeo) return _sculptedHairCrownGeo;

  const geo = new THREE.SphereGeometry(0.112, 40, 30);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    x *= 0.93;
    y = y * 1.08 + 0.007;
    z *= 0.995;

    // Open face frame smoothly with layered temple curve
    if (z > 0.01 && y < 0.058) {
      const faceOpen =
        smoothstep(0.008, 0.082, z) *
        (1 - smoothstep(0.066, 0.098, Math.abs(x))) *
        (1 - smoothstep(0.026, 0.064, y));
      z -= 0.102 * faceOpen;
      y += 0.026 * faceOpen;
    }

    // Subtle sculpted strand undulations across crown & back hair
    const ang = Math.atan2(x, z);
    const strandRipple = Math.sin(ang * 14) * 0.0022 * (1 - smoothstep(0.065, 0.11, y));
    x += Math.sin(ang) * strandRipple;
    z += Math.cos(ang) * strandRipple;

    if (z < 0) z *= 1.06;
    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  _sculptedHairCrownGeo = geo;
  return geo;
}

/**
 * Contoured organic thigh & calf geometries (both bare leg anatomy & softly draped trousers)
 */
export function getSharedSculptedLegGeometries(): {
  thighTrouser: THREE.BufferGeometry;
  thighBare: THREE.BufferGeometry;
  thighShortShorts: THREE.BufferGeometry;
  calfTrouser: THREE.BufferGeometry;
  calfBare: THREE.BufferGeometry;
} {
  if (
    _sculptedThighTrouserGeo &&
    _sculptedThighBareGeo &&
    _sculptedThighShortShortsGeo &&
    _sculptedCalfTrouserGeo &&
    _sculptedCalfBareGeo
  ) {
    return {
      thighTrouser: _sculptedThighTrouserGeo,
      thighBare: _sculptedThighBareGeo,
      thighShortShorts: _sculptedThighShortShortsGeo,
      calfTrouser: _sculptedCalfTrouserGeo,
      calfBare: _sculptedCalfBareGeo
    };
  }

  const makeLatheLimb = (profile: Array<[number, number]>, zScale = 1.0, waveAmp = 0) => {
    const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
    const geo = new THREE.LatheGeometry(pts, 22);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      let z = pos.getZ(i) * zScale;
      if (waveAmp > 0) {
        const ang = Math.atan2(z, x);
        const ripple = 1 + Math.sin(ang * 6 + y * 9) * waveAmp;
        pos.setXYZ(i, x * ripple, y, z * ripple);
      } else {
        pos.setZ(i, z);
      }
    }
    geo.computeVertexNormals();
    return geo;
  };

  // Thigh (hip at y=0 -> knee at y=-0.42)
  _sculptedThighTrouserGeo = makeLatheLimb(
    [
      [0.056, -0.435],
      [0.058, -0.35],
      [0.062, -0.24],
      [0.068, -0.12],
      [0.072, -0.02],
      [0.064, 0.02]
    ],
    1.04,
    0.028
  );

  _sculptedThighBareGeo = makeLatheLimb(
    [
      [0.043, -0.425],
      [0.047, -0.34],
      [0.055, -0.22],
      [0.062, -0.10],
      [0.061, -0.02],
      [0.050, 0.02]
    ],
    1.06,
    0
  );

  // Calf (knee at y=0 -> ankle at y=-0.41)
  _sculptedCalfTrouserGeo = makeLatheLimb(
    [
      [0.052, -0.415],
      [0.053, -0.31],
      [0.056, -0.18],
      [0.057, -0.06],
      [0.055, 0.01]
    ],
    1.04,
    0.032
  );

  _sculptedCalfBareGeo = makeLatheLimb(
    [
      [0.030, -0.410],
      [0.033, -0.34],
      [0.042, -0.23],
      [0.048, -0.13],
      [0.045, -0.05],
      [0.043, 0.01]
    ],
    1.05,
    0
  );

  // Relaxed-hem short shorts upper-thigh cuff ("quần sóc ngắn") revealing contoured bare lower thigh
  _sculptedThighShortShortsGeo = makeLatheLimb(
    [
      [0.068, -0.175],
      [0.071, -0.12],
      [0.074, -0.05],
      [0.077, 0.015],
      [0.070, 0.042]
    ],
    1.06,
    0.004
  );

  return {
    thighTrouser: _sculptedThighTrouserGeo,
    thighBare: _sculptedThighBareGeo,
    thighShortShorts: _sculptedThighShortShortsGeo,
    calfTrouser: _sculptedCalfTrouserGeo,
    calfBare: _sculptedCalfBareGeo
  };
}

/**
 * Contoured organic arm & sleeve geometries (deltoid cap -> bicep -> elbow -> tapered forearm)
 */
export function getSharedSculptedArmGeometries(): {
  upperArm: THREE.BufferGeometry;
  forearm: THREE.BufferGeometry;
  sleeveShort: THREE.BufferGeometry;
  sleeveHalf: THREE.BufferGeometry;
} {
  if (_sculptedUpperArmGeo && _sculptedForearmGeo && _sculptedSleeveShortGeo && _sculptedSleeveHalfGeo) {
    return {
      upperArm: _sculptedUpperArmGeo,
      forearm: _sculptedForearmGeo,
      sleeveShort: _sculptedSleeveShortGeo,
      sleeveHalf: _sculptedSleeveHalfGeo
    };
  }

  const makeArmLathe = (profile: Array<[number, number]>, zScale = 1.04) => {
    const geo = new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)),
      20
    );
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) * zScale);
    geo.computeVertexNormals();
    return geo;
  };

  _sculptedUpperArmGeo = makeArmLathe([
    [0.027, -0.255],
    [0.029, -0.21],
    [0.033, -0.14],
    [0.036, -0.06],
    [0.035, 0.0],
    [0.022, 0.026],
    [0.002, 0.034]
  ]);

  _sculptedForearmGeo = makeArmLathe([
    [0.021, -0.228],
    [0.023, -0.17],
    [0.028, -0.09],
    [0.030, -0.02],
    [0.026, 0.01]
  ]);

  // Gently flared short T-shirt sleeve with soft rounded shoulder cap
  _sculptedSleeveShortGeo = makeArmLathe([
    [0.041, -0.125],
    [0.042, -0.08],
    [0.044, -0.02],
    [0.041, 0.018],
    [0.026, 0.038],
    [0.002, 0.044]
  ]);

  // Relaxed rolled-half / oversize streetwear sleeve
  _sculptedSleeveHalfGeo = makeArmLathe([
    [0.044, -0.188],
    [0.045, -0.11],
    [0.047, -0.02],
    [0.043, 0.020],
    [0.027, 0.040],
    [0.002, 0.046]
  ]);

  return {
    upperArm: _sculptedUpperArmGeo,
    forearm: _sculptedForearmGeo,
    sleeveShort: _sculptedSleeveShortGeo,
    sleeveHalf: _sculptedSleeveHalfGeo
  };
}

/**
 * Contoured modern sneaker / loafer geometry (sculpted toe box, sloped vamp, heel counter & cushion sole)
 */
export function getSharedSculptedShoeGeometries(): {
  upper: THREE.BufferGeometry;
  sole: THREE.BufferGeometry;
} {
  if (_sculptedShoeUpperGeo && _sculptedShoeSoleGeo) {
    return { upper: _sculptedShoeUpperGeo, sole: _sculptedShoeSoleGeo };
  }

  // Sculpted sneaker upper
  const upper = new THREE.SphereGeometry(0.046, 22, 16);
  const pos = upper.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Flatten bottom onto sole
    if (y < -0.012) y = -0.012 + (y + 0.012) * 0.12;
    // Stretch length & taper toe gently forward
    z *= 1.82;
    x *= 0.86;
    if (z > 0.01) {
      const toeT = THREE.MathUtils.clamp((z - 0.01) / 0.075, 0, 1);
      y *= 1 - 0.42 * Math.pow(toeT, 1.3);
      x *= 1 - 0.16 * Math.pow(toeT, 1.5);
    }
    // Slight heel raise at back
    if (z < -0.02 && y > 0) {
      y *= 1.14;
    }
    pos.setXYZ(i, x, y * 0.78 + 0.016, z);
  }
  upper.computeVertexNormals();
  _sculptedShoeUpperGeo = upper;

  // Cushion midsole with slight rocker toe curve
  const sole = new THREE.CylinderGeometry(0.043, 0.045, 0.019, 22);
  const sPos = sole.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    let x = sPos.getX(i) * 0.90;
    let y = sPos.getY(i) - 0.006;
    let z = sPos.getZ(i) * 1.86;
    if (z > 0.045) y += (z - 0.045) * 0.14; // Subtle athletic toe spring
    sPos.setXYZ(i, x, y, z);
  }
  sole.computeVertexNormals();
  _sculptedShoeSoleGeo = sole;

  return { upper, sole };
}

/**
 * Richer pleated midi skirt / wrap dress lower drape with organic cloth pleats
 */
export function getSharedPleatedMidiSkirtGeometry(): THREE.BufferGeometry {
  if (_sculptedMidiSkirtGeo) return _sculptedMidiSkirtGeo;

  const radialSegs = 72;
  const heightSegs = 14;
  const height = 0.45;
  const geo = new THREE.CylinderGeometry(0.114, 0.194, height, radialSegs, heightSegs, false);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.02) continue;

    const tDown = THREE.MathUtils.clamp((height * 0.5 - y) / height, 0, 1);
    const angle = Math.atan2(z, x);
    // Layered crisp + soft double-frequency fabric pleats
    const pleat =
      (Math.sin(angle * 16) * 0.0068 + Math.sin(angle * 8 + 0.6) * 0.0042) *
      Math.pow(tDown, 1.05);
    const hipCurve = 0.014 * Math.sin(Math.min(1, tDown * 1.9) * Math.PI * 0.5);
    const newR = r + pleat + hipCurve;
    const sc = newR / r;
    pos.setXYZ(i, x * sc * 1.06, y, z * sc * 0.87);
  }

  geo.computeVertexNormals();
  _sculptedMidiSkirtGeo = geo;
  return geo;
}

/**
 * Sculpted flared pleated mini skirt ("váy ngắn") showing sculpted bare thighs & legs below.
 */
export function getSharedPleatedMiniSkirtGeometry(): THREE.BufferGeometry {
  if (_sculptedMiniSkirtGeo) return _sculptedMiniSkirtGeo;

  const radialSegs = 64;
  const heightSegs = 10;
  const height = 0.255;
  const geo = new THREE.CylinderGeometry(0.114, 0.176, height, radialSegs, heightSegs, false);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.02) continue;

    const tDown = THREE.MathUtils.clamp((height * 0.5 - y) / height, 0, 1);
    const angle = Math.atan2(z, x);
    const pleat =
      (Math.sin(angle * 18) * 0.0055 + Math.sin(angle * 9 + 0.4) * 0.0032) *
      Math.pow(tDown, 1.0);
    const hipCurve = 0.012 * Math.sin(Math.min(1, tDown * 1.8) * Math.PI * 0.5);
    const newR = r + pleat + hipCurve;
    const sc = newR / r;
    pos.setXYZ(i, x * sc * 1.06, y, z * sc * 0.87);
  }

  geo.computeVertexNormals();
  _sculptedMiniSkirtGeo = geo;
  return geo;
}
