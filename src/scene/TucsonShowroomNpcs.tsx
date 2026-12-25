import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { resolveChibiPalette, useChibiExpressionTextures } from './ChibiAvatar';
import {
  getSharedCottonWeaveBump,
  getSharedHairSheenBump,
  getSharedSculptedArmGeometries,
  getSharedSculptedHeadGeometry,
  getSharedSculptedLegGeometries,
  getSharedSculptedShoeGeometries,
  getSharedSculptedTorsoGeometry
} from './npcGeometryAndTextures';
import { isNpcSuppressedAt, LIVE_NPC_COLLIDERS, resolveObstacleCollision } from './mallLayout';
import {
  liveCombatBus,
  pickRandomGroundPose,
  computeNpcGroundPose,
  type NpcGroundPose
} from './combatState';
import {
  computeNpcAgileCarDodge,
  liveCarState,
  spawnDroppedCarKey,
  TUCSON_DIMS
} from './carState';
import { useGameStore } from '../store/useGameStore';
import { soundManager } from '../audio/soundManager';
import { livePlayerTransform } from './characterRefinement';
import { markSharedGpuAsset } from './staticModelLocalCache';

let _sharedPgHeadGeo: THREE.BufferGeometry | null = null;
let _sharedPgFaceTextures: Record<PgFaceExpression, THREE.CanvasTexture> | null = null;
let _sharedPgTorsoGeo: THREE.BufferGeometry | null = null;
let _sharedPgBodiceTextures: { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } | null = null;
let _sharedPgThighGeo: THREE.BufferGeometry | null = null;
let _sharedPgFlaredSkirtGeo: THREE.BufferGeometry | null = null;
let _sharedPgBootShaftGeo: THREE.BufferGeometry | null = null;
const _sharedPgWavyCurlCache = new Map<string, THREE.BufferGeometry>();

export type PgFaceExpression =
  | 'radiant_smile'
  | 'talk_small'
  | 'talk_open'
  | 'talk_round'
  | 'wink_flirt'
  | 'soft_blink'
  | 'surprised';

/**
 * Anatomically sculpted realistic human female head geometry:
 * - Centered front UV at u = 0.5 (+Z face) using phiStart = -PI / 2 (zero facial UV seam!)
 * - Soft V-line jaw taper & delicate chin, sculpted high cheekbones, recessed orbital eye sockets,
 *   delicate 3D nose bridge + upturned tip + nostrils, full sculpted cupid's-bow lips, natural skull profile.
 */
export function buildPgRealisticBeautyHeadGeometry(): THREE.BufferGeometry {
  if (_sharedPgHeadGeo) return _sharedPgHeadGeo;
  const R = 0.092;
  const geo = new THREE.SphereGeometry(R, 56, 44, -Math.PI * 0.5, Math.PI * 2);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const ox = pos.getX(i);
    const oy = pos.getY(i);
    const oz = pos.getZ(i);

    // Normalized spherical coordinates BEFORE deformation (matches exact UV alignment!)
    const len = Math.hypot(ox, oy, oz) || 1;
    const nx = ox / len;
    const ny = oy / len;
    const nz = oz / len;
    const theta = Math.acos(THREE.MathUtils.clamp(ny, -1, 1)); // 0=top, PI/2=equator, PI=chin
    const phi = Math.atan2(nx, nz); // 0=+Z center front

    // 1. Realistic human female oval head proportions (not round chibi ball)
    let x = ox * 0.90;
    let y = oy * 1.15;
    let z = oz * 1.03;

    // Slight graceful back-of-cranium volume & subtle upper temple narrowing
    if (nz < 0 && ny > -0.15) {
      z *= 1.05;
    }
    if (ny > 0.25 && nz > 0.15) {
      x *= 1 - 0.06 * Math.exp(-Math.pow((ny - 0.42) / 0.26, 2));
    }

    // 2. Refined V-line jawline & slightly pointed delicate chin ("cằm hơi nhọn")
    if (ny < 0.08) {
      const jawT = THREE.MathUtils.clamp((-ny + 0.08) / 0.88, 0, 1);
      const frontMask = THREE.MathUtils.smoothstep(nz, -0.35, 0.35);
      // Taper lower cheeks cleanly into a graceful pointed V-line chin
      const vTaper = 1 - (0.37 * Math.pow(jawT, 1.28)) * (0.42 + 0.58 * frontMask);
      x *= vTaper;
      // Distinct slightly pointed chin projection downward & subtly forward
      const chinPeak = Math.exp(-Math.pow(phi / 0.24, 2)) * Math.exp(-Math.pow((theta - 2.38) / 0.20, 2));
      z += 0.0112 * chinPeak;
      y -= 0.0142 * chinPeak;
    }

    // 3. Sculpted facial anatomy on the front hemisphere (+Z)
    if (nz > 0.15) {
      const absPhi = Math.abs(phi);

      // Gentle brow bone arch
      const browArch =
        Math.exp(-Math.pow((absPhi - 0.28) / 0.22, 2)) *
        Math.exp(-Math.pow((theta - 1.22) / 0.10, 2));
      z += 0.0046 * browArch;

      // Softly recessed orbital eye sockets sized cleanly for larger luminous eyes
      const eyeSocket =
        Math.exp(-Math.pow((absPhi - 0.365) / 0.19, 2)) *
        Math.exp(-Math.pow((theta - 1.38) / 0.145, 2));
      z -= 0.0082 * eyeSocket;

      // Sculpted luminous high cheekbones
      const cheekBone =
        Math.exp(-Math.pow((absPhi - 0.54) / 0.21, 2)) *
        Math.exp(-Math.pow((theta - 1.62) / 0.17, 2));
      z += 0.0058 * cheekBone;
      x += Math.sign(phi) * 0.0036 * cheekBone;

      // More defined, slightly larger 3D sculpted nose bridge + prominent tip + clear nostril wings
      const noseBridge =
        Math.exp(-Math.pow(phi / 0.135, 2)) *
        Math.exp(-Math.pow((theta - 1.56) / 0.205, 2));
      const noseTip =
        Math.exp(-Math.pow(phi / 0.122, 2)) *
        Math.exp(-Math.pow((theta - 1.73) / 0.098, 2));
      const nostrilWing =
        Math.exp(-Math.pow((absPhi - 0.155) / 0.078, 2)) *
        Math.exp(-Math.pow((theta - 1.755) / 0.072, 2));
      z += 0.0112 * noseBridge + 0.0162 * noseTip + 0.0046 * nostrilWing;
      y += 0.0022 * noseTip;

      // Subtle philtrum dimple between nose and cupid's bow
      const philtrum =
        Math.exp(-Math.pow(phi / 0.068, 2)) *
        Math.exp(-Math.pow((theta - 1.855) / 0.048, 2));
      z -= 0.0024 * philtrum;

      // Fuller, larger sculpted 3D cupid's-bow upper lip & plush lower lip
      const upperLip =
        (Math.exp(-Math.pow((absPhi - 0.108) / 0.185, 2)) * 1.0 +
          Math.exp(-Math.pow(phi / 0.31, 2)) * 0.46) *
        Math.exp(-Math.pow((theta - 1.945) / 0.066, 2));
      const lipPart =
        Math.exp(-Math.pow(phi / 0.30, 2)) *
        Math.exp(-Math.pow((theta - 2.010) / 0.030, 2));
      const lowerLip =
        Math.exp(-Math.pow(phi / 0.27, 2)) *
        Math.exp(-Math.pow((theta - 2.082) / 0.074, 2));
      const mentolabialFold =
        Math.exp(-Math.pow(phi / 0.24, 2)) *
        Math.exp(-Math.pow((theta - 2.205) / 0.060, 2));

      z += 0.0115 * upperLip - 0.0044 * lipPart + 0.0132 * lowerLip - 0.0038 * mentolabialFold;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  _sharedPgHeadGeo = markSharedGpuAsset(geo);
  return geo;
}

/**
 * Generates 7 ultra-detailed 1024x1024 realistic editorial beauty face textures for the PG Girl:
 * - radiant_smile, talk_small, talk_open, talk_round (for natural lip-speaking "mấp máy"),
 *   wink_flirt, soft_blink, surprised
 * Larger, sharper, clearer eyes and fuller glossy lips clearly visible from showroom viewing angles.
 */
export function createPgBeautyExpressionTextures(): Record<PgFaceExpression, THREE.CanvasTexture> {
  if (_sharedPgFaceTextures) return _sharedPgFaceTextures;
  const expressions: PgFaceExpression[] = [
    'radiant_smile',
    'talk_small',
    'talk_open',
    'talk_round',
    'wink_flirt',
    'soft_blink',
    'surprised'
  ];

  const out = {} as Record<PgFaceExpression, THREE.CanvasTexture>;

  for (const expr of expressions) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;
    const cx = 512;

    // 1. Luminous warm porcelain-ivory skin foundation with soft subsurface tone warmth
    const baseGrad = ctx.createRadialGradient(cx, 500, 40, cx, 520, 480);
    baseGrad.addColorStop(0, '#ffe6d6');
    baseGrad.addColorStop(0.45, '#fad6c1');
    baseGrad.addColorStop(0.82, '#efc2aa');
    baseGrad.addColorStop(1, '#e1ad93');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, 1024, 1024);

    // Subtle temple & jawline editorial sculpt contour
    for (const s of [-1, 1] as const) {
      const contour = ctx.createRadialGradient(cx + s * 172, 592, 16, cx + s * 172, 592, 130);
      contour.addColorStop(0, 'rgba(182, 118, 92, 0.22)');
      contour.addColorStop(1, 'rgba(182, 118, 92, 0)');
      ctx.fillStyle = contour;
      ctx.fillRect(0, 0, 1024, 1024);
    }

    // Soft forehead T-zone highlight
    const foreheadGlow = ctx.createRadialGradient(cx, 348, 8, cx, 348, 92);
    foreheadGlow.addColorStop(0, 'rgba(255, 246, 238, 0.40)');
    foreheadGlow.addColorStop(1, 'rgba(255, 246, 238, 0)');
    ctx.fillStyle = foreheadGlow;
    ctx.fillRect(0, 0, 1024, 1024);

    // Clean natural luminous porcelain cheeks (zero pink blush streaks — "bỏ vệt hồng ở 2 má")

    // 2. Larger, clearer sculpted nose shading, luminous bridge highlight & distinct nostril wings
    for (const s of [-1, 1] as const) {
      const nsGrad = ctx.createLinearGradient(cx + s * 10, 456, cx + s * 28, 566);
      nsGrad.addColorStop(0, 'rgba(168, 110, 88, 0.25)');
      nsGrad.addColorStop(1, 'rgba(168, 110, 88, 0)');
      ctx.fillStyle = nsGrad;
      ctx.beginPath();
      ctx.ellipse(cx + s * 18, 514, 12, 52, s * -0.06, 0, Math.PI * 2);
      ctx.fill();
    }
    const noseHl = ctx.createLinearGradient(cx, 454, cx, 574);
    noseHl.addColorStop(0, 'rgba(255, 248, 242, 0.18)');
    noseHl.addColorStop(0.62, 'rgba(255, 248, 242, 0.58)');
    noseHl.addColorStop(1, 'rgba(255, 250, 245, 0.72)');
    ctx.fillStyle = noseHl;
    ctx.beginPath();
    ctx.ellipse(cx, 518, 10.2, 50, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, 564, 11.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 250, 245, 0.64)';
    ctx.fill();
    ctx.fillStyle = 'rgba(150, 92, 74, 0.30)';
    ctx.beginPath();
    ctx.ellipse(cx, 581, 24, 7.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(110, 62, 50, 0.64)';
    ctx.beginPath();
    ctx.ellipse(cx - 15.5, 576, 7.2, 3.8, 0.28, 0, Math.PI * 2);
    ctx.ellipse(cx + 15.5, 576, 7.2, 3.8, -0.28, 0, Math.PI * 2);
    ctx.fill();

    // 3. LARGER, BRIGHTER, CRISP REALISTIC EYES ("cho mắt và mũi và môi to hơn")
    const eyeY = 446;
    const eyeDx = 65;
    const eyeRx = 37.5;
    const eyeRy = expr === 'surprised' ? 25.5 : 22.4;

    for (const s of [-1, 1] as const) {
      const ex = cx + s * eyeDx;
      const isWinkClosed = expr === 'wink_flirt' && s === 1;
      const isClosed = expr === 'soft_blink' || isWinkClosed;

      // Warm champagne eyeshadow wash above upper lid
      const shadowGrad = ctx.createRadialGradient(ex + s * 6, eyeY - 19, 6, ex + s * 6, eyeY - 19, 52);
      shadowGrad.addColorStop(0, 'rgba(160, 96, 88, 0.32)');
      shadowGrad.addColorStop(0.6, 'rgba(186, 120, 110, 0.14)');
      shadowGrad.addColorStop(1, 'rgba(186, 120, 110, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(ex + s * 6, eyeY - 16, 46, 25, s * -0.08, 0, Math.PI * 2);
      ctx.fill();

      // Clear sculpted upper eyelid crease line
      ctx.strokeStyle = 'rgba(136, 78, 64, 0.52)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ex - s * 29, eyeY - 15);
      ctx.quadraticCurveTo(ex, eyeY - 30, ex + s * 32, eyeY - 17);
      ctx.stroke();

      if (isClosed) {
        ctx.strokeStyle = '#140e0d';
        ctx.lineWidth = 5.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (isWinkClosed) {
          ctx.moveTo(ex - s * 29, eyeY + 4);
          ctx.quadraticCurveTo(ex, eyeY - 13, ex + s * 33, eyeY + 1);
        } else {
          ctx.moveTo(ex - s * 29, eyeY + 2);
          ctx.quadraticCurveTo(ex, eyeY + 14, ex + s * 32, eyeY + 3);
        }
        ctx.stroke();

        ctx.lineWidth = 2.8;
        for (let l = 0; l < 6; l++) {
          const lt = 0.18 + l * 0.16;
          const lx = THREE.MathUtils.lerp(ex - s * 18, ex + s * 28, lt);
          const ly = isWinkClosed ? eyeY - 6 + Math.abs(lt - 0.5) * 12 : eyeY + 7 - Math.abs(lt - 0.5) * 8;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx + s * (6 + l * 1.8), ly + (isWinkClosed ? -6 : 6));
          ctx.stroke();
        }
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(ex - s * eyeRx, eyeY + 3);
        ctx.bezierCurveTo(
          ex - s * (eyeRx * 0.45),
          eyeY - eyeRy * 1.24,
          ex + s * (eyeRx * 0.55),
          eyeY - eyeRy * 1.18,
          ex + s * eyeRx,
          eyeY - 1
        );
        ctx.bezierCurveTo(
          ex + s * (eyeRx * 0.52),
          eyeY + eyeRy * 0.96,
          ex - s * (eyeRx * 0.45),
          eyeY + eyeRy * 1.00,
          ex - s * eyeRx,
          eyeY + 3
        );
        ctx.closePath();

        // Crisp bright ivory-white sclera
        const scleraGrad = ctx.createLinearGradient(ex, eyeY - eyeRy, ex, eyeY + eyeRy);
        scleraGrad.addColorStop(0, '#dad2d2');
        scleraGrad.addColorStop(0.24, '#ffffff');
        scleraGrad.addColorStop(1, '#f7f0ee');
        ctx.fillStyle = scleraGrad;
        ctx.fill();
        ctx.clip();

        // Delicate rosy inner tear duct
        ctx.fillStyle = 'rgba(222, 134, 134, 0.78)';
        ctx.beginPath();
        ctx.arc(ex - s * (eyeRx - 3), eyeY + 3, 5.2, 0, Math.PI * 2);
        ctx.fill();

        // Large vivid luminous hazel-amber iris with crisp dark limbal ring
        const irisR = expr === 'surprised' ? 19.2 : 21.0;
        const irisX = ex - s * 1.2;
        const irisY = eyeY + 0.5;

        const irisGrad = ctx.createRadialGradient(irisX, irisY + 3, 3.4, irisX, irisY, irisR);
        irisGrad.addColorStop(0, '#1e0f07');
        irisGrad.addColorStop(0.36, '#7e4a20');
        irisGrad.addColorStop(0.70, '#c0823f');
        irisGrad.addColorStop(0.86, '#3e2314');
        irisGrad.addColorStop(1, '#120b09');
        ctx.fillStyle = irisGrad;
        ctx.beginPath();
        ctx.arc(irisX, irisY, irisR, 0, Math.PI * 2);
        ctx.fill();

        // Radial luminous amber-gold iris filaments
        ctx.strokeStyle = 'rgba(246, 198, 120, 0.44)';
        ctx.lineWidth = 1.5;
        for (let k = 0; k < 24; k++) {
          const ang = (k / 24) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(irisX + Math.cos(ang) * 7.2, irisY + Math.sin(ang) * 7.2);
          ctx.lineTo(irisX + Math.cos(ang) * (irisR - 2.4), irisY + Math.sin(ang) * (irisR - 2.4));
          ctx.stroke();
        }

        // Deep jet-black pupil
        ctx.fillStyle = '#090707';
        ctx.beginPath();
        ctx.arc(irisX, irisY, expr === 'surprised' ? 8.2 : 9.4, 0, Math.PI * 2);
        ctx.fill();

        // Subtle upper eyelid cast shadow
        const lidShadow = ctx.createLinearGradient(ex, eyeY - eyeRy, ex, eyeY - 2);
        lidShadow.addColorStop(0, 'rgba(34, 18, 14, 0.40)');
        lidShadow.addColorStop(1, 'rgba(34, 18, 14, 0)');
        ctx.fillStyle = lidShadow;
        ctx.fillRect(ex - eyeRx - 4, eyeY - eyeRy - 2, eyeRx * 2 + 8, eyeRy + 2);

        // Large sparkling dual studio catchlights so eyes shine brightly!
        ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
        ctx.beginPath();
        ctx.ellipse(irisX - 6.2, irisY - 6.0, 5.8, 4.4, -0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 250, 236, 0.90)';
        ctx.beginPath();
        ctx.arc(irisX + 6.8, irisY + 6.2, 2.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // Bold crisp winged dark-espresso eyeliner along upper lash line
        ctx.strokeStyle = '#120c0b';
        ctx.lineWidth = 5.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - s * (eyeRx - 1), eyeY + 2);
        ctx.bezierCurveTo(
          ex - s * (eyeRx * 0.45),
          eyeY - eyeRy * 1.26,
          ex + s * (eyeRx * 0.55),
          eyeY - eyeRy * 1.18,
          ex + s * (eyeRx + 7.5),
          eyeY - 6.5
        );
        ctx.stroke();

        // Lush curled individual feminine eyelashes fanning outward
        ctx.strokeStyle = '#140e0d';
        ctx.lineWidth = 2.2;
        for (let l = 0; l < 9; l++) {
          const lt = 0.14 + (l / 8) * 0.86;
          const lx = THREE.MathUtils.lerp(ex - s * (eyeRx * 0.78), ex + s * (eyeRx + 2), lt);
          const ly = eyeY - eyeRy * Math.sin(lt * Math.PI * 0.88) - 1.0;
          const lashLen = 7.5 + lt * 6.5;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.quadraticCurveTo(lx + s * (lashLen * 0.45), ly - lashLen * 0.78, lx + s * (lashLen * 0.92), ly - lashLen * 0.96);
          ctx.stroke();
        }

        // Crisp subtle dark-brown lower lash definition
        ctx.strokeStyle = 'rgba(84, 50, 42, 0.56)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(ex - s * (eyeRx * 0.62), eyeY + eyeRy * 0.82);
        ctx.quadraticCurveTo(ex, eyeY + eyeRy * 1.06, ex + s * (eyeRx * 0.92), eyeY + eyeRy * 0.36);
        ctx.stroke();
      }

      // 4. Crisp Feathered Arched Warm Honey-Chestnut Eyebrows
      const browLift =
        expr === 'surprised' ? -13 : expr === 'wink_flirt' && s === -1 ? -8 : expr === 'talk_open' ? -4 : 0;
      const browY = 402 + browLift;

      ctx.strokeStyle = '#684426';
      ctx.lineCap = 'round';
      ctx.lineWidth = 7.2;
      ctx.beginPath();
      ctx.moveTo(ex - s * 32, browY + 5);
      ctx.quadraticCurveTo(ex + s * 5, browY - 12, ex + s * 38, browY + 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(64, 38, 18, 0.72)';
      ctx.lineWidth = 1.6;
      for (let b = 0; b < 18; b++) {
        const bt = b / 17;
        const bx = THREE.MathUtils.lerp(ex - s * 30, ex + s * 36, bt);
        const by = browY + 4 - Math.sin(bt * Math.PI) * 9.0;
        ctx.beginPath();
        ctx.moveTo(bx, by + 3.0);
        ctx.lineTo(bx + s * 4.4, by - 3.6);
        ctx.stroke();
      }
    }

    // 5. LARGER, FULLER, CLEARER GLOSSY CHERRY-CRIMSON LIPS WITH NATURAL LIP-SYNC FRAMES ("mấp máy")
    const mouthY = 656;
    const lipW =
      expr === 'surprised'
        ? 36
        : expr === 'talk_round'
          ? 48
          : expr === 'talk_open'
            ? 58
            : expr === 'talk_small'
              ? 62
              : 66;
    const smileLift =
      expr === 'radiant_smile' || expr === 'wink_flirt'
        ? -12
        : expr === 'soft_blink'
          ? -8
          : expr === 'talk_small'
            ? -7
            : expr === 'talk_open'
              ? -5
              : expr === 'talk_round'
                ? -2
                : 0;

    // Soft under-lip chin shadow
    const underLipShadow = ctx.createRadialGradient(cx, mouthY + 42, 6, cx, mouthY + 42, 44);
    underLipShadow.addColorStop(0, 'rgba(155, 92, 76, 0.28)');
    underLipShadow.addColorStop(1, 'rgba(155, 92, 76, 0)');
    ctx.fillStyle = underLipShadow;
    ctx.beginPath();
    ctx.ellipse(cx, mouthY + 42, 46, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rich glossy cherry-rose satin lip gradient
    const lipGrad = ctx.createLinearGradient(cx, mouthY - 32, cx, mouthY + 40);
    lipGrad.addColorStop(0, '#c41634');
    lipGrad.addColorStop(0.42, '#e22646');
    lipGrad.addColorStop(0.55, '#b0122e');
    lipGrad.addColorStop(1, '#ea3858');

    if (expr === 'surprised' || expr === 'talk_round') {
      // Plush rounded speaking 'O / Ô' lips
      const rx = expr === 'surprised' ? 34 : 44;
      const ry = expr === 'surprised' ? 29 : 31;
      ctx.fillStyle = lipGrad;
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 3, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(130, 12, 32, 0.65)';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Inner dark mouth opening + subtle upper teeth edge
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + 4, rx * 0.54, ry * 0.50, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#4b111c';
      ctx.fill();
      ctx.clip();
      if (expr === 'talk_round') {
        ctx.fillStyle = '#fffdf9';
        ctx.fillRect(cx - rx * 0.42, mouthY - 11, rx * 0.84, 10);
      }
      ctx.restore();

      // Wet lip-gloss specular streak
      ctx.fillStyle = 'rgba(255, 236, 240, 0.80)';
      ctx.beginPath();
      ctx.ellipse(cx, mouthY + ry - 6, rx * 0.44, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const mouthOpenH =
        expr === 'talk_open'
          ? 24
          : expr === 'talk_small'
            ? 14
            : expr === 'radiant_smile' || expr === 'wink_flirt'
              ? 12
              : 0;
      const lowerLipPeakY = mouthY + 34 + mouthOpenH * 0.68;

      // Full Sculpted Cupid's-Bow Upper Lip
      ctx.fillStyle = lipGrad;
      ctx.beginPath();
      ctx.moveTo(cx - lipW, mouthY + smileLift);
      ctx.bezierCurveTo(cx - lipW * 0.50, mouthY - 26, cx - 19, mouthY - 30, cx, mouthY - 20);
      ctx.bezierCurveTo(cx + 19, mouthY - 30, cx + lipW * 0.50, mouthY - 26, cx + lipW, mouthY + smileLift);
      ctx.quadraticCurveTo(cx, mouthY + (mouthOpenH > 0 ? -1 : 4.2), cx - lipW, mouthY + smileLift);
      ctx.closePath();
      ctx.fill();

      // Plush Fuller Lower Lip
      ctx.beginPath();
      ctx.moveTo(cx - lipW, mouthY + smileLift);
      ctx.bezierCurveTo(
        cx - lipW * 0.46,
        lowerLipPeakY,
        cx + lipW * 0.46,
        lowerLipPeakY,
        cx + lipW,
        mouthY + smileLift
      );
      ctx.quadraticCurveTo(cx, mouthY + mouthOpenH * 0.78 + 3, cx - lipW, mouthY + smileLift);
      ctx.closePath();
      ctx.fill();

      // Crisp natural lip-liner contour definition so lips pop clearly
      ctx.strokeStyle = 'rgba(138, 12, 34, 0.55)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - lipW, mouthY + smileLift);
      ctx.bezierCurveTo(cx - lipW * 0.50, mouthY - 26, cx - 19, mouthY - 30, cx, mouthY - 20);
      ctx.bezierCurveTo(cx + 19, mouthY - 30, cx + lipW * 0.50, mouthY - 26, cx + lipW, mouthY + smileLift);
      ctx.bezierCurveTo(
        cx + lipW * 0.46,
        lowerLipPeakY,
        cx - lipW * 0.46,
        lowerLipPeakY,
        cx - lipW,
        mouthY + smileLift
      );
      ctx.stroke();

      // Animated open mouth / pearly teeth visibility for speaking ("mấp máy") & radiant smiles
      if (mouthOpenH > 0) {
        const openW = lipW * (expr === 'talk_open' ? 0.74 : 0.70);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx - openW, mouthY + smileLift * 0.35);
        ctx.quadraticCurveTo(cx, mouthY - 4, cx + openW, mouthY + smileLift * 0.35);
        ctx.quadraticCurveTo(cx, mouthY + mouthOpenH + 4, cx - openW, mouthY + smileLift * 0.35);
        ctx.closePath();
        ctx.fillStyle = '#53121e';
        ctx.fill();
        ctx.clip();

        // Warm rosy tongue hint when talking wide
        if (expr === 'talk_open') {
          ctx.fillStyle = '#a83c4c';
          ctx.beginPath();
          ctx.ellipse(cx, mouthY + mouthOpenH + 3, openW * 0.55, 8.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Bright pearly white upper teeth row
        ctx.fillStyle = '#fffdfa';
        ctx.beginPath();
        ctx.roundRect(cx - openW + 3, mouthY - 5, openW * 2 - 6, Math.min(11, mouthOpenH * 0.72 + 2), 4);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.strokeStyle = 'rgba(116, 14, 34, 0.80)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(cx - lipW + 1, mouthY + smileLift);
        ctx.quadraticCurveTo(cx, mouthY + 3.5, cx + lipW - 1, mouthY + smileLift);
        ctx.stroke();
      }

      // Corner smile dimple accents
      for (const s of [-1, 1] as const) {
        ctx.fillStyle = 'rgba(148, 72, 62, 0.36)';
        ctx.beginPath();
        ctx.arc(cx + s * (lipW + 3), mouthY + smileLift + 1, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Luminous wet lip-gloss highlights on plush lower lip & cupid's bow
      const glossY = mouthY + 14 + mouthOpenH * 0.52;
      ctx.fillStyle = 'rgba(255, 238, 242, 0.82)';
      ctx.beginPath();
      ctx.ellipse(cx - 8, glossY, 15, 4.2, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 244, 246, 0.66)';
      ctx.beginPath();
      ctx.ellipse(cx + 12, glossY - 0.5, 7.5, 2.8, 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 246, 238, 0.62)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - 16, mouthY - 22);
      ctx.quadraticCurveTo(cx, mouthY - 17, cx + 16, mouthY - 22);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    out[expr] = markSharedGpuAsset(tex);
  }

  _sharedPgFaceTextures = out;
  return out;
}

/**
 * Anatomically sculpted sexy realistic human female hourglass torso (92-60-94 proportions):
 * - Smooth full rounded feminine hips & glutes, narrow cinched waist with S-curve lower back hollow,
 *   full natural sculpted twin bust curves & cleavage valley, slender upper chest & collarbone taper.
 * - Centered front UV at u = 0.5 (+Z front chest/cleavage) so dress & skin texture maps seamlessly!
 */
export function buildPgHourglassTorsoGeometry(): THREE.BufferGeometry {
  if (_sharedPgTorsoGeo) return _sharedPgTorsoGeo;
  const height = 0.50; // local Y from -0.055 (hip-pelvis base) to +0.445 (collarbone/shoulder line)
  const geo = new THREE.CylinderGeometry(0.11, 0.11, height, 56, 40, false);
  // Rotate so UV seam is directly on back (-Z) and u = 0.5 is dead-center front (+Z)!
  // In Three.js CylinderGeometry: x = r * sin(theta), z = r * cos(theta), theta = u * 2PI.
  // At u = 0 -> (0, +r) (+Z), at u = 0.5 -> (0, -r) (-Z). Rotating PI puts u = 0.5 at +Z!
  geo.rotateY(Math.PI);
  geo.translate(0, 0.195, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ox = pos.getX(i);
    const y = pos.getY(i);
    const oz = pos.getZ(i);
    const r = Math.hypot(ox, oz);
    if (r < 0.002) continue;

    const nx = ox / r;
    const nz = oz / r;
    const t = THREE.MathUtils.clamp((y + 0.055) / height, 0, 1); // 0=bottom hip, 1=top collarbone

    // Hourglass lateral width (rx) & front-back depth (rz)
    let rx: number;
    let rz: number;
    if (t < 0.24) {
      // Full feminine hips sweeping inward toward waist
      const u = t / 0.24;
      rx = THREE.MathUtils.lerp(0.140, 0.146, Math.sin(u * Math.PI * 0.65));
      rz = THREE.MathUtils.lerp(0.106, 0.112, Math.sin(u * Math.PI * 0.65));
    } else if (t < 0.48) {
      // Narrow sculpted hourglass waist
      const u = (t - 0.24) / 0.24;
      const ease = u * u * (3 - 2 * u);
      rx = THREE.MathUtils.lerp(0.144, 0.092, ease);
      rz = THREE.MathUtils.lerp(0.110, 0.075, ease);
    } else if (t < 0.80) {
      // Sculpted ribcage widening gracefully to upper torso
      const u = (t - 0.48) / 0.32;
      const ease = u * u * (3 - 2 * u);
      rx = THREE.MathUtils.lerp(0.092, 0.130, ease);
      rz = THREE.MathUtils.lerp(0.075, 0.092, ease);
    } else {
      // Graceful bare upper chest & collarbone taper into slender neck
      const u = (t - 0.80) / 0.20;
      const ease = u * u * (3 - 2 * u);
      rx = THREE.MathUtils.lerp(0.130, 0.068, ease);
      rz = THREE.MathUtils.lerp(0.092, 0.054, ease);
    }

    let x = nx * rx;
    let z = nz * rz;

    // Natural feminine S-curve spinal posture (gentle lumbar hollow at waist, proud chest)
    const lumbarShift =
      Math.exp(-Math.pow((t - 0.44) / 0.16, 2)) * 0.012 -
      Math.exp(-Math.pow((t - 0.14) / 0.14, 2)) * 0.014;
    z += lumbarShift;

    // Full sculpted natural bust (twin rounded feminine mounds + realistic cleavage valley along x = 0)
    if (nz > 0.08 && t > 0.46 && t < 0.88) {
      const bustY = Math.exp(-Math.pow((t - 0.685) / 0.108, 2));
      const leftMound = Math.exp(-Math.pow((nx - 0.42) / 0.34, 2));
      const rightMound = Math.exp(-Math.pow((nx + 0.42) / 0.34, 2));
      const twinMounds = Math.max(leftMound, rightMound) + 0.22 * Math.min(leftMound, rightMound);
      const cleavageDip = Math.exp(-Math.pow(nx / 0.11, 2)) * 0.014 * bustY;
      const bustProtrude = (0.050 * twinMounds * bustY - cleavageDip) * THREE.MathUtils.smoothstep(nz, 0.08, 0.55);
      z += bustProtrude;
      // Subtle natural soft weight drop on lower bust hemisphere
      const softDrop = Math.exp(-Math.pow((t - 0.62) / 0.08, 2)) * twinMounds * 0.008;
      z += softDrop * THREE.MathUtils.smoothstep(nz, 0.15, 0.65);
    }

    // Rounded feminine glutes on lower back (-Z)
    if (nz < -0.15 && t < 0.34) {
      const gluteY = Math.exp(-Math.pow((t - 0.14) / 0.12, 2));
      const gluteL = Math.exp(-Math.pow((nx - 0.38) / 0.36, 2));
      const gluteR = Math.exp(-Math.pow((nx + 0.38) / 0.36, 2));
      const gluteSplit = Math.exp(-Math.pow(nx / 0.09, 2)) * 0.007 * gluteY;
      z -= (0.028 * Math.max(gluteL, gluteR) * gluteY - gluteSplit) * THREE.MathUtils.smoothstep(-nz, 0.15, 0.65);
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  _sharedPgTorsoGeo = markSharedGpuAsset(geo);
  return geo;
}

/**
 * Seamless 1024x1024 Off-Shoulder Deep V-Neck Crimson Satin Bodice + Luminous Bare Décolletage texture
 * mapped directly onto `buildPgHourglassTorsoGeometry()` (u = 0.5 is dead-center front cleavage, v = 1 is top).
 */
function createPgBodiceAndSkinTextures(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  if (_sharedPgBodiceTextures) return _sharedPgBodiceTextures;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 1024;
  colorCanvas.height = 1024;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 1024;
  roughCanvas.height = 1024;
  const rctx = roughCanvas.getContext('2d')!;

  // 1. Base rich crimson silk-satin bodice
  const dressGrad = ctx.createLinearGradient(0, 0, 0, 1024);
  dressGrad.addColorStop(0, '#c20e26');
  dressGrad.addColorStop(0.45, '#d4122b');
  dressGrad.addColorStop(0.75, '#b60a21');
  dressGrad.addColorStop(1, '#a2081c');
  ctx.fillStyle = dressGrad;
  ctx.fillRect(0, 0, 1024, 1024);

  // Satin bodice roughness (silky ~0.35 -> gray ~90)
  rctx.fillStyle = 'rgb(92, 92, 92)';
  rctx.fillRect(0, 0, 1024, 1024);

  // Tailored princess seam lines & subtle waist contouring sheen on crimson satin
  ctx.strokeStyle = 'rgba(110, 4, 18, 0.34)';
  ctx.lineWidth = 3;
  for (const sx of [416, 608, 128, 896]) {
    ctx.beginPath();
    ctx.moveTo(sx, 240);
    ctx.lineTo(sx, 1024);
    ctx.stroke();
  }

  // 2. Bare luminous off-shoulder upper chest, collarbones, upper back & deep plunging V-neckline!
  // On cylinder UV: canvas y = (1 - t) * 1024, so t = 0.80 -> y = 205, t = 0.68 -> y = 328, t = 0.50 -> y = 512.
  const skinGrad = ctx.createLinearGradient(0, 0, 0, 520);
  skinGrad.addColorStop(0, '#fad7c3');
  skinGrad.addColorStop(0.55, '#f8cfb7');
  skinGrad.addColorStop(1, '#f0bfa4');

  const drawSkinCutout = (target: CanvasRenderingContext2D, fill: string | CanvasGradient) => {
    target.fillStyle = fill;
    target.beginPath();
    // Top edge across entire circumference (bare shoulders, upper chest & upper back)
    target.moveTo(0, 0);
    target.lineTo(1024, 0);
    // Low off-shoulder back & side neckline (~t = 0.74 -> y = 266)
    target.lineTo(1024, 272);
    // Sweeps slightly higher over outer bust edges then plunges sharply into a sexy deep V-neck at cx = 512!
    target.bezierCurveTo(860, 272, 700, 250, 622, 268);
    // Right side of crisp deep V-neckline plunging between sculpted bust down to y = 446 (t = 0.564)
    target.quadraticCurveTo(562, 340, 512, 446);
    // Left side of crisp deep V-neckline climbing back up to outer bust & bare shoulder
    target.quadraticCurveTo(462, 340, 402, 268);
    target.bezierCurveTo(324, 250, 164, 272, 0, 272);
    target.closePath();
    target.fill();
  };

  drawSkinCutout(ctx, skinGrad);
  // Natural soft human skin roughness (~0.52 -> rgb 134)
  drawSkinCutout(rctx, 'rgb(134, 134, 134)');

  // Delicate collarbone & cleavage anatomical shading inside the V-neck décolletage
  const clvShadow = ctx.createLinearGradient(512, 310, 512, 446);
  clvShadow.addColorStop(0, 'rgba(176, 108, 86, 0.04)');
  clvShadow.addColorStop(0.5, 'rgba(164, 96, 76, 0.30)');
  clvShadow.addColorStop(1, 'rgba(148, 80, 64, 0.44)');
  ctx.fillStyle = clvShadow;
  ctx.beginPath();
  ctx.ellipse(512, 392, 12, 62, 0, 0, Math.PI * 2);
  ctx.fill();

  // Luminous rounded upper-bust skin highlights framing the V-neck cleavage
  for (const s of [-1, 1] as const) {
    const bustGlow = ctx.createRadialGradient(512 + s * 44, 326, 6, 512 + s * 44, 326, 48);
    bustGlow.addColorStop(0, 'rgba(255, 244, 236, 0.42)');
    bustGlow.addColorStop(1, 'rgba(255, 244, 236, 0)');
    ctx.fillStyle = bustGlow;
    ctx.fillRect(512 + s * 44 - 55, 270, 110, 110);

    // Subtle feminine clavicle highlight & hollow shadow
    ctx.strokeStyle = 'rgba(255, 242, 234, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(512 + s * 22, 162);
    ctx.quadraticCurveTo(512 + s * 78, 152, 512 + s * 138, 174);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(180, 114, 92, 0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(512 + s * 24, 170);
    ctx.quadraticCurveTo(512 + s * 78, 160, 512 + s * 136, 182);
    ctx.stroke();
  }

  // 3. Crisp luxury folded crimson satin V-neck & off-shoulder trim border + subtle gold piping
  ctx.strokeStyle = '#920719';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, 274);
  ctx.bezierCurveTo(164, 274, 324, 252, 402, 270);
  ctx.quadraticCurveTo(462, 342, 512, 448);
  ctx.quadraticCurveTo(562, 342, 622, 270);
  ctx.bezierCurveTo(700, 252, 860, 274, 1024, 274);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 198, 206, 0.38)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.needsUpdate = true;

  _sharedPgBodiceTextures = {
    map: markSharedGpuAsset(map),
    roughnessMap: markSharedGpuAsset(roughnessMap)
  };
  return _sharedPgBodiceTextures;
}

/**
 * Shapely sculpted feminine bare thigh geometry (fuller soft upper hip-thigh tapering gracefully to knee)
 * clearly visible below the very short flared pleated red mini skirt.
 */
export function buildPgSculptedThighGeometry(): THREE.BufferGeometry {
  if (_sharedPgThighGeo) return _sharedPgThighGeo;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.044, -0.435),
    new THREE.Vector2(0.046, -0.390),
    new THREE.Vector2(0.053, -0.310),
    new THREE.Vector2(0.062, -0.210),
    new THREE.Vector2(0.070, -0.115),
    new THREE.Vector2(0.074, -0.040),
    new THREE.Vector2(0.071, 0.015),
    new THREE.Vector2(0.056, 0.045)
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  // Subtle natural anterior-posterior leg contour
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const zCurve = z * 1.07 + Math.exp(-Math.pow((y + 0.16) / 0.18, 2)) * 0.005;
    pos.setXYZ(i, x * 0.96, y, zCurve);
  }
  geo.computeVertexNormals();
  _sharedPgThighGeo = markSharedGpuAsset(geo);
  return geo;
}

/**
 * Custom very-short flared pleated A-line red mini skirt geometry ("váy đỏ xòe rất ngắn")
 * hugging the cinched waist & flowing into lively wide flared pleats high above the bare thighs.
 */
function buildUltraShortFlaredMiniSkirtGeometry(): THREE.BufferGeometry {
  if (_sharedPgFlaredSkirtGeo) return _sharedPgFlaredSkirtGeo;
  const radialSegs = 72;
  const heightSegs = 12;
  const height = 0.205;
  const geo = new THREE.CylinderGeometry(0.104, 0.222, height, radialSegs, heightSegs, false);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.02) continue;

    const tDown = THREE.MathUtils.clamp((height * 0.5 - y) / height, 0, 1);
    const ang = Math.atan2(z, x);
    const pleat =
      (Math.sin(ang * 18) * 0.0115 + Math.sin(ang * 9 + 0.4) * 0.0055) *
      Math.pow(tDown, 0.92);
    const flare = 0.020 * Math.pow(tDown, 1.32);
    const newR = r + pleat + flare;
    const sc = newR / r;
    pos.setXYZ(i, x * sc * 1.08, y, z * sc * 0.93);
  }
  geo.computeVertexNormals();
  _sharedPgFlaredSkirtGeo = markSharedGpuAsset(geo);
  return geo;
}

/**
 * Tall sculpted knee-high glossy black leather stiletto boot shaft covering calf & ankle.
 */
export function buildKneeHighBootShaftGeometry(): THREE.BufferGeometry {
  if (_sharedPgBootShaftGeo) return _sharedPgBootShaftGeo;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.033, -0.405),
    new THREE.Vector2(0.036, -0.34),
    new THREE.Vector2(0.043, -0.25),
    new THREE.Vector2(0.054, -0.15),
    new THREE.Vector2(0.056, -0.08),
    new THREE.Vector2(0.052, -0.02),
    new THREE.Vector2(0.054, 0.015),
    new THREE.Vector2(0.050, 0.020)
  ];
  const geo = new THREE.LatheGeometry(pts, 26);
  geo.computeVertexNormals();
  _sharedPgBootShaftGeo = markSharedGpuAsset(geo);
  return geo;
}

/**
 * Builds a realistic 3D helical wavy golden-blonde hair lock using a tapered TubeGeometry along a
 * natural S-wave helix curve so curls look lush, silky, and lifelike (no stiff capsule sticks).
 */
export function buildPgWavyCurlTubeGeometry(
  length: number,
  baseRadius: number,
  waveAmpX: number,
  waveAmpZ: number,
  turns: number,
  phase: number,
  outwardFlareX: number,
  outwardFlareZ: number
): THREE.BufferGeometry {
  const cacheKey = `${length.toFixed(3)}_${baseRadius.toFixed(3)}_${waveAmpX.toFixed(3)}_${waveAmpZ.toFixed(3)}_${turns.toFixed(2)}_${phase.toFixed(2)}_${outwardFlareX.toFixed(3)}_${outwardFlareZ.toFixed(3)}`;
  const cached = _sharedPgWavyCurlCache.get(cacheKey);
  if (cached) return cached;
  const curvePts: THREE.Vector3[] = [];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * Math.PI * 2 * turns + phase;
    const env = Math.sin(t * Math.PI * 0.85) * 0.85 + 0.25 * t;
    const px = Math.sin(ang) * waveAmpX * env + outwardFlareX * t * t;
    const py = -t * length;
    const pz = Math.cos(ang) * waveAmpZ * env + outwardFlareZ * t;
    curvePts.push(new THREE.Vector3(px, py, pz));
  }
  const curve = new THREE.CatmullRomCurve3(curvePts);
  const tubularSegs = 22;
  const radialSegs = 8;
  const geo = new THREE.TubeGeometry(curve, tubularSegs, baseRadius, radialSegs, false);

  // Softly taper the hair curl from lush root/mid-wave down to a feathery curved tip
  const pos = geo.attributes.position;
  const ringVerts = radialSegs + 1;
  const centerPt = new THREE.Vector3();
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, centerPt);
    const scale = t < 0.15 ? 0.82 + (t / 0.15) * 0.22 : 1.04 * (1 - 0.62 * Math.pow(t, 1.55));
    for (let j = 0; j < ringVerts; j++) {
      const idx = i * ringVerts + j;
      const vx = pos.getX(idx);
      const vy = pos.getY(idx);
      const vz = pos.getZ(idx);
      pos.setXYZ(
        idx,
        centerPt.x + (vx - centerPt.x) * scale,
        centerPt.y + (vy - centerPt.y) * scale,
        centerPt.z + (vz - centerPt.z) * scale
      );
    }
  }
  geo.computeVertexNormals();
  markSharedGpuAsset(geo);
  _sharedPgWavyCurlCache.set(cacheKey, geo);
  return geo;
}

type ShowroomNpcPhase =
  | 'idle'
  | 'stagger_sway'
  | 'floor_pain'
  | 'kneel_collapse'
  | 'stagger_fall_still'
  | 'pg_slap_react'
  | 'pg_shove_react'
  | 'getting_up'
  | 'knocked_out'
  | 'waking_up';

interface ShowroomNpcSim {
  x: number;
  z: number;
  rotY: number;
  homeX: number;
  homeZ: number;
  homeRotY: number;
  phase: ShowroomNpcPhase;
  phaseStart: number;
  phaseEnd: number;
  knockVx: number;
  knockVz: number;
  hitCount: number;
  staggerDir: number;
  staggerReaction: 'head' | 'stomach' | 'cheek' | 'knee_gut';
  groundPose?: NpcGroundPose;
  fallSoundPlayed?: boolean;
  dodgeSide: number;
  dodgingCar: boolean;
  walkCycle: number;
  appliedExpr: PgFaceExpression;
  nextBlinkAt: number;
  blinkUntil: number;
  winkUntil: number;
  nextWinkCheckAt: number;
  stoppedWhileClingSince: number;
}

function triggerCarKeyDropFromNpc(npcX: number, npcZ: number, awayX: number, awayZ: number) {
  if (liveCarState.keyDropped || liveCarState.keyCollected) return;
  const store = useGameStore.getState();
  if (store.hasCarKey) return;

  spawnDroppedCarKey(npcX, npcZ, awayX, awayZ);
  soundManager.playKeyDrop();
  store.setCarKeyDropped(true);
  store.setNearbyDroppedCarKey(true);
  store.setToast("Chìa khóa xe Hyundai Tucson đã văng ra sàn! Bấm 'Nhặt' để lấy chìa.");
}

/**
 * 1. Ultra-Detailed Realistic Beautiful Hyundai Showroom PG Girl:
 *    - Anatomically sculpted V-line human face with 6 live dynamic beauty expressions
 *      (radiant_smile, wink_flirt, soft_blink, sweet_talk, surprised, hurt_pout)
 *    - Realistic hourglass feminine figure (92-60-94) with bare shoulders, deep V-neck crimson satin bodice,
 *      ultra-short flared pleated red mini skirt, shapely bare thighs & glossy black stiletto knee-high boots
 *    - 16 silky 3D helical golden-blonde wavy locks
 *    - Agile car-dodging AI (car can NEVER hit or run over her!)
 *    - Drops car key ONLY on full floor knockdown (3rd hit)
 */
function TucsonPgGirlNpc({ env }: { env: THREE.Texture }) {
  const id = 'tucson_pg_girl';
  const homeX = TUCSON_DIMS.homeX - 1.15;
  const homeZ = TUCSON_DIMS.homeZ - 2.55;
  const homeRotY = -Math.PI * 0.36;
  const podiumHeight = 0.24;
  const podiumTopY = 0.022 + podiumHeight;

  const rootRef = useRef<THREE.Group | null>(null);
  const torsoRef = useRef<THREE.Group | null>(null);
  const headRef = useRef<THREE.Group | null>(null);
  const faceMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const leftArmRef = useRef<THREE.Group | null>(null);
  const rightArmRef = useRef<THREE.Group | null>(null);
  const leftForearmRef = useRef<THREE.Group | null>(null);
  const rightForearmRef = useRef<THREE.Group | null>(null);
  const leftLegRef = useRef<THREE.Group | null>(null);
  const rightLegRef = useRef<THREE.Group | null>(null);
  const leftCalfRef = useRef<THREE.Group | null>(null);
  const rightCalfRef = useRef<THREE.Group | null>(null);
  const podiumLedMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const simRef = useRef<ShowroomNpcSim>({
    x: homeX,
    z: homeZ,
    rotY: homeRotY,
    homeX,
    homeZ,
    homeRotY,
    phase: 'idle',
    phaseStart: 0,
    phaseEnd: 0,
    knockVx: 0,
    knockVz: 0,
    hitCount: 0,
    staggerDir: 1,
    staggerReaction: 'head',
    dodgeSide: -1,
    dodgingCar: false,
    walkCycle: 0,
    appliedExpr: 'radiant_smile',
    nextBlinkAt: 2.6,
    blinkUntil: -1,
    winkUntil: -1,
    nextWinkCheckAt: 1.5,
    stoppedWhileClingSince: -1
  });

  const faceTextures = useMemo(createPgBeautyExpressionTextures, []);
  const bodiceTextures = useMemo(createPgBodiceAndSkinTextures, []);
  const headGeo = useMemo(buildPgRealisticBeautyHeadGeometry, []);
  const hourglassTorsoGeo = useMemo(buildPgHourglassTorsoGeometry, []);
  const sculptedThighGeo = useMemo(buildPgSculptedThighGeometry, []);
  const flaredSkirtGeo = useMemo(buildUltraShortFlaredMiniSkirtGeometry, []);
  const bootShaftGeo = useMemo(buildKneeHighBootShaftGeometry, []);

  // 16 lush helical wavy golden-blonde hair tresses cascading naturally around face, shoulders & back
  const wavyHairLocks = useMemo(() => {
    const specs: Array<{
      pos: [number, number, number];
      rot: [number, number, number];
      color: string;
      geo: THREE.BufferGeometry;
    }> = [
      // Soft face-framing wavy front-side locks draping over bare shoulders
      { pos: [-0.088, 0.052, 0.036], rot: [0.06, 0.18, 0.08], color: '#f3d884', geo: buildPgWavyCurlTubeGeometry(0.31, 0.022, 0.015, 0.014, 1.85, 0.3, -0.022, 0.018) },
      { pos: [0.088, 0.052, 0.036], rot: [0.06, -0.18, -0.08], color: '#f1d47c', geo: buildPgWavyCurlTubeGeometry(0.31, 0.022, 0.015, 0.014, 1.85, 3.4, 0.022, 0.018) },
      { pos: [-0.098, 0.034, 0.004], rot: [0.04, 0.06, 0.12], color: '#e6be58', geo: buildPgWavyCurlTubeGeometry(0.35, 0.025, 0.018, 0.016, 2.05, 1.2, -0.030, 0.012) },
      { pos: [0.098, 0.034, 0.004], rot: [0.04, -0.06, -0.12], color: '#e6be58', geo: buildPgWavyCurlTubeGeometry(0.35, 0.025, 0.018, 0.016, 2.05, 4.3, 0.030, 0.012) },
      // Mid-side bouncy shoulder ringlets
      { pos: [-0.092, 0.022, -0.036], rot: [0.08, 0, 0.10], color: '#edd072', geo: buildPgWavyCurlTubeGeometry(0.37, 0.027, 0.019, 0.017, 2.2, 2.1, -0.026, -0.010) },
      { pos: [0.092, 0.022, -0.036], rot: [0.08, 0, -0.10], color: '#edd072', geo: buildPgWavyCurlTubeGeometry(0.37, 0.027, 0.019, 0.017, 2.2, 5.2, 0.026, -0.010) },
      { pos: [-0.076, 0.036, -0.068], rot: [0.10, 0, 0.08], color: '#dfb64f', geo: buildPgWavyCurlTubeGeometry(0.39, 0.029, 0.020, 0.018, 2.1, 0.8, -0.018, -0.018) },
      { pos: [0.076, 0.036, -0.068], rot: [0.10, 0, -0.08], color: '#dfb64f', geo: buildPgWavyCurlTubeGeometry(0.39, 0.029, 0.020, 0.018, 2.1, 3.9, 0.018, -0.018) },
      // Full cascading back waterfall curls
      { pos: [-0.048, 0.042, -0.086], rot: [0.12, 0, 0.04], color: '#eccb6a', geo: buildPgWavyCurlTubeGeometry(0.41, 0.031, 0.018, 0.018, 2.25, 1.5, -0.012, -0.022) },
      { pos: [0.0, 0.046, -0.092], rot: [0.13, 0, 0], color: '#f3d882', geo: buildPgWavyCurlTubeGeometry(0.42, 0.032, 0.020, 0.018, 2.3, 2.8, 0, -0.024) },
      { pos: [0.048, 0.042, -0.086], rot: [0.12, 0, -0.04], color: '#eccb6a', geo: buildPgWavyCurlTubeGeometry(0.41, 0.031, 0.018, 0.018, 2.25, 4.6, 0.012, -0.022) },
      { pos: [-0.024, 0.015, -0.094], rot: [0.15, 0, 0.02], color: '#dbb24a', geo: buildPgWavyCurlTubeGeometry(0.38, 0.028, 0.018, 0.016, 2.0, 0.2, -0.008, -0.016) },
      { pos: [0.024, 0.015, -0.094], rot: [0.15, 0, -0.02], color: '#dbb24a', geo: buildPgWavyCurlTubeGeometry(0.38, 0.028, 0.018, 0.016, 2.0, 3.3, 0.008, -0.016) },
      // Swept voluminous curtain bangs softening forehead
      { pos: [-0.012, 0.096, 0.056], rot: [0.22, 0.42, 0.44], color: '#f5dc8c', geo: buildPgWavyCurlTubeGeometry(0.145, 0.022, 0.008, 0.010, 0.85, 0.6, -0.036, 0.020) },
      { pos: [0.016, 0.096, 0.056], rot: [0.20, -0.38, -0.40], color: '#eed074', geo: buildPgWavyCurlTubeGeometry(0.138, 0.021, 0.008, 0.010, 0.85, 3.6, 0.034, 0.020) },
      { pos: [-0.058, 0.082, 0.044], rot: [0.16, 0.25, 0.18], color: '#e8c45e', geo: buildPgWavyCurlTubeGeometry(0.21, 0.022, 0.012, 0.012, 1.35, 1.9, -0.020, 0.016) }
    ];
    return specs;
  }, []);

  const armGeos = useMemo(getSharedSculptedArmGeometries, []);
  const shoeGeos = useMemo(getSharedSculptedShoeGeometries, []);
  const cottonBump = useMemo(getSharedCottonWeaveBump, []);
  const hairBump = useMemo(getSharedHairSheenBump, []);

  useEffect(() => {
    return () => {
      // PG geometries & textures are shared module-level GPU singletons reused across showrooms
      LIVE_NPC_COLLIDERS.delete(id);
      if (liveCombatBus.activeNpcId === id) {
        liveCombatBus.activeNpcId = null;
        useGameStore.getState().setActiveAngryNpcId(null);
      }
      if (liveCombatBus.nearbyPgNpcId === id) {
        liveCombatBus.nearbyPgNpcId = null;
        useGameStore.getState().setNearbyPgNpc(null);
      }
    };
  }, []);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const sim = simRef.current;
    const root = rootRef.current;
    if (!root) return;

    const store = useGameStore.getState();
    if (isNpcSuppressedAt(sim.x, sim.z)) {
      if (root.visible) root.visible = false;
      LIVE_NPC_COLLIDERS.delete(id);
      if (liveCombatBus.nearbyPgNpcId === id) {
        liveCombatBus.nearbyPgNpcId = null;
        store.setNearbyPgNpc(null);
      }
      return;
    }
    if (!root.visible) root.visible = true;
    const px = livePlayerTransform.x;
    const pz = livePlayerTransform.z;
    const dxP = px - sim.x;
    const dzP = pz - sim.z;
    const distToPlayer = Math.hypot(dxP, dzP);

    // 1. Agile Car Evasion — PG Girl ALWAYS dodges out of the car's way (can NEVER be hit or run over!)
    const dodge = computeNpcAgileCarDodge(
      sim.x,
      sim.z,
      0.36,
      sim.dodgeSide,
      dt,
      resolveObstacleCollision
    );
    sim.dodgingCar = dodge.dodging;
    if (dodge.dodging) {
      const stepDist = Math.hypot(dodge.x - sim.x, dodge.z - sim.z);
      sim.x = dodge.x;
      sim.z = dodge.z;
      sim.dodgeSide = dodge.side;
      sim.walkCycle += dt * (8.5 + stepDist * 14);
    }

    const nowMs = performance.now();
    // 1b. Publish nearby PG NPC ("Tát" / "Xô đẩy") & handle slap/shove reactions
    const canInteractPg =
      store.carBoardingState === 'outside' &&
      !store.isRidingScooter &&
      !store.isMirrorMode &&
      !store.isCharacterView &&
      store.shopliftPhase === 'none' &&
      !sim.dodgingCar &&
      sim.phase === 'idle' &&
      distToPlayer < 1.15;

    if (canInteractPg) {
      if (liveCombatBus.nearbyPgNpcId === null || liveCombatBus.nearbyPgNpcId === id) {
        liveCombatBus.nearbyPgNpcId = id;
        liveCombatBus.nearbyPgX = sim.x;
        liveCombatBus.nearbyPgZ = sim.z;
        if (store.nearbyPgNpc?.id !== id) {
          store.setNearbyPgNpc({ id });
        }
      }
    } else if (liveCombatBus.nearbyPgNpcId === id) {
      liveCombatBus.nearbyPgNpcId = null;
      store.setNearbyPgNpc(null);
    }

    if (
      !sim.dodgingCar &&
      liveCombatBus.attackSeq > liveCombatBus.consumedImpactSeq &&
      (liveCombatBus.attackMove === 'slap' || liveCombatBus.attackMove === 'shove') &&
      nowMs - liveCombatBus.attackStartedAtMs >= 135 &&
      nowMs - liveCombatBus.attackStartedAtMs <= 460 &&
      (liveCombatBus.attackTargetNpcId === id || liveCombatBus.nearbyPgNpcId === id) &&
      distToPlayer < 2.25
    ) {
      liveCombatBus.consumedImpactSeq = liveCombatBus.attackSeq;
      const move = liveCombatBus.attackMove;
      const awayX = distToPlayer > 0.001 ? -dxP / distToPlayer : -0.6;
      const awayZ = distToPlayer > 0.001 ? -dzP / distToPlayer : -0.8;
      sim.staggerDir = (Math.floor(t) % 2 === 0 ? 1 : -1);
      if (move === 'slap') {
        soundManager.playSlapHit();
        soundManager.playStaffSmallScream(1);
        sim.phase = 'pg_slap_react';
        sim.phaseStart = t;
        sim.phaseEnd = t + 1.45;
        sim.knockVx = awayX * 1.4;
        sim.knockVz = awayZ * 1.4;
      } else {
        soundManager.playShoveImpact();
        soundManager.playStaffSmallScream(2);
        sim.phase = 'pg_shove_react';
        sim.phaseStart = t;
        sim.phaseEnd = t + 1.65;
        sim.knockVx = awayX * 3.8;
        sim.knockVz = awayZ * 3.8;
      }
    }

    if ((sim.phase === 'pg_slap_react' || sim.phase === 'pg_shove_react') && t >= sim.phaseEnd) {
      sim.phase = 'idle';
    }

    if (Math.abs(sim.knockVx) > 0.02 || Math.abs(sim.knockVz) > 0.02) {
      const [kx, kz] = resolveObstacleCollision(
        sim.x + sim.knockVx * dt,
        sim.z + sim.knockVz * dt,
        0.34
      );
      sim.x = kx;
      sim.z = kz;
      const damp = Math.exp(-4.8 * dt);
      sim.knockVx *= damp;
      sim.knockVz *= damp;
    }

    // 2. Smooth return to showcase post after dodging/recoil
    let returningHome = false;
    if (!sim.dodgingCar && sim.phase === 'idle') {
      const distHome = Math.hypot(sim.homeX - sim.x, sim.homeZ - sim.z);
      if (distHome > 0.04) {
        returningHome = true;
        const step = Math.min(distHome, 1.75 * dt);
        const [rx, rz] = resolveObstacleCollision(
          sim.x + ((sim.homeX - sim.x) / distHome) * step,
          sim.z + ((sim.homeZ - sim.z) / distHome) * step,
          0.34
        );
        sim.x = rx;
        sim.z = rz;
        sim.walkCycle += dt * 7.2;
      }
    }

    // 3. Natural turning toward escape direction, player, or home showcase angle
    let desiredRotY = sim.homeRotY;
    if (sim.dodgingCar) {
      desiredRotY = dodge.yaw;
    } else if (sim.phase === 'pg_slap_react' || sim.phase === 'pg_shove_react') {
      desiredRotY = Math.atan2(dxP, dzP);
    } else if (returningHome) {
      desiredRotY = Math.atan2(sim.homeX - sim.x, sim.homeZ - sim.z);
    } else if (distToPlayer < 4.5) {
      desiredRotY = Math.atan2(dxP, dzP);
    }
    let diff = desiredRotY - sim.rotY;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    sim.rotY += diff * Math.min(1, dt * (sim.dodgingCar ? 10 : 4.8));

    LIVE_NPC_COLLIDERS.set(id, { x: sim.x, z: sim.z, radius: 0.34, isStaff: true });

    // 4. Live Dynamic Beauty Expressions + Natural Rhythmic Speaking Lip Movement
    if (t >= sim.nextBlinkAt) {
      sim.blinkUntil = t + 0.14;
      sim.nextBlinkAt = t + 3.2 + ((Math.sin(t * 7.3) + 1) * 1.1);
    }
    if (distToPlayer < 3.4 && !sim.dodgingCar && t >= sim.nextWinkCheckAt) {
      sim.winkUntil = t + 1.05;
      sim.nextWinkCheckAt = t + 6.5;
    }

    let targetExpr: PgFaceExpression = 'radiant_smile';
    const carNearFast =
      Math.hypot(liveCarState.x - sim.x, liveCarState.z - sim.z) < 5.2 &&
      Math.abs(liveCarState.speed) > 1.2;

    const phrasePhase = t % 4.2;
    const isSpeakingNow = phrasePhase < 2.85 || distToPlayer < 3.6;

    if (sim.phase === 'pg_slap_react' || sim.phase === 'pg_shove_react' || sim.dodgingCar || carNearFast) {
      targetExpr = 'surprised';
    } else if (t < sim.blinkUntil) {
      targetExpr = 'soft_blink';
    } else if (t < sim.winkUntil && distToPlayer < 3.4) {
      targetExpr = 'wink_flirt';
    } else if (isSpeakingNow) {
      const syl = Math.floor(t * 6.2) % 8;
      if (syl === 0 || syl === 4) targetExpr = 'talk_small';
      else if (syl === 1 || syl === 5) targetExpr = 'talk_open';
      else if (syl === 2 || syl === 6) targetExpr = 'talk_round';
      else targetExpr = 'radiant_smile';
    } else {
      targetExpr = 'radiant_smile';
    }

    if (faceMatRef.current && sim.appliedExpr !== targetExpr) {
      sim.appliedExpr = targetExpr;
      faceMatRef.current.map = faceTextures[targetExpr];
      faceMatRef.current.needsUpdate = true;
    }

    // 5. Energetic In-Place Showroom Dance on Illuminated Podium + Slap/Shove Recoil
    const beat = t * 5.6;
    const distFromHome = Math.hypot(sim.x - sim.homeX, sim.z - sim.homeZ);
    const onPodium = !sim.dodgingCar && !returningHome && distFromHome < 0.48;
    const baseStandY = onPodium ? podiumTopY : 0.022;

    if (podiumLedMatRef.current) {
      podiumLedMatRef.current.emissiveIntensity = 1.25 + 0.55 * Math.sin(beat * 2);
    }

    let rootY = baseStandY;
    let rootPitch = 0;
    let rootRoll = 0;
    let torsoPitch = 0.02 + Math.sin(beat * 2) * 0.045;
    let torsoYaw = Math.sin(beat) * 0.16;
    let torsoRoll = Math.sin(beat) * 0.10;
    const talkNod = isSpeakingNow && !sim.dodgingCar ? Math.sin(t * 6.2) * 0.022 : 0;
    let headPitch = Math.sin(beat * 2) * 0.045 + talkNod;
    let headYaw = -Math.sin(beat) * 0.10;
    let headRoll =
      targetExpr === 'wink_flirt'
        ? 0.105
        : Math.sin(beat) * 0.085;
    let legL = -0.06;
    let legR = 0.06;
    let calfL = 0.08;
    let calfR = 0.08;

    let armPitchL = -0.78 + Math.sin(beat) * 0.52;
    let armYawL = 0.18 + Math.cos(beat) * 0.18;
    let armRollL = 0.42 + Math.sin(beat + 0.6) * 0.28;
    let elbowL = -0.82 + Math.cos(beat * 2) * 0.34;

    let armPitchR = -0.78 - Math.sin(beat) * 0.52;
    let armYawR = -0.18 - Math.cos(beat) * 0.18;
    let armRollR = -0.42 + Math.sin(beat + 0.6) * 0.28;
    let elbowR = -0.82 - Math.cos(beat * 2) * 0.34;

    if (sim.phase === 'pg_slap_react') {
      const el = t - sim.phaseStart;
      const whip = Math.exp(-el * 2.2);
      torsoPitch = -0.16 * whip;
      torsoYaw = -sim.staggerDir * 0.34 * whip;
      torsoRoll = sim.staggerDir * 0.16 * whip;
      headYaw = -sim.staggerDir * 0.62 * whip;
      headRoll = sim.staggerDir * 0.22 * whip;
      // Right hand clutches stinging cheek!
      armPitchR = -1.68;
      armYawR = -0.15;
      armRollR = 0.18;
      elbowR = -1.72;
      armPitchL = -0.45;
      armYawL = 0;
      armRollL = 0.42;
      elbowL = -0.58;
    } else if (sim.phase === 'pg_shove_react') {
      const el = t - sim.phaseStart;
      const sway = Math.sin(el * 10.5) * Math.exp(-el * 1.1);
      rootPitch = -0.14 * Math.exp(-el * 1.4);
      rootRoll = sway * 0.22;
      torsoPitch = -0.32 * Math.exp(-el * 1.2);
      torsoRoll = sway * 0.34;
      headPitch = -0.18;
      armPitchL = -1.25;
      armRollL = 0.68;
      elbowL = -0.35;
      armPitchR = -1.25;
      armRollR = -0.68;
      elbowR = -0.35;
      legL = Math.sin(el * 9.5) * 0.38;
      legR = -Math.sin(el * 9.5) * 0.38;
      calfL = 0.32;
      calfR = 0.32;
    } else if (onPodium) {
      const bounce = Math.abs(Math.sin(beat));
      const stepAlt = Math.sin(beat);
      rootY = baseStandY + bounce * 0.036;
      legL = -0.12 - Math.max(0, stepAlt) * 0.18;
      legR = -0.12 - Math.max(0, -stepAlt) * 0.18;
      calfL = 0.16 + Math.max(0, stepAlt) * 0.28;
      calfR = 0.16 + Math.max(0, -stepAlt) * 0.28;
    } else {
      const amp = sim.dodgingCar ? 0.56 : 0.30;
      const swing = Math.sin(sim.walkCycle);
      legL = swing * amp;
      legR = -swing * amp;
      calfL = Math.max(0, -swing) * amp * 1.1;
      calfR = Math.max(0, swing) * amp * 1.1;
      torsoPitch = sim.dodgingCar ? 0.14 : 0.04;
      torsoYaw = 0;
      torsoRoll = Math.sin(sim.walkCycle) * 0.04;
      armPitchL = -swing * amp * 0.65;
      armPitchR = swing * amp * 0.65;
      armYawL = 0;
      armYawR = 0;
      armRollL = 0.14;
      armRollR = -0.14;
      elbowL = -0.32;
      elbowR = -0.32;
      rootY = 0.022 + Math.abs(Math.cos(sim.walkCycle)) * (sim.dodgingCar ? 0.032 : 0.014);
    }

    const swayX = onPodium && sim.phase === 'idle' ? Math.sin(beat) * 0.042 : 0;
    root.position.set(sim.x + swayX, rootY, sim.z);
    root.rotation.set(rootPitch, sim.rotY, rootRoll);

    if (torsoRef.current) {
      torsoRef.current.rotation.set(torsoPitch, torsoYaw, torsoRoll);
    }
    if (headRef.current) {
      headRef.current.rotation.set(headPitch, headYaw, headRoll);
    }
    if (leftArmRef.current && rightArmRef.current) {
      leftArmRef.current.rotation.set(armPitchL, armYawL, armRollL);
      rightArmRef.current.rotation.set(armPitchR, armYawR, armRollR);
    }
    if (leftForearmRef.current && rightForearmRef.current) {
      leftForearmRef.current.rotation.set(elbowL, 0, 0.22);
      rightForearmRef.current.rotation.set(elbowR, 0, -0.22);
    }
    if (leftLegRef.current && rightLegRef.current) {
      leftLegRef.current.rotation.set(legL, 0, 0.045);
      rightLegRef.current.rotation.set(legR, 0, -0.045);
    }
    if (leftCalfRef.current && rightCalfRef.current) {
      leftCalfRef.current.rotation.set(calfL, 0, 0);
      rightCalfRef.current.rotation.set(calfR, 0, 0);
    }
  });

  const skinColor = '#f8cfb7';
  const redDressColor = '#c80f26';
  const blondeColor = '#e8c45e';

  return (
    <group name="tucsonPgGirlAndDancePodium">
      {/* ======================== ILLUMINATED CIRCULAR SHOWROOM DANCE PODIUM ======================== */}
      <group position={[homeX, 0.022, homeZ]} name="tucsonPgDancePodium">
        {/* Lower brushed dark-champagne base plinth */}
        <mesh position={[0, 0.055, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.66, 0.72, 0.11, 36]} />
          <meshStandardMaterial color="#1f232c" roughness={0.34} metalness={0.62} envMap={env} />
        </mesh>
        {/* Glowing neon-gold / rose LED accent ring around mid-podium */}
        <mesh position={[0, 0.125, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.655, 0.018, 12, 42]} />
          <meshStandardMaterial
            ref={podiumLedMatRef}
            color="#ff5c98"
            emissive="#ff4088"
            emissiveIntensity={1.4}
            toneMapped={false}
          />
        </mesh>
        {/* Upper glossy pearl-white marble dance stage platform */}
        <mesh position={[0, 0.185, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.62, 0.64, 0.11, 36]} />
          <meshPhysicalMaterial
            color="#faf7f2"
            roughness={0.18}
            metalness={0.08}
            clearcoat={0.85}
            envMap={env}
          />
        </mesh>
        {/* Champagne-gold top trim ring */}
        <mesh position={[0, 0.241, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.618, 0.012, 10, 40]} />
          <meshStandardMaterial color="#ecc972" roughness={0.22} metalness={0.92} envMap={env} />
        </mesh>
      </group>

      <group
        ref={rootRef}
        name="tucsonPgGirlNpc"
        position={[homeX, podiumTopY, homeZ]}
        rotation={[0, homeRotY, 0]}
        scale={[1.0, 1.0, 1.0]}
      >
      {/* ======================== SHAPELY BARE THIGHS + TALL GLOSSY BLACK STILETTO BOOTS ======================== */}
      {([-1, 1] as const).map((side) => {
        const isLeft = side === 1;
        return (
          <group
            key={`pg-leg-${side}`}
            ref={isLeft ? leftLegRef : rightLegRef}
            position={[side * 0.076, 0.90, 0]}
          >
            {/* Sculpted shapely bare thigh clearly visible beneath the very short red mini skirt */}
            <mesh geometry={sculptedThighGeo} castShadow receiveShadow>
              <meshPhysicalMaterial
                color={skinColor}
                roughness={0.46}
                sheen={0.22}
                sheenColor="#ffe4d6"
              />
            </mesh>

            {/* Lower Leg Pivot -> Tall Glossy Black Leather Knee-High Stiletto Boots */}
            <group ref={isLeft ? leftCalfRef : rightCalfRef} position={[0, -0.43, 0]}>
              <mesh geometry={bootShaftGeo} castShadow receiveShadow>
                <meshPhysicalMaterial
                  color="#101218"
                  roughness={0.20}
                  metalness={0.20}
                  clearcoat={0.94}
                  clearcoatRoughness={0.12}
                  envMap={env}
                  envMapIntensity={0.88}
                />
              </mesh>
              {/* Champagne-gold boot zipper accent */}
              <mesh position={[side * 0.050, -0.01, -0.005]}>
                <boxGeometry args={[0.006, 0.14, 0.008]} />
                <meshStandardMaterial color="#e0c078" roughness={0.26} metalness={0.88} />
              </mesh>
              {/* Glossy black leather boot vamp + sleek stiletto heel */}
              <group position={[0, -0.432, 0.022]}>
                <mesh geometry={shoeGeos.upper} castShadow>
                  <meshPhysicalMaterial
                    color="#0f1116"
                    roughness={0.18}
                    metalness={0.18}
                    clearcoat={0.96}
                    envMap={env}
                  />
                </mesh>
                <mesh position={[0, -0.012, 0.014]}>
                  <boxGeometry args={[0.064, 0.013, 0.142]} />
                  <meshStandardMaterial color="#0b0c10" roughness={0.62} />
                </mesh>
                {/* Sleek high stiletto heel */}
                <mesh position={[0, -0.026, -0.052]}>
                  <cylinderGeometry args={[0.009, 0.006, 0.062, 12]} />
                  <meshStandardMaterial color="#0d0e12" roughness={0.24} metalness={0.40} />
                </mesh>
              </group>
            </group>
          </group>
        );
      })}

      {/* ======================== REALISTIC HOURGLASS TORSO: OFF-SHOULDER DEEP V-NECK RED DRESS + MINI SKIRT ======================== */}
      <group ref={torsoRef} position={[0, 0.90, 0]}>
        {/* Anatomically sculpted hourglass torso with seamless bare décolletage & crimson silk V-neck bodice */}
        <mesh geometry={hourglassTorsoGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            map={bodiceTextures.map}
            roughnessMap={bodiceTextures.roughnessMap}
            roughness={1.0}
            metalness={0.04}
            sheen={0.55}
            sheenColor="#ff7488"
            sheenRoughness={0.48}
          />
        </mesh>

        {/* Champagne-Gold Slim Designer Waist Belt hugging cinched hourglass waist */}
        <mesh position={[0, 0.145, 0.010]} scale={[1.02, 1, 0.84]}>
          <cylinderGeometry args={[0.095, 0.099, 0.024, 34]} />
          <meshStandardMaterial color="#eccb74" roughness={0.20} metalness={0.88} envMap={env} />
        </mesh>
        <mesh position={[0, 0.145, 0.094]}>
          <boxGeometry args={[0.032, 0.026, 0.012]} />
          <meshStandardMaterial color="#ffe292" roughness={0.16} metalness={0.94} envMap={env} />
        </mesh>

        {/* VERY SHORT FLARED PLEATED RED MINI SKIRT ("váy đỏ xòe rất ngắn") */}
        <mesh geometry={flaredSkirtGeo} position={[0, 0.035, 0.002]} castShadow receiveShadow>
          <meshPhysicalMaterial
            color={redDressColor}
            bumpMap={cottonBump}
            bumpScale={0.005}
            roughness={0.38}
            sheen={0.62}
            sheenColor="#ff687c"
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* ======================== BARE SHOULDERS, OFF-SHOULDER BARDOT CUFFS & FREE DANCING ARMS ======================== */}
        {([-1, 1] as const).map((side) => {
          const isLeft = side === 1;
          return (
            <group
              key={`pg-arm-${side}`}
              ref={isLeft ? leftArmRef : rightArmRef}
              position={[side * 0.138, 0.402, 0.004]}
              rotation={[-0.78, side * 0.18, side * 0.42]}
            >
              {/* Smooth bare rounded feminine shoulder deltoid */}
              <mesh position={[0, 0.004, 0]} castShadow>
                <sphereGeometry args={[0.038, 20, 16]} />
                <meshPhysicalMaterial color={skinColor} roughness={0.46} sheen={0.2} sheenColor="#ffe4d6" />
              </mesh>
              {/* Iconic Off-Shoulder Draped Crimson Bardot Arm Band sitting below bare shoulder */}
              <mesh position={[0, -0.072, 0]} castShadow>
                <cylinderGeometry args={[0.044, 0.048, 0.072, 22]} />
                <meshPhysicalMaterial
                  color={redDressColor}
                  bumpMap={cottonBump}
                  bumpScale={0.004}
                  roughness={0.38}
                  sheen={0.55}
                  sheenColor="#ff687c"
                />
              </mesh>
              {/* Slender sculpted bare upper arm */}
              <mesh geometry={armGeos.upperArm} scale={[0.88, 0.98, 0.88]} castShadow>
                <meshPhysicalMaterial color={skinColor} roughness={0.46} />
              </mesh>
              {/* Expressive dancing forearm & graceful open hand (no price board!) */}
              <group ref={isLeft ? leftForearmRef : rightForearmRef} position={[0, -0.240, 0]} rotation={[-0.82, 0, side * 0.22]}>
                <mesh geometry={armGeos.forearm} scale={[0.86, 0.96, 0.86]} castShadow>
                  <meshPhysicalMaterial color={skinColor} roughness={0.46} />
                </mesh>
                <mesh position={[0, -0.228, 0.008]} scale={[0.66, 1.12, 0.44]}>
                  <sphereGeometry args={[0.023, 12, 10]} />
                  <meshPhysicalMaterial color={skinColor} roughness={0.46} />
                </mesh>
              </group>
            </group>
          );
        })}

        {/* ======================== SLENDER NECK, DIAMOND PENDANT, REALISTIC BEAUTY FACE & HELICAL WAVY BLONDE HAIR ======================== */}
        <mesh position={[0, 0.482, 0.004]} castShadow>
          <cylinderGeometry args={[0.031, 0.037, 0.098, 22]} />
          <meshPhysicalMaterial color={skinColor} roughness={0.46} sheen={0.2} sheenColor="#ffe4d6" />
        </mesh>
        {/* Delicate champagne-gold chain & diamond drop pendant resting above cleavage */}
        <mesh position={[0, 0.438, 0.012]} rotation={[Math.PI / 2 + 0.24, 0, 0]}>
          <torusGeometry args={[0.044, 0.0024, 8, 24]} />
          <meshStandardMaterial color="#f5d87e" roughness={0.18} metalness={0.94} envMap={env} />
        </mesh>
        <mesh position={[0, 0.408, 0.058]}>
          <octahedronGeometry args={[0.0075, 0]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive="#dff6ff"
            emissiveIntensity={0.5}
            roughness={0.08}
            metalness={0.4}
          />
        </mesh>

        <group ref={headRef} position={[0, 0.600, 0.010]}>
          {/* Sculpted Realistic V-Line Female Head with Live 6-Expression Editorial Beauty Portrait */}
          <mesh geometry={headGeo} castShadow receiveShadow>
            <meshStandardMaterial
              ref={faceMatRef}
              map={faceTextures.radiant_smile}
              roughness={0.44}
              metalness={0.02}
            />
          </mesh>

          {/* Delicate Ears + Luminous Pearl-Gold Drop Earrings */}
          {([-1, 1] as const).map((s) => (
            <group key={`pg-ear-${s}`} position={[s * 0.082, -0.010, -0.008]}>
              <mesh scale={[0.36, 0.82, 0.52]}>
                <sphereGeometry args={[0.020, 12, 10]} />
                <meshStandardMaterial color={skinColor} roughness={0.46} />
              </mesh>
              <mesh position={[s * 0.003, -0.018, 0.004]}>
                <cylinderGeometry args={[0.0014, 0.0014, 0.014, 8]} />
                <meshStandardMaterial color="#f5d87e" roughness={0.18} metalness={0.94} />
              </mesh>
              <mesh position={[s * 0.004, -0.026, 0.005]}>
                <sphereGeometry args={[0.0068, 12, 10]} />
                <meshStandardMaterial color="#fff9ee" roughness={0.12} metalness={0.28} />
              </mesh>
            </group>
          ))}

          {/* Sleek Sculpted Golden-Blonde Hair Crown (framed cleanly so face & bangs shine) */}
          <mesh position={[0, 0.026, -0.020]} scale={[1.00, 1.07, 1.06]} castShadow>
            <sphereGeometry args={[0.098, 28, 24]} />
            <meshStandardMaterial
              color={blondeColor}
              bumpMap={hairBump}
              bumpScale={0.009}
              roughness={0.38}
              metalness={0.08}
            />
          </mesh>

          {/* 16 Silky 3D Helical Wavy Golden-Blonde Tresses cascading over shoulders & back */}
          {wavyHairLocks.map((lock, idx) => (
            <mesh
              key={`wavy-lock-${idx}`}
              geometry={lock.geo}
              position={lock.pos}
              rotation={lock.rot}
              castShadow
            >
              <meshStandardMaterial
                color={lock.color}
                bumpMap={hairBump}
                bumpScale={0.010}
                roughness={0.38}
                metalness={0.08}
              />
            </mesh>
          ))}
        </group>
      </group>
      </group>
    </group>
  );
}

/**
 * 2. Tailored Black-Suit Showroom Security Guard ("bảo vệ đứng phía bên kia xe so với PG"):
 *    - Positioned cleanly on the OPPOSITE (+X) side of the Hyundai Tucson from the PG Girl!
 *    - Tailored jet-black suit, white shirt, crimson tie, sleek sunglasses & security earpiece
 *    - Agile car-dodging AI (car can NEVER hit or run over him!)
 *    - Must be knocked fully down to the floor (3rd hit) before the Tucson car key flies out!
 */
function TucsonSuitSalesmanNpc({ env }: { env: THREE.Texture }) {
  const id = 'tucson_suit_salesman';
  // Opposite side (+Z flank) of the West-facing Hyundai Tucson relative to the PG Girl
  const homeX = TUCSON_DIMS.homeX - 1.15;
  const homeZ = TUCSON_DIMS.homeZ + 2.55;
  const homeRotY = -Math.PI * 0.64;

  const rootRef = useRef<THREE.Group | null>(null);
  const torsoRef = useRef<THREE.Group | null>(null);
  const headRef = useRef<THREE.Group | null>(null);
  const leftArmRef = useRef<THREE.Group | null>(null);
  const rightArmRef = useRef<THREE.Group | null>(null);
  const leftForearmRef = useRef<THREE.Group | null>(null);
  const rightForearmRef = useRef<THREE.Group | null>(null);
  const leftLegRef = useRef<THREE.Group | null>(null);
  const rightLegRef = useRef<THREE.Group | null>(null);
  const leftCalfRef = useRef<THREE.Group | null>(null);
  const rightCalfRef = useRef<THREE.Group | null>(null);
  const guardFaceMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const simRef = useRef<ShowroomNpcSim>({
    x: homeX,
    z: homeZ,
    rotY: homeRotY,
    homeX,
    homeZ,
    homeRotY,
    phase: 'idle',
    phaseStart: 0,
    phaseEnd: 0,
    knockVx: 0,
    knockVz: 0,
    hitCount: 0,
    staggerDir: 1,
    staggerReaction: 'head',
    dodgeSide: 1,
    dodgingCar: false,
    walkCycle: 0,
    appliedExpr: 'radiant_smile',
    nextBlinkAt: 3,
    blinkUntil: -1,
    winkUntil: -1,
    nextWinkCheckAt: 10,
    stoppedWhileClingSince: -1
  });

  const suitPalette = useMemo(
    () => ({
      ...resolveChibiPalette({
        role: 'customer',
        seed: 9108,
        gender: 'male',
        topColorOverride: '#13161d',
        bottomColorOverride: '#13161d',
        shoeColorOverride: '#0e1015'
      }),
      skin: '#f0cbb0',
      hair: '#1b1d24',
      eyeColor: '#24201c',
      lipColor: '#b97b6d'
    }),
    []
  );
  const faceTextures = useChibiExpressionTextures(suitPalette);

  const torsoGeo = useMemo(() => getSharedSculptedTorsoGeometry('male_tailored'), []);
  const headGeo = useMemo(getSharedSculptedHeadGeometry, []);
  const legGeos = useMemo(getSharedSculptedLegGeometries, []);
  const armGeos = useMemo(getSharedSculptedArmGeometries, []);
  const shoeGeos = useMemo(getSharedSculptedShoeGeometries, []);
  const cottonBump = useMemo(getSharedCottonWeaveBump, []);

  useEffect(() => {
    return () => {
      LIVE_NPC_COLLIDERS.delete(id);
      if (liveCombatBus.activeNpcId === id) {
        liveCombatBus.activeNpcId = null;
        useGameStore.getState().setActiveAngryNpcId(null);
      }
      if (useGameStore.getState().nearbyFightableNpcId === id) {
        useGameStore.getState().setNearbyFightableNpcId(null);
      }
    };
  }, []);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const nowMs = performance.now();
    const sim = simRef.current;
    const root = rootRef.current;
    if (!root) return;

    const store = useGameStore.getState();
    if (isNpcSuppressedAt(sim.x, sim.z)) {
      if (root.visible) root.visible = false;
      LIVE_NPC_COLLIDERS.delete(id);
      if (store.nearbyFightableNpcId === id) {
        store.setNearbyFightableNpcId(null);
      }
      if (liveCombatBus.activeNpcId === id) {
        liveCombatBus.activeNpcId = null;
        store.setActiveAngryNpcId(null);
      }
      return;
    }
    if (!root.visible) root.visible = true;
    const px = livePlayerTransform.x;
    const pz = livePlayerTransform.z;
    const dxP = px - sim.x;
    const dzP = pz - sim.z;
    const distToPlayer = Math.hypot(dxP, dzP);
    const dirToPlayerX = distToPlayer > 0.001 ? dxP / distToPlayer : 0;
    const dirToPlayerZ = distToPlayer > 0.001 ? dzP / distToPlayer : 1;

    // 1. Agile Car Evasion — active during normal standing/returning (Guard NEVER chases the car!)
    const isDowned =
      sim.phase === 'knocked_out' ||
      sim.phase === 'kneel_collapse' ||
      sim.phase === 'stagger_fall_still' ||
      sim.phase === 'waking_up';
    const canDodgeCar = !isDowned;

    let dodgeYaw = sim.rotY;
    if (canDodgeCar) {
      const dodge = computeNpcAgileCarDodge(
        sim.x,
        sim.z,
        0.38,
        sim.dodgeSide,
        dt,
        resolveObstacleCollision
      );
      sim.dodgingCar = dodge.dodging;
      dodgeYaw = dodge.yaw;
      if (dodge.dodging) {
        const stepDist = Math.hypot(dodge.x - sim.x, dodge.z - sim.z);
        sim.x = dodge.x;
        sim.z = dodge.z;
        sim.dodgeSide = dodge.side;
        sim.walkCycle += dt * (8.8 + stepDist * 14);
      }
    } else {
      sim.dodgingCar = false;
    }

    // 2. Incoming Player "Đấm", "Đá", "Tát", "Lên gối" impact — drops Tucson Smart Key ONLY on knockdown!
    if (
      !sim.dodgingCar &&
      !isDowned &&
      liveCombatBus.attackSeq > liveCombatBus.consumedImpactSeq &&
      liveCombatBus.attackMove !== null &&
      nowMs - liveCombatBus.attackStartedAtMs >= 135 &&
      nowMs - liveCombatBus.attackStartedAtMs <= 460 &&
      (liveCombatBus.attackTargetNpcId === id ||
        liveCombatBus.activeNpcId === id ||
        store.activeAngryNpcId === id) &&
      distToPlayer < 3.45
    ) {
      liveCombatBus.consumedImpactSeq = liveCombatBus.attackSeq;
      const move = liveCombatBus.attackMove;
      sim.hitCount += 1;
      sim.staggerDir = sim.hitCount % 2 === 0 ? 1 : -1;
      const awayX = -dirToPlayerX;
      const awayZ = -dirToPlayerZ;

      if (move === 'kick') soundManager.playKickHit();
      else if (move === 'slap') soundManager.playSlapHit();
      else if (move === 'knee') soundManager.playKneeStrike();
      else soundManager.playPunchHit();

      if (sim.hitCount >= 3 || (move === 'knee' && sim.hitCount >= 2)) {
        triggerCarKeyDropFromNpc(sim.x, sim.z, awayX, awayZ);
        sim.hitCount = 0;
        sim.fallSoundPlayed = false;
        sim.groundPose = pickRandomGroundPose(sim.groundPose);
        if (move === 'knee') {
          // Drops to both knees hunched for 3.0s then collapses flat on back motionless!
          sim.knockVx = awayX * 1.4;
          sim.knockVz = awayZ * 1.4;
          sim.phase = 'kneel_collapse';
          sim.phaseStart = t;
          sim.phaseEnd = t + 12.5;
        } else {
          // Staggers backward unsteadily then topples flat lying motionless on the ground!
          sim.knockVx = awayX * (move === 'kick' ? 4.0 : 3.4);
          sim.knockVz = awayZ * (move === 'kick' ? 4.0 : 3.4);
          sim.phase = 'stagger_fall_still';
          sim.phaseStart = t;
          sim.phaseEnd = t + 11.5;
        }
        soundManager.playMalePainCry(2, true);
      } else {
        sim.staggerReaction =
          move === 'slap'
            ? 'cheek'
            : move === 'knee'
              ? 'knee_gut'
              : move === 'kick'
                ? 'stomach'
                : 'head';
        sim.knockVx = awayX * (move === 'kick' ? 3.4 : 2.9);
        sim.knockVz = awayZ * (move === 'kick' ? 3.4 : 2.9);
        sim.phase = 'stagger_sway';
        sim.phaseStart = t;
        sim.phaseEnd = t + 1.3;
        soundManager.playMalePainCry(move === 'kick' || move === 'knee' ? 1 : 0, false);
        if (!liveCarState.keyDropped && !liveCarState.keyCollected && !store.hasCarKey) {
          store.setToast('Bảo vệ vẫn giữ chặt chìa khóa! Đánh ngã hẳn để làm văng chìa.');
        }
      }
    }

    // Play floor thud & exit combat buttons at exact moment the guard hits the floor!
    if (sim.phase === 'kneel_collapse' && !sim.fallSoundPlayed && t - sim.phaseStart >= 3.05) {
      sim.fallSoundPlayed = true;
      soundManager.playFloorFall();
      if (liveCombatBus.activeNpcId === id) liveCombatBus.activeNpcId = null;
      if (store.activeAngryNpcId === id) store.setActiveAngryNpcId(null);
      if (store.nearbyFightableNpcId === id) store.setNearbyFightableNpcId(null);
    } else if (sim.phase === 'stagger_fall_still' && !sim.fallSoundPlayed && t - sim.phaseStart >= 1.15) {
      sim.fallSoundPlayed = true;
      soundManager.playFloorFall();
      if (liveCombatBus.activeNpcId === id) liveCombatBus.activeNpcId = null;
      if (store.activeAngryNpcId === id) store.setActiveAngryNpcId(null);
      if (store.nearbyFightableNpcId === id) store.setNearbyFightableNpcId(null);
    }

    // 3. Calm Showroom State Machine (NO car chasing!):
    //    After knockdown, guard stays motionless on the floor and calmly gets up back to his post.
    if (sim.phase === 'stagger_sway' && t >= sim.phaseEnd) {
      sim.phase = 'idle';
    } else if (
      (sim.phase === 'knocked_out' ||
        sim.phase === 'kneel_collapse' ||
        sim.phase === 'stagger_fall_still') &&
      t >= sim.phaseEnd
    ) {
      sim.phase = 'waking_up';
      sim.phaseStart = t;
      sim.phaseEnd = t + 1.65;
    } else if (sim.phase === 'waking_up' && t >= sim.phaseEnd) {
      sim.phase = 'idle';
      sim.phaseStart = t;
    }

    let returningHome = false;
    if (Math.abs(sim.knockVx) > 0.02 || Math.abs(sim.knockVz) > 0.02) {
      const [clx, clz] = resolveObstacleCollision(
        sim.x + sim.knockVx * dt,
        sim.z + sim.knockVz * dt,
        0.36
      );
      sim.x = clx;
      sim.z = clz;
      const damp = Math.exp(-5.2 * dt);
      sim.knockVx *= damp;
      sim.knockVz *= damp;
    } else if (sim.phase === 'idle' && !sim.dodgingCar) {
      const distHome = Math.hypot(sim.homeX - sim.x, sim.homeZ - sim.z);
      if (distHome > 0.04) {
        returningHome = true;
        const step = Math.min(distHome, 1.85 * dt);
        const [rx, rz] = resolveObstacleCollision(
          sim.x + ((sim.homeX - sim.x) / distHome) * step,
          sim.z + ((sim.homeZ - sim.z) / distHome) * step,
          0.36
        );
        sim.x = rx;
        sim.z = rz;
        sim.walkCycle += dt * 7.4;
      }
    }

    // 4. Offer "Đánh" toggle and keep combat buttons alive until guard actually falls onto the floor!
    const isFightingGuard = store.activeAngryNpcId === id;
    const isFallenOnFloor =
      sim.phase === 'waking_up' ||
      sim.phase === 'knocked_out' ||
      (sim.phase === 'kneel_collapse' && t - sim.phaseStart >= 3.05) ||
      (sim.phase === 'stagger_fall_still' && t - sim.phaseStart >= 1.15);
    const canEngageCombat =
      !store.hasCarKey &&
      store.carBoardingState === 'outside' &&
      !store.isRidingScooter &&
      !store.isMirrorMode &&
      !store.isCharacterView &&
      store.shopliftPhase === 'none' &&
      !sim.dodgingCar &&
      !isFallenOnFloor &&
      distToPlayer < (isFightingGuard ? 2.15 : 1.32);

    if (canEngageCombat) {
      // Keep liveCombatBus target coordinates synced BEFORE combat begins so frame-1 combat distance checks never cancel!
      liveCombatBus.targetX = sim.x;
      liveCombatBus.targetZ = sim.z;
      if (!isDowned && store.nearbyFightableNpcId !== id) {
        store.setNearbyFightableNpcId(id);
      }
      if (isFightingGuard) {
        liveCombatBus.activeNpcId = id;
      } else if (liveCombatBus.activeNpcId === id) {
        liveCombatBus.activeNpcId = null;
      }
    } else {
      if (store.nearbyFightableNpcId === id) {
        store.setNearbyFightableNpcId(null);
      }
      if (liveCombatBus.activeNpcId === id || store.activeAngryNpcId === id) {
        if (liveCombatBus.activeNpcId === id) liveCombatBus.activeNpcId = null;
        if (store.activeAngryNpcId === id) store.setActiveAngryNpcId(null);
      }
    }

    // Smooth yaw orientation
    let desiredRotY = sim.homeRotY;
    if (sim.dodgingCar) {
      desiredRotY = dodgeYaw;
    } else if (returningHome) {
      desiredRotY = Math.atan2(sim.homeX - sim.x, sim.homeZ - sim.z);
    } else if (sim.phase === 'idle') {
      desiredRotY = sim.homeRotY;
    }
    let diff = desiredRotY - sim.rotY;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    sim.rotY += diff * Math.min(1, dt * (sim.dodgingCar ? 11.5 : 4.5));

    if (guardFaceMatRef.current) {
      const targetFace = sim.phase === 'stagger_sway' ? faceTextures.angry : faceTextures.neutral;
      if (guardFaceMatRef.current.map !== targetFace) {
        guardFaceMatRef.current.map = targetFace;
        guardFaceMatRef.current.needsUpdate = true;
      }
    }

    if (isDowned) {
      LIVE_NPC_COLLIDERS.delete(id);
    } else {
      LIVE_NPC_COLLIDERS.set(id, { x: sim.x, z: sim.z, radius: 0.36, isStaff: true });
    }

    // 5. Full-body animation:
    //    - Idle: Tailored black-suit VIP security guard with slow, gentle, pseudo-random idle arm/hand movements
    const driftL =
      Math.sin(t * 0.43 + 0.6) * 0.52 +
      Math.sin(t * 0.79 + 2.1) * 0.30 +
      Math.cos(t * 0.27) * 0.18;
    const driftR =
      Math.sin(t * 0.37 + 1.9) * 0.50 +
      Math.cos(t * 0.67 + 0.4) * 0.32 +
      Math.sin(t * 0.23 + 3.0) * 0.18;
    const gesturePulseR = Math.pow(Math.max(0, Math.sin(t * 0.31 + 0.8) * Math.cos(t * 0.19)), 2);
    const gesturePulseL = Math.pow(Math.max(0, Math.sin(t * 0.29 + 2.4) * Math.sin(t * 0.17)), 2);

    let rootY = 0.022;
    let rootPitch = 0;
    let rootRoll = 0;
    let torsoPitch = Math.sin(t * 0.9) * 0.012;
    let torsoRoll = Math.sin(t * 0.35) * 0.014;
    let headPitch = Math.sin(t * 0.48 + 0.5) * 0.032;
    let headYaw = Math.sin(t * 0.33) * 0.13 + Math.sin(t * 0.61 + 1.4) * 0.05;
    let armPitchL = -0.14 - Math.max(0, driftL) * 0.18 - gesturePulseL * 0.26;
    let armRollL = 0.07 + driftL * 0.045 - gesturePulseL * 0.06;
    let elbowL = -0.26 - Math.max(0, driftL) * 0.28 - gesturePulseL * 0.42;
    let elbowRollL = -0.08 - gesturePulseL * 0.22;
    let armPitchR = -0.14 - Math.max(0, driftR) * 0.20 - gesturePulseR * 0.30;
    let armRollR = -0.07 + driftR * 0.045 + gesturePulseR * 0.06;
    let elbowR = -0.26 - Math.max(0, driftR) * 0.30 - gesturePulseR * 0.46;
    let elbowRollR = 0.08 + gesturePulseR * 0.22;
    let legL = 0;
    let legR = 0;
    let calfL = 0;
    let calfR = 0;

    if (sim.phase === 'kneel_collapse') {
      const elapsed = t - sim.phaseStart;
      elbowRollL = 0;
      elbowRollR = 0;
      if (elapsed < 3.0) {
        const dropEase = 1 - Math.pow(1 - THREE.MathUtils.clamp(elapsed / 0.36, 0, 1), 3);
        const shiver = Math.sin(elapsed * 16) * 0.03;
        rootY = THREE.MathUtils.lerp(0.022, -0.34, dropEase);
        torsoPitch = 0.60 * dropEase + shiver;
        headPitch = 0.44 * dropEase;
        armPitchL = -0.78 * dropEase;
        armRollL = -0.30 * dropEase;
        elbowL = -1.48 * dropEase;
        armPitchR = -0.80 * dropEase;
        armRollR = 0.30 * dropEase;
        elbowR = -1.52 * dropEase;
        calfL = 1.66 * dropEase;
        calfR = 1.66 * dropEase;
      } else {
        const fallEase = THREE.MathUtils.clamp((elapsed - 3.0) / 0.44, 0, 1);
        const gp = computeNpcGroundPose(sim.groundPose ?? 'hold_stomach', Math.max(0, elapsed - 3.0), sim.staggerDir, 0.022);
        rootY = THREE.MathUtils.lerp(-0.34, gp.rootY, fallEase);
        rootPitch = THREE.MathUtils.lerp(0.06, gp.rootPitch, fallEase);
        rootRoll = THREE.MathUtils.lerp(0, gp.rootRoll, fallEase);
        torsoPitch = THREE.MathUtils.lerp(0.60, gp.torsoPitch, fallEase);
        torsoRoll = THREE.MathUtils.lerp(0, gp.torsoRoll, fallEase);
        headPitch = THREE.MathUtils.lerp(0.44, gp.headPitch, fallEase);
        headYaw = THREE.MathUtils.lerp(0, gp.headYaw, fallEase);
        armPitchL = THREE.MathUtils.lerp(-0.78, gp.armPitchL, fallEase);
        armRollL = THREE.MathUtils.lerp(-0.30, gp.armRollL, fallEase);
        elbowL = THREE.MathUtils.lerp(-1.48, gp.elbowPitchL, fallEase);
        armPitchR = THREE.MathUtils.lerp(-0.80, gp.armPitchR, fallEase);
        armRollR = THREE.MathUtils.lerp(0.30, gp.armRollR, fallEase);
        elbowR = THREE.MathUtils.lerp(-1.52, gp.elbowPitchR, fallEase);
        legL = THREE.MathUtils.lerp(0, gp.legPitchL, fallEase);
        calfL = THREE.MathUtils.lerp(1.66, gp.calfPitchL, fallEase);
        legR = THREE.MathUtils.lerp(0, gp.legPitchR, fallEase);
        calfR = THREE.MathUtils.lerp(1.66, gp.calfPitchR, fallEase);
      }
    } else if (sim.phase === 'stagger_fall_still') {
      const elapsed = t - sim.phaseStart;
      elbowRollL = 0;
      elbowRollR = 0;
      if (elapsed < 1.15) {
        const wobble = Math.sin(elapsed * 11) * 0.34;
        rootPitch = -0.18 - (elapsed / 1.15) * 0.26;
        torsoRoll = wobble;
        armPitchL = -1.25;
        armRollL = 0.56;
        elbowL = -0.58;
        armPitchR = -1.25;
        armRollR = -0.56;
        elbowR = -0.58;
        legL = Math.sin(elapsed * 10) * 0.36;
        legR = -Math.sin(elapsed * 10) * 0.36;
        calfL = 0.35;
        calfR = 0.35;
      } else {
        const fallEase = THREE.MathUtils.clamp((elapsed - 1.15) / 0.38, 0, 1);
        const gp = computeNpcGroundPose(sim.groundPose ?? 'face_down', Math.max(0, elapsed - 1.15), sim.staggerDir, 0.022);
        rootY = THREE.MathUtils.lerp(0.022, gp.rootY, fallEase);
        rootPitch = THREE.MathUtils.lerp(-0.44, gp.rootPitch, fallEase);
        rootRoll = THREE.MathUtils.lerp(0, gp.rootRoll, fallEase);
        torsoPitch = THREE.MathUtils.lerp(0, gp.torsoPitch, fallEase);
        torsoRoll = THREE.MathUtils.lerp(0, gp.torsoRoll, fallEase);
        headPitch = THREE.MathUtils.lerp(0, gp.headPitch, fallEase);
        headYaw = THREE.MathUtils.lerp(0, gp.headYaw, fallEase);
        armPitchL = THREE.MathUtils.lerp(-1.25, gp.armPitchL, fallEase);
        armRollL = THREE.MathUtils.lerp(0.56, gp.armRollL, fallEase);
        elbowL = THREE.MathUtils.lerp(-0.58, gp.elbowPitchL, fallEase);
        armPitchR = THREE.MathUtils.lerp(-1.25, gp.armPitchR, fallEase);
        armRollR = THREE.MathUtils.lerp(-0.56, gp.armRollR, fallEase);
        elbowR = THREE.MathUtils.lerp(-0.58, gp.elbowPitchR, fallEase);
        legL = THREE.MathUtils.lerp(0, gp.legPitchL, fallEase);
        calfL = THREE.MathUtils.lerp(0.35, gp.calfPitchL, fallEase);
        legR = THREE.MathUtils.lerp(0, gp.legPitchR, fallEase);
        calfR = THREE.MathUtils.lerp(0.35, gp.calfPitchR, fallEase);
      }
    } else if (sim.phase === 'knocked_out') {
      const elapsed = t - sim.phaseStart;
      const ease = 1 - Math.pow(1 - THREE.MathUtils.clamp(elapsed / 0.30, 0, 1), 3);
      const gp = computeNpcGroundPose(sim.groundPose ?? 'curl_up', elapsed, sim.staggerDir, 0.022);
      rootY = THREE.MathUtils.lerp(0.022, gp.rootY, ease);
      rootRoll = gp.rootRoll * ease;
      rootPitch = gp.rootPitch * ease;
      torsoPitch = gp.torsoPitch * ease;
      torsoRoll = gp.torsoRoll * ease;
      headPitch = gp.headPitch * ease;
      headYaw = gp.headYaw * ease;
      armPitchL = gp.armPitchL;
      armRollL = gp.armRollL * ease;
      elbowL = gp.elbowPitchL;
      elbowRollL = 0;
      armPitchR = gp.armPitchR;
      armRollR = gp.armRollR * ease;
      elbowR = gp.elbowPitchR;
      elbowRollR = 0;
      legL = gp.legPitchL * ease;
      calfL = gp.calfPitchL * ease;
      legR = gp.legPitchR * ease;
      calfR = gp.calfPitchR * ease;
    } else if (sim.phase === 'waking_up') {
      const u = THREE.MathUtils.clamp((t - sim.phaseStart) / 1.65, 0, 1);
      if (u < 0.55) {
        const sitU = u / 0.55;
        const sitEase = sitU * sitU * (3 - 2 * sitU);
        rootY = THREE.MathUtils.lerp(0.20, 0.34, sitEase);
        rootPitch = THREE.MathUtils.lerp(-Math.PI / 2 + 0.05, 0, sitEase);
        torsoPitch = THREE.MathUtils.lerp(0.04, 0.68, sitEase);
        headPitch = THREE.MathUtils.lerp(0, -0.25, sitEase);
        armPitchL = THREE.MathUtils.lerp(-0.18, -0.95, sitEase);
        armPitchR = THREE.MathUtils.lerp(-0.18, -0.95, sitEase);
        armRollL = 0.22;
        armRollR = -0.22;
        elbowL = -0.42;
        elbowR = -0.42;
        elbowRollL = 0;
        elbowRollR = 0;
        legL = -0.95 * sitEase;
        calfL = 1.35 * sitEase;
        legR = -0.82 * sitEase;
        calfR = 1.25 * sitEase;
      } else {
        const standU = (u - 0.55) / 0.45;
        const standEase = standU * standU * (3 - 2 * standU);
        rootY = THREE.MathUtils.lerp(0.34, 0.022, standEase);
        torsoPitch = THREE.MathUtils.lerp(0.68, 0.10, standEase);
        armPitchL = THREE.MathUtils.lerp(-0.95, -0.34, standEase);
        armPitchR = THREE.MathUtils.lerp(-0.95, -0.34, standEase);
        armRollL = 0.14;
        armRollR = -0.14;
        elbowL = -0.75;
        elbowR = -0.75;
        elbowRollL = 0;
        elbowRollR = 0;
        legL = THREE.MathUtils.lerp(-0.95, 0, standEase);
        calfL = THREE.MathUtils.lerp(1.35, 0, standEase);
        legR = THREE.MathUtils.lerp(-0.82, 0, standEase);
        calfR = THREE.MathUtils.lerp(1.25, 0, standEase);
      }
    } else if (sim.phase === 'stagger_sway') {
      const u = THREE.MathUtils.clamp((t - sim.phaseStart) / 1.3, 0, 1);
      const recoil = Math.sin(u * Math.PI);
      elbowRollL = 0;
      elbowRollR = 0;
      if (sim.staggerReaction === 'cheek') {
        torsoPitch = -0.16 * recoil;
        torsoRoll = sim.staggerDir * 0.24 * recoil;
        headYaw = -sim.staggerDir * 0.62 * recoil;
        armPitchR = -1.68;
        armRollR = 0.18;
        elbowR = -1.72;
        armPitchL = -0.35;
        armRollL = 0.35;
        elbowL = -0.52;
      } else if (sim.staggerReaction === 'knee_gut') {
        rootY = -0.06 * recoil;
        torsoPitch = 0.68 * recoil;
        headPitch = 0.46 * recoil;
        armPitchL = -0.82;
        armRollL = -0.34;
        elbowL = -1.48;
        armPitchR = -0.82;
        armRollR = 0.34;
        elbowR = -1.48;
      } else if (sim.staggerReaction === 'stomach') {
        torsoPitch = 0.42 * recoil;
        torsoRoll = sim.staggerDir * 0.16 * recoil;
        headPitch = 0.32 * recoil;
        armPitchL = -0.78;
        armRollL = -0.26;
        elbowL = -1.25;
        armPitchR = -0.78;
        armRollR = 0.26;
        elbowR = -1.25;
      } else {
        torsoPitch = -0.34 * recoil;
        torsoRoll = sim.staggerDir * 0.22 * recoil;
        headPitch = -0.24 * recoil;
        armPitchL = -1.65;
        armRollL = -0.18;
        elbowL = -1.52;
        armPitchR = -1.68;
        armRollR = 0.18;
        elbowR = -1.55;
      }
      legL = -0.22 * recoil;
      calfL = 0.30 * recoil;
      legR = 0.18 * recoil;
    } else if (sim.dodgingCar || returningHome) {
      const amp = sim.dodgingCar ? 0.58 : 0.32;
      const swing = Math.sin(sim.walkCycle);
      legL = swing * amp;
      legR = -swing * amp;
      calfL = Math.max(0, -swing) * amp * 1.1;
      calfR = Math.max(0, swing) * amp * 1.1;
      armPitchL = -swing * amp * 0.7;
      armPitchR = swing * amp * 0.7;
      armRollL = 0.10;
      armRollR = -0.10;
      elbowL = -0.35;
      elbowR = -0.35;
      elbowRollL = 0;
      elbowRollR = 0;
      torsoPitch = sim.dodgingCar ? 0.14 : 0.04;
      rootY = 0.022 + Math.abs(Math.cos(sim.walkCycle)) * (sim.dodgingCar ? 0.032 : 0.014);
    }

    root.position.set(sim.x, rootY, sim.z);
    root.rotation.order = 'YXZ';
    root.rotation.set(rootPitch, sim.rotY, rootRoll);
    if (torsoRef.current) torsoRef.current.rotation.set(torsoPitch, 0, torsoRoll);
    if (headRef.current) headRef.current.rotation.set(headPitch, headYaw, 0);
    if (leftArmRef.current) leftArmRef.current.rotation.set(armPitchL, 0, armRollL);
    if (rightArmRef.current) rightArmRef.current.rotation.set(armPitchR, 0, armRollR);
    if (leftForearmRef.current) leftForearmRef.current.rotation.set(elbowL, 0, elbowRollL);
    if (rightForearmRef.current) rightForearmRef.current.rotation.set(elbowR, 0, elbowRollR);
    if (leftLegRef.current) leftLegRef.current.rotation.set(legL, 0, 0.025);
    if (rightLegRef.current) rightLegRef.current.rotation.set(legR, 0, -0.025);
    if (leftCalfRef.current) leftCalfRef.current.rotation.set(calfL, 0, 0);
    if (rightCalfRef.current) rightCalfRef.current.rotation.set(calfR, 0, 0);
  });

  const suitBlack = '#101218';
  const suitLapel = '#191d26';
  const skinColor = '#f0cbb0';

  return (
    <group
      ref={rootRef}
      name="tucsonSuitSalesmanNpc"
      position={[homeX, 0.022, homeZ]}
      rotation={[0, homeRotY, 0]}
      scale={[1.05, 1.05, 1.05]}
    >
      {/* ======================== TAILORED BLACK SUIT TROUSERS & GLOSSY OXFORD SHOES ======================== */}
      {([-1, 1] as const).map((side) => {
        const isLeft = side === 1;
        return (
          <group
            key={`suit-leg-${side}`}
            ref={isLeft ? leftLegRef : rightLegRef}
            position={[side * 0.090, 0.88, 0]}
          >
            <mesh geometry={legGeos.thighTrouser} castShadow receiveShadow>
              <meshStandardMaterial color={suitBlack} bumpMap={cottonBump} bumpScale={0.005} roughness={0.62} />
            </mesh>
            <group ref={isLeft ? leftCalfRef : rightCalfRef} position={[0, -0.42, 0]}>
              <mesh geometry={legGeos.calfTrouser} castShadow receiveShadow>
                <meshStandardMaterial color={suitBlack} bumpMap={cottonBump} bumpScale={0.005} roughness={0.62} />
              </mesh>
              <group position={[0, -0.436, 0.022]}>
                <mesh geometry={shoeGeos.upper} castShadow>
                  <meshPhysicalMaterial
                    color="#0e1015"
                    roughness={0.20}
                    metalness={0.18}
                    clearcoat={0.90}
                    envMap={env}
                  />
                </mesh>
                <mesh geometry={shoeGeos.sole}>
                  <meshStandardMaterial color="#181b22" roughness={0.68} />
                </mesh>
              </group>
            </group>
          </group>
        );
      })}

      {/* ======================== TAILORED JET-BLACK SUIT JACKET, WHITE SHIRT & CRIMSON TIE ======================== */}
      <group ref={torsoRef} position={[0, 0.88, 0]}>
        <mesh geometry={torsoGeo} castShadow receiveShadow>
          <meshStandardMaterial color={suitBlack} bumpMap={cottonBump} bumpScale={0.006} roughness={0.56} />
        </mesh>
        <mesh position={[0, -0.02, 0]} scale={[1.06, 1, 0.88]} castShadow>
          <cylinderGeometry args={[0.132, 0.144, 0.14, 28]} />
          <meshStandardMaterial color={suitBlack} bumpMap={cottonBump} bumpScale={0.006} roughness={0.56} />
        </mesh>
        <mesh position={[0, 0.34, 0.104]} rotation={[0.04, 0, Math.PI]}>
          <coneGeometry args={[0.062, 0.21, 3]} />
          <meshStandardMaterial color="#f8fafd" roughness={0.44} />
        </mesh>
        <mesh position={[0, 0.456, 0.008]} rotation={[0.10, 0, 0]}>
          <cylinderGeometry args={[0.052, 0.060, 0.042, 18]} />
          <meshStandardMaterial color="#f8fafd" roughness={0.44} />
        </mesh>
        <mesh position={[0, 0.422, 0.108]}>
          <boxGeometry args={[0.024, 0.024, 0.014]} />
          <meshStandardMaterial color="#14171f" roughness={0.28} metalness={0.18} />
        </mesh>
        <mesh position={[0, 0.312, 0.112]}>
          <boxGeometry args={[0.024, 0.215, 0.010]} />
          <meshStandardMaterial color="#181c26" roughness={0.28} metalness={0.18} />
        </mesh>
        {([-1, 1] as const).map((s) => (
          <mesh
            key={`lapel-${s}`}
            position={[s * 0.048, 0.33, 0.112]}
            rotation={[0.04, s * 0.18, s * -0.26]}
          >
            <boxGeometry args={[0.036, 0.24, 0.014]} />
            <meshStandardMaterial color={suitLapel} roughness={0.40} metalness={0.12} />
          </mesh>
        ))}
        {[0.175, 0.115].map((by, bi) => (
          <mesh key={`btn-${bi}`} position={[0, by, 0.110]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.006, 12]} />
            <meshStandardMaterial color="#2a2f3a" roughness={0.28} metalness={0.62} />
          </mesh>
        ))}
        <mesh position={[0.072, 0.335, 0.112]} rotation={[0, 0.18, 0.10]}>
          <boxGeometry args={[0.036, 0.012, 0.008]} />
          <meshStandardMaterial color="#ffffff" roughness={0.45} />
        </mesh>
        {/* Brushed gold VIP showroom security badge pin */}
        <mesh position={[-0.064, 0.388, 0.114]}>
          <boxGeometry args={[0.022, 0.014, 0.006]} />
          <meshStandardMaterial color="#f0cf70" roughness={0.20} metalness={0.92} envMap={env} />
        </mesh>

        {/* ======================== BLACK SUIT SLEEVES WITH WHITE SHIRT CUFFS ======================== */}
        {([-1, 1] as const).map((side) => {
          const isLeft = side === 1;
          return (
            <group
              key={`suit-arm-${side}`}
              ref={isLeft ? leftArmRef : rightArmRef}
              position={[side * 0.168, 0.436, 0.002]}
              rotation={[-0.22, 0, side * 0.10]}
            >
              <mesh geometry={armGeos.upperArm} scale={[1.12, 1.0, 1.12]} castShadow>
                <meshStandardMaterial color={suitBlack} bumpMap={cottonBump} bumpScale={0.005} roughness={0.56} />
              </mesh>
              <group ref={isLeft ? leftForearmRef : rightForearmRef} position={[0, -0.25, 0]} rotation={[-0.58, 0, 0]}>
                <mesh geometry={armGeos.forearm} scale={[1.10, 1.0, 1.10]} castShadow>
                  <meshStandardMaterial color={suitBlack} bumpMap={cottonBump} bumpScale={0.005} roughness={0.56} />
                </mesh>
                <mesh position={[0, -0.214, 0]}>
                  <cylinderGeometry args={[0.031, 0.030, 0.022, 16]} />
                  <meshStandardMaterial color="#f8fafd" roughness={0.42} />
                </mesh>
                <mesh position={[0, -0.242, 0.005]} scale={[0.76, 1.20, 0.48]} castShadow>
                  <sphereGeometry args={[0.026, 12, 10]} />
                  <meshStandardMaterial color={skinColor} roughness={0.52} />
                </mesh>
              </group>
            </group>
          );
        })}

        {/* ======================== NECK, FACE, SECURITY SUNGLASSES & EARPIECE ======================== */}
        <mesh position={[0, 0.508, 0.003]} castShadow>
          <cylinderGeometry args={[0.043, 0.048, 0.088, 18]} />
          <meshStandardMaterial color={skinColor} roughness={0.54} />
        </mesh>

        <group ref={headRef} position={[0, 0.630, 0.010]}>
          <mesh geometry={headGeo} castShadow receiveShadow>
            <meshStandardMaterial ref={guardFaceMatRef} map={faceTextures.neutral} roughness={0.52} />
          </mesh>
          {/* Prominent sleek jet-black VIP security sunglasses with full temple arms ("đeo kính đen") */}
          <group position={[0, 0.012, 0.098]}>
            {([-0.038, 0.038] as const).map((lx, li) => (
              <mesh key={`guard-lens-${li}`} position={[lx, 0, 0]}>
                <boxGeometry args={[0.062, 0.032, 0.010]} />
                <meshPhysicalMaterial
                  color="#05060a"
                  roughness={0.05}
                  metalness={0.62}
                  clearcoat={1.0}
                  envMap={env}
                />
              </mesh>
            ))}
            <mesh position={[0, 0.006, 0.003]}>
              <boxGeometry args={[0.026, 0.008, 0.008]} />
              <meshStandardMaterial color="#141820" roughness={0.22} metalness={0.85} />
            </mesh>
            {/* Dark side temple arms connecting lenses cleanly to ears */}
            {([-1, 1] as const).map((side) => (
              <mesh key={`guard-temple-${side}`} position={[side * 0.078, 0.004, -0.052]} rotation={[0, side * -0.14, 0]}>
                <boxGeometry args={[0.007, 0.009, 0.112]} />
                <meshStandardMaterial color="#0b0d12" roughness={0.26} metalness={0.65} />
              </mesh>
            ))}
          </group>
          {([-1, 1] as const).map((s) => (
            <group key={`suit-ear-${s}`} position={[s * 0.092, -0.010, -0.006]}>
              <mesh scale={[0.45, 0.90, 0.60]}>
                <sphereGeometry args={[0.022, 10, 8]} />
                <meshStandardMaterial color={skinColor} roughness={0.54} />
              </mesh>
              {/* Security acoustic earpiece coil on right ear */}
              {s === -1 && (
                <mesh position={[-0.004, -0.024, -0.004]}>
                  <cylinderGeometry args={[0.003, 0.003, 0.042, 8]} />
                  <meshStandardMaterial color="#d8e0ea" roughness={0.35} transparent opacity={0.82} />
                </mesh>
              )}
            </group>
          ))}
          {/* Sleek, neat, close-cropped short hair hugging skull cleanly ("tóc gọn hơn") */}
          <mesh position={[0, 0.016, -0.008]} scale={[1.00, 0.96, 1.01]} castShadow>
            <sphereGeometry args={[0.094, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
            <meshStandardMaterial color="#14161c" roughness={0.52} metalness={0.04} />
          </mesh>
          {/* Tapered close back-of-head hair trim */}
          <mesh position={[0, 0.004, -0.046]} scale={[0.91, 0.84, 0.62]} castShadow>
            <sphereGeometry args={[0.088, 18, 14]} />
            <meshStandardMaterial color="#14161c" roughness={0.54} metalness={0.04} />
          </mesh>
          {/* Neat low-profile side-swept top hair contour */}
          <mesh position={[0.012, 0.072, 0.024]} rotation={[-0.14, 0.12, -0.10]} scale={[0.92, 0.24, 0.68]} castShadow>
            <sphereGeometry args={[0.062, 16, 12]} />
            <meshStandardMaterial color="#1a1d25" roughness={0.46} metalness={0.05} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/**
 * 3. Dropped 3D Hyundai Smart Key Fob + Chrome Keyring + Floor Highlight Ring
 *    Flies out in a realistic parabolic arc with bounces when player knocks down an NPC!
 */
function DroppedCarKeyMesh({ env }: { env: THREE.Texture }) {
  const keyGroupRef = useRef<THREE.Group | null>(null);
  const fobRef = useRef<THREE.Group | null>(null);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const grp = keyGroupRef.current;
    if (!grp) return;

    const visible = liveCarState.keyDropped && !liveCarState.keyCollected;
    grp.visible = visible;
    if (!visible) return;

    if (!liveCarState.keyLanded) {
      liveCarState.keyVy -= 13.5 * dt;
      liveCarState.keyX += liveCarState.keyVx * dt;
      liveCarState.keyY += liveCarState.keyVy * dt;
      liveCarState.keyZ += liveCarState.keyVz * dt;
      liveCarState.keySpinY += 9.5 * dt;

      if (liveCarState.keyY <= 0.042) {
        liveCarState.keyY = 0.042;
        if (Math.abs(liveCarState.keyVy) > 1.1) {
          liveCarState.keyVy = -liveCarState.keyVy * 0.42;
          liveCarState.keyVx *= 0.62;
          liveCarState.keyVz *= 0.62;
          soundManager.playKeyDrop();
        } else {
          liveCarState.keyVy = 0;
          liveCarState.keyVx = 0;
          liveCarState.keyVz = 0;
          liveCarState.keyLanded = true;
        }
      }
    } else {
      liveCarState.keySpinY += 1.45 * dt;
    }

    const hoverY = liveCarState.keyLanded ? 0.052 + Math.sin(t * 3.4) * 0.012 : liveCarState.keyY;
    grp.position.set(liveCarState.keyX, 0, liveCarState.keyZ);
    if (fobRef.current) {
      fobRef.current.position.set(0, hoverY, 0);
      fobRef.current.rotation.set(liveCarState.keyLanded ? 0.22 : t * 8, liveCarState.keySpinY, 0.14);
    }
  });

  return (
    <group ref={keyGroupRef} visible={false} name="droppedHyundaiCarKey">
      <mesh position={[0, 0.028, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.14, 0.21, 32]} />
        <meshStandardMaterial
          color="#ffe38a"
          emissive="#ffca45"
          emissiveIntensity={1.45}
          transparent
          opacity={0.72}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      <group ref={fobRef} scale={[1.45, 1.45, 1.45]}>
        <mesh castShadow>
          <boxGeometry args={[0.068, 0.022, 0.118]} />
          <meshPhysicalMaterial
            color="#101319"
            roughness={0.14}
            metalness={0.32}
            clearcoat={1.0}
            envMap={env}
          />
        </mesh>
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[0.074, 0.014, 0.124]} />
          <meshStandardMaterial color="#dce4ee" roughness={0.18} metalness={0.94} envMap={env} />
        </mesh>
        {([-0.028, 0.002, 0.032] as const).map((bz, bi) => (
          <mesh key={`kbtn-${bi}`} position={[0, 0.013, bz]}>
            <boxGeometry args={[0.042, 0.005, 0.020]} />
            <meshStandardMaterial color="#cfd7e2" roughness={0.24} metalness={0.86} />
          </mesh>
        ))}
        <mesh position={[0, 0, -0.078]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.024, 0.0045, 10, 22]} />
          <meshStandardMaterial color="#e5ecf4" roughness={0.16} metalness={0.96} envMap={env} />
        </mesh>
        <mesh position={[0.012, 0, -0.124]} rotation={[0, 0.22, 0]}>
          <boxGeometry args={[0.016, 0.005, 0.068]} />
          <meshStandardMaterial color="#eef3f8" roughness={0.15} metalness={0.96} envMap={env} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Complete Hyundai Showroom Host Cast + Interactive Dropped Smart Key Fob.
 */
export function TucsonShowroomNpcs({ env }: { env: THREE.Texture }) {
  const isInCar = useGameStore((s) => s.carBoardingState !== 'outside');
  return (
    <group name="tucsonShowroomNpcsGroup">
      <group visible={!isInCar}>
        <TucsonPgGirlNpc env={env} />
        <TucsonSuitSalesmanNpc env={env} />
      </group>
      <DroppedCarKeyMesh env={env} />
    </group>
  );
}
