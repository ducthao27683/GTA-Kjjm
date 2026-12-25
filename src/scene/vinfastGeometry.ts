import * as THREE from 'three';

function makeCanvasTex(
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
  isColor = true
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) paint(ctx);
  const tex = new THREE.CanvasTexture(c);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// ===========================================================================
// PART 1: BLENDER-SCULPTED VINFAST EVO GRAND ELECTRIC SCOOTER GEOMETRIES
// Local frame: +Z = front wheel/headlamp, -Z = rear tail/license plate, Y = 0 ground.
// ===========================================================================

export interface ScooterGeometryKit {
  frontApron: THREE.BufferGeometry;
  innerLegShield: THREE.BufferGeometry;
  steeringNeckCollar: THREE.BufferGeometry;
  floorboardDeck: THREE.BufferGeometry;
  bellyPan: THREE.BufferGeometry;
  underSeatBulkhead: THREE.BufferGeometry;
  lowerSideSkirtL: THREE.BufferGeometry;
  lowerSideSkirtR: THREE.BufferGeometry;
  rearBodyShell: THREE.BufferGeometry;
  rearUnderFender: THREE.BufferGeometry;
  frontFender: THREE.BufferGeometry;
  saddle: THREE.BufferGeometry;
  grabRail: THREE.BufferGeometry;
  handlebarCowl: THREE.BufferGeometry;
  mirrorStalkL: THREE.BufferGeometry;
  mirrorStalkR: THREE.BufferGeometry;
  tire: THREE.BufferGeometry;
  rimOuter: THREE.BufferGeometry;
  swingarmCaseL: THREE.BufferGeometry;
  swingarmCaseR: THREE.BufferGeometry;
  frontApronGrilleTex: THREE.CanvasTexture;
  brakeDiscTex: THREE.CanvasTexture;
  tireTreadBump: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Watertight Blender-sculpted closed 3D front nose cowling (VinFast Evo Grand):
 * Continuous 360-degree closed super-elliptical volume from deep inside the floorboard/belly pan (y=0.22)
 * up to the steering neck shoulder (y=0.915), with sealed top & bottom endcaps so zero gaps or hollow slits ever show.
 */
function buildScooterFrontApronGeometry(): THREE.BufferGeometry {
  const segA = 36; // full closed 360° loop around cross-section
  const segV = 22; // bottom cap -> chin -> mid nose -> neck top cap
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const t = iv / segV; // 0 = bottom center pole, 1 = top center pole
    let y: number;
    let zFront: number;
    let zBack: number;
    let halfW: number;

    if (iv === 0) {
      // Closed bottom center pole embedded cleanly inside belly pan / lower nose
      y = 0.225;
      zFront = 0.44;
      zBack = 0.44;
      halfW = 0.0001;
    } else if (iv === segV) {
      // Closed top center pole directly beneath handlebar neck collar
      y = 0.918;
      zFront = 0.345;
      zBack = 0.345;
      halfW = 0.0001;
    } else {
      const v = (iv - 1) / (segV - 2); // 0..1 along sculpted height
      y = THREE.MathUtils.lerp(0.245, 0.908, v);
      // Graceful automotive nose curve dipping cleanly into lower apron above front wheel
      zFront = THREE.MathUtils.lerp(0.555, 0.405, v) + Math.sin(v * Math.PI) * 0.052;
      // Rear face cleanly meets the dark matte inner legshield with positive solid overlap
      zBack = THREE.MathUtils.lerp(0.365, 0.268, v) - Math.sin(v * Math.PI) * 0.014;
      // Wide sleek sculpted lower cheeks tapering up toward the slim handlebar neck
      halfW = THREE.MathUtils.lerp(0.208, 0.132, Math.pow(v, 1.15)) + Math.sin(v * Math.PI) * 0.020;
      if (v < 0.08) {
        const bevel = Math.sin((v / 0.08) * Math.PI * 0.5);
        halfW *= THREE.MathUtils.lerp(0.72, 1.0, bevel);
      } else if (v > 0.92) {
        const bevel = Math.sin(((1 - v) / 0.08) * Math.PI * 0.5);
        halfW *= THREE.MathUtils.lerp(0.76, 1.0, bevel);
      }
    }

    const zMid = (zFront + zBack) * 0.5;
    const halfD = Math.max(0.0001, (zFront - zBack) * 0.5);

    for (let ia = 0; ia <= segA; ia++) {
      const u = ia / segA;
      const ang = u * Math.PI * 2; // 0 = front center (+Z), PI/2 = right (+X), PI = back (-Z), 3PI/2 = left (-X)
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);

      // Super-elliptical automotive front cheeks (full curved nose in front, smooth taut flat-ish rear bulkhead)
      const sx = Math.sign(sinA) * Math.pow(Math.abs(sinA), 0.84);
      const sz =
        cosA >= 0
          ? Math.pow(cosA, 0.78)
          : -Math.pow(-cosA, 0.64);
      const centerRidge = cosA > 0.5 ? Math.exp(-Math.pow(sinA / 0.22, 2)) * 0.009 : 0;

      const x = sx * halfW;
      const z = zMid + sz * halfD + centerRidge;

      positions.push(x, y, z);
      uvs.push(u, t);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let ia = 0; ia < segA; ia++) {
      const a = iv * (segA + 1) + ia;
      const b = a + 1;
      const c = a + (segA + 1);
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Solid matte-charcoal inner legshield panel seated flush against the rear of the closed front cowling,
 * curving cleanly down into the step-through floorboard deck.
 */
function buildScooterInnerLegShieldGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Cross-section in (z, y) side profile extruded across width
  shape.moveTo(0.395, 0.265);
  shape.lineTo(0.338, 0.265);
  shape.quadraticCurveTo(0.285, 0.54, 0.256, 0.892);
  shape.lineTo(0.312, 0.895);
  shape.quadraticCurveTo(0.355, 0.58, 0.395, 0.265);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.014,
    bevelSegments: 3
  });
  // Map shape X -> +Z, shape Y -> +Y, depth -> X centered
  geo.translate(0, 0, -0.13);
  geo.rotateY(-Math.PI / 2);

  // Gently taper width toward the upper steering neck to match front apron silhouette
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const v = THREE.MathUtils.clamp((y - 0.26) / 0.64, 0, 1);
    const widthScale = THREE.MathUtils.lerp(1.22, 0.78, v);
    pos.setXYZ(i, x * widthScale, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Solid tapered steering neck collar bridging the top of the front apron (y=0.87) cleanly into the handlebar cowl (y=1.02).
 */
function buildScooterSteeringNeckCollarGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.068, 0.098, 0.165, 22, 1, false);
  geo.scale(1.12, 1, 0.92);
  geo.rotateX(-0.26);
  geo.translate(0, 0.955, 0.372);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Thick beveled flat rubberized step-through floorboard deck spanning tightly from front shield to rear bulkhead.
 */
function buildScooterFloorboardGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.195, 0.43);
  shape.quadraticCurveTo(-0.215, 0.12, -0.195, -0.22);
  shape.lineTo(0.195, -0.22);
  shape.quadraticCurveTo(0.215, 0.12, 0.195, 0.43);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.056,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 3
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.286, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Continuous solid lower battery & chassis underbody pan sealing the entire underside from front shield to rear wheel arch.
 */
function buildScooterBellyPanGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.185, 0.43);
  shape.quadraticCurveTo(-0.205, 0.08, -0.175, -0.36);
  shape.lineTo(0.175, -0.36);
  shape.quadraticCurveTo(0.205, 0.08, 0.185, 0.43);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.095,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.015,
    bevelSegments: 3
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.262, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Closed solid matte-charcoal under-seat bulkhead & internal storage tub:
 * Rises cleanly from the rear of the floorboard up to the underside of the saddle and arches over the rear wheel,
 * guaranteeing ZERO daylight holes anywhere under the seat or between floorboard and rear body shell!
 */
function buildScooterUnderSeatBulkheadGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // 2D side profile in (z, y) coordinates: front riser -> under-seat top rim -> rear tail -> rear wheel arch cutout -> lower battery bay
  shape.moveTo(-0.045, 0.245);
  shape.quadraticCurveTo(-0.068, 0.48, -0.125, 0.715);
  shape.lineTo(-0.775, 0.728);
  shape.quadraticCurveTo(-0.835, 0.68, -0.825, 0.615);
  // Arched wheel-well clearance curving cleanly over the rear tire (center z=-0.58, y=0.235, r=0.234)
  shape.quadraticCurveTo(-0.62, 0.56, -0.36, 0.49);
  shape.quadraticCurveTo(-0.28, 0.34, -0.25, 0.245);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.016,
    bevelSegments: 3
  });
  // Map shape X -> +Z, shape Y -> +Y, depth -> X centered
  geo.translate(0, 0, -0.14);
  geo.rotateY(-Math.PI / 2);

  // Taper rear tail slightly inward along X so it stays neatly inside the painted bulbous rearBodyShell
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (z < -0.46) {
      const tailT = THREE.MathUtils.clamp((-0.46 - z) / 0.38, 0, 1);
      pos.setXYZ(i, x * (1 - 0.36 * tailT), y, z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Painted sweeping side rocker panel curving seamlessly from lower front apron back into the rear body shell.
 * Thick inward overlap guarantees zero air crack along floorboard & belly pan sides.
 */
function buildScooterLowerSideSkirtGeometry(side: -1 | 1): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // 2D side silhouette in (z, y) coordinates
  shape.moveTo(0.47, 0.415);
  shape.quadraticCurveTo(0.41, 0.215, 0.27, 0.198);
  shape.lineTo(-0.26, 0.205);
  shape.quadraticCurveTo(-0.32, 0.27, -0.28, 0.39);
  shape.lineTo(0.26, 0.315);
  shape.quadraticCurveTo(0.37, 0.33, 0.44, 0.455);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.062,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 3
  });
  // Map shape X -> +Z, shape Y -> +Y, depth -> X embedded solidly into floorboard/belly pan
  geo.rotateY(-Math.PI / 2);
  geo.translate(side === 1 ? 0.212 : -0.150, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Watertight Blender-sculpted bulbous teardrop VinFast Evo Grand rear body fairing:
 * Completely closed manifold shell with sealed front & rear pole caps, continuous lower rocker tie-in (yBot=0.255),
 * full rounded side flanks, sweeping wheel-arch line, and flush top seat rim.
 */
function buildScooterRearBodyShellGeometry(): THREE.BufferGeometry {
  const segZ = 30;
  const segA = 36;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const t = iz / segZ; // 0 = closed front pole, 1 = closed rear tail pole
    const z = THREE.MathUtils.lerp(-0.02, -0.865, t);

    let yTop: number;
    let yBot: number;
    let halfW: number;

    if (iz === 0) {
      // Watertight front endcap pole embedded inside underSeatBulkhead
      yTop = 0.50;
      yBot = 0.50;
      halfW = 0.0001;
    } else if (iz === segZ) {
      // Watertight rear tail pole
      yTop = 0.648;
      yBot = 0.648;
      halfW = 0.0001;
    } else if (t < 0.09) {
      // Smooth curved front shoulder tie-in overlapping floorboard & under-seat bulkhead cleanly
      const u = t / 0.09;
      const ease = Math.sin(u * Math.PI * 0.5);
      yTop = THREE.MathUtils.lerp(0.54, 0.728, ease);
      yBot = THREE.MathUtils.lerp(0.45, 0.252, ease);
      halfW = THREE.MathUtils.lerp(0.105, 0.194, ease);
    } else if (t < 0.89) {
      const u = (t - 0.09) / 0.80;
      yTop = THREE.MathUtils.lerp(0.728, 0.758, Math.pow(u, 0.82)) - Math.pow(Math.max(0, u - 0.76) / 0.24, 2) * 0.052;
      // Sweeping upward rear wheel arch line, low & flush with floorboard/rockers up front
      yBot =
        u < 0.28
          ? THREE.MathUtils.lerp(0.252, 0.295, u / 0.28)
          : THREE.MathUtils.lerp(0.295, 0.585, Math.pow((u - 0.28) / 0.72, 1.15));
      // Full iconic Vespa/Evo bulbous curved flanks peaking at u ~ 0.36 then tapering smoothly
      halfW = 0.194 + Math.sin(u * Math.PI * 0.92) * 0.050 - Math.pow(u, 2.2) * 0.092;
    } else {
      // Smooth aerodynamic rounded tail closure
      const u = (t - 0.89) / 0.11;
      const ease = Math.cos(u * Math.PI * 0.5);
      yTop = THREE.MathUtils.lerp(0.650, 0.706, ease);
      yBot = THREE.MathUtils.lerp(0.635, 0.585, ease);
      halfW = Math.max(0.015, 0.116 * ease);
    }

    const yMid = (yTop + yBot) * 0.5;
    const halfH = Math.max(0.0001, (yTop - yBot) * 0.5);

    for (let ia = 0; ia <= segA; ia++) {
      const v = ia / segA;
      const ang = v * Math.PI * 2;
      const sinA = Math.sin(ang);
      const cosA = -Math.cos(ang); // -1 at bottom, 0 at side, +1 at top

      const signS = Math.sign(sinA);
      const signC = Math.sign(cosA);
      const sx = signS * Math.pow(Math.abs(sinA), 0.86);
      const sy = signC * Math.pow(Math.abs(cosA), 0.86);
      const shoulderPinch = cosA > 0.15 ? 1 - 0.05 * Math.pow(cosA, 1.4) : 1;

      const x = sx * halfW * shoulderPinch;
      const y = yMid + sy * halfH;

      positions.push(x, y, z);
      const vHeight = THREE.MathUtils.clamp((y - 0.26) / 0.50, 0, 1);
      uvs.push(t, vHeight);
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ia = 0; ia < segA; ia++) {
      const a = iz * (segA + 1) + ia;
      const b = a + 1;
      const c = a + (segA + 1);
      const d = c + 1;
      indices.push(a, c, d, a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth domed curved painted front fender hugging right above the front tire (Photos 1 & 2).
 */
function buildScooterFrontFenderGeometry(): THREE.BufferGeometry {
  const segArc = 20;
  const segCross = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const wheelCenterY = 0.235;
  const wheelCenterZ = 0.14; // local inside forkSteerRef
  const archR = 0.278;

  for (let i = 0; i <= segArc; i++) {
    const t = i / segArc; // 0 = rear behind fork, 1 = sleek pointed front ducktail tip
    const ang = THREE.MathUtils.lerp(-0.42, 0.92, t);
    const cy = wheelCenterY + Math.cos(ang) * archR + (t > 0.65 ? (t - 0.65) * 0.032 : 0);
    const cz = wheelCenterZ + Math.sin(ang) * archR + (t > 0.65 ? (t - 0.65) * 0.045 : 0);
    // Taper smoothly toward front beak tip
    const halfW = THREE.MathUtils.lerp(0.088, 0.068, t) * (1 - 0.22 * Math.pow(Math.max(0, t - 0.72) / 0.28, 2));
    const domeH = THREE.MathUtils.lerp(0.052, 0.022, t);

    for (let j = 0; j <= segCross; j++) {
      const u = j / segCross;
      const phi = (u - 0.5) * Math.PI;
      const x = Math.sin(phi) * halfW;
      const rOff = (Math.cos(phi) - 1) * domeH;
      const y = cy + Math.cos(ang) * rOff;
      const z = cz + Math.sin(ang) * rOff;
      positions.push(x, y, z);
      uvs.push(u, t);
    }
  }

  for (let i = 0; i < segArc; i++) {
    for (let j = 0; j < segCross; j++) {
      const a = i * (segCross + 1) + j;
      const b = a + 1;
      const c = a + (segCross + 1);
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Watertight contoured two-level VinFast Evo Grand leather saddle:
 * - Sealed pole caps at front & rear, bottom skirt tucked flush into the rear body shell (zero under-seat gap!)
 * - Recessed front nose at z = -0.145 so zero saddle edge ever protrudes in front of the rider's body
 * - Plush flat driver pocket at z = -0.27 (yTop = 0.782) so rider's buttocks rest firmly flush on the cushion!
 */
function buildScooterSaddleGeometry(): THREE.BufferGeometry {
  const segZ = 26;
  const segA = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const t = iz / segZ; // 0 = front closed pole (z = -0.145), 1 = rear closed pole (z = -0.765)
    const z = THREE.MathUtils.lerp(-0.145, -0.765, t);

    let halfW: number;
    let yTop: number;
    let yBot: number;

    if (iz === 0) {
      halfW = 0.0001;
      yTop = 0.722;
      yBot = 0.722;
    } else if (iz === segZ) {
      halfW = 0.0001;
      yTop = 0.780;
      yBot = 0.780;
    } else if (t < 0.13) {
      const u = t / 0.13;
      const ease = Math.sin(u * Math.PI * 0.5);
      halfW = THREE.MathUtils.lerp(0.056, 0.136, ease);
      yTop = THREE.MathUtils.lerp(0.732, 0.782, ease);
      yBot = THREE.MathUtils.lerp(0.700, 0.692, ease);
    } else if (t < 0.90) {
      const u = (t - 0.13) / 0.77;
      halfW = 0.136 + Math.sin(u * Math.PI * 0.88) * 0.044 - Math.pow(u, 2.4) * 0.026;
      const driverDip = -Math.exp(-Math.pow((u - 0.24) / 0.26, 2)) * 0.012;
      const rearRise = THREE.MathUtils.smoothstep(u, 0.44, 0.88) * 0.036;
      yTop = 0.790 + driverDip + rearRise;
      // Bottom embeds deeply into rearBodyShell (yTop ~0.73..0.75) for a 100% tight seam
      yBot = THREE.MathUtils.lerp(0.692, 0.732, u);
    } else {
      const u = (t - 0.90) / 0.10;
      const ease = Math.cos(u * Math.PI * 0.5);
      halfW = Math.max(0.016, 0.146 * ease);
      yTop = THREE.MathUtils.lerp(0.784, 0.824, ease);
      yBot = THREE.MathUtils.lerp(0.768, 0.732, ease);
    }

    const yMid = (yTop + yBot) * 0.5;
    const halfH = Math.max(0.0001, (yTop - yBot) * 0.5);

    for (let ia = 0; ia <= segA; ia++) {
      const v = ia / segA;
      const ang = v * Math.PI * 2;
      const sinA = Math.sin(ang);
      const cosA = -Math.cos(ang);
      const sx = Math.sign(sinA) * Math.pow(Math.abs(sinA), 0.78);
      const sy = cosA > 0 ? Math.pow(cosA, 0.58) : -Math.pow(-cosA, 0.85);
      positions.push(sx * halfW, yMid + sy * halfH, z);
      uvs.push(v, t);
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ia = 0; ia < segA; ia++) {
      const a = iz * (segA + 1) + ia;
      const b = a + 1;
      const c = a + (segA + 1);
      const d = c + 1;
      indices.push(a, c, d, a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Swept brushed-aluminum tubular U-shaped rear passenger grab rail (Photos 1 & 2).
 */
function buildScooterGrabRailGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.142, 0.728, -0.58),
    new THREE.Vector3(-0.158, 0.785, -0.69),
    new THREE.Vector3(-0.132, 0.842, -0.81),
    new THREE.Vector3(0.0, 0.854, -0.855),
    new THREE.Vector3(0.132, 0.842, -0.81),
    new THREE.Vector3(0.158, 0.785, -0.69),
    new THREE.Vector3(0.142, 0.728, -0.58)
  ]);
  return new THREE.TubeGeometry(curve, 36, 0.0145, 10, false);
}

/**
 * Smooth sculpted aerodynamic handlebar headlamp nacelle (Photo 2):
 * rounded central ovoid housing tapering smoothly out into left & right handlebar pods.
 */
function buildScooterHandlebarCowlGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.12, 28, 22);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ax = Math.abs(x) / 0.12;
    // Widen cleanly into smooth sculpted handlebar pods while keeping central headlight dome full
    x *= 1.48;
    const taper = 1 - 0.42 * Math.pow(ax, 1.5);
    y *= 0.74 * taper;
    z *= 0.86 * (1 - 0.34 * Math.pow(ax, 1.4));
    // Slight swept-back sport taper at the outer ends
    z -= Math.pow(ax, 1.6) * 0.036;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Angled curved matte-black steel rearview mirror stalk (Photo 2).
 */
function buildScooterMirrorStalkGeometry(side: -1 | 1): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * 0.135, 0.048, -0.012),
    new THREE.Vector3(side * 0.148, 0.115, -0.010),
    new THREE.Vector3(side * 0.215, 0.175, -0.018),
    new THREE.Vector3(side * 0.268, 0.218, -0.025)
  ]);
  return new THREE.TubeGeometry(curve, 16, 0.0062, 8, false);
}

/**
 * Sculpted enclosed matte-black rear hub-motor swingarm side casing (Photo 1).
 */
function buildScooterSwingarmCaseGeometry(side: -1 | 1): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.22, 0.235);
  shape.quadraticCurveTo(-0.24, 0.31, -0.38, 0.315);
  shape.lineTo(-0.62, 0.285);
  shape.quadraticCurveTo(-0.69, 0.24, -0.64, 0.185);
  shape.lineTo(-0.32, 0.185);
  shape.quadraticCurveTo(-0.22, 0.195, -0.22, 0.235);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.010,
    bevelSegments: 3
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(side * 0.095 + (side === 1 ? 0.018 : -0.018), 0, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Upper nose dark charcoal trim with crisp VINFAST lettering + 3 curved horn louvers (Photo 2).
 */
function createFrontApronGrilleTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 384, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 0, 384);
    grad.addColorStop(0, '#3a404a');
    grad.addColorStop(0.5, '#2b3038');
    grad.addColorStop(1, '#1d2128');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 384);

    // Subtle top chrome hairline border
    ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.fillRect(0, 0, 256, 8);

    // Crisp VINFAST emblem lettering
    ctx.fillStyle = '#e8eef7';
    ctx.font = '800 32px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VINFAST', 128, 72);

    // Three signature curved black recessed horn grille slots (exact Photo 2!)
    const slotYs = [196, 246, 294];
    const slotWs = [132, 108, 78];
    slotYs.forEach((sy, idx) => {
      const sw = slotWs[idx];
      ctx.fillStyle = '#090b0f';
      ctx.beginPath();
      ctx.roundRect(128 - sw / 2, sy, sw, 26, 13);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  });
}

/**
 * Perforated stainless-steel front disc brake rotor texture (Photos 1 & 2).
 */
function createBrakeDiscTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx) => {
    ctx.clearRect(0, 0, 256, 256);
    const cx = 128;
    const cy = 128;

    // Outer brushed steel braking surface ring
    const grad = ctx.createRadialGradient(cx, cy, 48, cx, cy, 122);
    grad.addColorStop(0, '#30353e');
    grad.addColorStop(0.45, '#505865');
    grad.addColorStop(0.55, '#cbd5e1');
    grad.addColorStop(0.85, '#e2e8f0');
    grad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.fill();

    // Dark center hub mount
    ctx.fillStyle = '#1e232b';
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.fill();

    // 5 metallic mounting bolts
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.fillStyle = '#d8e0ec';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 38, cy + Math.sin(a) * 38, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Drilled cooling ventilation holes around the steel rotor band
    ctx.fillStyle = '#181c22';
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      for (const rr of [76, 94, 108]) {
        const ang = a + (rr === 94 ? 0.08 : rr === 108 ? 0.16 : 0);
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

/**
 * Procedural scooter tire tread bump map for realistic road grip texture.
 */
function createTireTreadBump(): THREE.CanvasTexture {
  const tex = makeCanvasTex(
    256,
    256,
    (ctx) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#202020';
      ctx.lineWidth = 6;
      for (let y = 0; y < 256; y += 22) {
        ctx.beginPath();
        ctx.moveTo(0, y + 10);
        ctx.lineTo(124, y);
        ctx.lineTo(256, y + 10);
        ctx.stroke();
      }
    },
    false
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  return tex;
}

/**
 * Custom painted rear side body panel texture with the signature VinFast EVO GRAND logo,
 * dot-matrix accent gradient, and sweeping matte-charcoal lower contrast swoosh (Photos 1 & 2)!
 */
export function createScooterRearBodyTexture(
  bodyHex: string,
  accentHex: string,
  isDarkBody: boolean
): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, (ctx) => {
    // 1. Rich base body paint
    ctx.fillStyle = bodyHex;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle upper metallic sheen highlight along shoulder
    const sheen = ctx.createLinearGradient(0, 0, 0, 512);
    sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
    sheen.addColorStop(0.32, 'rgba(255,255,255,0.03)');
    sheen.addColorStop(0.75, 'rgba(0,0,0,0.14)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.26)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 512, 512);

    // 2. Signature sweeping matte-charcoal lower flank swoosh (bottom-right rising toward tail)
    // Note: u (x) = 0 front .. 512 rear tail; v (y inverted in canvas: y=512 bottom, y=0 top)
    ctx.fillStyle = '#20242c';
    ctx.beginPath();
    ctx.moveTo(145, 512);
    ctx.quadraticCurveTo(280, 392, 428, 355);
    ctx.quadraticCurveTo(478, 344, 512, 348);
    ctx.lineTo(512, 512);
    ctx.closePath();
    ctx.fill();

    // Subtle sculpted bevel highlight along the swoosh edge
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(145, 510);
    ctx.quadraticCurveTo(280, 390, 428, 353);
    ctx.quadraticCurveTo(478, 342, 512, 346);
    ctx.stroke();

    // 3. Dynamic halftone dot-matrix pattern sweeping behind the EVO GRAND badge (exact Photo 1!)
    ctx.fillStyle = isDarkBody ? 'rgba(255, 210, 75, 0.36)' : 'rgba(255, 232, 160, 0.42)';
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 14; col++) {
        const dx = 315 + col * 13 + row * 4;
        const dy = 335 - row * 11 - col * 2.2;
        const r = Math.max(1.2, 3.2 - col * 0.14);
        ctx.beginPath();
        ctx.arc(dx, dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Crisp slanted "EVO GRAND" graphic decal + metallic pin-stripe & subtle micro-patina on rear flank
    ctx.strokeStyle = isDarkBody ? 'rgba(148, 197, 255, 0.42)' : 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(80, 272);
    ctx.quadraticCurveTo(240, 232, 468, 208);
    ctx.stroke();

    // Subtle metallic flake & realistic micro-scuff lines near lower skirt
    for (let i = 0; i < 28; i++) {
      const sx = 160 + ((i * 53) % 330);
      const sy = 385 + ((i * 31) % 115);
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 12 + (i % 5) * 4, sy - 2 + (i % 3));
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(310, 316);
    ctx.rotate(-0.20);
    ctx.font = 'italic 900 48px "Arial Black", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = isDarkBody ? '#e2e8f0' : 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.fillStyle = accentHex;
    ctx.fillText('EVO', -28, 0);
    ctx.strokeText('EVO', -28, 0);

    ctx.fillStyle = '#fde047';
    ctx.font = 'italic 900 18px "Segoe UI", Arial, sans-serif';
    ctx.fillText('GRAND', 52, -10);
    ctx.restore();
  });
}

/**
 * Contoured pebbled black/brown leather saddle texture with crisp white double top-stitching (Photos 1 & 2).
 */
export function createScooterSaddleTexture(seatHex: string): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, (ctx) => {
    ctx.fillStyle = seatHex;
    ctx.fillRect(0, 0, 512, 512);

    // Fine leather pebble grain
    for (let i = 0; i < 2400; i++) {
      const gx = (i * 97) % 512;
      const gy = (i * 173) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(gx, gy, 2, 2);
    }

    // Crisp white double-stitching seam lines running along left & right edges of top seat cushion!
    // In buildScooterSaddleGeometry: u = 0.5 is top center (x=256), side shoulders at u ~ 0.36 & 0.64 (x ~ 184 & 328)
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.88)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    for (const sx of [184, 328]) {
      ctx.beginPath();
      ctx.moveTo(sx, 28);
      ctx.lineTo(sx, 480);
      ctx.stroke();
    }
    // Cross-stitch contour between driver & passenger tiers
    ctx.beginPath();
    ctx.moveTo(184, 232);
    ctx.quadraticCurveTo(256, 250, 328, 232);
    ctx.stroke();
    ctx.setLineDash([]);
  });
}

export function createScooterGeometryKit(): ScooterGeometryKit {
  const frontApron = buildScooterFrontApronGeometry();
  const innerLegShield = buildScooterInnerLegShieldGeometry();
  const steeringNeckCollar = buildScooterSteeringNeckCollarGeometry();
  const floorboardDeck = buildScooterFloorboardGeometry();
  const bellyPan = buildScooterBellyPanGeometry();
  const underSeatBulkhead = buildScooterUnderSeatBulkheadGeometry();
  const lowerSideSkirtL = buildScooterLowerSideSkirtGeometry(-1);
  const lowerSideSkirtR = buildScooterLowerSideSkirtGeometry(1);
  const rearBodyShell = buildScooterRearBodyShellGeometry();

  const rearUnderFender = new THREE.CylinderGeometry(0.262, 0.262, 0.195, 24, 1, false, -0.85, 2.25);
  rearUnderFender.rotateZ(Math.PI / 2);

  const frontFender = buildScooterFrontFenderGeometry();
  const saddle = buildScooterSaddleGeometry();
  const grabRail = buildScooterGrabRailGeometry();
  const handlebarCowl = buildScooterHandlebarCowlGeometry();
  const mirrorStalkL = buildScooterMirrorStalkGeometry(-1);
  const mirrorStalkR = buildScooterMirrorStalkGeometry(1);

  // Thick sculpted scooter tire (Torus centered in YZ plane, axle along X)
  const tire = new THREE.TorusGeometry(0.168, 0.066, 16, 36);
  tire.rotateY(Math.PI / 2);
  tire.scale(0.88, 1, 1);

  const rimOuter = new THREE.TorusGeometry(0.132, 0.016, 10, 28);
  rimOuter.rotateY(Math.PI / 2);

  const swingarmCaseL = buildScooterSwingarmCaseGeometry(-1);
  const swingarmCaseR = buildScooterSwingarmCaseGeometry(1);
  const frontApronGrilleTex = createFrontApronGrilleTexture();
  const brakeDiscTex = createBrakeDiscTexture();
  const tireTreadBump = createTireTreadBump();

  return {
    frontApron,
    innerLegShield,
    steeringNeckCollar,
    floorboardDeck,
    bellyPan,
    underSeatBulkhead,
    lowerSideSkirtL,
    lowerSideSkirtR,
    rearBodyShell,
    rearUnderFender,
    frontFender,
    saddle,
    grabRail,
    handlebarCowl,
    mirrorStalkL,
    mirrorStalkR,
    tire,
    rimOuter,
    swingarmCaseL,
    swingarmCaseR,
    frontApronGrilleTex,
    brakeDiscTex,
    tireTreadBump,
    dispose: () => {
      frontApron.dispose();
      innerLegShield.dispose();
      steeringNeckCollar.dispose();
      floorboardDeck.dispose();
      bellyPan.dispose();
      underSeatBulkhead.dispose();
      lowerSideSkirtL.dispose();
      lowerSideSkirtR.dispose();
      rearBodyShell.dispose();
      rearUnderFender.dispose();
      frontFender.dispose();
      saddle.dispose();
      grabRail.dispose();
      handlebarCowl.dispose();
      mirrorStalkL.dispose();
      mirrorStalkR.dispose();
      tire.dispose();
      rimOuter.dispose();
      swingarmCaseL.dispose();
      swingarmCaseR.dispose();
      frontApronGrilleTex.dispose();
      brakeDiscTex.dispose();
      tireTreadBump.dispose();
    }
  };
}

// ===========================================================================
// PART 2: BLENDER-SCULPTED FEMALE ANATOMY, BIKINI PG & SALES LADY GEOMETRIES
// ===========================================================================

/**
 * Anatomically tapered slender feminine upper arm & forearm geometries (LatheGeometry, origin at joint = 0).
 */
export function buildSculptedFemaleArmGeometries(): {
  upperArm: THREE.BufferGeometry;
  forearm: THREE.BufferGeometry;
  sleeveUpper: THREE.BufferGeometry;
  sleeveForearm: THREE.BufferGeometry;
} {
  const upperPts = [
    new THREE.Vector2(0.001, 0.032),
    new THREE.Vector2(0.036, 0.018),
    new THREE.Vector2(0.039, -0.020),
    new THREE.Vector2(0.034, -0.095),
    new THREE.Vector2(0.030, -0.175),
    new THREE.Vector2(0.026, -0.245),
    new THREE.Vector2(0.001, -0.258)
  ];
  const upperArm = new THREE.LatheGeometry(upperPts, 20);
  upperArm.computeVertexNormals();

  const forePts = [
    new THREE.Vector2(0.001, 0.020),
    new THREE.Vector2(0.026, 0.004),
    new THREE.Vector2(0.028, -0.045),
    new THREE.Vector2(0.024, -0.125),
    new THREE.Vector2(0.019, -0.205),
    new THREE.Vector2(0.017, -0.228),
    new THREE.Vector2(0.001, -0.236)
  ];
  const forearm = new THREE.LatheGeometry(forePts, 20);
  forearm.computeVertexNormals();

  // Fitted white office blouse sleeve (slightly fuller with subtle crisp cuff taper)
  const slUpperPts = upperPts.map((p) => new THREE.Vector2(p.x * 1.12, p.y));
  const sleeveUpper = new THREE.LatheGeometry(slUpperPts, 20);
  sleeveUpper.computeVertexNormals();

  const slForePts = [
    new THREE.Vector2(0.001, 0.020),
    new THREE.Vector2(0.030, 0.004),
    new THREE.Vector2(0.032, -0.050),
    new THREE.Vector2(0.028, -0.140),
    new THREE.Vector2(0.025, -0.200),
    new THREE.Vector2(0.027, -0.218),
    new THREE.Vector2(0.001, -0.224)
  ];
  const sleeveForearm = new THREE.LatheGeometry(slForePts, 20);
  sleeveForearm.computeVertexNormals();

  return { upperArm, forearm, sleeveUpper, sleeveForearm };
}

/**
 * Slender sculpted bare female lower leg (knee -> graceful calf muscle -> slim ankle).
 * Origin at knee joint (y = 0), ankle reaches y = -0.395.
 */
export function buildSculptedBareCalfGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0.028),
    new THREE.Vector2(0.042, 0.010),
    new THREE.Vector2(0.041, -0.030),
    new THREE.Vector2(0.049, -0.105),
    new THREE.Vector2(0.047, -0.175),
    new THREE.Vector2(0.037, -0.265),
    new THREE.Vector2(0.028, -0.345),
    new THREE.Vector2(0.027, -0.398),
    new THREE.Vector2(0.001, -0.412)
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Subtle natural calf fullness toward rear (-Z) & slender shin ridge forward (+Z)
    const calfBack = Math.exp(-Math.pow((y + 0.13) / 0.10, 2)) * 0.009;
    pos.setXYZ(i, x * 0.94, y, z * 1.04 - (z < 0 ? calfBack : 0));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Arched pointed-toe female stiletto pump / boot foot geometry (Photo 3 black patent pumps & PG stiletto boots).
 * Origin sits cleanly at the ankle base; sole touches y = -0.068.
 */
export function buildSculptedStilettoFootGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Side profile (z along shape X, y along shape Y)
  shape.moveTo(-0.044, 0.020);
  shape.lineTo(0.026, 0.020);
  shape.quadraticCurveTo(0.075, -0.018, 0.148, -0.052); // graceful sleek pointed toe vamp
  shape.quadraticCurveTo(0.156, -0.064, 0.135, -0.066);
  shape.lineTo(0.055, -0.064); // ball of foot on ground
  shape.quadraticCurveTo(0.012, -0.024, -0.022, -0.014); // high feminine stiletto arch!
  shape.lineTo(-0.046, -0.012);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.054,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.009,
    bevelSegments: 3
  });
  geo.translate(0, 0, -0.027);
  geo.rotateY(-Math.PI / 2);
  // Gently narrow the pointed toe tip along X
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (z > 0.04) {
      const toeT = THREE.MathUtils.clamp((z - 0.04) / 0.12, 0, 1);
      pos.setX(i, x * (1 - 0.62 * toeT * toeT));
    }
    pos.setY(i, y);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * High-waisted dark navy-black knee-length pencil skirt hugging waist, curved feminine hips & tapering neatly above knees (Photo 3).
 * Local Y: +0.185 (high waist) down to -0.345 (just above knees).
 */
export function buildSculptedPencilSkirtGeometry(): THREE.BufferGeometry {
  const height = 0.53;
  const geo = new THREE.CylinderGeometry(0.10, 0.10, height, 48, 24, false);
  geo.translate(0, -0.08, 0); // top = +0.185, bottom = -0.345
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const ox = pos.getX(i);
    const y = pos.getY(i);
    const oz = pos.getZ(i);
    const r = Math.hypot(ox, oz);
    if (r < 0.005) continue;
    const nx = ox / r;
    const nz = oz / r;
    const t = THREE.MathUtils.clamp((0.185 - y) / height, 0, 1); // 0=high waist, 0.34=fullest hip, 1.0=knee hem

    let rx: number;
    let rz: number;
    if (t < 0.34) {
      const u = t / 0.34;
      const ease = u * u * (3 - 2 * u);
      rx = THREE.MathUtils.lerp(0.100, 0.156, ease);
      rz = THREE.MathUtils.lerp(0.080, 0.122, ease);
    } else {
      const u = (t - 0.34) / 0.66;
      const ease = u * u * (3 - 2 * u);
      // Iconic tailored pencil skirt taper curving inward gracefully toward knees
      rx = THREE.MathUtils.lerp(0.156, 0.122, ease);
      rz = THREE.MathUtils.lerp(0.122, 0.096, ease);
    }

    // Smooth curved glute contour on rear (-Z)
    let zShift = 0;
    if (nz < -0.1 && t > 0.12 && t < 0.58) {
      const glute = Math.exp(-Math.pow((t - 0.32) / 0.15, 2)) * (-nz) * 0.022;
      zShift -= glute;
    }

    pos.setXYZ(i, nx * rx, y, nz * rz + zShift);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 3D sculpted bikini triangle halter cup shell (sits slightly proud over the hourglass bust for real 3D fabric volume!).
 */
export function buildSculptedBikiniCupGeometry(side: -1 | 1): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.056, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62);
  geo.rotateX(Math.PI * 0.5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Triangular halter-cup narrowing slightly toward the upper apex
    if (y > 0) {
      const up = THREE.MathUtils.clamp(y / 0.056, 0, 1);
      x *= 1 - 0.42 * up;
      y *= 1.15;
    } else {
      y *= 0.88;
    }
    x *= 1.06;
    z *= 0.66;
    // Slight outward anatomical tilt
    const rx = x * Math.cos(side * 0.18) - z * Math.sin(side * 0.18);
    const rz = x * Math.sin(side * 0.18) + z * Math.cos(side * 0.18);
    pos.setXYZ(i, rx, y, rz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 3D sculpted sheer runway hip-wrap sarong draped asymmetrically around bikini hips (exact Photo 4 styling!).
 */
export function buildSculptedBikiniSarongGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.148, 0.172, 0.24, 44, 14, true);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ox = pos.getX(i);
    let y = pos.getY(i);
    const oz = pos.getZ(i);
    const ang = Math.atan2(ox, oz); // 0 = front (+Z)
    const tDown = THREE.MathUtils.clamp((0.12 - y) / 0.24, 0, 1);

    // Asymmetric diagonal cutaway hemline sweeping gracefully up toward the side-hip knot (Photo 4!)
    const diagLift = Math.sin(ang - 0.65) * 0.058 * tDown;
    y += diagLift;

    // Gentle fabric ripples fluttering organically along lower edge
    const ripple = (Math.sin(ang * 7) * 0.008 + Math.cos(ang * 11) * 0.004) * tDown;
    const r = Math.hypot(ox, oz) || 1;
    const sc = (r + ripple) / r;
    pos.setXYZ(i, ox * sc * 1.04, y, oz * sc * 0.86);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved plush sculpted bunny ear geometry (gracefully arched tapering ear with concave inner velvet pocket).
 */
export function buildSculptedBunnyEarGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.016, 0.0),
    new THREE.Vector2(0.026, 0.045),
    new THREE.Vector2(0.032, 0.105),
    new THREE.Vector2(0.027, 0.165),
    new THREE.Vector2(0.015, 0.205),
    new THREE.Vector2(0.002, 0.222)
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    const t = THREE.MathUtils.clamp(y / 0.222, 0, 1);
    // Flatten front-to-back into a true sculpted bunny ear silhouette + gentle backward curve near tip
    z *= 0.34;
    z -= Math.pow(t, 2.2) * 0.028;
    // Slight concave cup on front face
    if (z > 0) {
      z -= Math.exp(-Math.pow(x / 0.018, 2)) * Math.sin(t * Math.PI) * 0.0045;
    }
    pos.setXYZ(i, x * 1.05, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Crisp 1024x1024 VinFast Female Sales Consultant fitted white button-down blouse + high-waist navy skirt seam
 * mapped seamlessly onto buildPgHourglassTorsoGeometry() (u = 0.5 front center, v = 1 top neck, v = 0 hip).
 * Matches Photo 3 exactly!
 */
export function createSalesLadyBlouseTexture(): THREE.CanvasTexture {
  return makeCanvasTex(1024, 1024, (ctx) => {
    // 1. Crisp luminous fitted white dress blouse base
    const shirt = ctx.createLinearGradient(0, 0, 0, 1024);
    shirt.addColorStop(0, '#ffffff');
    shirt.addColorStop(0.5, '#f6f9fd');
    shirt.addColorStop(0.85, '#eaeff7');
    shirt.addColorStop(1, '#e1e8f2');
    ctx.fillStyle = shirt;
    ctx.fillRect(0, 0, 1024, 1024);

    // Subtle realistic cotton drape & bust-dart contour shading
    for (const s of [-1, 1] as const) {
      const dart = ctx.createLinearGradient(512 + s * 66, 360, 512 + s * 66, 620);
      dart.addColorStop(0, 'rgba(148, 163, 184, 0.22)');
      dart.addColorStop(0.5, 'rgba(148, 163, 184, 0.14)');
      dart.addColorStop(1, 'rgba(148, 163, 184, 0)');
      ctx.strokeStyle = dart;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(512 + s * 76, 355);
      ctx.quadraticCurveTo(512 + s * 54, 490, 512 + s * 46, 635);
      ctx.stroke();
    }

    // Subtle fabric fold wrinkles across fitted waist
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.20)';
    ctx.lineWidth = 3;
    for (const fy of [450, 505, 558]) {
      ctx.beginPath();
      ctx.moveTo(410, fy);
      ctx.quadraticCurveTo(512, fy + 16, 614, fy);
      ctx.stroke();
    }

    // 2. Open V-neck luminous fair skin décolletage & collarbones (Photo 3!)
    const skin = ctx.createLinearGradient(512, 0, 512, 290);
    skin.addColorStop(0, '#fce0cf');
    skin.addColorStop(0.65, '#f8d3be');
    skin.addColorStop(1, '#f0c4ac');
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(1024, 0);
    ctx.lineTo(1024, 88);
    ctx.lineTo(626, 98);
    ctx.quadraticCurveTo(564, 178, 512, 268);
    ctx.quadraticCurveTo(460, 178, 398, 98);
    ctx.lineTo(0, 88);
    ctx.closePath();
    ctx.fill();

    // Subtle delicate collarbones inside open V-neck
    ctx.strokeStyle = 'rgba(255, 246, 240, 0.55)';
    ctx.lineWidth = 4;
    for (const s of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(512 + s * 16, 136);
      ctx.quadraticCurveTo(512 + s * 52, 128, 512 + s * 92, 146);
      ctx.stroke();
    }

    // 3. Crisp folded pointed white office blouse collar lapels (Photo 3)
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.52)';
    ctx.lineWidth = 3.5;
    for (const s of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(512 + s * 4, 266);
      ctx.lineTo(512 + s * 106, 98);
      ctx.lineTo(512 + s * 144, 152);
      ctx.quadraticCurveTo(512 + s * 78, 206, 512 + s * 4, 266);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 4. Vertical center front button placket + glossy pearl buttons (Photo 3!)
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(496, 264, 32, 410);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.44)';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(496, 264, 32, 410);

    for (const by of [306, 376, 446, 516, 586]) {
      ctx.fillStyle = 'rgba(100, 116, 139, 0.30)';
      ctx.beginPath();
      ctx.arc(513, by + 2, 7.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(512, by, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // 5. High-waisted dark navy-black pencil skirt top band (v = 0.0..0.38 -> canvas y = 632..1024)
    const skirtGrad = ctx.createLinearGradient(0, 632, 0, 1024);
    skirtGrad.addColorStop(0, '#141a29');
    skirtGrad.addColorStop(0.12, '#111624');
    skirtGrad.addColorStop(1, '#0d121e');
    ctx.fillStyle = skirtGrad;
    ctx.fillRect(0, 632, 1024, 392);

    // Tailored horizontal waist seam stitching on dark pencil skirt
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 635);
    ctx.lineTo(1024, 635);
    ctx.moveTo(0, 680);
    ctx.lineTo(1024, 680);
    ctx.stroke();
  });
}

/**
 * Brushed silver-gold VinFast employee nametag texture pinned on left chest (Photo 3).
 */
export function createVinFastNametagTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 96, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 256, 96);
    grad.addColorStop(0, '#f3ebd8');
    grad.addColorStop(0.5, '#e6d8b5');
    grad.addColorStop(1, '#d2c098');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 96);

    ctx.strokeStyle = '#7c6a46';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 88);

    // Small V logo left + VINFAST text right
    ctx.fillStyle = '#183878';
    ctx.font = '900 44px "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('V', 20, 48);

    ctx.fillStyle = '#1e293b';
    ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
    ctx.fillText('VINFAST', 66, 38);
    ctx.fillStyle = '#475569';
    ctx.font = '600 18px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Tư Vấn Bán Hàng', 66, 68);
  });
}

export type SalesLadyExpression = 'warm_smile' | 'soft_blink' | 'gentle_talk';

/**
 * Dedicated 1024x1024 refined natural Vietnamese beauty consultant face textures (matching Photo 3!):
 * luminous porcelain ivory skin, soft dark-brown almond eyes, delicate nose, soft coral-rose welcoming smile.
 */
export function createSalesLadyFaceTextures(): Record<SalesLadyExpression, THREE.CanvasTexture> {
  const modes: SalesLadyExpression[] = ['warm_smile', 'soft_blink', 'gentle_talk'];
  const out = {} as Record<SalesLadyExpression, THREE.CanvasTexture>;

  for (const mode of modes) {
    out[mode] = makeCanvasTex(1024, 1024, (ctx) => {
      const cx = 512;

      // 1. Smooth luminous porcelain-ivory East-Asian complexion
      const base = ctx.createRadialGradient(cx, 495, 36, cx, 520, 485);
      base.addColorStop(0, '#ffede1');
      base.addColorStop(0.48, '#fbe0cf');
      base.addColorStop(0.84, '#f0cbb6');
      base.addColorStop(1, '#e1b49d');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 1024, 1024);

      // Soft delicate nose contour & luminous bridge highlight
      for (const s of [-1, 1] as const) {
        const ns = ctx.createLinearGradient(cx + s * 10, 460, cx + s * 26, 560);
        ns.addColorStop(0, 'rgba(176, 122, 100, 0.22)');
        ns.addColorStop(1, 'rgba(176, 122, 100, 0)');
        ctx.fillStyle = ns;
        ctx.beginPath();
        ctx.ellipse(cx + s * 17, 514, 11, 48, s * -0.05, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255, 250, 246, 0.56)';
      ctx.beginPath();
      ctx.ellipse(cx, 520, 9, 46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(122, 74, 60, 0.52)';
      ctx.beginPath();
      ctx.ellipse(cx - 14, 574, 6.2, 3.2, 0.26, 0, Math.PI * 2);
      ctx.ellipse(cx + 14, 574, 6.2, 3.2, -0.26, 0, Math.PI * 2);
      ctx.fill();

      // 2. Expressive refined dark-espresso almond eyes & natural dark-brown brows
      const eyeY = 446;
      const eyeDx = 64;
      const eyeRx = 35;
      const eyeRy = 20.5;

      for (const s of [-1, 1] as const) {
        const ex = cx + s * eyeDx;
        // Soft natural double eyelid crease
        ctx.strokeStyle = 'rgba(142, 88, 72, 0.44)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(ex - s * 27, eyeY - 14);
        ctx.quadraticCurveTo(ex, eyeY - 27, ex + s * 30, eyeY - 16);
        ctx.stroke();

        if (mode === 'soft_blink') {
          ctx.strokeStyle = '#161110';
          ctx.lineWidth = 4.8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ex - s * 28, eyeY + 2);
          ctx.quadraticCurveTo(ex, eyeY + 13, ex + s * 30, eyeY + 2);
          ctx.stroke();
        } else {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(ex - s * eyeRx, eyeY + 3);
          ctx.bezierCurveTo(
            ex - s * (eyeRx * 0.45),
            eyeY - eyeRy * 1.2,
            ex + s * (eyeRx * 0.55),
            eyeY - eyeRy * 1.15,
            ex + s * eyeRx,
            eyeY - 1
          );
          ctx.bezierCurveTo(
            ex + s * (eyeRx * 0.5),
            eyeY + eyeRy * 0.94,
            ex - s * (eyeRx * 0.45),
            eyeY + eyeRy * 0.96,
            ex - s * eyeRx,
            eyeY + 3
          );
          ctx.closePath();
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.clip();

          // Warm rich dark-chocolate East-Asian iris
          const irisR = 19.2;
          const irisGrad = ctx.createRadialGradient(ex, eyeY + 2, 3, ex, eyeY, irisR);
          irisGrad.addColorStop(0, '#0d0908');
          irisGrad.addColorStop(0.45, '#3b2418');
          irisGrad.addColorStop(0.82, '#24140d');
          irisGrad.addColorStop(1, '#110a08');
          ctx.fillStyle = irisGrad;
          ctx.beginPath();
          ctx.arc(ex, eyeY + 0.5, irisR, 0, Math.PI * 2);
          ctx.fill();

          // Bright glossy studio catchlights
          ctx.fillStyle = 'rgba(255,255,255,0.96)';
          ctx.beginPath();
          ctx.ellipse(ex - 5.5, eyeY - 5.2, 5.2, 3.8, -0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(ex + 5.8, eyeY + 5.4, 2.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Delicate dark eyeliner & natural curled lashes
          ctx.strokeStyle = '#151010';
          ctx.lineWidth = 4.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ex - s * (eyeRx - 1), eyeY + 2);
          ctx.bezierCurveTo(
            ex - s * (eyeRx * 0.45),
            eyeY - eyeRy * 1.22,
            ex + s * (eyeRx * 0.55),
            eyeY - eyeRy * 1.15,
            ex + s * (eyeRx + 5.5),
            eyeY - 4.5
          );
          ctx.stroke();
        }

        // Sleek natural dark-espresso eyebrows matching her black chignon bun (Photo 3!)
        ctx.strokeStyle = '#2d2320';
        ctx.lineCap = 'round';
        ctx.lineWidth = 6.2;
        ctx.beginPath();
        ctx.moveTo(ex - s * 31, 404);
        ctx.quadraticCurveTo(ex + s * 4, 392, ex + s * 36, 402);
        ctx.stroke();
      }

      // 3. Soft natural coral-rose glossy lips (gentle professional showroom smile, Photo 3)
      const mouthY = 652;
      const lipW = mode === 'gentle_talk' ? 54 : 58;
      const lipGrad = ctx.createLinearGradient(cx, mouthY - 24, cx, mouthY + 32);
      lipGrad.addColorStop(0, '#c85a64');
      lipGrad.addColorStop(0.5, '#de6f78');
      lipGrad.addColorStop(1, '#e6848c');

      ctx.fillStyle = lipGrad;
      ctx.beginPath();
      ctx.moveTo(cx - lipW, mouthY - 8);
      ctx.bezierCurveTo(cx - lipW * 0.48, mouthY - 22, cx - 16, mouthY - 25, cx, mouthY - 16);
      ctx.bezierCurveTo(cx + 16, mouthY - 25, cx + lipW * 0.48, mouthY - 22, cx + lipW, mouthY - 8);
      ctx.bezierCurveTo(
        cx + lipW * 0.45,
        mouthY + (mode === 'gentle_talk' ? 36 : 28),
        cx - lipW * 0.45,
        mouthY + (mode === 'gentle_talk' ? 36 : 28),
        cx - lipW,
        mouthY - 8
      );
      ctx.closePath();
      ctx.fill();

      if (mode === 'gentle_talk') {
        ctx.fillStyle = '#5a1e28';
        ctx.beginPath();
        ctx.ellipse(cx, mouthY + 4, 28, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fffdfa';
        ctx.fillRect(cx - 20, mouthY - 4, 40, 7);
      } else {
        ctx.strokeStyle = 'rgba(138, 48, 56, 0.65)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(cx - lipW + 2, mouthY - 8);
        ctx.quadraticCurveTo(cx, mouthY + 3, cx + lipW - 2, mouthY - 8);
        ctx.stroke();
      }

      // Soft satin lip highlight
      ctx.fillStyle = 'rgba(255, 240, 242, 0.72)';
      ctx.beginPath();
      ctx.ellipse(cx - 6, mouthY + 12, 14, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  return out;
}
