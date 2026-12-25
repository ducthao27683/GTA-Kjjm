import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import { livePlayerTransform } from './characterRefinement';
import { ATRIUM_MASSAGE_CHAIRS } from './massageState';
import { SculptedMassageChair } from './MassageChairModel';
import { HyundaiTucsonShowroomAndVehicle } from './HyundaiTucsonModel';
import { VinFastShowroom } from './VinFastShowroom';
import { AtmCashCorner } from './AtmCashCorner';
import { CentralAtriumFeatures } from './CentralAtriumFeatures';
import { BlueprintNewShops, RelocatedShopsGlassEnclosures } from './BlueprintNewShops';
import { liveCarState, registerDynamicProp } from './carState';
import { PHOTO_ASSETS } from './mallTextures';
import {
  ShopZoneStreamGroup,
  useActiveMallFloor,
  useStreamingPosterTexture
} from './MallLodEngine';
import {
  createLocalCachedProceduralTexture,
  getSharedArchitecturalPanelSurfaceMap,
  markSharedGpuAsset
} from './staticModelLocalCache';
import { getSharedRoundedBoxGeo } from './roundedCushionGeo';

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
  const tex = createLocalCachedProceduralTexture(
    'atrium_oak_panel_v2',
    512,
    512,
    (ctx) => {
      const base = ctx.createLinearGradient(0, 0, 512, 0);
      base.addColorStop(0, '#85532c');
      base.addColorStop(0.28, '#b98350');
      base.addColorStop(0.54, '#cfa06c');
      base.addColorStop(0.82, '#b37b49');
      base.addColorStop(1, '#8c5830');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, 512, 512);

      // Subtle vertical satin sheen variation across architectural veneer planks
      for (let p = 0; p < 4; p++) {
        const px = p * 128;
        const plankGrad = ctx.createLinearGradient(px, 0, px + 128, 0);
        plankGrad.addColorStop(0, 'rgba(42, 22, 10, 0.14)');
        plankGrad.addColorStop(0.5, 'rgba(255, 232, 198, 0.08)');
        plankGrad.addColorStop(1, 'rgba(48, 25, 11, 0.16)');
        ctx.fillStyle = plankGrad;
        ctx.fillRect(px, 0, 128, 512);
        ctx.fillStyle = 'rgba(46, 24, 10, 0.42)';
        ctx.fillRect(px, 0, 2, 512);
        ctx.fillStyle = 'rgba(255, 226, 186, 0.18)';
        ctx.fillRect(px + 2, 0, 1.5, 512);
      }

      // Organic cathedral oak grain fibers & fine dark pores
      for (let i = 0; i < 420; i++) {
        const x = (i * 173.43) % 512;
        ctx.strokeStyle =
          i % 4 === 0
            ? 'rgba(248, 214, 168, 0.25)'
            : i % 2 === 0
              ? 'rgba(82, 44, 18, 0.22)'
              : 'rgba(58, 30, 12, 0.15)';
        ctx.lineWidth = 0.55 + (i % 5) * 0.28;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(
          x + Math.sin(i * 0.7) * 22,
          165,
          x - Math.cos(i * 0.9) * 18,
          340,
          x + Math.sin(i * 1.1) * 8,
          512
        );
        ctx.stroke();
      }
    },
    (t) => {
      t.anisotropy = 8;
    }
  );
  return markSharedGpuAsset(tex);
}

export function createDarkPatternedStonePotTexture() {
  const tex = createLocalCachedProceduralTexture(
    'atrium_stone_pot_v2',
    512,
    256,
    (ctx) => {
      const bg = ctx.createLinearGradient(0, 0, 0, 256);
      bg.addColorStop(0, '#303540');
      bg.addColorStop(0.48, '#21252d');
      bg.addColorStop(1, '#13161b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 512, 256);

      for (let i = 0; i < 1200; i++) {
        const sx = (i * 73.7) % 512;
        const sy = (i * 41.3) % 256;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(138, 148, 165, 0.20)' : 'rgba(8, 10, 14, 0.34)';
        ctx.fillRect(sx, sy, 2.0, 2.0);
      }

      for (const by of [38, 66, 186, 214]) {
        ctx.fillStyle = '#5c6475';
        ctx.fillRect(0, by, 512, 3.5);
        ctx.fillStyle = '#8b95a844';
        ctx.fillRect(0, by, 512, 1.2);
        ctx.fillStyle = '#0b0d11';
        ctx.fillRect(0, by + 3.5, 512, 3.2);
      }

      for (let x = 0; x < 512; x += 64) {
        const cx = x + 32;
        const cy = 126;
        ctx.strokeStyle = '#737e91';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 36);
        ctx.lineTo(cx + 24, cy);
        ctx.lineTo(cx, cy + 36);
        ctx.lineTo(cx - 24, cy);
        ctx.closePath();
        ctx.stroke();

        ctx.strokeStyle = '#505969';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(cx, cy, 13, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#8792a6';
        ctx.beginPath();
        ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    (t) => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = 8;
    }
  );
  return markSharedGpuAsset(tex);
}

export function createRetailEnvironment() {
  // Lightweight 256x256 equirectangular interior reflection map for PMREMGenerator (60 FPS mobile target!)
  const env = mallTexture(256, 256, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0.0, '#ddebf9');
    sky.addColorStop(0.18, '#cfc4b6');
    sky.addColorStop(0.38, '#7f756b');
    sky.addColorStop(0.55, '#4b453f');
    sky.addColorStop(0.78, '#322d29');
    sky.addColorStop(1.0, '#1c1917');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 256, 256);

    // 8 Architectural Atrium Bays: skylight diffusers + linear ceiling LED strips + dark Fresnel contrast bands
    for (let x = 0; x < 256; x += 32) {
      const bayGrad = ctx.createLinearGradient(x + 4, 6, x + 4, 44);
      bayGrad.addColorStop(0, '#ffffff');
      bayGrad.addColorStop(0.65, '#eef5fc');
      bayGrad.addColorStop(1, '#d6e3f2');
      ctx.fillStyle = bayGrad;
      ctx.fillRect(x + 4, 8, 24, 32);

      // Soft linear ceiling LED ribbon
      const tubeGrad = ctx.createLinearGradient(x, 42, x, 58);
      tubeGrad.addColorStop(0, 'rgba(255, 250, 238, 0.0)');
      tubeGrad.addColorStop(0.5, 'rgba(255, 248, 232, 0.92)');
      tubeGrad.addColorStop(1, 'rgba(255, 250, 238, 0.0)');
      ctx.fillStyle = tubeGrad;
      ctx.fillRect(x + 1, 42, 30, 16);

      // Dark recessed coffer shadow band for realistic chrome, elevator & glass Fresnel edges
      ctx.fillStyle = '#272422';
      ctx.fillRect(x, 62, 32, 26);

      // Warm champagne-gold mezzanine cove LED strip
      ctx.fillStyle = '#ffe9c4';
      ctx.fillRect(x + 2, 58, 28, 5);

      // Lower boutique warm showcase window bounce
      ctx.fillStyle = 'rgba(255, 226, 184, 0.46)';
      ctx.fillRect(x + 3, 98, 26, 18);

      // Soft recessed downlight specular pools
      for (let i = 0; i < 3; i++) {
        const cx = x + i * 10 + 6;
        const cy = 78;
        const rad = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, 5);
        rad.addColorStop(0, 'rgba(255, 253, 245, 0.95)');
        rad.addColorStop(1, 'rgba(255, 247, 230, 0.0)');
        ctx.fillStyle = rad;
        ctx.fillRect(cx - 5, cy - 5, 10, 10);
      }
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
  const beveledBoxGeo = useMemo(() => getSharedRoundedBoxGeo(1, 1, 1, 0.016, 0.016), []);
  return (
    <instancedMesh
      ref={ref}
      args={[beveledBoxGeo, undefined, boxes.length]}
    >
      <meshStandardMaterial
        color={color}
        map={map}
        roughness={roughness}
        metalness={metalness}
        envMapIntensity={opacity === 1 && !glow ? 0.85 : 0.35}
        transparent={opacity < 1}
        opacity={opacity}
        depthWrite={opacity === 1}
        emissive={glow ? color : '#000000'}
        emissiveIntensity={glow}
        toneMapped={glow < 1.5}
      />
    </instancedMesh>
  );
}

type CeilingDisc = [x: number, y: number, z: number, radius: number, height: number];

function ArchitectureCeilingDiscs({
  discs,
  color,
  roughness = 0.25,
  metalness = 0.1,
  glow = 0
}: {
  discs: CeilingDisc[];
  color: string;
  roughness?: number;
  metalness?: number;
  glow?: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const transform = new THREE.Object3D();
    discs.forEach(([x, y, z, radius, height], i) => {
      transform.position.set(x, y, z);
      transform.scale.set(radius, height, radius);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [discs]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, discs.length]}>
      <cylinderGeometry args={[1, 1, 1, 18]} />
      <meshStandardMaterial
        color={color}
        roughness={roughness}
        metalness={metalness}
        emissive={glow ? color : '#000000'}
        emissiveIntensity={glow}
        toneMapped={glow < 1.5}
      />
    </instancedMesh>
  );
}

// ============================================================================
// RESTRUCTURED 108m × 108m GROUND FLOOR BLUEPRINT ARCHITECTURE (TẦNG 1 AEON MALL)
// - UNIFIED FLOOR 2 CEILING SLAB (Y = 4.95m, h = 0.44m -> underside 4.73m, top deck 5.17m):
//   Covers North/South outer shops & corridors, West/East perimeter walkways & entrances,
//   West Hyundai Tucson Car Showcase, West Elevator Protrusion around shaft, East Escalator
//   Landing, and all matrix corridors — ready for Floor 2 shop design!
// - OPEN ATRIUM VOIDS (THÔNG TẦNG): ONLY Central Fountain Plaza/Cross-Hall + Inner Shops
//   adjoining the Cross-Hall (Ô 3 Highlands, Ô 4 Bakery, Ô 7 Watch, Ô 8 Jewelry,
//   Ô 9 Uniqlo, Ô 10 Canifa, and North Half of WinMart Z ∈ [13, 28])!
// - 1.0m Glass Balustrades ("lan can kính cao 1m") + Warm Oak Fascia + Cove LEDs along all void edges!
// ============================================================================
const decks: Box[] = [];
const oak: Box[] = [];
const rail: Box[] = [];
const glass: Box[] = [];
const cove: Box[] = [];
const lamps: Box[] = [];
const gypsumTrim: Box[] = [];
const recessedLedStrips: Box[] = [];
const roundLampBezels: CeilingDisc[] = [];
const roundLampLenses: CeilingDisc[] = [];
const skylightTrusses: Box[] = [];

const FLOOR2_Y = 5.65;
const FLOOR2_H = 0.44; // Thick structural Floor 2 slab (underside Y = 5.43, top deck Y = 5.87)

function addSlabRect(x1: number, x2: number, z1: number, z2: number, y = FLOOR2_Y, h = FLOOR2_H) {
  decks.push([(x1 + x2) * 0.5, y, (z1 + z2) * 0.5, Math.abs(x2 - x1), h, Math.abs(z2 - z1)]);
}

/**
 * Adds a crisp 1.0m glass balustrade + oak slab fascia + brushed metallic-grey handrail
 * + underside warm cove LED along any axis-aligned Floor 2/3 void edge.
 */
function addBalustradeEdge(
  axis: 'x' | 'z',
  fixedCoord: number,
  from: number,
  to: number,
  floorY = FLOOR2_Y,
  slabH = FLOOR2_H
) {
  const minC = Math.min(from, to);
  const maxC = Math.max(from, to);
  const span = maxC - minC;
  if (span < 0.25) return;
  const mid = (minC + maxC) * 0.5;
  const topY = floorY + slabH * 0.5;
  const botY = floorY - slabH * 0.5;
  const glassH = 1.0; // Exact 1.0m glass balustrade height
  const glassY = topY + glassH * 0.5;
  const railTopY = topY + glassH + 0.03;

  // Continuous fascia, top handrail, base shoe & warm underside cove LED
  if (axis === 'x') {
    oak.push([mid, floorY, fixedCoord, span, slabH, 0.14]);
    rail.push([mid, railTopY, fixedCoord, span, 0.055, 0.065]);
    rail.push([mid, topY + 0.04, fixedCoord, span, 0.08, 0.08]);
    cove.push([mid, botY - 0.02, fixedCoord, span, 0.032, 0.07]);
  } else {
    oak.push([fixedCoord, floorY, mid, 0.14, slabH, span]);
    rail.push([fixedCoord, railTopY, mid, 0.065, 0.055, span]);
    rail.push([fixedCoord, topY + 0.04, mid, 0.08, 0.08, span]);
    cove.push([fixedCoord, botY - 0.02, mid, 0.07, 0.032, span]);
  }

  // Segmented 1.0m tempered glass panes + metallic-grey vertical stanchions
  const segCount = Math.max(1, Math.round(span / 3.6));
  const step = span / segCount;
  for (let i = 0; i < segCount; i++) {
    const cMid = minC + (i + 0.5) * step;
    const cPost = minC + i * step;
    if (axis === 'x') {
      glass.push([cMid, glassY, fixedCoord, Math.max(0.15, step - 0.08), glassH, 0.035]);
      rail.push([cPost, glassY, fixedCoord, 0.055, glassH + 0.04, 0.055]);
    } else {
      glass.push([fixedCoord, glassY, cMid, 0.035, glassH, Math.max(0.15, step - 0.08)]);
      rail.push([fixedCoord, glassY, cPost, 0.055, glassH + 0.04, 0.055]);
    }
  }
  // End stanchion
  if (axis === 'x') {
    rail.push([maxC, glassY, fixedCoord, 0.055, glassH + 0.04, 0.055]);
  } else {
    rail.push([fixedCoord, glassY, maxC, 0.055, glassH + 0.04, 0.055]);
  }
}

// ── 1. UNIFIED FLOOR 2 CEILING & DECK SLABS (Y = 5.65m, thickness 0.44m, 126m × 126m Mall with 10m Walkways) ──
// A. North Unified Slab (Z ∈ [-63.1, -28]): North 10m perimeter walkway, BBQ+WC, Lẩu Thái, Pizza & 10m North inter-shop walkway
addSlabRect(-63.1, 63.1, -63.1, -28.0);
// B. South Unified Slab (Z ∈ [+28, +63.1]): South 10m perimeter walkway, Hair Salon, Giày dép & Túi xách, South WinMart & 10m South walkway
addSlabRect(-63.1, 63.1, 28.0, 63.1);
// C. West 10m Perimeter Slab (X ∈ [-63.1, -53.0], Z ∈ [-28, +28]): West Main Entrance, Massage Lounge, ATM & West 10m walkway
addSlabRect(-63.1, -53.0, -28.0, 28.0);
// D. East 10m Perimeter Slab (X ∈ [+53.0, +63.1], Z ∈ [-28, +28]): VinFast Showroom, East Exit & East 10m walkway
addSlabRect(53.0, 63.1, -28.0, 28.0);
// E. West Car-Showcase Slab (X ∈ [-53.0, -28.0], Z ∈ [-13.0, +13.0]): Ceiling above Hyundai Tucson Showroom & West Grand Avenue
addSlabRect(-53.0, -28.0, -13.0, 13.0);
// F. West Elevator Protrusion Slab wrapping Twin Glass Elevator Shaft (X ∈ [-20.85, -16.15], Z ∈ [-2.55, +2.55])
addSlabRect(-28.0, -20.85, -4.4, 4.4);
addSlabRect(-20.85, -16.15, -4.4, -2.55);
addSlabRect(-20.85, -16.15, 2.55, 4.4);
addSlabRect(-16.15, -13.9, -4.4, 4.4);
// G. East Escalator Landing Slab (X ∈ [+30.55, +53.0], Z ∈ [-13.0, +13.0]): Flush with Escalator top landing at X = +30.55
addSlabRect(30.55, 53.0, -13.0, 13.0);
// H. Vertical 10m Inter-Shop Corridor Ceilings (between Inner Shops, forming the spacious 10m walkway grid!)
addSlabRect(-38.0, -28.0, -28.0, -13.0); // West-North 10m corridor (Highlands ↔ Bakery)
addSlabRect(-38.0, -28.0, 13.0, 28.0); // West-South 10m corridor (Uniqlo ↔ Canifa)
addSlabRect(28.0, 38.0, -28.0, -13.0); // East-North 10m corridor (Watch ↔ Kim Dung)
addSlabRect(48.5, 53.0, 13.0, 28.0); // Bridge between WinMart East wall and East 10m walkway

// ── 1B. FLOOR 2 1.0m GLASS BALUSTRADES AROUND EVERY OPEN ATRIUM VOID EDGE ──
// Void 1: Ô 3 Highlands (X ∈ [-53.0, -38.0], Z ∈ [-28.0, -13.0])
addBalustradeEdge('x', -28.0, -53.0, -38.0);
addBalustradeEdge('x', -13.0, -53.0, -38.0);
addBalustradeEdge('z', -53.0, -28.0, -13.0);
addBalustradeEdge('z', -38.0, -28.0, -13.0);

// Void 2: Ô 9 Uniqlo (X ∈ [-53.0, -38.0], Z ∈ [+13.0, +28.0])
addBalustradeEdge('x', 13.0, -53.0, -38.0);
addBalustradeEdge('x', 28.0, -53.0, -38.0);
addBalustradeEdge('z', -53.0, 13.0, 28.0);
addBalustradeEdge('z', -38.0, 13.0, 28.0);

// Void 3: Ô 8 Kim Dung Jewelry (X ∈ [+38.0, +53.0], Z ∈ [-28.0, -13.0])
addBalustradeEdge('x', -28.0, 38.0, 53.0);
addBalustradeEdge('x', -13.0, 38.0, 53.0);
addBalustradeEdge('z', 38.0, -28.0, -13.0);
addBalustradeEdge('z', 53.0, -28.0, -13.0);

// Void 4: Main Central Cross-Atrium + Ô 4 Bakery + Ô 7 Watch + Ô 10 Canifa + North Half of WinMart
addBalustradeEdge('x', -28.0, -28.0, 28.0);
addBalustradeEdge('z', -28.0, -28.0, -4.4);
addBalustradeEdge('x', -4.4, -28.0, -13.9);
addBalustradeEdge('z', -13.9, -4.4, 4.4);
addBalustradeEdge('x', 4.4, -28.0, -13.9);
addBalustradeEdge('z', -28.0, 4.4, 28.0);
addBalustradeEdge('x', 28.0, -28.0, 48.5);
addBalustradeEdge('z', 48.5, 13.0, 28.0);
addBalustradeEdge('x', 13.0, 30.55, 48.5);
addBalustradeEdge('z', 30.55, 2.65, 13.0);
addBalustradeEdge('z', 30.55, -13.0, -2.65);
addBalustradeEdge('x', -13.0, 28.0, 30.55);
addBalustradeEdge('z', 28.0, -28.0, -13.0);

// ── 1C. BRIGHT GYPSUM PLASTER COFFERS, RECESSED LINEAR LEDs & CIRCULAR DOWNLIGHTS ON FLOOR 2 UNDERSIDE ──
const ceilUndersideY = FLOOR2_Y - FLOOR2_H * 0.5; // Y = 5.43m
const gypsumY = ceilUndersideY - 0.042;
const recessedLedY = ceilUndersideY - 0.016;
const bezelY = ceilUndersideY - 0.012;
const lensY = ceilUndersideY - 0.022;

function addRoundCeilingLight(x: number, z: number, radius = 0.24) {
  roundLampBezels.push([x, bezelY, z, radius + 0.055, 0.022]);
  roundLampLenses.push([x, lensY, z, radius, 0.016]);
}

/**
 * Adds a sculpted rectangular gypsum plaster ceiling coffer frame ("hoa văn thạch cao")
 * with glowing linear LED strips tucked cleanly inside its perimeter groove!
 */
function addGypsumCofferBay(cx: number, cz: number, w: number, d: number) {
  const frameT = 0.22;
  const frameH = 0.08;
  const halfW = w * 0.5;
  const halfD = d * 0.5;
  gypsumTrim.push([cx, gypsumY, cz - halfD, w + frameT, frameH, frameT]);
  gypsumTrim.push([cx, gypsumY, cz + halfD, w + frameT, frameH, frameT]);
  gypsumTrim.push([cx - halfW, gypsumY, cz, frameT, frameH, Math.max(0.2, d - frameT)]);
  gypsumTrim.push([cx + halfW, gypsumY, cz, frameT, frameH, Math.max(0.2, d - frameT)]);

  const ledInset = frameT * 0.62;
  const ledW = Math.max(0.4, w - ledInset * 2);
  const ledD = Math.max(0.4, d - ledInset * 2);
  const ledT = 0.072;
  recessedLedStrips.push([cx, recessedLedY, cz - halfD + ledInset, ledW, 0.024, ledT]);
  recessedLedStrips.push([cx, recessedLedY, cz + halfD - ledInset, ledW, 0.024, ledT]);
  recessedLedStrips.push([cx - halfW + ledInset, recessedLedY, cz, ledT, 0.024, ledD]);
  recessedLedStrips.push([cx + halfW - ledInset, recessedLedY, cz, ledT, 0.024, ledD]);
}

// 1) North & South 10m outer perimeter corridors (Z = ±58.0, width 10m)
// Dense crisp white round recessed LED downlights (center row + twin flanking rows) for even supermarket brightness!
for (let x = -50.0; x <= 50.0; x += 12.5) {
  addGypsumCofferBay(x, -58.0, 10.2, 4.2);
  addGypsumCofferBay(x, 58.0, 10.2, 4.2);
  for (const dx of [-3.6, -1.2, 1.2, 3.6]) {
    addRoundCeilingLight(x + dx, -58.0, 0.25);
    addRoundCeilingLight(x + dx, 58.0, 0.25);
  }
}
for (let x = -54.0; x <= 54.0; x += 4.5) {
  addRoundCeilingLight(x, -54.8, 0.22);
  addRoundCeilingLight(x, -61.0, 0.22);
  addRoundCeilingLight(x, 54.8, 0.22);
  addRoundCeilingLight(x, 61.0, 0.22);
}

// 2) North & South 10m inter-shop horizontal corridors (Z = ±33.0, width 10m!)
for (let x = -48.0; x <= 48.0; x += 12.0) {
  addGypsumCofferBay(x, -33.0, 9.6, 4.2);
  addGypsumCofferBay(x, 33.0, 9.6, 4.2);
  for (const dx of [-3.4, -1.15, 1.15, 3.4]) {
    addRoundCeilingLight(x + dx, -33.0, 0.25);
    addRoundCeilingLight(x + dx, 33.0, 0.25);
  }
}
for (let x = -52.0; x <= 52.0; x += 4.0) {
  addRoundCeilingLight(x, -30.0, 0.22);
  addRoundCeilingLight(x, -36.0, 0.22);
  addRoundCeilingLight(x, 30.0, 0.22);
  addRoundCeilingLight(x, 36.0, 0.22);
}

// 3) West & East 10m perimeter walkways (X = ±58.0, width 10m)
for (let z = -44.0; z <= 44.0; z += 11.0) {
  addGypsumCofferBay(-58.0, z, 4.2, 9.0);
  addGypsumCofferBay(58.0, z, 4.2, 9.0);
  for (const dz of [-3.0, 0.0, 3.0]) {
    addRoundCeilingLight(-58.0, z + dz, 0.25);
    addRoundCeilingLight(58.0, z + dz, 0.25);
  }
}
for (let z = -52.0; z <= 52.0; z += 4.5) {
  addRoundCeilingLight(-54.8, z, 0.22);
  addRoundCeilingLight(-61.0, z, 0.22);
  addRoundCeilingLight(54.8, z, 0.22);
  addRoundCeilingLight(61.0, z, 0.22);
}
for (const cz of [-58.0, -52.5, 52.5, 58.0]) {
  addRoundCeilingLight(-58.0, cz, 0.25);
  addRoundCeilingLight(58.0, cz, 0.25);
}

// 3B) Additional Ceiling White Round LED Grid over North & South Outer Retail Zones (Z = ±45.5)
for (let x = -48.0; x <= 48.0; x += 6.0) {
  for (const rz of [-49.5, -45.5, -41.5, 41.5, 45.5, 49.5]) {
    addRoundCeilingLight(x, rz, 0.23);
  }
}

// 4) Hyundai Tucson Car Showcase Ceiling (X ∈ [-53.0, -28.0], Z ∈ [-13.0, +13.0])
// Outer bay edges: x = -50.3 / -30.7, z = ±9.8. Inner bay edges: x = -45.4 / -35.6, z = ±5.2.
addGypsumCofferBay(-40.5, 0.0, 19.6, 19.6);
addGypsumCofferBay(-40.5, 0.0, 9.8, 10.4);
// Inner bay downlights (clearance >= 2.2m from inner LED border)
addRoundCeilingLight(-40.5, 0.0, 0.27);
for (const cx of [-42.9, -38.1]) {
  for (const cz of [-2.6, 2.6]) {
    addRoundCeilingLight(cx, cz, 0.27);
  }
}
// Outer ring downlights centered cleanly between inner & outer LED frames (clearance >= 2.1m!)
for (const cz of [-7.5, -2.5, 2.5, 7.5]) {
  addRoundCeilingLight(-47.85, cz, 0.26);
  addRoundCeilingLight(-33.15, cz, 0.26);
}
for (const cx of [-43.2, -40.5, -37.8]) {
  addRoundCeilingLight(cx, -7.5, 0.26);
  addRoundCeilingLight(cx, 7.5, 0.26);
}

// 5) East Escalator Landing Ceiling (X ∈ [+30.55, +53.0], Z ∈ [-13.0, +13.0])
// Bays at (41.8, ±7.8, 16.5, 7.2) -> X edges 33.55 / 50.05, Z edges ±4.2 / ±11.4.
addGypsumCofferBay(41.8, -7.8, 16.5, 7.2);
addGypsumCofferBay(41.8, 7.8, 16.5, 7.2);
for (const cx of [36.3, 40.0, 43.6, 47.3]) {
  addRoundCeilingLight(cx, -7.8, 0.25);
  addRoundCeilingLight(cx, 7.8, 0.25);
}
for (const cx of [36.3, 41.8, 47.3]) {
  addRoundCeilingLight(cx, 0.0, 0.25);
}

// 6) West Elevator Protrusion Ceiling & 10m Vertical Inter-Shop Corridors (X = ±33.0)
for (const ex of [-25.6, -22.8, -15.0]) {
  addRoundCeilingLight(ex, -2.8, 0.22);
  addRoundCeilingLight(ex, 2.8, 0.22);
}
// Vertical corridor bays at z = ±20.5 (w = 4.4, d = 11.8 -> Z edges ±14.6 / ±26.4)
addGypsumCofferBay(-33.0, -20.5, 4.4, 11.8);
addGypsumCofferBay(33.0, -20.5, 4.4, 11.8);
for (const vz of [-23.5, -20.5, -17.5]) {
  addRoundCeilingLight(-33.0, vz, 0.25);
  addRoundCeilingLight(33.0, vz, 0.25);
}
addGypsumCofferBay(-33.0, 20.5, 4.4, 11.8);
for (const vz of [17.5, 20.5, 23.5]) {
  addRoundCeilingLight(-33.0, vz, 0.25);
}

// ── 2. FLOOR 3 PERIMETER BALCONY RING (Y = 10.65m, 6m wide perimeter gallery framing soaring skylight) ──
const FLOOR3_Y = 10.65;
const FLOOR3_H = 0.40;
addSlabRect(-63.1, 63.1, -63.1, -57.0, FLOOR3_Y, FLOOR3_H);
addSlabRect(-63.1, 63.1, 57.0, 63.1, FLOOR3_Y, FLOOR3_H);
addSlabRect(-63.1, -57.0, -57.0, 57.0, FLOOR3_Y, FLOOR3_H);
addSlabRect(57.0, 63.1, -57.0, 57.0, FLOOR3_Y, FLOOR3_H);
addBalustradeEdge('x', -57.0, -57.0, 57.0, FLOOR3_Y, FLOOR3_H);
addBalustradeEdge('x', 57.0, -57.0, 57.0, FLOOR3_Y, FLOOR3_H);
addBalustradeEdge('z', -57.0, -57.0, 57.0, FLOOR3_Y, FLOOR3_H);
addBalustradeEdge('z', 57.0, -57.0, 57.0, FLOOR3_Y, FLOOR3_H);

// 4. High Soaring Y = 18.2m Skylight Roof Steel Truss Grid (pushed well above Floor 2/3 flight space!)
for (let t = -56; t <= 56; t += 8) {
  skylightTrusses.push([0, 18.02, t, 126.0, 0.26, 0.18]);
  skylightTrusses.push([t, 18.02, 0, 0.18, 0.26, 126.0]);
}

// Separate Floor 2 vs Floor 3 balustrade arrays for Floor-Aware LOD (simplify opposite floor!)
const floor2Oak = oak.filter((b) => b[1] < 8.0);
const floor3Oak = oak.filter((b) => b[1] >= 8.0);
const floor2Rail = rail.filter((b) => b[1] < 8.0);
const floor3Rail = rail.filter((b) => b[1] >= 8.0);
const floor2Glass = glass.filter((b) => b[1] < 8.0);
const floor3Glass = glass.filter((b) => b[1] >= 8.0);
const floor2Cove = cove.filter((b) => b[1] < 8.0);
const floor3Cove = cove.filter((b) => b[1] >= 8.0);

// Pre-allocated scratch helpers for zero-GC LED animation
const _ledObj = new THREE.Object3D();
const _ledColor = new THREE.Color();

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

  return tex;
}

export function AeonMallChasingLedSign({
  position,
  rotation = [0, 0, 0],
  width = 9.24,
  height = 1.22,
  depth = 0.18,
  doubleSided = false
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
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

  const perimeterBulbs = useMemo(() => {
    const mx = width * 0.5 - 0.10;
    const my = height * 0.5 - 0.09;
    const step = 0.26;
    const pts: Array<[number, number]> = [];

    const nx = Math.max(6, Math.round((mx * 2) / step));
    for (let i = 0; i < nx; i++) {
      pts.push([-mx + (i / nx) * (mx * 2), my]);
    }
    const ny = Math.max(3, Math.round((my * 2) / step));
    for (let i = 0; i < ny; i++) {
      pts.push([mx, my - (i / ny) * (my * 2)]);
    }
    for (let i = 0; i < nx; i++) {
      pts.push([mx - (i / nx) * (mx * 2), -my]);
    }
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
    <group position={position} rotation={rotation} name="aeonMallChasingLedSign">
      <mesh castShadow>
        <boxGeometry args={[width + 0.08, height + 0.08, depth - 0.02]} />
        <meshStandardMaterial color="#d8dde6" roughness={0.22} metalness={0.86} />
      </mesh>
      <mesh>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color="#a8117e" roughness={0.28} metalness={0.10} />
      </mesh>
      <mesh position={[0, 0, depth * 0.5 + 0.008]}>
        <planeGeometry args={[width - 0.06, height - 0.06]} />
        <meshBasicMaterial map={signTex} toneMapped={false} />
      </mesh>
      {doubleSided && (
        <mesh position={[0, 0, -(depth * 0.5 + 0.008)]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[width - 0.06, height - 0.06]} />
          <meshBasicMaterial map={signTex} toneMapped={false} />
        </mesh>
      )}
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
    ctx.moveTo(256, 470);
    ctx.bezierCurveTo(188, 430, 82, 345, 78, 224);
    ctx.bezierCurveTo(74, 128, 162, 54, 256, 28);
    ctx.bezierCurveTo(350, 54, 438, 128, 434, 224);
    ctx.bezierCurveTo(430, 345, 324, 430, 256, 470);
    ctx.closePath();
  };

  traceLeafShape(aCtx);
  aCtx.fillStyle = '#ffffff';
  aCtx.fill();
  aCtx.fillRect(249, 464, 14, 44);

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

  traceLeafShape(cCtx);
  cCtx.strokeStyle = 'rgba(24, 54, 28, 0.55)';
  cCtx.lineWidth = 14;
  cCtx.stroke();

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

  cCtx.fillStyle = '#5e7e42';
  cCtx.fillRect(249, 464, 14, 44);

  const colorMap = new THREE.CanvasTexture(cCan);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 4;

  const alphaMap = new THREE.CanvasTexture(aCan);
  alphaMap.colorSpace = THREE.NoColorSpace;

  const bumpMap = new THREE.CanvasTexture(bCan);
  bumpMap.colorSpace = THREE.NoColorSpace;

  const geo = new THREE.PlaneGeometry(0.24, 0.38, 4, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = (y + 0.19) / 0.38;
    const zOut = u * 0.38;
    const yArch = Math.sin(u * Math.PI * 0.85) * 0.068 - u * u * 0.082 + Math.abs(x) * 0.16;
    pos.setXYZ(i, x, yArch, zOut);
  }
  geo.computeVertexNormals();

  markSharedGpuAsset(colorMap);
  markSharedGpuAsset(alphaMap);
  markSharedGpuAsset(bumpMap);
  markSharedGpuAsset(geo);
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
  const [isNearDetail, setIsNearDetail] = useState(false);
  const nearRef = useRef(false);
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

    if (prop && plantRootRef.current) {
      if (prop.knocked) {
        prop.x += prop.vx * dt;
        prop.z += prop.vz * dt;
        prop.x = THREE.MathUtils.clamp(prop.x, -61.5, 61.5);
        prop.z = THREE.MathUtils.clamp(prop.z, -61.5, 61.5);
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
    const near = dx * dx + dz * dz < 16.0 * 16.0;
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
      const tier = Math.floor(i / 6);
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
      <mesh position={[0, 0.24, 0]} castShadow={isNearDetail} receiveShadow>
        <cylinderGeometry args={[0.27, 0.195, 0.48, isNearDetail ? 24 : 10]} />
        <meshStandardMaterial map={stonePotMap} color="#ffffff" roughness={0.62} metalness={0.08} />
      </mesh>
      {/* Dark black organic soil bed & root-collar earth mound always visible under trunk at all LOD distances */}
      <mesh position={[0, 0.481, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.254, isNearDetail ? 20 : 10]} />
        <meshStandardMaterial color="#17110c" roughness={0.96} />
      </mesh>
      <mesh position={[0, 0.488, 0]}>
        <cylinderGeometry args={[0.068, 0.145, 0.024, isNearDetail ? 14 : 8]} />
        <meshStandardMaterial color="#110c08" roughness={0.98} />
      </mesh>
      {isNearDetail && (
        <mesh position={[0, 0.478, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.268, 0.024, 10, 24]} />
          <meshStandardMaterial color="#353a44" roughness={0.54} metalness={0.14} />
        </mesh>
      )}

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
 * Architectural Potted Plants placed snugly against shop edges & corners along all
 * 10m perimeter walkways and 10m inter-shop corridors (leaving every walkway center open & clear;
 * all registered in liveCarState.dynamicProps so the Hyundai Tucson can smash & topple them!).
 */
const ATRIUM_POTTED_PLANTS: Array<{
  pos: [number, number, number];
  scale: number;
  seed: number;
}> = [
  // North perimeter walkway — snug along North corners/edges of BBQ, WC, Lẩu Thái & Pizza (Z = -53.68)
  { pos: [-46.1, 0, -53.68], scale: 1.06, seed: 1 },
  { pos: [-13.4, 0, -53.68], scale: 1.04, seed: 2 },
  { pos: [13.4, 0, -53.68], scale: 1.06, seed: 3 },
  { pos: [27.6, 0, -53.68], scale: 1.06, seed: 4 },
  { pos: [38.4, 0, -53.68], scale: 1.06, seed: 11 },
  { pos: [52.6, 0, -53.68], scale: 1.06, seed: 12 },

  // West perimeter walkway — snug along West corners/edges of Highlands, Uniqlo & Beauty Salon (X = -53.68)
  { pos: [-53.68, 0, -27.5], scale: 1.06, seed: 9 },
  { pos: [-53.68, 0, -13.5], scale: 1.06, seed: 10 },
  { pos: [-53.68, 0, 13.5], scale: 1.06, seed: 13 },
  { pos: [-53.68, 0, 27.5], scale: 1.06, seed: 14 },
  { pos: [-53.68, 0, 38.5], scale: 1.06, seed: 15 },
  { pos: [-53.68, 0, 52.5], scale: 1.06, seed: 16 },

  // South perimeter walkway — snug along South corners/edges of Beauty Salon, Giày dép & WinMart
  { pos: [-38.4, 0, 53.68], scale: 1.06, seed: 5 },
  { pos: [-27.6, 0, 53.68], scale: 1.06, seed: 6 },
  { pos: [-13.4, 0, 53.68], scale: 1.06, seed: 17 },
  { pos: [13.6, 0, 49.18], scale: 1.06, seed: 18 },
  { pos: [48.1, 0, 49.18], scale: 1.06, seed: 29 },

  // East perimeter walkway — snug along East corners/edges of Pizza, Kim Dung Jewelry & WinMart
  { pos: [53.68, 0, -38.5], scale: 1.06, seed: 30 },
  { pos: [53.68, 0, -27.5], scale: 1.06, seed: 31 },
  { pos: [53.68, 0, -13.5], scale: 1.06, seed: 32 },
  { pos: [49.18, 0, 13.6], scale: 1.06, seed: 33 },
  { pos: [49.18, 0, 31.5], scale: 1.06, seed: 34 },

  // Inter-shop corridors — tucked tightly at shop corners (never blocking the center of 10m corridors!)
  { pos: [-37.32, 0, -27.4], scale: 1.04, seed: 19 },
  { pos: [-28.68, 0, -13.6], scale: 1.04, seed: 20 },
  { pos: [-46.85, 0, -38.5], scale: 1.04, seed: 25 },
  { pos: [28.68, 0, -27.4], scale: 1.04, seed: 21 },
  { pos: [37.32, 0, -13.6], scale: 1.04, seed: 22 },
  { pos: [28.68, 0, -38.5], scale: 1.04, seed: 26 },
  { pos: [37.32, 0, -38.5], scale: 1.04, seed: 28 },
  { pos: [-37.32, 0, 13.6], scale: 1.04, seed: 23 },
  { pos: [-28.68, 0, 27.4], scale: 1.04, seed: 24 },
  { pos: [-37.32, 0, 38.5], scale: 1.04, seed: 27 },
  { pos: [-28.68, 0, 38.5], scale: 1.04, seed: 35 },
  { pos: [-12.35, 0, -27.4], scale: 1.02, seed: 36 },
  { pos: [12.35, 0, -27.4], scale: 1.02, seed: 37 },
  { pos: [-12.35, 0, 27.4], scale: 1.02, seed: 38 },

  // Snugly beside the Floor 2 Escalator Bridge metallic-grey steel columns
  { pos: [40.6, 0, -3.72], scale: 1.02, seed: 7 },
  { pos: [40.6, 0, 3.72], scale: 1.02, seed: 8 }
];

interface CorridorArtSpec {
  pos: [number, number, number];
  rotY: number;
  width: number;
  height: number;
  imageUrl: string;
}

const CORRIDOR_GALLERY_PAINTINGS: CorridorArtSpec[] = [
  // North 10m perimeter wall gallery (Z = -62.78, facing +Z)
  { pos: [-44.0, 2.55, -62.78], rotY: 0, width: 3.4, height: 2.1, imageUrl: PHOTO_ASSETS.bbqHotpot },
  { pos: [-22.0, 2.55, -62.78], rotY: 0, width: 3.4, height: 2.1, imageUrl: PHOTO_ASSETS.highlandsCoffee },
  { pos: [22.0, 2.55, -62.78], rotY: 0, width: 3.4, height: 2.1, imageUrl: PHOTO_ASSETS.pizzaPasta },
  { pos: [44.0, 2.55, -62.78], rotY: 0, width: 3.4, height: 2.1, imageUrl: PHOTO_ASSETS.jewelryDiamond },
  // South 10m perimeter wall gallery (Z = +62.78, facing -Z)
  { pos: [-44.0, 2.55, 62.78], rotY: Math.PI, width: 3.4, height: 2.1, imageUrl: PHOTO_ASSETS.hairSalon },
  { pos: [-22.0, 2.55, 62.78], rotY: Math.PI, width: 3.4, height: 2.1, imageUrl: PHOTO_ASSETS.vascaraLuxury },
  { pos: [22.0, 2.55, 62.78], rotY: Math.PI, width: 3.4, height: 2.1, imageUrl: PHOTO_ASSETS.uniqloLightbox },
  { pos: [44.0, 2.55, 62.78], rotY: Math.PI, width: 3.4, height: 2.1, imageUrl: PHOTO_ASSETS.canifaLookbook },
  // West 10m perimeter wall gallery (X = -62.78, facing +X)
  { pos: [-62.78, 2.55, -42.0], rotY: Math.PI / 2, width: 3.2, height: 2.0, imageUrl: PHOTO_ASSETS.bakeryGelato },
  { pos: [-62.78, 2.55, 42.0], rotY: Math.PI / 2, width: 3.2, height: 2.0, imageUrl: PHOTO_ASSETS.uniqloTotem },
  // East 10m perimeter wall gallery (X = +62.78, facing -X)
  { pos: [62.78, 2.55, -42.0], rotY: -Math.PI / 2, width: 3.2, height: 2.0, imageUrl: PHOTO_ASSETS.watchEyewear },
  { pos: [62.78, 2.55, 24.0], rotY: -Math.PI / 2, width: 3.2, height: 2.0, imageUrl: PHOTO_ASSETS.canifaSale },
  { pos: [62.78, 2.55, 44.0], rotY: -Math.PI / 2, width: 3.2, height: 2.0, imageUrl: PHOTO_ASSETS.vascaraLuxury }
];

function CorridorSconcePainting({ spec }: { spec: CorridorArtSpec }) {
  const tex = useStreamingPosterTexture(
    spec.imageUrl,
    spec.pos[0],
    spec.pos[1],
    spec.pos[2],
    1,
    '#d9cfc2'
  );
  const sconceW = Math.min(1.65, spec.width * 0.56);
  const sconceY = spec.height * 0.5 + 0.24;

  return (
    <group position={spec.pos} rotation={[0, spec.rotY, 0]}>
      {/* Warm brushed champagne-gold gallery frame */}
      <mesh position={[0, 0, 0.03]}>
        <boxGeometry args={[spec.width + 0.16, spec.height + 0.16, 0.06]} />
        <meshStandardMaterial color="#c8a86b" roughness={0.28} metalness={0.76} />
      </mesh>
      {/* Crisp ivory matting border */}
      <mesh position={[0, 0, 0.062]}>
        <planeGeometry args={[spec.width + 0.05, spec.height + 0.05]} />
        <meshStandardMaterial color="#f8f5ef" roughness={0.62} />
      </mesh>
      {/* Illuminated architectural print art canvas with subtle procedural roughness & bump */}
      <mesh position={[0, 0, 0.068]}>
        <planeGeometry args={[spec.width - 0.14, spec.height - 0.14]} />
        <meshStandardMaterial
          map={tex}
          roughnessMap={getSharedArchitecturalPanelSurfaceMap()}
          bumpMap={getSharedArchitecturalPanelSurfaceMap()}
          bumpScale={0.0045}
          color="#ffffff"
          emissive="#fff6e0"
          emissiveMap={tex}
          emissiveIntensity={0.22}
          roughness={0.38}
          metalness={0.03}
          envMapIntensity={0.75}
        />
      </mesh>
      {/* Warm brass picture-light wall sconce illuminating the painting from above */}
      <group position={[0, sconceY, 0.02]}>
        <mesh position={[0, 0, 0.02]}>
          <boxGeometry args={[0.26, 0.08, 0.04]} />
          <meshStandardMaterial color="#c8a86b" roughness={0.26} metalness={0.82} />
        </mesh>
        {([-0.08, 0.08] as const).map((ax, i) => (
          <mesh key={i} position={[ax, 0.01, 0.14]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.24, 8]} />
            <meshStandardMaterial color="#c8a86b" roughness={0.26} metalness={0.82} />
          </mesh>
        ))}
        <mesh position={[0, 0.02, 0.26]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.026, 0.026, sconceW, 12]} />
          <meshStandardMaterial color="#d4b472" roughness={0.24} metalness={0.84} />
        </mesh>
        <mesh position={[0, -0.004, 0.255]}>
          <boxGeometry args={[sconceW - 0.08, 0.018, 0.032]} />
          <meshStandardMaterial color="#fff8e1" emissive="#ffd97d" emissiveIntensity={3.0} toneMapped={false} />
        </mesh>
        {/* Soft warm downwash light cone glow across upper half of painting */}
        <mesh position={[0, -spec.height * 0.28, 0.055]}>
          <planeGeometry args={[spec.width * 0.96, spec.height * 0.62]} />
          <meshBasicMaterial
            color="#ffefc2"
            transparent
            opacity={0.065}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      </group>
    </group>
  );
}

// Expanded +3m vehicle showroom bounds & West service zone bounds for 20m spatial streaming
const TUCSON_EXPANDED_BOUNDS = { minX: -45.5, maxX: -25.5, minZ: -8.5, maxZ: 8.5 };
const VINFAST_EXPANDED_BOUNDS = { minX: 38.0, maxX: 53.0, minZ: -11.5, maxZ: 11.5 };
const MASSAGE_ZONE_BOUNDS = { minX: -62.2, maxX: -58.5, minZ: -21.0, maxZ: -9.0 };
const ATM_ZONE_BOUNDS = { minX: -62.4, maxX: -58.5, minZ: 9.0, maxZ: 21.0 };

/** Lightweight distant basic silhouette for Hyundai Tucson showroom (>20m or other floor). */
function TucsonBasicShowroomShell() {
  return (
    <group name="tucson-basic-shell" position={[-35.5, 0, 0.35]}>
      <mesh position={[0, 0.04, 0]}>
        <boxGeometry args={[12.5, 0.08, 9.2]} />
        <meshBasicMaterial color="#d4d8df" />
      </mesh>
      <mesh position={[0, 1.55, -4.3]}>
        <boxGeometry args={[7.8, 3.0, 0.28]} />
        <meshBasicMaterial color="#162d54" />
      </mesh>
      {/* Basic SUV body silhouette */}
      <mesh position={[0, 0.72, 0.4]}>
        <boxGeometry args={[4.5, 0.78, 1.85]} />
        <meshBasicMaterial color="#e8edf3" />
      </mesh>
      <mesh position={[-0.25, 1.28, 0.4]}>
        <boxGeometry args={[2.55, 0.52, 1.62]} />
        <meshBasicMaterial color="#273244" />
      </mesh>
    </group>
  );
}

/** Lightweight distant basic silhouette for VinFast electric scooter showroom (>20m or other floor). */
function VinFastBasicShowroomShell() {
  return (
    <group name="vinfast-basic-shell" position={[46.6, 0, 0]}>
      <mesh position={[0, 0.04, 0]}>
        <boxGeometry args={[7.8, 0.08, 14.5]} />
        <meshBasicMaterial color="#d9dde4" />
      </mesh>
      <mesh position={[3.6, 1.8, 0]}>
        <boxGeometry args={[0.26, 3.5, 11.2]} />
        <meshBasicMaterial color="#27374d" />
      </mesh>
      {([-3.8, 0, 3.8] as const).map((sz) => (
        <mesh key={sz} position={[-0.6, 0.62, sz]}>
          <boxGeometry args={[1.7, 0.92, 0.65]} />
          <meshBasicMaterial color={sz === 0 ? '#dc2626' : sz < 0 ? '#e5e7eb' : '#1d4ed8'} />
        </mesh>
      ))}
    </group>
  );
}

/** Lightweight distant basic silhouette for West Massage Lounge (>20m or other floor). */
function MassageLoungeBasicShell() {
  return (
    <group name="massage-lounge-basic-shell" position={[-60.6, 0, -15.1]}>
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.25, 11.2]} />
        <meshBasicMaterial color="#e6dfd5" />
      </mesh>
      {([-4.2, -2.1, 0, 2.1, 4.2] as const).map((dz) => (
        <mesh key={dz} position={[0, 0.56, dz]}>
          <boxGeometry args={[1.1, 1.05, 0.85]} />
          <meshBasicMaterial color="#6d5d53" />
        </mesh>
      ))}
    </group>
  );
}

/** Lightweight distant basic silhouette for ATM Cash Corner (>20m or other floor). */
function AtmCornerBasicShell() {
  return (
    <group name="atm-corner-basic-shell" position={[-61.6, 0, 15.0]}>
      <mesh position={[0, 1.45, 0]}>
        <boxGeometry args={[1.1, 2.85, 9.6]} />
        <meshBasicMaterial color="#1e4d3d" />
      </mesh>
      <mesh position={[0.58, 2.55, 0]}>
        <boxGeometry args={[0.14, 0.52, 9.2]} />
        <meshBasicMaterial color="#0f766e" />
      </mesh>
    </group>
  );
}

export function AtriumArchitecture({
  env,
  isActiveZone = true
}: {
  env: THREE.Texture;
  isActiveZone?: boolean;
}) {
  const oakMap = useMemo(createOakPanel, []);
  const stonePotMap = useMemo(createDarkPatternedStonePotTexture, []);
  const activeFloor = useActiveMallFloor();
  const carBoardingState = useGameStore((s) => s.carBoardingState);
  const hasCarKey = useGameStore((s) => s.hasCarKey);
  const isRidingScooter = useGameStore((s) => s.isRidingScooter);
  const vinFastUnlocked = useGameStore((s) => s.vinFastUnlocked);
  const vinFastPurchasedColor = useGameStore((s) => s.vinFastPurchasedColor);
  const seatedMassageChairId = useGameStore((s) => s.seatedMassageChairId);

  useEffect(
    () => () => {
      oakMap.dispose();
      stonePotMap.dispose();
    },
    [oakMap, stonePotMap]
  );

  return (
    <group name="atriumArchitecture">
      {/* 1. UNIFIED FLOOR 2 CEILING SLAB & FLOOR 3 PERIMETER GALLERY + FLOOR-AWARE BALUSTRADES */}
      <group name="floor2-ceiling-slabs">
        {decks.map(([x, y, z, w, h, d], idx) => (
          <mesh
            key={`deck-slab-${idx}`}
            name={`floor2-ceiling-slab-${idx}`}
            position={[x, y, z]}
            receiveShadow
          >
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial
              color="#faf5ed"
              emissive="#f5ecdd"
              emissiveIntensity={0.25}
              roughness={0.48}
              metalness={0.02}
            />
          </mesh>
        ))}
        {/* Floor 1 ceiling coffers, recessed LED channels & dense crisp white round LED downlights */}
        {activeFloor === 1 && (
          <>
            <ArchitectureBoxes boxes={gypsumTrim} color="#ffffff" roughness={0.38} glow={0.16} />
            <ArchitectureBoxes boxes={recessedLedStrips} color="#fff7e6" glow={2.35} />
            <ArchitectureCeilingDiscs discs={roundLampBezels} color="#e2e8f0" roughness={0.28} metalness={0.55} />
            <ArchitectureCeilingDiscs discs={roundLampLenses} color="#ffffff" glow={3.15} />
          </>
        )}
      </group>
      {/* Floor 2 void balustrade (visible from Floor 1 & Floor 2) */}
      <ArchitectureBoxes boxes={floor2Oak} color="#ffffff" map={oakMap} roughness={0.44} />
      <ArchitectureBoxes boxes={floor2Rail} color="#c5cfdb" metalness={0.88} roughness={0.18} />
      <ArchitectureBoxes boxes={floor2Glass} color="#a3cbc7" roughness={0.10} opacity={0.28} />
      <ArchitectureBoxes boxes={floor2Cove} color="#ffd59e" glow={1.95} />

      {/* Floor 3 upper gallery balustrade details: simplified on Floor 1, full detail when ascending to Floor 2! */}
      {activeFloor === 2 && (
        <>
          <ArchitectureBoxes boxes={floor3Oak} color="#ffffff" map={oakMap} roughness={0.44} />
          <ArchitectureBoxes boxes={floor3Rail} color="#c5cfdb" metalness={0.88} roughness={0.18} />
          <ArchitectureBoxes boxes={floor3Glass} color="#a3cbc7" roughness={0.10} opacity={0.28} />
          <ArchitectureBoxes boxes={floor3Cove} color="#ffd59e" glow={1.95} />
        </>
      )}
      {lamps.length > 0 && <ArchitectureBoxes boxes={lamps} color="#fff2db" glow={2.4} />}

      {/* 4. HIGH SOARING 18.4m SKYLIGHT & SOFT WIDE-DIFFUSED CEILING BAYS (never glares on Floor 2/3 flying riders!) */}
      <group name="atrium-skylight-roof">
        {activeFloor === 2 && (
          <ArchitectureBoxes boxes={skylightTrusses} color="#cbc4ba" metalness={0.32} roughness={0.38} />
        )}
        <mesh position={[0, 18.42, 0]}>
          <boxGeometry args={[126.8, 0.24, 126.8]} />
          <meshStandardMaterial color="#f5f0e8" roughness={0.72} />
        </mesh>
        {/* Soft wide-diffused sky-diffuser bays placed high at Y=18.12m */}
        {([-40, -20, 0, 20, 40] as const).map((cz) => (
          <mesh key={`sky-bay-${cz}`} position={[0, 18.12, cz]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[104, 11.5]} />
            <meshStandardMaterial
              color="#fffdf8"
              emissive="#fff6e6"
              emissiveIntensity={0.68}
              roughness={0.38}
            />
          </mesh>
        ))}
      </group>

      {/* 5. CENTRAL ATRIUM LANDMARKS: Fountain + 6 Benches + 6 Young Women, Glass Elevator, Dual Escalators */}
      <CentralAtriumFeatures />

      {/* 6. ALL 7 NEW BLUEPRINT SHOPS */}
      <BlueprintNewShops />
      <RelocatedShopsGlassEnclosures />

      {/* 6B. CORRIDOR GALLERY FRAMED PAINTINGS ILLUMINATED BY WARM WALL PICTURE-LIGHT SCONCES */}
      <group name="corridor-gallery-paintings-and-sconces">
        {CORRIDOR_GALLERY_PAINTINGS.map((spec, idx) => (
          <CorridorSconcePainting key={`corr-art-${idx}`} spec={spec} />
        ))}
      </group>

      {/* 7. HYUNDAI TUCSON SHOWROOM PAVILION & DRIVABLE SUV (Expanded +3m zone streaming!) */}
      <ShopZoneStreamGroup
        name="zone-tucson-showroom"
        bounds={TUCSON_EXPANDED_BOUNDS}
        floor={1}
        forceFullDetail={carBoardingState !== 'outside' || hasCarKey}
        basicShell={<TucsonBasicShowroomShell />}
      >
        <HyundaiTucsonShowroomAndVehicle env={env} isActiveZone={isActiveZone} />
      </ShopZoneStreamGroup>

      {/* 8. VINFAST ELECTRIC MOTORBIKE SHOWROOM PAVILION (Expanded +3m zone streaming!) */}
      <ShopZoneStreamGroup
        name="zone-vinfast-showroom"
        bounds={VINFAST_EXPANDED_BOUNDS}
        floor={1}
        forceFullDetail={isRidingScooter || vinFastUnlocked || Boolean(vinFastPurchasedColor)}
        basicShell={<VinFastBasicShowroomShell />}
      >
        <VinFastShowroom env={env} isActiveZone={isActiveZone} />
      </ShopZoneStreamGroup>

      {/* 9. ARCHITECTURAL INDOOR POTTED PLANTS ALONG ALL 10M CORRIDORS & WALKWAYS */}
      {ATRIUM_POTTED_PLANTS.map((pl, idx) => (
        <IndoorOrnamentalPlant
          key={`plant-${idx}`}
          position={pl.pos}
          scale={pl.scale}
          stonePotMap={stonePotMap}
          seed={pl.seed}
          isActiveZone={isActiveZone && activeFloor === 1}
        />
      ))}

      {/* 10. RELAXATION ZONE — HÀNG 5 GHẾ MÁT-XA (West Wall, 20m directional streaming + VRAM release) */}
      <ShopZoneStreamGroup
        name="zone-massage-lounge"
        bounds={MASSAGE_ZONE_BOUNDS}
        floor={1}
        forceFullDetail={Boolean(seatedMassageChairId)}
        basicShell={<MassageLoungeBasicShell />}
      >
        <group name="atriumMassageLoungeCorner">
          <group position={[-60.6, 0, -15.1]} rotation={[0, Math.PI / 2, 0]}>
            <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[11.2, 2.25]} />
              <meshStandardMaterial color="#dcd2c6" roughness={0.82} />
            </mesh>
            <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
              <planeGeometry args={[10.8, 1.96]} />
              <meshStandardMaterial color="#f5efe6" roughness={0.85} />
            </mesh>
          </group>

          {ATRIUM_MASSAGE_CHAIRS.map((chair) => (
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
          ))}
        </group>
      </ShopZoneStreamGroup>

      {/* 11. HÀNG CÂY ATM — AEON MALL "ATM CASH CORNER" (West Wall, 20m directional streaming + VRAM release) */}
      <ShopZoneStreamGroup
        name="zone-atm-cash-corner"
        bounds={ATM_ZONE_BOUNDS}
        floor={1}
        basicShell={<AtmCornerBasicShell />}
        forceFullDetail={useGameStore((s) => s.atmAlarmActive || s.nearbyAtmDispensedVnd > 0)}
      >
        <group position={[-62.2, 0, 15.0]} rotation={[0, Math.PI / 2, 0]}>
          <AtmCashCorner env={env} position={[0, 0, 0]} />
        </group>
      </ShopZoneStreamGroup>
    </group>
  );
}

