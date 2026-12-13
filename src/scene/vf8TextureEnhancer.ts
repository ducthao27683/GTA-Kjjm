import * as THREE from 'three';

export interface Vf8EnhancedTextureBundle {
  showroomEnv: THREE.CanvasTexture;
  pearlBump: THREE.CanvasTexture;
  glassTintMap: THREE.CanvasTexture;
  tireTreadColor: THREE.CanvasTexture;
  tireTreadBump: THREE.CanvasTexture;
  tireTreadRoughness: THREE.CanvasTexture;
  tireSidewallColor: THREE.CanvasTexture;
  tireSidewallBump: THREE.CanvasTexture;
  brakeRotorColor: THREE.CanvasTexture;
  brakeRotorBump: THREE.CanvasTexture;
  alloyBrushBump: THREE.CanvasTexture;
  wheelFaceColor: THREE.CanvasTexture;
  wheelFaceBump: THREE.CanvasTexture;
  wheelFaceMetalRough: THREE.CanvasTexture;
  frontLampColor: THREE.CanvasTexture;
  frontLampEmissive: THREE.CanvasTexture;
  frontLampBump: THREE.CanvasTexture;
  rearTailColor: THREE.CanvasTexture;
  rearTailEmissive: THREE.CanvasTexture;
  rearTailBump: THREE.CanvasTexture;
  trimBump: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function configTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  flipY = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.flipY = flipY;
  tex.anisotropy = 8;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp 1024x512 high-contrast equirectangular showroom atrium reflection
 * map (overhead glass skylights, architectural ceiling beams, bright luminous light
 * strips, dark structural silhouettes, upper gallery balustrades & warm mall accents).
 * Sampled dynamically via reflect(-V, N) in the VF8 automotive glass shader so crisp
 * specular highlights and architectural reflections shift realistically as the camera moves.
 */
function createVf8ShowroomReflectionEnv(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 512);
  if (ctx) {
    // Upper sky / glass skylight canopy -> architectural atrium -> glossy mall floor
    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0.0, '#f4f9ff');
    bg.addColorStop(0.14, '#d8e6f5');
    bg.addColorStop(0.30, '#8ba0b4');
    bg.addColorStop(0.46, '#2a333d');
    bg.addColorStop(0.51, '#12171e');
    bg.addColorStop(0.65, '#1d2229');
    bg.addColorStop(1.0, '#0e1116');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 512);

    // Overhead bright skylight softbox bays & dark structural mullions (creates crisp moving window reflections!)
    for (let i = 0; i < 8; i++) {
      const bx = i * 128;
      // Bright overhead skylight glass bay
      const skyBay = ctx.createLinearGradient(bx + 12, 10, bx + 12, 138);
      skyBay.addColorStop(0, '#ffffff');
      skyBay.addColorStop(0.55, '#eef6ff');
      skyBay.addColorStop(1, '#c3d6ea');
      ctx.fillStyle = skyBay;
      ctx.fillRect(bx + 12, 14, 104, 112);

      // Crisp dark architectural steel trusses cutting across the skylight
      ctx.fillStyle = '#182029';
      ctx.fillRect(bx, 0, 12, 236);
      ctx.fillRect(bx + 116, 0, 12, 236);
      ctx.fillRect(bx, 68, 128, 7);
      ctx.fillRect(bx, 126, 128, 12);

      // Luminous architectural LED ceiling strips along mezzanine edges
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx + 16, 148, 96, 14);
      ctx.fillStyle = '#fff3dc';
      ctx.fillRect(bx + 20, 182, 88, 10);

      // Upper gallery glass balcony fascia & dark showroom columns (gives realistic architectural reflection depth!)
      ctx.fillStyle = i % 2 === 0 ? '#4d5d6d' : '#323e4b';
      ctx.fillRect(bx + 14, 198, 100, 44);
      ctx.fillStyle = '#dce8f5';
      for (let w = 0; w < 4; w++) {
        ctx.fillRect(bx + 20 + w * 23, 204, 16, 28);
      }

      // Warm boutique storefront glow bands right above horizon
      ctx.fillStyle = i % 3 === 0 ? '#ffecd0' : '#d6eaff';
      ctx.fillRect(bx + 24, 244, 78, 12);
    }

    // Sharp continuous showroom horizon specular ribbon
    const horizon = ctx.createLinearGradient(0, 248, 0, 272);
    horizon.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    horizon.addColorStop(0.45, 'rgba(190, 212, 232, 0.25)');
    horizon.addColorStop(1, 'rgba(15, 20, 28, 0.92)');
    ctx.fillStyle = horizon;
    ctx.fillRect(0, 248, 1024, 24);

    // Soft reflected ceiling lights on polished mall tile floor below horizon
    for (let i = 0; i < 8; i++) {
      const bx = i * 128 + 26;
      ctx.fillStyle = 'rgba(165, 185, 205, 0.16)';
      ctx.fillRect(bx, 290, 76, 42);
      ctx.fillStyle = 'rgba(220, 232, 244, 0.10)';
      ctx.fillRect(bx + 10, 354, 56, 36);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-resolution showroom-grade procedural PBR maps for the VinFast VF8:
 * - High-contrast showroom equirectangular reflection map for dynamic moving glass & chrome reflections
 * - Pearl-white automotive micro-flake metallic coat
 * - Clean obsidian charcoal-emerald laminated automotive solar glass tint (zero static baked streaks!)
 * - Deep radial tire tread blocks, water channels, sipes & embossed 245/45 R20 sidewall markings
 * - Brushed ventilated steel brake rotor disc + machined brushed-aluminum alloy grain
 * - High-res headlamp & taillight optical backing maps
 */
export function createVf8EnhancedTextureBundle(): Vf8EnhancedTextureBundle {
  const showroomEnv = createVf8ShowroomReflectionEnv();

  // 1. Subtle pearl-white automotive metallic micro-flake bump
  const [pCanvas, pCtx] = makeCanvas(256, 256);
  if (pCtx) {
    pCtx.fillStyle = '#808080';
    pCtx.fillRect(0, 0, 256, 256);
    let seed = 4201;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 4200; i++) {
      const v = Math.floor(118 + rnd() * 20);
      pCtx.fillStyle = `rgb(${v},${v},${v})`;
      pCtx.fillRect(rnd() * 256, rnd() * 256, 1.4, 1.4);
    }
  }
  const pearlBump = configTex(pCanvas, false, 8, 8);

  // 2. Clean obsidian charcoal-emerald automotive solar-glass base + black ceramic frit border
  //    (NO static baked diagonal white streak — all reflections are computed dynamically in shader!)
  const [gCanvas, gCtx] = makeCanvas(512, 512);
  if (gCtx) {
    const grad = gCtx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, '#070c0b');
    grad.addColorStop(0.14, '#0c1513');
    grad.addColorStop(0.50, '#111d1a');
    grad.addColorStop(0.86, '#0b1312');
    grad.addColorStop(1.0, '#060a09');
    gCtx.fillStyle = grad;
    gCtx.fillRect(0, 0, 512, 512);

    // Subtle ceramic black dot-matrix frit around windshield/window edges
    gCtx.strokeStyle = 'rgba(4, 6, 6, 0.92)';
    gCtx.lineWidth = 18;
    gCtx.strokeRect(9, 9, 494, 494);
    gCtx.fillStyle = 'rgba(4, 6, 6, 0.55)';
    for (let x = 22; x < 490; x += 8) {
      gCtx.fillRect(x, 20, 3, 3);
      gCtx.fillRect(x, 488, 3, 3);
    }
  }
  const glassTintMap = configTex(gCanvas, true, 1, 1);

  // 3. Realistic Tire Tread (512x512 seamless asymmetric EV radial tread blocks + rain grooves + sipes)
  const [ttColC, ttCol] = makeCanvas(512, 512);
  const [ttBmpC, ttBmp] = makeCanvas(512, 512);
  const [ttRghC, ttRgh] = makeCanvas(512, 512);
  if (ttCol && ttBmp && ttRgh) {
    ttCol.fillStyle = '#1e2025';
    ttCol.fillRect(0, 0, 512, 512);
    ttBmp.fillStyle = '#d4d4d4';
    ttBmp.fillRect(0, 0, 512, 512);
    ttRgh.fillStyle = '#dadada';
    ttRgh.fillRect(0, 0, 512, 512);

    let seed = 8819;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 6500; i++) {
      const x = rnd() * 512;
      const y = rnd() * 512;
      const d = rnd() > 0.5 ? 26 : 36;
      ttCol.fillStyle = `rgb(${d},${d + 1},${d + 3})`;
      ttCol.fillRect(x, y, 2, 2);
    }

    const grooves = [118, 212, 300, 394];
    for (const gx of grooves) {
      ttCol.fillStyle = '#0a0b0e';
      ttCol.fillRect(gx - 12, 0, 24, 512);
      ttBmp.fillStyle = '#181818';
      ttBmp.fillRect(gx - 12, 0, 24, 512);
      ttRgh.fillStyle = '#f4f4f4';
      ttRgh.fillRect(gx - 12, 0, 24, 512);

      ttBmp.fillStyle = '#7a7a7a';
      ttBmp.fillRect(gx - 14, 0, 3, 512);
      ttBmp.fillRect(gx + 11, 0, 3, 512);
    }

    const rows = 16;
    const rowH = 512 / rows;
    for (let r = 0; r < rows; r++) {
      const y0 = r * rowH;
      for (const isRight of [false, true]) {
        const sx0 = isRight ? 406 : 0;
        const sx1 = isRight ? 512 : 106;
        const slant = isRight ? 10 : -10;
        ttCol.strokeStyle = '#0c0d10';
        ttCol.lineWidth = 7.5;
        ttCol.beginPath();
        ttCol.moveTo(sx0, y0 + 8);
        ttCol.lineTo(sx1, y0 + 8 + slant);
        ttCol.stroke();

        ttBmp.strokeStyle = '#222222';
        ttBmp.lineWidth = 8.5;
        ttBmp.beginPath();
        ttBmp.moveTo(sx0, y0 + 8);
        ttBmp.lineTo(sx1, y0 + 8 + slant);
        ttBmp.stroke();

        ttBmp.strokeStyle = '#606060';
        ttBmp.lineWidth = 2.2;
        ttBmp.beginPath();
        ttBmp.moveTo(sx0 + 14, y0 + rowH * 0.56);
        ttBmp.lineTo(sx1 - 14, y0 + rowH * 0.56 + slant * 0.7);
        ttBmp.stroke();
      }

      const innerBands: Array<[number, number, number]> = [
        [130, 198, -9],
        [224, 288, 7],
        [312, 382, 9]
      ];
      for (const [bx0, bx1, dy] of innerBands) {
        ttCol.strokeStyle = '#0e0f13';
        ttCol.lineWidth = 5.5;
        ttCol.beginPath();
        ttCol.moveTo(bx0, y0 + rowH * 0.35);
        ttCol.lineTo(bx1, y0 + rowH * 0.35 + dy);
        ttCol.stroke();

        ttBmp.strokeStyle = '#2c2c2c';
        ttBmp.lineWidth = 6.5;
        ttBmp.beginPath();
        ttBmp.moveTo(bx0, y0 + rowH * 0.35);
        ttBmp.lineTo(bx1, y0 + rowH * 0.35 + dy);
        ttBmp.stroke();
      }
    }
  }
  const tireTreadColor = configTex(ttColC, true, 1, 5);
  const tireTreadBump = configTex(ttBmpC, false, 1, 5);
  const tireTreadRoughness = configTex(ttRghC, false, 1, 5);

  // 3b. Dedicated 1024x1024 3D Tire Sidewall Albedo & Embossed Spec Bump Map (for sculpted 3D tire rings)
  const [swColC, swCol] = makeCanvas(1024, 1024);
  const [swBmpC, swBmp] = makeCanvas(1024, 1024);
  if (swCol && swBmp) {
    const cx = 512;
    const cy = 512;
    swCol.fillStyle = '#191b20';
    swCol.fillRect(0, 0, 1024, 1024);
    swBmp.fillStyle = '#767676';
    swBmp.fillRect(0, 0, 1024, 1024);

    const swGrad = swCol.createRadialGradient(cx, cy, 318, cx, cy, 512);
    swGrad.addColorStop(0.0, '#101216');
    swGrad.addColorStop(0.18, '#23262d');
    swGrad.addColorStop(0.55, '#1b1e24');
    swGrad.addColorStop(0.84, '#272a32');
    swGrad.addColorStop(1.0, '#111317');
    swCol.fillStyle = swGrad;
    swCol.beginPath();
    swCol.arc(cx, cy, 512, 0, Math.PI * 2);
    swCol.fill();

    // Concentric molded sidewall bead rings & rim-protector flange
    for (const rRing of [342, 360, 446, 470, 492]) {
      swCol.strokeStyle = rRing === 446 ? 'rgba(72, 78, 88, 0.45)' : 'rgba(8, 9, 12, 0.72)';
      swCol.lineWidth = rRing === 446 ? 3.5 : 2.5;
      swCol.beginPath();
      swCol.arc(cx, cy, rRing, 0, Math.PI * 2);
      swCol.stroke();

      swBmp.strokeStyle = rRing === 446 ? '#b4b4b4' : '#3a3a3a';
      swBmp.lineWidth = 4;
      swBmp.beginPath();
      swBmp.arc(cx, cy, rRing, 0, Math.PI * 2);
      swBmp.stroke();
    }

    // Outer shoulder lug scallops
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      swCol.strokeStyle = '#0d0e11';
      swCol.lineWidth = 4.6;
      swCol.beginPath();
      swCol.moveTo(cx + Math.cos(a) * 474, cy + Math.sin(a) * 474);
      swCol.lineTo(cx + Math.cos(a + 0.024) * 512, cy + Math.sin(a + 0.024) * 512);
      swCol.stroke();

      swBmp.strokeStyle = '#252525';
      swBmp.lineWidth = 5;
      swBmp.beginPath();
      swBmp.moveTo(cx + Math.cos(a) * 474, cy + Math.sin(a) * 474);
      swBmp.lineTo(cx + Math.cos(a + 0.024) * 512, cy + Math.sin(a + 0.024) * 512);
      swBmp.stroke();
    }

    const drawArcSpec = (
      ctx: CanvasRenderingContext2D,
      text: string,
      radius: number,
      startAngle: number,
      stepAngle: number,
      fill: string,
      font: string
    ) => {
      ctx.save();
      ctx.font = font;
      ctx.fillStyle = fill;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < text.length; i++) {
        const ang = startAngle + i * stepAngle;
        ctx.save();
        ctx.translate(cx + Math.cos(ang) * radius, cy + Math.sin(ang) * radius);
        ctx.rotate(ang + Math.PI * 0.5);
        ctx.fillText(text[i], 0, 0);
        ctx.restore();
      }
      ctx.restore();
    };
    drawArcSpec(swCol, 'GOODRIDE · 245/45 R20 103W XL', 406, -Math.PI * 0.78, 0.043, 'rgba(136,144,156,0.52)', 'bold 21px sans-serif');
    drawArcSpec(swBmp, 'GOODRIDE · 245/45 R20 103W XL', 406, -Math.PI * 0.78, 0.043, '#cfcfcf', 'bold 21px sans-serif');
    drawArcSpec(swCol, 'EV SILENT · RADIAL TUBELESS', 406, Math.PI * 0.14, 0.044, 'rgba(122,130,142,0.46)', 'bold 19px sans-serif');
    drawArcSpec(swBmp, 'EV SILENT · RADIAL TUBELESS', 406, Math.PI * 0.14, 0.044, '#c2c2c2', 'bold 19px sans-serif');
  }
  const tireSidewallColor = configTex(swColC, true, 1, 1);
  const tireSidewallBump = configTex(swBmpC, false, 1, 1);

  // 3c. Dedicated Ventilated Brushed Steel Brake Rotor Disc (512x512)
  const [brColC, brCol] = makeCanvas(512, 512);
  const [brBmpC, brBmp] = makeCanvas(512, 512);
  if (brCol && brBmp) {
    const cx = 256;
    const cy = 256;
    const rg = brCol.createRadialGradient(cx, cy, 70, cx, cy, 256);
    rg.addColorStop(0.0, '#2a2f38');
    rg.addColorStop(0.32, '#454c57');
    rg.addColorStop(0.38, '#8d95a2');
    rg.addColorStop(0.68, '#b5bdc9');
    rg.addColorStop(0.92, '#7d8694');
    rg.addColorStop(1.0, '#454b55');
    brCol.fillStyle = rg;
    brCol.fillRect(0, 0, 512, 512);
    brBmp.fillStyle = '#909090';
    brBmp.fillRect(0, 0, 512, 512);

    // Fine concentric lathe-turned brake rotor grooves
    for (let r = 104; r <= 246; r += 4) {
      brCol.strokeStyle = r % 8 === 0 ? 'rgba(35,40,48,0.34)' : 'rgba(225,234,245,0.22)';
      brCol.lineWidth = 1.4;
      brCol.beginPath();
      brCol.arc(cx, cy, r, 0, Math.PI * 2);
      brCol.stroke();

      brBmp.strokeStyle = r % 8 === 0 ? '#686868' : '#b2b2b2';
      brBmp.lineWidth = 1.4;
      brBmp.beginPath();
      brBmp.arc(cx, cy, r, 0, Math.PI * 2);
      brBmp.stroke();
    }

    // Cross-drilled cooling vents
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      for (let d = 0; d < 3; d++) {
        const rr = 132 + d * 36;
        const aa = a + d * 0.075;
        brCol.fillStyle = '#181c22';
        brCol.beginPath();
        brCol.arc(cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr, 4.5, 0, Math.PI * 2);
        brCol.fill();
        brBmp.fillStyle = '#1c1c1c';
        brBmp.beginPath();
        brBmp.arc(cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr, 4.5, 0, Math.PI * 2);
        brBmp.fill();
      }
    }
  }
  const brakeRotorColor = configTex(brColC, true, 1, 1);
  const brakeRotorBump = configTex(brBmpC, false, 1, 1);

  // 3d. Fine Machined Diamond-Cut Aluminum Grain Bump (256x256)
  const [abC, abCtx] = makeCanvas(256, 256);
  if (abCtx) {
    abCtx.fillStyle = '#808080';
    abCtx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      const v = 116 + ((y * 37) % 26);
      abCtx.fillStyle = `rgb(${v},${v},${v})`;
      abCtx.fillRect(0, y, 256, 1.4);
    }
  }
  const alloyBrushBump = configTex(abC, false, 4, 4);

  // 4. Fallback 1024x1024 Wheel Face Maps (kept clean & synced with VF8 Plus 5-Y-spoke wheel)
  const [wColC, wCol] = makeCanvas(1024, 1024);
  const [wBmpC, wBmp] = makeCanvas(1024, 1024);
  const [wMrC, wMr] = makeCanvas(1024, 1024);
  if (wCol && wBmp && wMr) {
    wCol.drawImage(swColC, 0, 0);
    wBmp.drawImage(swBmpC, 0, 0);
    wMr.fillStyle = 'rgb(0, 224, 10)';
    wMr.fillRect(0, 0, 1024, 1024);
  }
  const wheelFaceColor = configTex(wColC, true, 1, 1);
  const wheelFaceBump = configTex(wBmpC, false, 1, 1);
  const wheelFaceMetalRough = configTex(wMrC, false, 1, 1);

  // 5. Dual-Projector Bi-LED Front Headlight Backing Maps (supports both GLB fallback & 3D pod interior!)
  const [flColC, flCol] = makeCanvas(512, 512);
  const [flEmiC, flEmi] = makeCanvas(512, 512);
  const [flBmpC, flBmp] = makeCanvas(512, 512);
  if (flCol && flEmi && flBmp) {
    flCol.fillStyle = '#0c0f14';
    flCol.fillRect(0, 0, 512, 512);
    flEmi.fillStyle = '#04060a';
    flEmi.fillRect(0, 0, 512, 512);
    flBmp.fillStyle = '#505050';
    flBmp.fillRect(0, 0, 512, 512);

    flCol.strokeStyle = '#d4deea';
    flCol.lineWidth = 10;
    flCol.strokeRect(18, 18, 476, 476);

    for (let i = 0; i < 12; i++) {
      const sx = 36 + i * 37;
      flCol.fillStyle = '#eef6ff';
      flCol.fillRect(sx, 36, 30, 38);
      flEmi.fillStyle = '#e0f2ff';
      flEmi.fillRect(sx, 36, 30, 38);
      flBmp.fillStyle = '#ededed';
      flBmp.fillRect(sx, 36, 30, 38);
    }

    for (const px of [152, 360]) {
      const py = 285;
      flCol.strokeStyle = '#dde7f3';
      flCol.lineWidth = 11;
      flCol.beginPath();
      flCol.roundRect(px - 84, py - 88, 168, 176, 24);
      flCol.stroke();

      flEmi.strokeStyle = '#cde8ff';
      flEmi.lineWidth = 9;
      flEmi.beginPath();
      flEmi.moveTo(px - 76, py - 45);
      flEmi.lineTo(px - 76, py + 70);
      flEmi.quadraticCurveTo(px, py + 92, px + 76, py + 70);
      flEmi.lineTo(px + 76, py - 45);
      flEmi.stroke();

      const lensGrad = flCol.createRadialGradient(px - 8, py - 10, 6, px, py, 64);
      lensGrad.addColorStop(0, '#ffffff');
      lensGrad.addColorStop(0.28, '#e8f6ff');
      lensGrad.addColorStop(0.56, '#8ac6ff');
      lensGrad.addColorStop(0.82, '#243c5c');
      lensGrad.addColorStop(1, '#090d14');
      flCol.fillStyle = lensGrad;
      flCol.beginPath();
      flCol.arc(px, py, 62, 0, Math.PI * 2);
      flCol.fill();

      const emiGrad = flEmi.createRadialGradient(px, py, 4, px, py, 60);
      emiGrad.addColorStop(0, '#ffffff');
      emiGrad.addColorStop(0.35, '#d6efff');
      emiGrad.addColorStop(0.68, '#4a90d9');
      emiGrad.addColorStop(1, '#000000');
      flEmi.fillStyle = emiGrad;
      flEmi.beginPath();
      flEmi.arc(px, py, 58, 0, Math.PI * 2);
      flEmi.fill();

      flBmp.fillStyle = '#ffffff';
      flBmp.beginPath();
      flBmp.arc(px, py, 60, 0, Math.PI * 2);
      flBmp.fill();
    }
  }
  const frontLampColor = configTex(flColC, true, 1, 1);
  const frontLampEmissive = configTex(flEmiC, true, 1, 1);
  const frontLampBump = configTex(flBmpC, false, 1, 1);

  // 6. Smoked 3D Crystalline LED Rear Taillight Backing Maps
  const [rtColC, rtCol] = makeCanvas(512, 512);
  const [rtEmiC, rtEmi] = makeCanvas(512, 512);
  const [rtBmpC, rtBmp] = makeCanvas(512, 512);
  if (rtCol && rtEmi && rtBmp) {
    rtCol.fillStyle = '#140507';
    rtCol.fillRect(0, 0, 512, 512);
    rtEmi.fillStyle = '#070102';
    rtEmi.fillRect(0, 0, 512, 512);
    rtBmp.fillStyle = '#555555';
    rtBmp.fillRect(0, 0, 512, 512);

    const barGrad = rtCol.createLinearGradient(0, 48, 0, 132);
    barGrad.addColorStop(0, '#ff4d57');
    barGrad.addColorStop(0.5, '#ff1728');
    barGrad.addColorStop(1, '#8c0812');
    rtCol.fillStyle = barGrad;
    rtCol.fillRect(14, 52, 484, 72);
    rtEmi.fillStyle = '#ff2233';
    rtEmi.fillRect(14, 58, 484, 58);
    rtBmp.fillStyle = '#e0e0e0';
    rtBmp.fillRect(14, 52, 484, 72);

    for (let r = 0; r < 2; r++) {
      const cy = 170 + r * 92;
      for (let c = 0; c < 8; c++) {
        const cx = 30 + c * 59;
        rtCol.fillStyle = '#2a0b0e';
        rtCol.fillRect(cx, cy, 54, 74);
        const cubeGrad = rtCol.createLinearGradient(cx, cy, cx + 54, cy + 74);
        cubeGrad.addColorStop(0, '#ff6a70');
        cubeGrad.addColorStop(0.45, '#e81020');
        cubeGrad.addColorStop(1, '#75060e');
        rtCol.fillStyle = cubeGrad;
        rtCol.fillRect(cx + 5, cy + 6, 44, 62);
        rtEmi.fillStyle = '#ff2938';
        rtEmi.fillRect(cx + 7, cy + 8, 40, 58);
        rtBmp.fillStyle = '#efefef';
        rtBmp.fillRect(cx + 5, cy + 6, 44, 62);
      }
    }

    for (let c = 0; c < 14; c++) {
      const cx = 24 + c * 33.5;
      rtCol.fillStyle = '#e2e8f0';
      rtCol.fillRect(cx, 396, 26, 48);
      rtEmi.fillStyle = '#707882';
      rtEmi.fillRect(cx + 3, 402, 20, 36);
      rtBmp.fillStyle = '#dcdcdc';
      rtBmp.fillRect(cx, 396, 26, 48);
    }
  }
  const rearTailColor = configTex(rtColC, true, 1, 1);
  const rearTailEmissive = configTex(rtEmiC, true, 1, 1);
  const rearTailBump = configTex(rtBmpC, false, 1, 1);

  // 7. Textured Automotive Matte ABS Cladding Bump
  const [trC, trCtx] = makeCanvas(256, 256);
  if (trCtx) {
    trCtx.fillStyle = '#808080';
    trCtx.fillRect(0, 0, 256, 256);
    let seed = 7109;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 6000; i++) {
      const v = Math.floor(104 + rnd() * 48);
      trCtx.fillStyle = `rgb(${v},${v},${v})`;
      trCtx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
    }
  }
  const trimBump = configTex(trC, false, 6, 6);

  const allTextures = [
    showroomEnv,
    pearlBump,
    glassTintMap,
    tireTreadColor,
    tireTreadBump,
    tireTreadRoughness,
    tireSidewallColor,
    tireSidewallBump,
    brakeRotorColor,
    brakeRotorBump,
    alloyBrushBump,
    wheelFaceColor,
    wheelFaceBump,
    wheelFaceMetalRough,
    frontLampColor,
    frontLampEmissive,
    frontLampBump,
    rearTailColor,
    rearTailEmissive,
    rearTailBump,
    trimBump
  ];

  return {
    showroomEnv,
    pearlBump,
    glassTintMap,
    tireTreadColor,
    tireTreadBump,
    tireTreadRoughness,
    tireSidewallColor,
    tireSidewallBump,
    brakeRotorColor,
    brakeRotorBump,
    alloyBrushBump,
    wheelFaceColor,
    wheelFaceBump,
    wheelFaceMetalRough,
    frontLampColor,
    frontLampEmissive,
    frontLampBump,
    rearTailColor,
    rearTailEmissive,
    rearTailBump,
    trimBump,
    dispose: () => {
      allTextures.forEach((t) => t.dispose());
    }
  };
}

/**
 * Applies showroom-grade physical materials & real-time camera-dependent reflective
 * automotive glass shading onto a cloned `vinfast-vf8.glb` scene graph.
 */
export function enhanceVf8Material(
  original: THREE.Material,
  env: THREE.Texture,
  bundle: Vf8EnhancedTextureBundle
): THREE.Material {
  const name = original.name || '';
  const srcStd =
    original instanceof THREE.MeshStandardMaterial ||
    original instanceof THREE.MeshPhysicalMaterial
      ? original
      : null;

  if (name.includes('PearlWhite')) {
    const pearlMat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color('#f8fafd'),
      map: srcStd?.map ?? null,
      bumpMap: bundle.pearlBump,
      bumpScale: 0.0014,
      metalness: 0.16,
      roughness: 0.10,
      clearcoat: 1.0,
      clearcoatRoughness: 0.035,
      ior: 1.54,
      reflectivity: 0.96,
      envMap: bundle.showroomEnv,
      envMapIntensity: 1.38
    });

    // Cut out the interior backing sheet strictly behind the front windshield glass opening
    // so looking through the clear front windshield reveals the interior seats & steering wheel cleanly.
    pearlMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vVf8BodyLocalPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vVf8BodyLocalPos = position;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vVf8BodyLocalPos;`
        )
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
           float vf8WsT = clamp((vVf8BodyLocalPos.z - 0.15) / 0.70, 0.0, 1.0);
           float vf8WsHalfW = mix(0.57, 0.65, vf8WsT);
           if (
             vVf8BodyLocalPos.z > 0.15 &&
             vVf8BodyLocalPos.z < 0.855 &&
             vVf8BodyLocalPos.y > 1.11 &&
             vVf8BodyLocalPos.y < 1.545 &&
             abs(vVf8BodyLocalPos.x) < vf8WsHalfW
           ) {
             discard;
           }`
        );
    };
    pearlMat.customProgramCacheKey = () => 'vf8-pearl-white-ws-cutout-v1';
    pearlMat.needsUpdate = true;
    return pearlMat;
  }

  if (name.includes('Glass')) {
    // Transparent clear laminated front windshield with soft mall ceiling light reflections
    // revealing the 2 front seats and steering wheel dimly inside, while side & rear windows
    // retain sleek showroom privacy-tinted solar glass.
    const glassMat = new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color('#0d1617'),
      map: bundle.glassTintMap,
      metalness: 0.10,
      roughness: 0.028,
      clearcoat: 1.0,
      clearcoatRoughness: 0.018,
      ior: 1.52,
      reflectivity: 1.0,
      envMap: bundle.showroomEnv,
      envMapIntensity: 2.1,
      transparent: true,
      opacity: 1.0,
      depthWrite: false
    });

    glassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uVf8ReflEnv = { value: bundle.showroomEnv };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vVf8WorldPos;
           varying vec3 vVf8WorldNorm;
           varying vec3 vVf8LocalPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vVf8LocalPos = position;
           vVf8WorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
           vVf8WorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform sampler2D uVf8ReflEnv;
           varying vec3 vVf8WorldPos;
           varying vec3 vVf8WorldNorm;
           varying vec3 vVf8LocalPos;

           vec2 vf8DirToEquirectUv(vec3 d) {
             float u = atan(d.z, d.x) / (2.0 * 3.14159265) + 0.5;
             float v = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5;
             return vec2(u, v);
           }`
        )
        .replace(
          '#include <tonemapping_fragment>',
          `// Camera-dependent automotive glass optics: clear front windshield + mall ceiling reflections
           vec3 vf8N = normalize(vVf8WorldNorm);
           if (!gl_FrontFacing) vf8N = -vf8N;
           vec3 vf8V = normalize(cameraPosition - vVf8WorldPos);
           float vf8NdotV = clamp(dot(vf8N, vf8V), 0.0, 1.0);

           // Physical Schlick Fresnel: clear straight-on, crisp reflection at grazing angles
           float vf8Fresnel = mix(0.08, 1.0, pow(1.0 - vf8NdotV, 3.0));

           vec3 vf8R = normalize(reflect(-vf8V, vf8N));
           vec2 vf8EnvUv = vf8DirToEquirectUv(vf8R);
           vec3 vf8EnvSample = texture2D(uVf8ReflEnv, vf8EnvUv).rgb;

           vec2 vf8EnvUv2 = vf8DirToEquirectUv(normalize(vf8R + vec3(0.012, 0.018, -0.008)));
           vec3 vf8EnvCrisp = mix(vf8EnvSample, texture2D(uVf8ReflEnv, vf8EnvUv2).rgb, 0.24);

           // Overhead AEON MALL ceiling skylight & linear LED strip light reflections gliding over glass
           vec3 vf8L1 = normalize(vec3(0.28, 0.90, 0.32));
           vec3 vf8L2 = normalize(vec3(-0.44, 0.84, -0.28));
           vec3 vf8L3 = normalize(vec3(0.05, 0.95, 0.26));
           float vf8Spec1 = pow(max(dot(vf8R, vf8L1), 0.0), 54.0) * 1.05 + pow(max(dot(vf8R, vf8L1), 0.0), 14.0) * 0.26;
           float vf8Spec2 = pow(max(dot(vf8R, vf8L2), 0.0), 46.0) * 0.85 + pow(max(dot(vf8R, vf8L2), 0.0), 12.0) * 0.22;
           float vf8Spec3 = pow(max(dot(vf8R, vf8L3), 0.0), 78.0) * 0.90;
           // Soft mall ceiling light bar reflection bands when reflected ray aims upward
           float vf8UpMask = smoothstep(0.22, 0.72, vf8R.y);
           float vf8CeilingBars = smoothstep(0.55, 0.92, sin(vf8R.x * 16.0 + vf8R.z * 7.0) * 0.5 + 0.5) * vf8UpMask * 0.34;
           vec3 vf8MovingSpec = vec3(0.96, 0.99, 1.0) * (vf8Spec1 + vf8Spec3 + vf8CeilingBars) + vec3(1.0, 0.96, 0.90) * vf8Spec2;

           // Front windshield mask matching the pearl-white cutout opening (leaving clean black frit edges!)
           float vf8WsT = clamp((vVf8LocalPos.z - 0.16) / 0.68, 0.0, 1.0);
           float vf8WsHalfW = mix(0.55, 0.63, vf8WsT);
           float vf8FrontX = 1.0 - smoothstep(vf8WsHalfW - 0.045, vf8WsHalfW + 0.015, abs(vVf8LocalPos.x));
           float vf8FrontZ = smoothstep(0.16, 0.23, vVf8LocalPos.z) * (1.0 - smoothstep(0.79, 0.86, vVf8LocalPos.z));
           float vf8FrontY = smoothstep(1.12, 1.17, vVf8LocalPos.y) * (1.0 - smoothstep(1.50, 1.555, vVf8LocalPos.y));
           float vf8ClearFront = clamp(vf8FrontX * vf8FrontZ * vf8FrontY, 0.0, 1.0);

           // Side/rear privacy glass shading
           float vf8IsRear = (1.0 - smoothstep(-1.42, -1.18, vVf8LocalPos.z)) * (1.0 - smoothstep(0.68, 0.82, abs(vVf8LocalPos.x)));
           float vf8CabinShadow = smoothstep(1.12, 1.48, vVf8LocalPos.y);
           vec3 vf8DeepTint = mix(vec3(0.008, 0.017, 0.015), vec3(0.016, 0.029, 0.026), vf8CabinShadow * (vf8IsRear * 0.45));

           // Black ceramic frit border around top/bottom/A-pillar glass edges
           float vf8TopFrit = smoothstep(1.555, 1.615, vVf8LocalPos.y);
           float vf8LowFrit = 1.0 - smoothstep(1.035, 1.085, vVf8LocalPos.y);
           float vf8Frit = clamp(max(vf8TopFrit, vf8LowFrit) * 0.82, 0.0, 0.92);

           vec3 vf8ReflColor = vf8EnvCrisp * vec3(0.95, 1.00, 0.99) * (0.40 + 1.02 * vf8Fresnel) + vf8MovingSpec * (0.45 + 0.55 * vf8Fresnel);

           // Side & rear windows remain dark glossy solar glass
           vec3 vf8SideGlass = mix(vf8DeepTint, vf8ReflColor, clamp(vf8Fresnel * 0.88 + 0.14, 0.0, 0.95));
           vf8SideGlass = mix(vf8SideGlass, vec3(0.005, 0.007, 0.008), vf8Frit);

           // Front windshield: clear cool-tinted automotive glass with soft ceiling light sheen
           vec3 vf8ClearTint = vec3(0.06, 0.10, 0.11);
           vec3 vf8FrontGlassRgb = mix(vf8ClearTint, vf8ReflColor * 0.92 + vec3(0.18, 0.21, 0.23), clamp(vf8Fresnel * 0.72 + 0.22, 0.0, 0.92));

           vec3 vf8FinalRgb = mix(vf8SideGlass, vf8FrontGlassRgb, vf8ClearFront);
           // Front windshield transparency: ~24% straight-on so 2 seats & steering wheel show dimly through,
           // rising softly with Fresnel & specular ceiling light highlights!
           float vf8SpecBoost = clamp((vf8Spec1 + vf8Spec2 + vf8Spec3 + vf8CeilingBars) * 0.30, 0.0, 0.36);
           float vf8FrontAlpha = clamp(mix(0.24, 0.56, vf8Fresnel) + vf8SpecBoost, 0.22, 0.74);
           float vf8FinalAlpha = mix(0.96, vf8FrontAlpha, vf8ClearFront);

           gl_FragColor = vec4(mix(gl_FragColor.rgb * 0.22 + vf8FinalRgb * 0.92, vf8FinalRgb, 0.80), vf8FinalAlpha);
           #include <tonemapping_fragment>`
        );
    };
    glassMat.customProgramCacheKey = () => 'vf8-clear-front-windshield-v4';
    glassMat.needsUpdate = true;
    return glassMat;
  }

  if (name.includes('TireTread')) {
    return new THREE.MeshStandardMaterial({
      name,
      color: new THREE.Color('#ffffff'),
      map: bundle.tireTreadColor,
      bumpMap: bundle.tireTreadBump,
      bumpScale: 0.028,
      roughnessMap: bundle.tireTreadRoughness,
      roughness: 0.92,
      metalness: 0.04,
      envMap: env,
      envMapIntensity: 0.48
    });
  }

  if (name.includes('WheelFace')) {
    return new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color('#ffffff'),
      map: bundle.wheelFaceColor,
      bumpMap: bundle.wheelFaceBump,
      bumpScale: 0.016,
      roughnessMap: bundle.wheelFaceMetalRough,
      metalnessMap: bundle.wheelFaceMetalRough,
      roughness: 0.85,
      metalness: 0.95,
      clearcoat: 0.62,
      clearcoatRoughness: 0.12,
      envMap: bundle.showroomEnv,
      envMapIntensity: 1.55
    });
  }

  if (name.includes('FrontLED')) {
    return new THREE.MeshStandardMaterial({
      name,
      color: new THREE.Color('#ffffff'),
      emissive: new THREE.Color('#eef7ff'),
      emissiveIntensity: 2.1,
      roughness: 0.06,
      metalness: 0.05,
      toneMapped: false,
      envMap: bundle.showroomEnv,
      envMapIntensity: 1.4
    });
  }

  if (name.includes('FrontLamp')) {
    return new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color('#ffffff'),
      map: bundle.frontLampColor,
      emissive: new THREE.Color('#d8eeff'),
      emissiveMap: bundle.frontLampEmissive,
      emissiveIntensity: 1.85,
      bumpMap: bundle.frontLampBump,
      bumpScale: 0.014,
      metalness: 0.25,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMap: bundle.showroomEnv,
      envMapIntensity: 2.1
    });
  }

  if (name.includes('RearTail')) {
    return new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color('#ffffff'),
      map: bundle.rearTailColor,
      emissive: new THREE.Color('#ff2434'),
      emissiveMap: bundle.rearTailEmissive,
      emissiveIntensity: 1.78,
      bumpMap: bundle.rearTailBump,
      bumpScale: 0.014,
      metalness: 0.22,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMap: bundle.showroomEnv,
      envMapIntensity: 1.95
    });
  }

  if (name.includes('RedReflector')) {
    return new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color('#c81422'),
      emissive: new THREE.Color('#a80c18'),
      emissiveIntensity: 0.85,
      roughness: 0.10,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMap: bundle.showroomEnv,
      envMapIntensity: 1.6
    });
  }

  if (name.includes('Chrome')) {
    return new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color('#f0f4f8'),
      metalness: 0.98,
      roughness: 0.06,
      clearcoat: 0.85,
      clearcoatRoughness: 0.03,
      envMap: bundle.showroomEnv,
      envMapIntensity: 2.35
    });
  }

  if (name.includes('BlackTrim')) {
    return new THREE.MeshPhysicalMaterial({
      name,
      color: new THREE.Color('#171a20'),
      bumpMap: bundle.trimBump,
      bumpScale: 0.004,
      metalness: 0.14,
      roughness: 0.34,
      clearcoat: 0.30,
      clearcoatRoughness: 0.20,
      envMap: bundle.showroomEnv,
      envMapIntensity: 1.15
    });
  }

  const cloned = original.clone();
  if (
    cloned instanceof THREE.MeshStandardMaterial ||
    cloned instanceof THREE.MeshPhysicalMaterial
  ) {
    cloned.envMap = bundle.showroomEnv;
    cloned.envMapIntensity = name.includes('RearBadges') ? 1.65 : 0.95;
    if (cloned.map) cloned.map.anisotropy = 8;
  }
  return cloned;
}
