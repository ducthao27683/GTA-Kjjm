import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { livePlayerTransform } from './characterRefinement';
import { ATRIUM_MASSAGE_CHAIRS } from './massageState';
import { SculptedMassageChair } from './MassageChairModel';
import { HyundaiTucsonShowroomAndVehicle } from './HyundaiTucsonModel';
import { AtmCashCorner } from './AtmCashCorner';
import { liveCarState, registerDynamicProp } from './carState';

export type Box = [x: number, y: number, z: number, width: number, height: number, depth: number];

export function mallTexture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) paint(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createOakPanel() {
  return mallTexture(256, 512, (ctx) => {
    const base = ctx.createLinearGradient(0, 0, 256, 0);
    base.addColorStop(0, '#9d693c');
    base.addColorStop(0.45, '#cd9b65');
    base.addColorStop(1, '#ae7847');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 240; i++) {
      const x = (i * 137.43) % 256;
      ctx.strokeStyle = i % 3 === 0 ? '#f0c89742' : '#5b341829';
      ctx.lineWidth = 0.45 + (i % 5) * 0.23;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + Math.sin(i) * 14, 160, x - Math.sin(i) * 10, 330, x + Math.sin(i) * 4, 512);
      ctx.stroke();
    }
    ctx.fillStyle = '#5a3c2888';
    ctx.fillRect(0, 0, 2, 512);
  });
}


export function createDarkPatternedStonePotTexture() {
  const tex = mallTexture(512, 256, (ctx) => {
    // Deep charcoal-basalt stone base ("chậu bằng đá thẫm màu có hoa văn")
    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#2c3038');
    bg.addColorStop(0.5, '#20232a');
    bg.addColorStop(1, '#16181d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    // Natural stone mineral speckles
    for (let i = 0; i < 900; i++) {
      const sx = (i * 73.7) % 512;
      const sy = (i * 41.3) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(96, 104, 118, 0.22)' : 'rgba(10, 12, 15, 0.32)';
      ctx.fillRect(sx, sy, 2.2, 2.2);
    }

    // Carved upper & lower horizontal stone relief bands
    for (const by of [38, 66, 186, 214]) {
      ctx.fillStyle = '#4e5563';
      ctx.fillRect(0, by, 512, 4);
      ctx.fillStyle = '#0e1014';
      ctx.fillRect(0, by + 4, 512, 3);
    }

    // Intricate carved geometric diamond & lotus-scroll stone relief motifs around the belly
    for (let x = 0; x < 512; x += 64) {
      const cx = x + 32;
      const cy = 126;
      ctx.strokeStyle = '#626b7a';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 36);
      ctx.lineTo(cx + 24, cy);
      ctx.lineTo(cx, cy + 36);
      ctx.lineTo(cx - 24, cy);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = '#48505e';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.stroke();

      // Inner carved stone rosette dot
      ctx.fillStyle = '#6b7485';
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}


export function createRetailEnvironment() {
  const env = mallTexture(512, 256, (ctx) => {
    ctx.fillStyle = '#736c64';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#b3a89c';
    ctx.fillRect(0, 0, 512, 62);
    for (let x = 0; x < 512; x += 128) {
      ctx.fillStyle = '#3a3837';
      ctx.fillRect(x, 65, 128, 28);
      ctx.fillStyle = '#fff0d5';
      ctx.fillRect(x + 5, 63, 116, 6);
      ctx.fillStyle = '#ebf5ff';
      ctx.fillRect(x + 28, 17, 66, 25);
      ctx.fillStyle = '#fffbeb';
      for (let i = 0; i < 5; i++) ctx.fillRect(x + i * 22 + 10, 86, 5, 4);
    }
  });
  env.mapping = THREE.EquirectangularReflectionMapping;
  return env;
}

export function ArchitectureBoxes({
  boxes,
  color,
  map,
  roughness = 0.62,
  metalness = 0,
  opacity = 1,
  glow = 0
}: {
  boxes: Box[];
  color: string;
  map?: THREE.Texture;
  roughness?: number;
  metalness?: number;
  opacity?: number;
  glow?: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const transform = new THREE.Object3D();
    boxes.forEach(([x, y, z, w, h, d], i) => {
      transform.position.set(x, y, z);
      transform.scale.set(w, h, d);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [boxes]);
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, boxes.length]}
      receiveShadow={opacity === 1 && !glow}
    >
      <boxGeometry />
      <meshStandardMaterial
        color={color}
        map={map}
        roughness={roughness}
        metalness={metalness}
        transparent={opacity < 1}
        opacity={opacity}
        depthWrite={opacity === 1}
        emissive={glow ? color : '#000000'}
        emissiveIntensity={glow}
      />
    </instancedMesh>
  );
}

const decks: Box[] = [],
  oak: Box[] = [],
  rail: Box[] = [],
  glass: Box[] = [],
  cove: Box[] = [],
  lamps: Box[] = [];
for (const floor of [4.76, 7.65]) {
  for (const side of [-1, 1]) {
    decks.push([side * 27.25, floor, 0, 13.7, 0.34, 40.7]);
    rail.push([side * 20.44, floor + 1.38, 0, 0.055, 0.055, 40.4]);
    cove.push([side * 20.45, floor - 0.195, 0, 0.06, 0.025, 40.4]);
    for (let i = 0; i < 25; i++) {
      const z = -18.48 + i * 1.54;
      oak.push([side * 20.42, floor + 0.4, z, 0.13, 0.57, 1.515]);
      rail.push([side * 20.44, floor + 1.02, z - 0.74, 0.058, 0.76, 0.055]);
      glass.push([side * 20.44, floor + 1.02, z, 0.034, 0.69, 1.46]);
      lamps.push([side * 20.87, floor - 0.176, z, 0.16, 0.022, 0.13]);
    }
  }
  // North 1st-floor ceiling & 2nd-floor balcony sits cleanly right above the AEON MALL signboard (Y = 5.12),
  // while the 3rd-level skybridge wraps both North and South ends (South 1st-floor stays open for WinMart grand arch)
  const endList: Array<-1 | 1> = floor > 6.0 ? [-1, 1] : [-1];
  const endFloorY = floor > 6.0 ? floor : 5.12;
  for (const end of endList) {
    decks.push([0, endFloorY, end * 19.15, 41.15, 0.34, 2.55]);
    rail.push([0, endFloorY + 1.38, end * 17.92, 40.92, 0.055, 0.055]);
    cove.push([0, endFloorY - 0.195, end * 17.92, 40.92, 0.025, 0.06]);
    for (let i = 0; i < 27; i++) {
      const x = -19.5 + i * 1.5;
      oak.push([x, endFloorY + 0.4, end * 17.92, 1.475, 0.57, 0.13]);
      glass.push([x, endFloorY + 1.02, end * 17.92, 1.43, 0.69, 0.034]);
      rail.push([x - 0.73, endFloorY + 1.02, end * 17.92, 0.055, 0.76, 0.058]);
      lamps.push([x, endFloorY - 0.176, end * 18.65, 0.18, 0.024, 0.18]);
      lamps.push([x, endFloorY - 0.176, end * 19.58, 0.18, 0.024, 0.18]);
    }
  }
}
const skylight: Box[] = Array.from({ length: 20 }, (_, i) => [0, 10.62, -19 + i * 2, 42.4, 0.14, 0.08]);
const planters: Box[] = [-1, 1].flatMap((side) =>
  [4.76, 7.65].map<Box>((floor) => [side * 20.98, floor + 0.43, -16.85, 0.6, 0.49, 1.46])
);

// Pre-allocated scratch helpers for zero-GC LED animation
const _ledObj = new THREE.Object3D();
const _ledColor = new THREE.Color();

/**
 * Official Magenta AEON Signboard Texture backed by the user-attached logo image
 * (`/assets/aistudio/IMG_a74fcfd5-59e6-4ad3-a7c7-c7b60371d431_1bc48a70.jpg`).
 * Immediately draws a matching crisp magenta AEON logo vector fallback and seamlessly
 * upgrades to the exact cropped attached logo bitmap once loaded (zero white outer border).
 */
function createOfficialAeonSignboardTexture(): THREE.CanvasTexture {
  const cw = 1536;
  const ch = 256;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d')!;

  const paintFallback = () => {
    ctx.fillStyle = '#a80f7d';
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 176px "Inter", "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AEON', cw * 0.5, ch * 0.53);
    // Signature luminous pink-white elliptical AEON ring around E-O
    ctx.strokeStyle = '#f287c8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(cw * 0.455, ch * 0.53, 86, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
  };
  paintFallback();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      // Crop cleanly inside the magenta rectangle of the attached AEON logo asset
      // (removing the light-grey outer margin so the rich magenta signboard fills edge-to-edge)
      const sx = Math.round(img.naturalWidth * 0.175);
      const sy = Math.round(img.naturalHeight * 0.270);
      const sw = Math.round(img.naturalWidth * 0.650);
      const sh = Math.round(img.naturalHeight * 0.460);

      // Fill entire banner with exact sampled magenta from the attached image
      ctx.fillStyle = '#a8117e';
      ctx.fillRect(0, 0, cw, ch);

      // Draw cropped official AEON logo proportionally centered inside the wide entrance fascia
      const targetH = ch * 0.90;
      const targetW = targetH * (sw / sh);
      const dx = (cw - targetW) * 0.5;
      const dy = (ch - targetH) * 0.5;
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, targetW, targetH);
      tex.needsUpdate = true;
    };
    img.src = '/assets/aistudio/IMG_a74fcfd5-59e6-4ad3-a7c7-c7b60371d431_1bc48a70.jpg';
  }

  return tex;
}

/**
 * Iconic Official AEON Signboard with luminous magenta face matching the attached AEON logo
 * and crisp white chasing LED bulbs running continuously around the outer border.
 */
export function AeonMallChasingLedSign({
  position,
  width = 9.24,
  height = 1.22,
  depth = 0.18,
  doubleSided = false
}: {
  position: [number, number, number];
  width?: number;
  height?: number;
  depth?: number;
  fontSize?: number;
  doubleSided?: boolean;
}) {
  const frontLedRef = useRef<THREE.InstancedMesh>(null);
  const backLedRef = useRef<THREE.InstancedMesh>(null);
  const signTex = useMemo(createOfficialAeonSignboardTexture, []);

  useEffect(() => {
    return () => {
      signTex.dispose();
    };
  }, [signTex]);

  // Build evenly spaced perimeter bulb coordinates clockwise around the sign border
  const perimeterBulbs = useMemo(() => {
    const mx = width * 0.5 - 0.10;
    const my = height * 0.5 - 0.09;
    const step = 0.26;
    const pts: Array<[number, number]> = [];

    // Top edge: left -> right
    const nx = Math.max(6, Math.round((mx * 2) / step));
    for (let i = 0; i < nx; i++) {
      pts.push([-mx + (i / nx) * (mx * 2), my]);
    }
    // Right edge: top -> bottom
    const ny = Math.max(3, Math.round((my * 2) / step));
    for (let i = 0; i < ny; i++) {
      pts.push([mx, my - (i / ny) * (my * 2)]);
    }
    // Bottom edge: right -> left
    for (let i = 0; i < nx; i++) {
      pts.push([mx - (i / nx) * (mx * 2), -my]);
    }
    // Left edge: bottom -> top
    for (let i = 0; i < ny; i++) {
      pts.push([-mx, -my + (i / ny) * (my * 2)]);
    }
    return pts;
  }, [width, height]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const n = perimeterBulbs.length;
    const bulbR = Math.min(0.030, Math.max(0.020, width * 0.0034));

    const updateSide = (mesh: THREE.InstancedMesh | null, zPos: number) => {
      if (!mesh) return;
      for (let i = 0; i < n; i++) {
        const [bx, by] = perimeterBulbs[i];
        const phase = ((i / n) * 3.0 - t * 1.45) % 1.0;
        const wrapped = phase < 0 ? phase + 1.0 : phase;
        const chase = Math.pow(1.0 - wrapped, 2.8);
        const twinkle = 0.5 + 0.5 * Math.sin(t * 11.5 + i * 2.17);
        const brightness = Math.min(1.0, 0.18 + 0.70 * chase + 0.24 * twinkle * chase);

        const s = bulbR * (0.76 + 0.52 * brightness);
        _ledObj.position.set(bx, by, zPos);
        _ledObj.scale.setScalar(s);
        _ledObj.updateMatrix();
        mesh.setMatrixAt(i, _ledObj.matrix);

        _ledColor.setRGB(
          0.36 + 0.64 * brightness,
          0.38 + 0.62 * brightness,
          0.42 + 0.58 * brightness
        );
        mesh.setColorAt(i, _ledColor);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };

    updateSide(frontLedRef.current, depth * 0.5 + 0.018);
    if (doubleSided) {
      updateSide(backLedRef.current, -(depth * 0.5 + 0.018));
    }
  });

  return (
    <group position={position} name="aeonMallChasingLedSign">
      {/* Brushed silver architectural outer trim & official AEON magenta signboard cabinet */}
      <mesh castShadow>
        <boxGeometry args={[width + 0.08, height + 0.08, depth - 0.02]} />
        <meshStandardMaterial color="#d8dde6" roughness={0.22} metalness={0.86} />
      </mesh>
      <mesh>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color="#a8117e" roughness={0.28} metalness={0.10} />
      </mesh>

      {/* Official Magenta AEON Logo Banner Face (matching attached image) */}
      <mesh position={[0, 0, depth * 0.5 + 0.008]}>
        <planeGeometry args={[width - 0.06, height - 0.06]} />
        <meshBasicMaterial map={signTex} toneMapped={false} />
      </mesh>

      {/* Rear Official AEON Logo Banner Face when double-sided */}
      {doubleSided && (
        <mesh position={[0, 0, -(depth * 0.5 + 0.008)]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[width - 0.06, height - 0.06]} />
          <meshBasicMaterial map={signTex} toneMapped={false} />
        </mesh>
      )}

      {/* Chasing & twinkling white LED bulbs running around the sign perimeter */}
      <instancedMesh
        ref={frontLedRef}
        args={[undefined, undefined, perimeterBulbs.length]}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>

      {doubleSided && (
        <instancedMesh
          ref={backLedRef}
          args={[undefined, undefined, perimeterBulbs.length]}
          frustumCulled={false}
        >
          <sphereGeometry args={[1, 10, 8]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </instancedMesh>
      )}
    </group>
  );
}



/**
 * Lush Composite Indoor Ornamental Potted Plant in a Dark Patterned Stone Pot
 * ("Chậu cây cảnh để ngẫu nhiên và chậu bằng đá thẫm màu có hoa văn")
 */
/**
 * High-resolution procedural botanical leaf textures (albedo + alpha cutout + raised vein bump map)
 * for nearby indoor ornamental potted plants (Fiddle-Leaf Fig / Tropical Foliage).
 */
interface BotanicalLeafBundle {
  colorMap: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  bladeGeo: THREE.BufferGeometry;
}

let cachedBotanicalLeafBundle: BotanicalLeafBundle | null = null;

function getSharedBotanicalLeafBundle(): BotanicalLeafBundle {
  if (cachedBotanicalLeafBundle) return cachedBotanicalLeafBundle;

  const size = 512;
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;

  const aCan = document.createElement('canvas');
  aCan.width = size;
  aCan.height = size;
  const aCtx = aCan.getContext('2d')!;

  const bCan = document.createElement('canvas');
  bCan.width = size;
  bCan.height = size;
  const bCtx = bCan.getContext('2d')!;

  aCtx.fillStyle = '#000000';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, size, size);

  const traceLeafShape = (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    ctx.moveTo(256, 470); // petiole base
    ctx.bezierCurveTo(188, 430, 82, 345, 78, 224);
    ctx.bezierCurveTo(74, 128, 162, 54, 256, 28); // pointed apex
    ctx.bezierCurveTo(350, 54, 438, 128, 434, 224);
    ctx.bezierCurveTo(430, 345, 324, 430, 256, 470);
    ctx.closePath();
  };

  // Alpha silhouette
  traceLeafShape(aCtx);
  aCtx.fillStyle = '#ffffff';
  aCtx.fill();
  // Short petiole stem at bottom
  aCtx.fillRect(249, 464, 14, 44);

  // Leaf color base with organic tropical gradient & edge shading
  cCtx.fillStyle = '#2d5c33';
  cCtx.fillRect(0, 0, size, size);
  cCtx.save();
  traceLeafShape(cCtx);
  cCtx.clip();

  const baseGrad = cCtx.createLinearGradient(0, 470, 0, 28);
  baseGrad.addColorStop(0.0, '#2a562f');
  baseGrad.addColorStop(0.42, '#3c7740');
  baseGrad.addColorStop(0.78, '#4e8e4a');
  baseGrad.addColorStop(1.0, '#62a456');
  cCtx.fillStyle = baseGrad;
  cCtx.fillRect(0, 0, size, size);

  // Subtle sunlit radial highlight & natural mottled leaf cells
  for (let i = 0; i < 42; i++) {
    const mx = 110 + ((i * 89) % 292);
    const my = 75 + ((i * 137) % 340);
    const mr = 22 + (i % 4) * 14;
    const rg = cCtx.createRadialGradient(mx, my, 2, mx, my, mr);
    rg.addColorStop(0, i % 2 === 0 ? 'rgba(136, 198, 102, 0.20)' : 'rgba(26, 62, 30, 0.16)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    cCtx.fillStyle = rg;
    cCtx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
  }

  // Soft darker leaf margin bevel
  traceLeafShape(cCtx);
  cCtx.strokeStyle = 'rgba(24, 54, 28, 0.55)';
  cCtx.lineWidth = 14;
  cCtx.stroke();

  // Central pale-lime midrib + raised bump
  const drawMidrib = (ctx: CanvasRenderingContext2D, stroke: string, widthBase: number) => {
    ctx.strokeStyle = stroke;
    ctx.lineCap = 'round';
    ctx.lineWidth = widthBase;
    ctx.beginPath();
    ctx.moveTo(256, 502);
    ctx.quadraticCurveTo(254, 260, 256, 44);
    ctx.stroke();
  };
  drawMidrib(cCtx, '#8bc46c', 7.5);
  drawMidrib(cCtx, '#b5df8f', 3.0);
  drawMidrib(bCtx, '#f0f0f0', 9.0);

  // 8 pairs of curved branching lateral veins + fine tertiary veinlets
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const y0 = 428 - t * 320;
    const reachX = 146 * Math.sin(0.28 + t * 2.48);
    const yEnd = y0 - 44 - (1 - t) * 24;
    const w = 4.2 - t * 1.8;

    for (const sgn of [-1, 1]) {
      const cx1 = 256 + sgn * reachX * 0.48;
      const cy1 = y0 - 8;
      const ex = 256 + sgn * reachX;
      const ey = yEnd;

      cCtx.strokeStyle = 'rgba(154, 212, 118, 0.72)';
      cCtx.lineWidth = w;
      cCtx.beginPath();
      cCtx.moveTo(256, y0);
      cCtx.quadraticCurveTo(cx1, cy1, ex, ey);
      cCtx.stroke();

      // Recessed shadow beside each vein for Blender-like depth
      cCtx.strokeStyle = 'rgba(24, 58, 28, 0.34)';
      cCtx.lineWidth = w * 0.9;
      cCtx.beginPath();
      cCtx.moveTo(256, y0 + 3);
      cCtx.quadraticCurveTo(cx1, cy1 + 3, ex, ey + 3);
      cCtx.stroke();

      bCtx.strokeStyle = '#d4d4d4';
      bCtx.lineWidth = w + 1.5;
      bCtx.beginPath();
      bCtx.moveTo(256, y0);
      bCtx.quadraticCurveTo(cx1, cy1, ex, ey);
      bCtx.stroke();
    }
  }
  cCtx.restore();

  // Petiole stem color
  cCtx.fillStyle = '#5e7e42';
  cCtx.fillRect(249, 464, 14, 44);

  const colorMap = new THREE.CanvasTexture(cCan);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 4;

  const alphaMap = new THREE.CanvasTexture(aCan);
  alphaMap.colorSpace = THREE.NoColorSpace;

  const bumpMap = new THREE.CanvasTexture(bCan);
  bumpMap.colorSpace = THREE.NoColorSpace;

  // Gently arched & cupped 3D leaf blade geometry (pivot at base Y = 0, extends along +Z)
  const geo = new THREE.PlaneGeometry(0.24, 0.38, 4, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); // -0.12 .. +0.12
    const y = pos.getY(i); // -0.19 .. +0.19
    const u = (y + 0.19) / 0.38; // 0 at stem base -> 1 at leaf tip
    const zOut = u * 0.38;
    // Graceful downward botanical arch along length + subtle V-cupping across width
    const yArch = Math.sin(u * Math.PI * 0.85) * 0.068 - u * u * 0.082 + Math.abs(x) * 0.16;
    pos.setXYZ(i, x, yArch, zOut);
  }
  geo.computeVertexNormals();

  cachedBotanicalLeafBundle = { colorMap, alphaMap, bumpMap, bladeGeo: geo };
  return cachedBotanicalLeafBundle;
}

function IndoorOrnamentalPlant({
  position,
  scale = 1,
  stonePotMap,
  seed = 1,
  isActiveZone = true
}: {
  position: [number, number, number];
  scale?: number;
  stonePotMap: THREE.Texture;
  seed?: number;
  isActiveZone?: boolean;
}) {
  const leafBundle = useMemo(getSharedBotanicalLeafBundle, []);
  const [isNearDetail, setIsNearDetail] = useState(true);
  const nearRef = useRef(true);
  const plantRootRef = useRef<THREE.Group>(null);
  const propId = `atrium-plant-${seed}`;

  useEffect(() => {
    registerDynamicProp(propId, 'plant', position[0], position[2], 0.34 * scale, 0.22);
    return () => {
      liveCarState.dynamicProps.delete(propId);
    };
  }, [propId, position, scale]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const prop = liveCarState.dynamicProps.get(propId);

    // Animate topple / knock-over physics if struck by the Hyundai Tucson
    if (prop && plantRootRef.current) {
      if (prop.knocked) {
        prop.x += prop.vx * dt;
        prop.z += prop.vz * dt;
        // Keep knocked plants within 2x wider expanded atrium bounds
        prop.x = THREE.MathUtils.clamp(prop.x, -20.0, 20.0);
        prop.z = THREE.MathUtils.clamp(prop.z, -19.8, 19.8);
        const drag = Math.exp(-4.6 * dt);
        prop.vx *= drag;
        prop.vz *= drag;
        prop.tiltAngle = THREE.MathUtils.damp(prop.tiltAngle, Math.PI * 0.47, 7.5, dt);
        plantRootRef.current.position.set(prop.x, 0.24 * Math.sin(prop.tiltAngle) * scale, prop.z);
        plantRootRef.current.rotation.set(
          Math.cos(prop.tiltYaw) * prop.tiltAngle,
          0,
          -Math.sin(prop.tiltYaw) * prop.tiltAngle
        );
      }
    }

    if (!isActiveZone) {
      if (nearRef.current) {
        nearRef.current = false;
        setIsNearDetail(false);
      }
      return;
    }
    const px = prop ? prop.x : position[0];
    const pz = prop ? prop.z : position[2];
    const dx = livePlayerTransform.x - px;
    const dz = livePlayerTransform.z - pz;
    const near = dx * dx + dz * dz < 10.5 * 10.5;
    if (near !== nearRef.current) {
      nearRef.current = near;
      setIsNearDetail(near);
    }
  });

  const detailedFronds = useMemo(() => {
    const list: Array<{
      pos: [number, number, number];
      rot: [number, number, number];
      sc: number;
      tint: string;
    }> = [];
    const tints = ['#ffffff', '#eaf6e4', '#d8ecd0', '#f4fae8'];
    for (let i = 0; i < 18; i++) {
      const tier = Math.floor(i / 6); // 0 = lower spread, 1 = mid crown, 2 = upper fresh leaves
      const ang = (i / 6) * Math.PI * 2 + tier * 0.58 + seed * 0.7;
      const stemR = 0.02 + tier * 0.014;
      const y = 0.66 + tier * 0.21 + (i % 3) * 0.045;
      const pitch = -0.58 + tier * 0.22 + ((i % 2) - 0.5) * 0.14;
      const roll = ((i % 3) - 1) * 0.16;
      list.push({
        pos: [Math.cos(ang) * stemR, y, Math.sin(ang) * stemR],
        rot: [pitch, ang, roll],
        sc: (1.06 - tier * 0.14) * (0.9 + (i % 3) * 0.09),
        tint: tints[i % tints.length]
      });
    }
    return list;
  }, [seed]);

  return (
    <group ref={plantRootRef} position={position} scale={scale} name="indoorOrnamentalPlant">
      {/* Sculpted Dark Patterned Stone Pot */}
      <mesh position={[0, 0.24, 0]} castShadow={isNearDetail} receiveShadow>
        <cylinderGeometry args={[0.27, 0.195, 0.48, isNearDetail ? 24 : 10]} />
        <meshStandardMaterial map={stonePotMap} color="#ffffff" roughness={0.62} metalness={0.08} />
      </mesh>
      {isNearDetail && (
        <>
          <mesh position={[0, 0.475, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.268, 0.024, 10, 24]} />
            <meshStandardMaterial color="#353a44" roughness={0.54} metalness={0.14} />
          </mesh>
          <mesh position={[0, 0.455, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.248, 18]} />
            <meshStandardMaterial color="#2f221b" roughness={0.92} />
          </mesh>
        </>
      )}

      {/* Multi-stem indoor woody trunks */}
      <mesh position={[0, 0.72, 0]} rotation={[0.04, 0, -0.05]} castShadow={isNearDetail}>
        <cylinderGeometry args={[0.022, 0.034, 0.62, isNearDetail ? 10 : 6]} />
        <meshStandardMaterial color="#6e4e37" roughness={0.78} />
      </mesh>
      {isNearDetail && (
        <>
          <mesh position={[0.045, 0.68, -0.03]} rotation={[-0.14, 0.2, -0.18]} castShadow>
            <cylinderGeometry args={[0.016, 0.024, 0.48, 8]} />
            <meshStandardMaterial color="#6e4e37" roughness={0.78} />
          </mesh>
          <mesh position={[-0.045, 0.70, 0.03]} rotation={[0.15, -0.2, 0.18]} castShadow>
            <cylinderGeometry args={[0.016, 0.024, 0.50, 8]} />
            <meshStandardMaterial color="#6e4e37" roughness={0.78} />
          </mesh>
        </>
      )}

      {/* High-detail veined botanical leaf blades when near; lightweight low-poly crown when far */}
      {isNearDetail ? (
        <group name="detailedBotanicalLeaves">
          {detailedFronds.map((lf, idx) => (
            <mesh
              key={idx}
              geometry={leafBundle.bladeGeo}
              position={lf.pos}
              rotation={lf.rot}
              scale={lf.sc}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial
                color={lf.tint}
                map={leafBundle.colorMap}
                alphaMap={leafBundle.alphaMap}
                alphaTest={0.42}
                bumpMap={leafBundle.bumpMap}
                bumpScale={0.012}
                roughness={0.44}
                metalness={0.02}
                side={THREE.DoubleSide}
              />
            </mesh>
          ))}
        </group>
      ) : (
        <group name="distantSimpleFoliage">
          <mesh position={[0, 0.96, 0]} scale={[0.34, 0.24, 0.34]}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshBasicMaterial color="#427644" />
          </mesh>
          <mesh position={[0.12, 0.80, -0.08]} scale={[0.26, 0.18, 0.26]}>
            <sphereGeometry args={[1, 7, 6]} />
            <meshBasicMaterial color="#36643a" />
          </mesh>
        </group>
      )}
    </group>
  );
}


/**
 * Architectural Potted Plant Placement strictly aligned to Wall Corners ("góc tường")
 * and Structural Column Bases ("chân cột") — never scattered in open walkways!
 */
const ATRIUM_POTTED_PLANTS: Array<{
  pos: [number, number, number];
  scale: number;
  seed: number;
}> = [
  // North-West & North-East glass entrance wall corners (góc tường cửa chính, expanded atrium)
  { pos: [-19.26, 0, -19.9], scale: 1.04, seed: 1 },
  { pos: [19.26, 0, -19.9], scale: 1.02, seed: 2 },
  // West & East 1m central titanium-wood divider column bases (chân cột giữa sảnh)
  { pos: [-19.62, 0, 0.0], scale: 1.0, seed: 3 },
  { pos: [19.62, 0, 0.0], scale: 1.0, seed: 4 },
  // South-West & South-East WinMart portal column/wall corners (góc tường & chân cột cạnh WinMart)
  { pos: [-19.68, 0, 19.84], scale: 1.06, seed: 5 },
  { pos: [19.68, 0, 19.84], scale: 1.05, seed: 6 }
];

export function AtriumArchitecture({
  env,
  isActiveZone = true
}: {
  env: THREE.Texture;
  isActiveZone?: boolean;
}) {
  const oakMap = useMemo(createOakPanel, []);
  const stonePotMap = useMemo(createDarkPatternedStonePotTexture, []);

  useEffect(
    () => () => {
      oakMap.dispose();
      stonePotMap.dispose();
    },
    [oakMap, stonePotMap]
  );

  return (
    <group name="atriumArchitecture">
      <ArchitectureBoxes boxes={decks} color="#f0e7d9" />
      <ArchitectureBoxes boxes={oak} color="#ffffff" map={oakMap} roughness={0.54} />
      <ArchitectureBoxes boxes={rail} color="#383534" metalness={0.46} roughness={0.3} />
      <ArchitectureBoxes boxes={glass} color="#91b9b5" roughness={0.16} opacity={0.27} />
      <ArchitectureBoxes boxes={cove} color="#ffd39d" glow={1.9} />
      <ArchitectureBoxes boxes={lamps} color="#fff2db" glow={2.4} />
      <ArchitectureBoxes boxes={planters} color="#474641" roughness={0.87} />
      {isActiveZone &&
        planters.map(([x, y, z]) => (
          <group key={`${x}-${y}`} position={[x, y + 0.32, z]}>
            {[-0.45, -0.16, 0.17, 0.47].map((leaf, index) => (
              <mesh
                key={leaf}
                position={[((index % 2) - 0.5) * 0.18, 0.12, leaf]}
                rotation={[0.42 * (index - 1.4), 0, 0.26 * ((index % 2) - 0.5)]}
                scale={[0.24, 0.43, 0.24]}
              >
                <sphereGeometry args={[1, 8, 7]} />
                <meshStandardMaterial color={index % 2 ? '#667750' : '#526143'} roughness={0.82} />
              </mesh>
            ))}
          </group>
        ))}
      {/* Fully Enclosed Indoor Mall Coffered Ceiling & Warm Frosted Luminous Diffuser Panels (no open outdoor sky inside!) */}
      <ArchitectureBoxes boxes={skylight} color="#cfc7bc" metalness={0.18} roughness={0.48} />
      <mesh position={[0, 10.74, 0]}>
        <boxGeometry args={[68.6, 0.22, 41.4]} />
        <meshStandardMaterial color="#f2ece3" roughness={0.72} />
      </mesh>
      {/* Warm Soft Backlit Atrium Ceiling Light Coffer Panels (2x wider atrium span) */}
      {([-16.2, -11.6, -7.0, -2.4, 2.4, 7.0, 11.6, 16.2] as const).map((cz) => (
        <mesh key={`ceil-panel-${cz}`} position={[0, 10.60, cz]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[36.4, 3.1]} />
          <meshStandardMaterial
            color="#fffcf5"
            emissive="#fff6e5"
            emissiveIntensity={0.62}
            roughness={0.35}
          />
        </mesh>
      ))}

      {/* 1. CENTRAL HYUNDAI TUCSON SHOWROOM PAVILION & DRIVABLE SUV */}
      <HyundaiTucsonShowroomAndVehicle env={env} isActiveZone={isActiveZone} />

      {/* 2. ARCHITECTURAL INDOOR POTTED PLANTS ALIGNED AT COLUMN BASES & WALL CORNERS */}
      {ATRIUM_POTTED_PLANTS.map((pl, idx) => (
        <IndoorOrnamentalPlant
          key={`plant-${idx}`}
          position={pl.pos}
          scale={pl.scale}
          stonePotMap={stonePotMap}
          seed={pl.seed}
          isActiveZone={isActiveZone}
        />
      ))}

      {/* 3. RELAXATION ZONE — 5 LUXURY SCULPTED MASSAGE CHAIRS (Left of Main Entrance, 2 occupied by reclining NPCs) */}
      <group name="atriumMassageLoungeCorner">
        <mesh position={[-11.0, 0.012, -18.92]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[10.8, 2.08]} />
          <meshStandardMaterial color="#dcd2c6" roughness={0.82} />
        </mesh>
        <mesh position={[-11.0, 0.015, -18.92]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[10.48, 1.84]} />
          <meshStandardMaterial color="#f5efe6" roughness={0.85} />
        </mesh>

        {isActiveZone ? (
          ATRIUM_MASSAGE_CHAIRS.map((chair) => (
            <SculptedMassageChair
              key={chair.id}
              chairId={chair.id}
              finish={chair.finish}
              position={chair.position}
              rotationY={chair.rotationY}
              occupiedByNpc={chair.occupiedByNpc}
              npcSeed={chair.npcSeed}
              npcGender={chair.npcGender}
              env={env}
            />
          ))
        ) : (
          ATRIUM_MASSAGE_CHAIRS.map((chair) => (
            <group key={`dist-${chair.id}`} position={[chair.position[0], 0.52, chair.position[2]]}>
              <mesh>
                <boxGeometry args={[0.92, 0.96, 0.78]} />
                <meshBasicMaterial color={chair.finish === 'toshiko-obsidian' ? '#d4b89e' : '#b85a3a'} />
              </mesh>
              <mesh position={[-0.08, 0.08, 0]}>
                <boxGeometry args={[0.68, 0.52, 0.56]} />
                <meshBasicMaterial
                  color={chair.finish === 'toshiko-obsidian' ? '#e59a5c' : '#cf6944'}
                />
              </mesh>
            </group>
          ))
        )}
      </group>

      {/* 4. AEON MALL "ATM CASH CORNER" BANKING ALCOVE (Right of Main Entrance) */}
      <AtmCashCorner env={env} position={[11.4, 0, -20.12]} />
    </group>
  );
}
