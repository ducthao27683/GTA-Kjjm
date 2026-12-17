import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshReflectorMaterial } from '@react-three/drei';
import * as THREE from 'three';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiRigRefs
} from './ChibiAvatar';
import {
  RESTROOM_SINKS,
  RESTROOM_STALLS,
  liveRestroomState,
  type RestroomStallSpec
} from './restroomState';
import { livePlayerTransform } from './characterRefinement';
import { SHOP_SHIFT } from './mallLayout';
import { getSharedHollowBowlGeo } from './roundedCushionGeo';

function createRestroomTileTexture(
  variant:
    | 'white_floral_facade'
    | 'cream_vestibule'
    | 'terrazzo_floor'
    | 'slate_tile'
    | 'white_tile'
    | 'light_oak'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = variant === 'white_floral_facade' ? 1024 : 512;
  canvas.height = variant === 'white_floral_facade' ? 1024 : 512;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'white_floral_facade') {
    // Seamless luminous warm-white stone cladding with ultra-delicate faint floral/leaf embossing
    // ZERO dark gray or grey grid/grout lines anywhere on the exterior stone surface!
    const W = 1024;
    const grad = ctx.createLinearGradient(0, 0, W, W);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.5, '#fafbfd');
    grad.addColorStop(1, '#fcfdff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, W);

    // Subtle soft alabaster stone clouding (no grid borders or dark veins)
    for (let i = 0; i < 28; i++) {
      const cx = ((i * 197 + 83) % W);
      const cy = ((i * 313 + 127) % W);
      const rad = 110 + (i % 5) * 38;
      const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, rad);
      rg.addColorStop(0, i % 2 === 0 ? 'rgba(244, 240, 232, 0.24)' : 'rgba(238, 244, 250, 0.20)');
      rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, W);
    }

    // Repeating seamless delicate faint botanical flowers & leaves (pure white-pearl & soft champagne tint)
    const cell = 256;
    for (let ty = 0; ty < W; ty += cell) {
      for (let tx = 0; tx < W; tx += cell) {
        ctx.save();
        ctx.translate(tx + cell * 0.5, ty + cell * 0.5);
        if (((tx / cell) + (ty / cell)) % 2 === 1) {
          ctx.scale(-1, 1);
        }

        // Graceful whisper-faint stem curve
        ctx.strokeStyle = 'rgba(214, 206, 192, 0.26)';
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-78, 86);
        ctx.bezierCurveTo(-48, 28, 38, -22, 72, -78);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(-18, 22);
        ctx.quadraticCurveTo(28, 34, 62, 66);
        ctx.stroke();

        // Slender pale ivory-pearl leaves
        const drawLeaf = (lx: number, ly: number, ang: number, rx: number, ry: number) => {
          ctx.save();
          ctx.translate(lx, ly);
          ctx.rotate(ang);
          ctx.fillStyle = 'rgba(226, 222, 214, 0.22)';
          ctx.strokeStyle = 'rgba(210, 204, 192, 0.24)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(-rx, 0);
          ctx.quadraticCurveTo(0, -ry, rx, 0);
          ctx.quadraticCurveTo(0, ry, -rx, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        };

        drawLeaf(-50, 44, -0.75, 28, 12);
        drawLeaf(-22, 54, 0.42, 26, 11);
        drawLeaf(10, -24, -1.05, 30, 12);
        drawLeaf(44, 48, 0.58, 24, 10);
        drawLeaf(36, -54, -0.28, 24, 10);

        // Soft embossed 5-petal alabaster blossoms
        const drawFlower = (fx: number, fy: number, r: number) => {
          ctx.save();
          ctx.translate(fx, fy);
          for (let p = 0; p < 5; p++) {
            ctx.save();
            ctx.rotate((p * Math.PI * 2) / 5);
            ctx.fillStyle = 'rgba(236, 232, 224, 0.28)';
            ctx.strokeStyle = 'rgba(214, 206, 192, 0.26)';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.ellipse(0, -r * 0.62, r * 0.38, r * 0.62, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
          ctx.fillStyle = 'rgba(226, 208, 174, 0.34)';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        };

        drawFlower(58, -62, 28);
        drawFlower(-28, -26, 20);
        drawFlower(54, 64, 18);

        ctx.restore();
      }
    }
  } else if (variant === 'cream_vestibule') {
    // Seamless luminous pearl-white stone door surface (zero grey grid lines!)
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#fcfdfb');
    grad.addColorStop(0.5, '#f7f8f6');
    grad.addColorStop(1, '#fafbf9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  } else if (variant === 'terrazzo_floor') {
    // Bright anti-slip light-grey porcelain/terrazzo floor grid
    ctx.fillStyle = '#e2e6ea';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 420; i++) {
      const fx = (i * 73) % 512;
      const fy = (i * 137) % 512;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(130, 140, 150, 0.16)' : 'rgba(255, 255, 255, 0.38)';
      ctx.fillRect(fx, fy, 3, 3);
    }
    ctx.strokeStyle = 'rgba(154, 164, 176, 0.42)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  } else if (variant === 'slate_tile') {
    // Matte architectural slate-grey wall tiles behind stalls (unified for both Men's & Women's)
    ctx.fillStyle = '#5a6472';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(38, 44, 52, 0.48)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 512; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  } else if (variant === 'white_tile') {
    // Crisp bright off-white rectangular ceramic wall tiles (unified for both Men's & Women's)
    ctx.fillStyle = '#f2f4f7';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(186, 194, 204, 0.52)';
    ctx.lineWidth = 2;
    for (let y = 0; y <= 512; y += 85) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    for (let x = 0; x <= 512; x += 170) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
  } else {
    // Warm light-oak vertical laminate wood grain for cubicle partitions & doors (Men's & Women's)
    ctx.fillStyle = '#d6bc9d';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 8) {
      ctx.fillStyle = x % 16 === 0 ? 'rgba(165, 130, 92, 0.16)' : 'rgba(244, 228, 206, 0.15)';
      ctx.fillRect(x, 0, 6, 512);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (variant === 'terrazzo_floor') tex.repeat.set(3, 7);
  else if (variant === 'white_floral_facade') tex.repeat.set(2, 2);
  else tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Procedural seamless champagne-gold & ivory decorative botanical scroll border texture
 * used to ornament the Restroom main entrance portals ("đường hoa văn trang trí quanh cửa chính").
 */
function createEntranceOrnamentalTrimTexture(orientation: 'vertical' | 'horizontal'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = orientation === 'vertical' ? 256 : 1024;
  canvas.height = orientation === 'vertical' ? 1024 : 256;
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;

  // Sleek pearlescent honed ivory marble molding ground
  const bg = ctx.createLinearGradient(0, 0, orientation === 'vertical' ? W : 0, orientation === 'vertical' ? 0 : H);
  bg.addColorStop(0, '#efe9df');
  bg.addColorStop(0.18, '#fbf9f6');
  bg.addColorStop(0.5, '#ffffff');
  bg.addColorStop(0.82, '#fbf9f6');
  bg.addColorStop(1, '#efe9df');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const drawLuxuryMolding = (len: number, thick: number) => {
    // Clean double hairline satin champagne-gold bevel lines
    ctx.fillStyle = '#d4bc88';
    ctx.fillRect(0, 14, len, 6);
    ctx.fillRect(0, thick - 20, len, 6);
    ctx.fillStyle = '#e7d8b5';
    ctx.fillRect(0, 26, len, 3);
    ctx.fillRect(0, thick - 29, len, 3);

    // Subtle recessed architectural fluting & delicate minimal botanical-diamond reliefs
    const mid = thick * 0.5;
    const step = 128;
    ctx.strokeStyle = 'rgba(206, 179, 122, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, mid);
    ctx.lineTo(len, mid);
    ctx.stroke();

    for (let p = 0; p < len; p += step) {
      const cx = p + step * 0.5;
      // Soft architectural diamond frame
      ctx.save();
      ctx.translate(cx, mid);
      ctx.strokeStyle = 'rgba(202, 172, 110, 0.78)';
      ctx.fillStyle = 'rgba(245, 236, 214, 0.65)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-28, 0);
      ctx.lineTo(0, -18);
      ctx.lineTo(28, 0);
      ctx.lineTo(0, 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Delicate inner gilded petal motif
      ctx.fillStyle = '#d6bc84';
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(0, -7);
      ctx.lineTo(12, 0);
      ctx.lineTo(0, 7);
      ctx.closePath();
      ctx.fill();

      // Small flanking subtle beads
      ctx.fillStyle = 'rgba(210, 183, 125, 0.85)';
      ctx.beginPath();
      ctx.arc(-44, 0, 3.5, 0, Math.PI * 2);
      ctx.arc(44, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  if (orientation === 'horizontal') {
    drawLuxuryMolding(W, H);
  } else {
    ctx.save();
    ctx.translate(W, 0);
    ctx.rotate(Math.PI / 2);
    drawLuxuryMolding(H, W);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (orientation === 'horizontal') tex.repeat.set(4.0, 1);
  else tex.repeat.set(1, 2.0);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Glowing cobalt-blue edge-lit projecting Restroom blade sign
 */
function createBlueBladeSignTexture(gender: 'male' | 'female'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 512);
  grad.addColorStop(0, '#3b82f6');
  grad.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(128, 128, 30, 0, Math.PI * 2);
  ctx.fill();
  if (gender === 'female') {
    ctx.beginPath();
    ctx.moveTo(96, 174);
    ctx.lineTo(160, 174);
    ctx.lineTo(192, 318);
    ctx.lineTo(64, 318);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(98, 318, 22, 108);
    ctx.fillRect(136, 318, 22, 108);
  } else {
    ctx.fillRect(82, 174, 92, 130);
    ctx.fillRect(92, 304, 28, 122);
    ctx.fillRect(136, 304, 28, 122);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Sculpted 3D Wall-Mounted Pictogram (Crimson Female / Royal-Blue Male)
 */
function SculptedPictogram3D({
  position,
  rotationY = 0,
  gender
}: {
  position: [number, number, number];
  rotationY?: number;
  gender: 'male' | 'female';
}) {
  const col = gender === 'female' ? '#991b1b' : '#1d4ed8';
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.34, 0]}>
        <cylinderGeometry args={[0.068, 0.068, 0.03, 18]} />
        <meshStandardMaterial color={col} roughness={0.3} />
      </mesh>
      {gender === 'female' ? (
        <group>
          <mesh position={[0, 0.07, 0]}>
            <cylinderGeometry args={[0.07, 0.16, 0.34, 4]} />
            <meshStandardMaterial color={col} roughness={0.3} />
          </mesh>
          <mesh position={[-0.13, 0.14, 0]} rotation={[0, 0, -0.35]}>
            <boxGeometry args={[0.045, 0.24, 0.03]} />
            <meshStandardMaterial color={col} roughness={0.3} />
          </mesh>
          <mesh position={[0.13, 0.14, 0]} rotation={[0, 0, 0.35]}>
            <boxGeometry args={[0.045, 0.24, 0.03]} />
            <meshStandardMaterial color={col} roughness={0.3} />
          </mesh>
          <mesh position={[-0.045, -0.20, 0]}>
            <boxGeometry args={[0.055, 0.24, 0.03]} />
            <meshStandardMaterial color={col} roughness={0.3} />
          </mesh>
          <mesh position={[0.045, -0.20, 0]}>
            <boxGeometry args={[0.055, 0.24, 0.03]} />
            <meshStandardMaterial color={col} roughness={0.3} />
          </mesh>
        </group>
      ) : (
        <group>
          <mesh position={[0, 0.10, 0]}>
            <boxGeometry args={[0.22, 0.30, 0.03]} />
            <meshStandardMaterial color={col} roughness={0.3} />
          </mesh>
          <mesh position={[-0.14, 0.11, 0]}>
            <boxGeometry args={[0.045, 0.26, 0.03]} />
            <meshStandardMaterial color={col} roughness={0.3} />
          </mesh>
          <mesh position={[0.14, 0.11, 0]}>
            <boxGeometry args={[0.045, 0.26, 0.03]} />
            <meshStandardMaterial color={col} roughness={0.3} />
          </mesh>
          <mesh position={[-0.055, -0.18, 0]}>
            <boxGeometry args={[0.07, 0.28, 0.03]} />
            <meshStandardMaterial color={col} roughness={0.3} />
          </mesh>
          <mesh position={[0.055, -0.18, 0]}>
            <boxGeometry args={[0.07, 0.28, 0.03]} />
            <meshStandardMaterial color={col} roughness={0.3} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/**
 * Blender-sculpted White Porcelain Wall-Hung Toilet + Chrome Flushometer + TP Holder + Bin
 */
function SculptedPorcelainToilet({
  position,
  rotationY = 0
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.34, -0.28]} castShadow>
        <boxGeometry args={[0.36, 0.32, 0.12]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.14} metalness={0.05} />
      </mesh>
      <mesh position={[0, 0.34, 0.02]} scale={[0.92, 0.85, 1.24]} castShadow>
        <sphereGeometry args={[0.20, 18, 14, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58]} />
        <meshStandardMaterial color="#ffffff" roughness={0.10} metalness={0.05} />
      </mesh>
      <mesh position={[0, 0.42, 0.03]} rotation={[Math.PI / 2, 0, 0]} scale={[0.92, 1.22, 1]}>
        <torusGeometry args={[0.165, 0.032, 10, 22]} />
        <meshStandardMaterial color="#ffffff" roughness={0.14} />
      </mesh>
      <mesh position={[0, 0.68, -0.22]}>
        <cylinderGeometry args={[0.018, 0.018, 0.44, 10]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.12} />
      </mesh>
      <mesh position={[0, 0.90, -0.22]}>
        <cylinderGeometry args={[0.038, 0.038, 0.08, 12]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.94} roughness={0.14} />
      </mesh>
      <mesh position={[0.08, 0.88, -0.22]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.01, 0.01, 0.12, 8]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.14} />
      </mesh>
      <mesh position={[0, 1.05, -0.32]}>
        <boxGeometry args={[0.22, 0.14, 0.015]} />
        <meshStandardMaterial color="#d4dce6" metalness={0.85} roughness={0.2} />
      </mesh>
      <mesh position={[0.38, 0.68, 0.05]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.09, 0.09, 0.11, 14]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.86} roughness={0.22} />
      </mesh>
      <mesh position={[-0.36, 0.15, -0.05]}>
        <cylinderGeometry args={[0.10, 0.09, 0.30, 14]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.25} />
      </mesh>
    </group>
  );
}

/**
 * Shared concave lathe geometry for wall-mounted Men's ceramic urinals:
 * Thick rolled outer ceramic rim curving smoothly INWARD into a deep hollow rounded basin cavity.
 */
function createConcaveUrinalShellGeo(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.0),    // Back wall center
    new THREE.Vector2(0.175, 0.0),    // Wall mounting flange
    new THREE.Vector2(0.205, 0.06),   // Outer ceramic shell swelling smoothly
    new THREE.Vector2(0.218, 0.145),  // Widest outer rounded ceramic body
    new THREE.Vector2(0.206, 0.215),  // Tapering into front lip
    new THREE.Vector2(0.192, 0.250),  // Outer edge of rolled porcelain rim
    new THREE.Vector2(0.174, 0.264),  // Peak of rolled glossy front rim
    new THREE.Vector2(0.155, 0.248),  // Inner edge of rolled rim
    new THREE.Vector2(0.146, 0.196),  // Inner wall sloping deeply inward
    new THREE.Vector2(0.128, 0.122),  // Deep concave ceramic basin
    new THREE.Vector2(0.088, 0.068),  // Recessed inner bowl curve
    new THREE.Vector2(0.038, 0.048),  // Deep back center
    new THREE.Vector2(0.001, 0.044)   // Closed center
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Deep recessed inner ceramic bowl liner (curved inward) so the concave interior reads clearly under lighting.
 */
function createConcaveUrinalInnerCavityGeo(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.050),
    new THREE.Vector2(0.055, 0.056),
    new THREE.Vector2(0.105, 0.086),
    new THREE.Vector2(0.135, 0.142),
    new THREE.Vector2(0.148, 0.208)
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Blender-sculpted Concave Wall-Hung Men's Ceramic Urinal (recessed inward into rounded wall bowl!)
 * + Chrome Top Water Spreader + Drain Strainer + Infrared Flush Sensor + Privacy Fin
 */
function SculptedMensUrinal({
  position,
  shellGeo,
  cavityGeo,
  showDividerRight = true
}: {
  position: [number, number, number];
  shellGeo: THREE.LatheGeometry;
  cavityGeo: THREE.LatheGeometry;
  showDividerRight?: boolean;
}) {
  return (
    <group position={position}>
      {/* Sculpted glossy white rounded porcelain outer shell + deeply recessed inward basin */}
      <mesh
        geometry={shellGeo}
        position={[0, 0.03, 0.01]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[0.96, 1.0, 1.34]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#ffffff" roughness={0.10} metalness={0.05} />
      </mesh>
      {/* Recessed inner bowl glazed shading liner so inward concavity reads cleanly from every angle */}
      <mesh
        geometry={cavityGeo}
        position={[0, 0.03, 0.016]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[0.93, 1.0, 1.30]}
      >
        <meshStandardMaterial color="#dde6ef" roughness={0.14} metalness={0.04} side={THREE.DoubleSide} />
      </mesh>
      {/* Recessed bottom catch-shelf & brushed-chrome circular drain strainer inside bowl */}
      <mesh position={[0, -0.175, 0.125]} rotation={[0.28, 0, 0]}>
        <cylinderGeometry args={[0.046, 0.036, 0.018, 16]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, -0.168, 0.127]} rotation={[0.28, 0, 0]}>
        <cylinderGeometry args={[0.028, 0.028, 0.008, 12]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.28} />
      </mesh>
      {/* Recessed upper ceramic water-spreader nozzle inside top of bowl */}
      <mesh position={[0, 0.215, 0.115]} rotation={[Math.PI * 0.35, 0, 0]}>
        <cylinderGeometry args={[0.022, 0.016, 0.042, 12]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.14} />
      </mesh>
      {/* Top chrome flush spud pipe & wall infrared sensor box */}
      <mesh position={[0, 0.43, 0.08]}>
        <cylinderGeometry args={[0.016, 0.016, 0.24, 10]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.14} />
      </mesh>
      <mesh position={[0, 0.57, 0.02]}>
        <boxGeometry args={[0.12, 0.12, 0.02]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.18} />
      </mesh>
      <mesh position={[0, 0.57, 0.034]}>
        <boxGeometry args={[0.045, 0.045, 0.008]} />
        <meshStandardMaterial color="#8f99a6" roughness={0.28} metalness={0.72} />
      </mesh>
      {/* Frosted privacy divider fin between adjacent urinals (never occluded!) */}
      {showDividerRight && (
        <mesh
          name="wc-stall-privacy-urinal-fin"
          userData={{ occlusionExempt: true }}
          frustumCulled={false}
          position={[0.42, 0.08, 0.22]}
          castShadow
        >
          <boxGeometry args={[0.03, 0.96, 0.44]} />
          <meshStandardMaterial color="#b0bac6" roughness={0.30} metalness={0.55} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Recessed Brushed-Stainless Automatic Hand Dryer + Paper Towel / Waste Bin Wall Cabinet
 */
function RecessedHandDryerCabinet({
  position,
  rotationY = 0
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 1.02, 0]}>
        <boxGeometry args={[0.46, 1.56, 0.06]} />
        <meshStandardMaterial color="#b9c2cc" metalness={0.86} roughness={0.24} />
      </mesh>
      <mesh position={[0, 1.38, 0.025]}>
        <boxGeometry args={[0.36, 0.52, 0.04]} />
        <meshStandardMaterial color="#6e7885" roughness={0.38} metalness={0.45} />
      </mesh>
      <mesh position={[0, 1.44, 0.10]} castShadow>
        <boxGeometry args={[0.24, 0.26, 0.14]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.16} />
      </mesh>
      <mesh position={[0, 1.33, 0.14]}>
        <boxGeometry args={[0.14, 0.02, 0.04]} />
        <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.2} />
      </mesh>
      <mesh position={[0, 0.62, 0.032]}>
        <boxGeometry args={[0.34, 0.46, 0.02]} />
        <meshStandardMaterial color="#9aa3ad" metalness={0.82} roughness={0.28} />
      </mesh>
    </group>
  );
}

/**
 * Seated Male/Female NPC occupying a closed restroom stall.
 * - When the player kicks the stall door down: panics, waves both arms & shakes head (NO overhead text box!).
 * - When the player leaves and the door stands back up & closes: lifts arms during recovery, then settles back calmly.
 */
function OccupiedStallPanicNpc({ stall }: { stall: RestroomStallSpec }) {
  const rigRefs = useRef<ChibiRigRefs>({
    torso: null,
    head: null,
    leftArm: null,
    rightArm: null,
    leftForearm: null,
    rightForearm: null,
    leftLeg: null,
    rightLeg: null,
    leftCalf: null,
    rightCalf: null,
    faceMat: null
  });
  const appliedExprRef = useRef<'neutral' | 'surprised'>('neutral');

  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: stall.npcSeed,
        role: 'customer',
        gender: stall.gender,
        hairStyle: stall.gender === 'male' ? 'short_neat' : 'long_straight',
        propKind: 'none'
      }),
    [stall.npcSeed, stall.gender]
  );
  const exprTextures = useChibiExpressionTextures(palette);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const rt = liveRestroomState.stalls[stall.id];
    const rig = rigRefs.current;
    if (!rt) return;

    const isPanicking = rt.npcPanicking || rt.doorState === 'kicked';
    const isRecovering = rt.doorState === 'recovering';

    const desiredExpr: 'neutral' | 'surprised' = isPanicking ? 'surprised' : 'neutral';
    if (desiredExpr !== appliedExprRef.current && rig.faceMat) {
      appliedExprRef.current = desiredExpr;
      rig.faceMat.map = exprTextures[desiredExpr];
      rig.faceMat.needsUpdate = true;
    }

    if (isPanicking) {
      // Frantic seated panic: torso recoils back, head shakes violently, arms wave wildly covering face/chest!
      const wave = Math.sin(t * 17.5 + stall.index);
      const wave2 = Math.cos(t * 15.0 + stall.index);
      if (rig.torso) {
        rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, -0.22 + Math.sin(t * 12) * 0.06, dt * 14);
        rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, wave * 0.09, dt * 14);
      }
      if (rig.head) {
        rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, wave * 0.34, dt * 16);
        rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, -0.14 + Math.abs(wave2) * 0.14, dt * 14);
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -2.15 + wave * 0.45, dt * 16);
        rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, 0.45 + wave2 * 0.25, dt * 16);
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -2.15 - wave * 0.45, dt * 16);
        rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, -0.45 - wave2 * 0.25, dt * 16);
      }
      if (rig.leftForearm) {
        rig.leftForearm.rotation.x = THREE.MathUtils.lerp(rig.leftForearm.rotation.x, -1.15 + wave2 * 0.35, dt * 16);
      }
      if (rig.rightForearm) {
        rig.rightForearm.rotation.x = THREE.MathUtils.lerp(rig.rightForearm.rotation.x, -1.15 - wave2 * 0.35, dt * 16);
      }
    } else if (isRecovering) {
      // NPC leans forward reaching both arms out to stand the knocked-down door back up and pull it shut!
      if (rig.torso) {
        rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.34, dt * 8);
        rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, 0, dt * 8);
      }
      if (rig.head) {
        rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, 0, dt * 10);
        rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, 0.12, dt * 10);
      }
      if (rig.leftArm) {
        rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -1.35, dt * 9);
        rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, 0.08, dt * 9);
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -1.35, dt * 9);
        rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, -0.08, dt * 9);
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = THREE.MathUtils.lerp(rig.leftForearm.rotation.x, -0.35, dt * 9);
      if (rig.rightForearm) rig.rightForearm.rotation.x = THREE.MathUtils.lerp(rig.rightForearm.rotation.x, -0.35, dt * 9);
    } else {
      // Quietly seated on toilet scrolling/resting
      if (rig.torso) {
        rig.torso.rotation.x = THREE.MathUtils.lerp(rig.torso.rotation.x, 0.10, dt * 6);
        rig.torso.rotation.z = THREE.MathUtils.lerp(rig.torso.rotation.z, 0, dt * 6);
      }
      if (rig.head) {
        rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, 0, dt * 6);
        rig.head.rotation.x = THREE.MathUtils.lerp(rig.head.rotation.x, 0.24, dt * 6);
      }
      const driftL = Math.sin(t * 0.42 + stall.npcSeed) * 0.045;
      const driftR = Math.cos(t * 0.37 + stall.npcSeed) * 0.045;
      if (rig.leftArm) {
        rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, -0.56 + driftL, dt * 6);
        rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, 0.09, dt * 6);
      }
      if (rig.rightArm) {
        rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, -0.60 + driftR, dt * 6);
        rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, -0.09, dt * 6);
      }
      if (rig.leftForearm) rig.leftForearm.rotation.x = THREE.MathUtils.lerp(rig.leftForearm.rotation.x, -0.96 + driftR * 0.5, dt * 6);
      if (rig.rightForearm) rig.rightForearm.rotation.x = THREE.MathUtils.lerp(rig.rightForearm.rotation.x, -1.04 + driftL * 0.5, dt * 6);
    }
  });

  // Positioned cleanly on top of SculptedPorcelainToilet inside stall local coordinates (-0.41, 0, 0) via exact seatHeight
  return (
    <group position={[-0.41, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
      <ChibiAvatar
        palette={palette}
        initialTexture={exprTextures.neutral}
        rigRefs={rigRefs}
        pose="seated"
        seatHeight={stall.seatHeight}
      />
    </group>
  );
}

interface DebrisChunkSpec {
  id: number;
  sx: number;
  sy: number;
  sz: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  startY: number;
  startZ: number;
}

const DOOR_DEBRIS_CHUNKS: DebrisChunkSpec[] = Array.from({ length: 12 }, (_, i) => {
  const s1 = Math.sin(i * 12.9898 + 1.3);
  const s2 = Math.cos(i * 78.233 + 2.1);
  return {
    id: i,
    sx: 0.045,
    sy: 0.14 + (i % 4) * 0.08,
    sz: 0.12 + ((i * 3) % 4) * 0.09,
    vx: -1.6 - Math.abs(s1) * 1.4,
    vy: 1.4 + Math.abs(s2) * 2.2,
    vz: s1 * 1.35,
    rx: 4.5 + s2 * 5.0,
    ry: 3.5 + s1 * 4.5,
    rz: 5.0 + s1 * 4.0,
    startY: 0.55 + (i % 5) * 0.30,
    startZ: -0.52 + (i / 11) * 1.04
  };
});

/**
 * Unified Warm Light-Oak Restroom Stall (identical sleek Men's style used in BOTH Men's & Women's WC):
 * - Permanent, zero-flicker privacy partition walls (occlusionExempt + frustumCulled={false} + exact stall spacing)
 * - Smooth animated swinging door when open or during player enter/exit
 * - Dramatic kick-down shattering door flight + 12 tumbling wood splinters when kicked
 * - Automatic door stand-up & close by the stall NPC once the player leaves the restroom!
 */
function InteractiveRestroomStall({
  stall,
  lightOakTex
}: {
  stall: RestroomStallSpec;
  lightOakTex: THREE.CanvasTexture;
}) {
  const doorHingeRef = useRef<THREE.Group>(null);
  const doorPanelRef = useRef<THREE.Group>(null);
  const latchMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const debrisRefs = useRef<Array<THREE.Mesh | null>>([]);

  // Exact per-gender half-bay width so Men's (1.50m pitch) and Women's (1.70m pitch) partitions join seamlessly!
  const halfBay = stall.gender === 'female' ? 0.85 : 0.75;
  const doorHalfW = halfBay - 0.04;
  const doorWidth = doorHalfW * 2;
  const dividerZ = halfBay;

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const rt = liveRestroomState.stalls[stall.id];
    if (!rt) return;

    // Update red/green occupancy indicator dot
    if (latchMatRef.current) {
      const occupied =
        rt.doorState === 'closed' ||
        rt.doorState === 'recovering' ||
        (liveRestroomState.toiletSession.active && liveRestroomState.toiletSession.stallId === stall.id);
      latchMatRef.current.color.set(occupied ? '#ef4444' : '#22c55e');
      latchMatRef.current.emissive.set(occupied ? '#dc2626' : '#16a34a');
    }

    // Auto-recover kicked stall door once the player walks outside the restroom wing!
    if (rt.doorState === 'kicked') {
      const nowMs = performance.now();
      const kickedAgeSec = (nowMs - rt.kickedAtMs) / 1000;
      if (kickedAgeSec > 1.35) {
        const px = livePlayerTransform.x;
        const pz = livePlayerTransform.z;
        const dividerWorldZ = -41.0 + SHOP_SHIFT.northRowDz;
        const playerOutsideRestroom =
          px > -13.15 ||
          px < -19.2 ||
          pz < -48.7 + SHOP_SHIFT.northRowDz ||
          pz > -33.3 + SHOP_SHIFT.northRowDz;
        const playerSwitchedWing =
          (stall.gender === 'male' && pz > dividerWorldZ + 0.25) ||
          (stall.gender === 'female' && pz < dividerWorldZ - 0.25);
        const distFromDoor = Math.hypot(px - stall.doorWorldX, pz - stall.doorWorldZ);

        if (playerOutsideRestroom || playerSwitchedWing || distFromDoor > 5.8) {
          rt.doorState = 'recovering';
          rt.recoveryStartedAtMs = nowMs;
          rt.npcPanicking = false;
        }
      }
    }

    if (rt.doorState === 'recovering') {
      // Smooth 1.35s recovery: NPC stands the fallen door back upright onto its hinges (0..0.85s) & swings it shut (0.85..1.35s)
      const recElapsed = Math.max(0, (performance.now() - rt.recoveryStartedAtMs) / 1000);
      const liftT = Math.min(1, recElapsed / 0.85);
      const liftEase = 1 - Math.pow(1 - liftT, 2.5);
      const closeT = recElapsed > 0.85 ? Math.min(1, (recElapsed - 0.85) / 0.50) : 0;
      const closeEase = closeT * closeT * (3 - 2 * closeT);

      if (doorHingeRef.current) {
        doorHingeRef.current.position.set(
          THREE.MathUtils.lerp(0.76 - 0.78, 0.76, liftEase),
          THREE.MathUtils.lerp(0.06, 1.15, liftEase),
          THREE.MathUtils.lerp(-doorHalfW + 0.16, -doorHalfW, liftEase)
        );
        const uprightYaw = THREE.MathUtils.lerp(0.32, -0.52, liftEase);
        const finalYaw = THREE.MathUtils.lerp(uprightYaw, 0, closeEase);
        doorHingeRef.current.rotation.set(
          THREE.MathUtils.lerp(0.12, 0, liftEase),
          finalYaw,
          THREE.MathUtils.lerp(Math.PI * 0.5, 0, liftEase)
        );
      }
      if (doorPanelRef.current) {
        doorPanelRef.current.position.set(0, 0, doorHalfW);
        doorPanelRef.current.rotation.set(0, 0, 0);
      }
      // Hide splinter debris once door starts lifting back up
      for (let i = 0; i < DOOR_DEBRIS_CHUNKS.length; i++) {
        const m = debrisRefs.current[i];
        if (m) m.visible = false;
      }

      if (recElapsed >= 1.36) {
        rt.doorState = 'closed';
        rt.doorOpenProgress = 0;
        rt.targetOpenProgress = 0;
        rt.npcPanicking = false;
      }
    } else if (rt.doorState !== 'kicked') {
      // Smooth hinge swing (0 = closed flush, 1 = swung open cleanly)
      rt.doorOpenProgress = THREE.MathUtils.lerp(
        rt.doorOpenProgress,
        rt.targetOpenProgress,
        Math.min(1, dt * 8.5)
      );
      if (doorHingeRef.current) {
        doorHingeRef.current.position.set(0.76, 1.15, -doorHalfW);
        doorHingeRef.current.rotation.set(0, -rt.doorOpenProgress * 1.18, 0);
      }
      if (doorPanelRef.current) {
        doorPanelRef.current.position.set(0, 0, doorHalfW);
        doorPanelRef.current.rotation.set(0, 0, 0);
      }
      for (let i = 0; i < DOOR_DEBRIS_CHUNKS.length; i++) {
        const m = debrisRefs.current[i];
        if (m) m.visible = false;
      }
    } else {
      // KICKED DOWN: Door violently flies inward (-X) and slams flat onto the stall floor with bounce!
      const elapsed = Math.max(0, (performance.now() - rt.kickedAtMs) / 1000);
      const flightT = Math.min(1, elapsed / 0.42);
      const easeOut = 1 - Math.pow(1 - flightT, 2.4);
      const bounce =
        elapsed > 0.42 && elapsed < 0.72
          ? Math.abs(Math.sin(((elapsed - 0.42) / 0.30) * Math.PI)) * 0.09 * (1 - (elapsed - 0.42) / 0.30)
          : 0;

      if (doorHingeRef.current) {
        // Flies ~0.78m inward (-X) and drops flat to Y = 0.06m above tiles
        doorHingeRef.current.position.set(
          0.76 - easeOut * 0.78,
          THREE.MathUtils.lerp(1.15, 0.06, easeOut) + Math.sin(flightT * Math.PI) * 0.22 + bounce,
          -doorHalfW + easeOut * 0.16
        );
        doorHingeRef.current.rotation.set(
          easeOut * 0.12,
          easeOut * 0.32,
          easeOut * (Math.PI * 0.5)
        );
      }
      if (doorPanelRef.current) {
        doorPanelRef.current.position.set(0, 0, doorHalfW);
        doorPanelRef.current.rotation.set(0, 0, 0);
      }

      // 12 splintering wood chunks burst inward & bounce onto the floor
      for (let i = 0; i < DOOR_DEBRIS_CHUNKS.length; i++) {
        const m = debrisRefs.current[i];
        if (!m) continue;
        const ch = DOOR_DEBRIS_CHUNKS[i];
        m.visible = true;
        const tSim = Math.min(elapsed, 0.85);
        const px = 0.76 + ch.vx * Math.min(tSim, 0.48);
        const pyRaw = ch.startY + ch.vy * tSim - 0.5 * 9.8 * tSim * tSim;
        const py = Math.max(0.035, pyRaw);
        const pz = ch.startZ + ch.vz * Math.min(tSim, 0.48);
        m.position.set(Math.max(-0.62, px), py, THREE.MathUtils.clamp(pz, -halfBay + 0.12, halfBay - 0.12));
        const spinT = py > 0.04 ? tSim : 0.45;
        m.rotation.set(ch.rx * spinT, ch.ry * spinT, ch.rz * spinT);
      }
    }
  });

  return (
    <group position={[-17.85, 0, stall.localZ]} name={`wc-stall-${stall.id}`}>
      {/* Permanent, Always-Visible Warm Light-Oak Privacy Side Divider Panel (NEVER occlusion-hidden or culled!) */}
      <mesh
        name={`wc-stall-privacy-div-s-${stall.id}`}
        userData={{ occlusionExempt: true }}
        frustumCulled={false}
        position={[0.02, 1.15, dividerZ]}
        castShadow
      >
        <boxGeometry args={[1.52, 2.02, 0.05]} />
        <meshStandardMaterial map={lightOakTex} roughness={0.44} />
      </mesh>
      {/* Top North-end privacy divider panel for stall 0 so outer edge matches cleanly */}
      {stall.index === 0 && (
        <mesh
          name={`wc-stall-privacy-div-n-${stall.id}`}
          userData={{ occlusionExempt: true }}
          frustumCulled={false}
          position={[0.02, 1.15, -dividerZ]}
          castShadow
        >
          <boxGeometry args={[1.52, 2.02, 0.05]} />
          <meshStandardMaterial map={lightOakTex} roughness={0.44} />
        </mesh>
      )}

      {/* Hinged / Kickable / Auto-Recovering Light-Oak Cubicle Door (also occlusionExempt so closed stalls stay private!) */}
      <group
        ref={doorHingeRef}
        name={`wc-stall-privacy-door-${stall.id}`}
        userData={{ occlusionExempt: true }}
        position={[0.76, 1.15, -doorHalfW]}
      >
        <group ref={doorPanelRef} position={[0, 0, doorHalfW]}>
          <mesh frustumCulled={false} castShadow>
            <boxGeometry args={[0.045, 2.02, doorWidth]} />
            <meshStandardMaterial map={lightOakTex} roughness={0.44} />
          </mesh>
          {/* Brushed stainless latch, handle & occupancy dot */}
          <mesh position={[0.038, -0.10, doorHalfW - 0.16]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.026, 0.026, 0.036, 12]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.16} />
          </mesh>
          <mesh position={[0.058, -0.02, doorHalfW - 0.16]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.014, 0.014, 0.01, 10]} />
            <meshStandardMaterial
              ref={latchMatRef}
              color={stall.initiallyOccupied ? '#ef4444' : '#22c55e'}
              emissive={stall.initiallyOccupied ? '#dc2626' : '#16a34a'}
              emissiveIntensity={0.9}
            />
          </mesh>
        </group>
      </group>

      {/* Flying Splintering Oak Wood Debris when Door is Kicked Down */}
      {DOOR_DEBRIS_CHUNKS.map((ch, i) => (
        <mesh
          key={ch.id}
          ref={(el) => {
            debrisRefs.current[i] = el;
          }}
          visible={false}
          castShadow
        >
          <boxGeometry args={[ch.sx, ch.sy, ch.sz]} />
          <meshStandardMaterial map={lightOakTex} roughness={0.5} />
        </mesh>
      ))}

      {/* Stainless floor leg pedestals & continuous brushed-steel top headrail */}
      <mesh
        name={`wc-stall-privacy-leg-${stall.id}`}
        userData={{ occlusionExempt: true }}
        frustumCulled={false}
        position={[0.76, 0.07, dividerZ]}
      >
        <cylinderGeometry args={[0.022, 0.026, 0.14, 10]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.16} />
      </mesh>
      <mesh
        name={`wc-stall-privacy-rail-${stall.id}`}
        userData={{ occlusionExempt: true }}
        frustumCulled={false}
        position={[0.76, 2.20, 0]}
      >
        <boxGeometry args={[0.055, 0.055, halfBay * 2 + 0.06]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.2} />
      </mesh>

      {/* Blender-sculpted wall-hung white porcelain toilet inside stall */}
      <SculptedPorcelainToilet position={[-0.45, 0, 0]} rotationY={Math.PI / 2} />

      {/* Matching-gender seated NPC inside closed stalls (panics when kicked; stands door back up after player leaves!) */}
      {stall.initiallyOccupied && <OccupiedStallPanicNpc stall={stall} />}
    </group>
  );
}

/**
 * Animated running tap water jet & foamy splash ring when player washes hands at a specific sink.
 */
function AnimatedFaucetWater({
  sinkId,
  faucetOffsetZ
}: {
  sinkId: string;
  faucetOffsetZ: number;
}) {
  const jetRef = useRef<THREE.Mesh>(null);
  const splashRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const hw = liveRestroomState.handWash;
    const active = hw.active && hw.sinkId === sinkId;
    const t = state.clock.elapsedTime;
    if (jetRef.current) {
      jetRef.current.visible = active;
      if (active) {
        const pulse = 0.88 + Math.sin(t * 28) * 0.16;
        jetRef.current.scale.set(pulse, 1, pulse);
      }
    }
    if (splashRef.current) {
      splashRef.current.visible = active;
      if (active) {
        const r = 0.78 + Math.sin(t * 18) * 0.25;
        splashRef.current.scale.set(r, r, 1);
      }
    }
  });

  return (
    <group>
      <mesh ref={jetRef} position={[0, -0.025, faucetOffsetZ * 0.40]} visible={false}>
        <cylinderGeometry args={[0.008, 0.014, 0.24, 8]} />
        <meshPhysicalMaterial
          color="#bae6fd"
          emissive="#7dd3fc"
          emissiveIntensity={0.55}
          transparent
          opacity={0.78}
          roughness={0.08}
        />
      </mesh>
      <mesh
        ref={splashRef}
        position={[0, -0.140, faucetOffsetZ * 0.24]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry args={[0.025, 0.082, 16]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.76} />
      </mesh>
    </group>
  );
}

/**
 * Proximity-activated Real-Time Reflective Restroom Vanity Mirror:
 * Shows crisp live mirror reflections of the player & interior whenever stepping near/inside that WC wing,
 * and falls back to zero-cost gloss mirror glass when far away for silky 60fps across the mall.
 */
function RestroomVanityLiveMirror({
  gender,
  wallDir
}: {
  gender: 'male' | 'female';
  wallDir: number;
}) {
  const isMale = gender === 'male';
  const glassRef = useRef<THREE.Mesh>(null);
  const worldPosRef = useRef(new THREE.Vector3());
  const [isNear, setIsNear] = useState(false);
  const lastCheckRef = useRef(0);
  const isNearRef = useRef(false);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (t - lastCheckRef.current < 0.14 || !glassRef.current) return;
    lastCheckRef.current = t;

    glassRef.current.getWorldPosition(worldPosRef.current);
    const mx = worldPosRef.current.x;
    const mz = worldPosRef.current.z;
    const px = livePlayerTransform.x;
    const pz = livePlayerTransform.z;

    // Closest point along the 3.52m wide mirror strip (only activates within ~1m on the front sink side!)
    const clampedX = Math.max(mx - 1.76, Math.min(px, mx + 1.76));
    const dx = px - clampedX;
    const dz = pz - mz;
    const onFrontSide = isMale ? dz < -0.05 : dz > 0.05;
    const distSq = dx * dx + dz * dz;

    // 1.32m enter (≈1m from vanity glass past sink basin) / 1.60m exit hysteresis
    const shouldActivate = isNearRef.current
      ? onFrontSide && distSq <= 2.56
      : onFrontSide && distSq <= 1.74;

    if (shouldActivate !== isNearRef.current) {
      isNearRef.current = shouldActivate;
      setIsNear(shouldActivate);
    }
  });

  return (
    <group>
      {/* Blush-white rear backing panel */}
      <mesh position={[0, 1.82, 0.336 * wallDir]}>
        <boxGeometry args={[3.56, 1.26, 0.016]} />
        <meshStandardMaterial color="#faf0f2" roughness={0.30} />
      </mesh>
      {/* Sparkling gold-plated perimeter frame */}
      <mesh
        name={`mirror-wc-frame-${gender}`}
        userData={{ occlusionExempt: true }}
        position={[0, 1.82, 0.318 * wallDir]}
      >
        <boxGeometry args={[3.62, 1.32, 0.026]} />
        <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} />
      </mesh>
      {/* Front mirror glass plane: sparkling silver-grey default, live reflection within ~1m */}
      <mesh
        ref={glassRef}
        name={`mirror-wc-glass-${gender}`}
        userData={{ occlusionExempt: true }}
        position={[0, 1.82, 0.300 * wallDir]}
        rotation={[0, isMale ? Math.PI : 0, 0]}
      >
        <planeGeometry args={[3.52, 1.22]} />
        {isNear ? (
          <MeshReflectorMaterial
            mirror={0.96}
            resolution={384}
            mixBlur={0}
            mixStrength={1.0}
            roughness={0.02}
            metalness={0.04}
            color="#f6faff"
          />
        ) : (
          <meshPhysicalMaterial
            color="#c4ccd6"
            metalness={0.94}
            roughness={0.08}
            clearcoat={1.0}
            clearcoatRoughness={0.05}
          />
        )}
      </mesh>
    </group>
  );
}

/**
 * Unified Floating White Quartz Vanity Counter + Angled Brushed-Slate Apron + 3 Basins + Sensor Faucets
 * + Wall Soap Dispensers + Wide Panoramic Live-Reflective Mirror + Warm LED Top Halo.
 */
function UnifiedVanitySinkRow({
  gender
}: {
  gender: 'male' | 'female';
}) {
  const isMale = gender === 'male';
  const zPos = isMale ? -41.48 : -40.52;
  // Wall side along local +Z for Men (divider at -41.0), local -Z for Women (divider at -41.0)
  const wallDir = isMale ? 1 : -1;
  const sinks = RESTROOM_SINKS.filter((s) => s.gender === gender);

  return (
    <group position={[-16.45, 0, zPos]}>
      {/* Segmented floating thick white quartz countertop framing 3 genuine open sink cutouts (0.48m × 0.36m each)! */}
      {/* Rear faucet deck rail (wall side) */}
      <mesh position={[0, 0.84, 0.235 * wallDir]} castShadow receiveShadow>
        <boxGeometry args={[3.55, 0.14, 0.15]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.18} metalness={0.05} />
      </mesh>
      {/* Front user counter lip (corridor side) */}
      <mesh position={[0, 0.84, -0.255 * wallDir]} castShadow receiveShadow>
        <boxGeometry args={[3.55, 0.14, 0.11]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.18} metalness={0.05} />
      </mesh>
      {/* Left & Right end quartz segments */}
      {([-1.5825, 1.5825] as const).map((ex, ei) => (
        <mesh key={`q-end-${ei}`} position={[ex, 0.84, -0.02 * wallDir]} castShadow receiveShadow>
          <boxGeometry args={[0.385, 0.14, 0.36]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.18} metalness={0.05} />
        </mesh>
      ))}
      {/* 2 Inter-sink bridge quartz segments */}
      {([-0.575, 0.575] as const).map((bx, bi) => (
        <mesh key={`q-br-${bi}`} position={[bx, 0.84, -0.02 * wallDir]} castShadow receiveShadow>
          <boxGeometry args={[0.67, 0.14, 0.36]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.18} metalness={0.05} />
        </mesh>
      ))}
      {/* Angled brushed-slate under-counter modesty apron */}
      <mesh position={[0, 0.54, 0.19 * wallDir]} rotation={[0.24 * wallDir, 0, 0]}>
        <boxGeometry args={[3.50, 0.44, 0.04]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.55} roughness={0.32} />
      </mesh>
      {/* 3 Genuine Recessed Concave Hollow Porcelain Washbasins (`lõm lòng trong`), Chrome Sensor Faucets, Animated Water & Soap Dispensers */}
      {sinks.map((sink, si) => {
        const sx = [-1.15, 0, 1.15][si];
        return (
          <group key={sink.id} position={[sx, 0.915, 0]}>
            {/* Deep concave hollow white porcelain undermount sink bowl descending 14.5cm below countertop (Y = 0.77..0.915) */}
            <mesh
              geometry={getSharedHollowBowlGeo(0.25, 0.185, 0.165, 0.02, 0.012, 28)}
              position={[0, -0.165, -0.02 * wallDir]}
              scale={[1.02, 1, 0.76]}
              receiveShadow
            >
              <meshPhysicalMaterial
                color="#ffffff"
                roughness={0.10}
                metalness={0.04}
                clearcoat={0.85}
                clearcoatRoughness={0.08}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Recessed chrome pop-up drain & dark drain aperture at bottom of hollow sink bowl */}
            <mesh position={[0, -0.142, -0.02 * wallDir]}>
              <cylinderGeometry args={[0.032, 0.032, 0.008, 16]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.16} />
            </mesh>
            <mesh position={[0, -0.137, -0.02 * wallDir]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.020, 14]} />
              <meshStandardMaterial color="#1e293b" roughness={0.4} />
            </mesh>
            {/* Chrome sensor faucet angled toward hollow basin center */}
            <mesh position={[0, 0.08, 0.22 * wallDir]} rotation={[-0.45 * wallDir, 0, 0]}>
              <cylinderGeometry args={[0.015, 0.018, 0.16, 10]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.12} />
            </mesh>
            <AnimatedFaucetWater sinkId={sink.id} faucetOffsetZ={0.22 * wallDir} />
            {/* Wall-mounted white automatic soap dispenser */}
            <mesh position={[0.26, 0.24, 0.28 * wallDir]}>
              <boxGeometry args={[0.08, 0.16, 0.07]} />
              <meshStandardMaterial color="#ffffff" roughness={0.22} />
            </mesh>
          </group>
        );
      })}
      {/* Wide Panoramic Live-Reflective Mirror spanning vanity counter + warm LED halo */}
      <RestroomVanityLiveMirror gender={gender} wallDir={wallDir} />
      <mesh position={[0, 2.48, 0.28 * wallDir]}>
        <boxGeometry args={[3.58, 0.03, 0.05]} />
        <meshStandardMaterial color="#fff9eb" emissive="#ffe5a3" emissiveIntensity={1.6} />
      </mesh>
    </group>
  );
}

/**
 * Sleek Recessed Ivory-Stone & Hairline Champagne-Gold Architectural Portal Frame
 * surrounding the Restroom Main Entrance without clunky corner blocks.
 */
function RestroomEntranceOrnamentalBorder({
  horizTrimTex,
  vertTrimTex
}: {
  horizTrimTex: THREE.CanvasTexture;
  vertTrimTex: THREE.CanvasTexture;
}) {
  return (
    <group name="wc-entrance-ornamental-border">
      {/* ── Sleek Mitered Top Portal Frieze (Z ∈ [-45.78, -36.22] at Y = 3.41) ── */}
      <mesh position={[-12.885, 3.41, -41.0]}>
        <boxGeometry args={[0.046, 0.16, 9.56]} />
        <meshStandardMaterial map={horizTrimTex} roughness={0.22} metalness={0.12} />
      </mesh>
      {/* Crisp hairline satin champagne-gold upper & lower lintel beads */}
      <mesh position={[-12.868, 3.495, -41.0]}>
        <boxGeometry args={[0.036, 0.018, 9.59]} />
        <meshStandardMaterial color="#d8c08a" metalness={0.78} roughness={0.24} />
      </mesh>
      <mesh position={[-12.868, 3.325, -41.0]}>
        <boxGeometry args={[0.036, 0.018, 9.26]} />
        <meshStandardMaterial color="#d8c08a" metalness={0.78} roughness={0.24} />
      </mesh>
      {/* Clean soffit return & subtle recessed warm cove glow under the entrance lintel */}
      <mesh position={[-13.06, 3.33, -41.0]}>
        <boxGeometry args={[0.33, 0.022, 9.24]} />
        <meshStandardMaterial color="#e5d7bb" metalness={0.35} roughness={0.32} />
      </mesh>
      <mesh position={[-12.96, 3.318, -41.0]}>
        <boxGeometry args={[0.04, 0.012, 9.10]} />
        <meshStandardMaterial color="#fff9eb" emissive="#fff0cc" emissiveIntensity={1.25} />
      </mesh>

      {/* ── Sleek Full-Height Left & Right Portal Jambs (cleanly mitered into lintel & floor skirting) ── */}
      {([-45.69, -36.31] as const).map((pz, idx) => {
        const innerSign = idx === 0 ? 1 : -1; // points toward entrance opening
        return (
          <group key={`portal-pilaster-${idx}`} position={[-12.885, 0, pz]}>
            {/* Flush honed-stone patterned portal trim band */}
            <mesh position={[0, 1.745, 0]}>
              <boxGeometry args={[0.046, 3.17, 0.16]} />
              <meshStandardMaterial map={vertTrimTex} roughness={0.22} metalness={0.12} />
            </mesh>
            {/* Twin hairline satin champagne-gold edge beads */}
            <mesh position={[0.017, 1.745, -0.088]}>
              <boxGeometry args={[0.036, 3.17, 0.016]} />
              <meshStandardMaterial color="#d8c08a" metalness={0.78} roughness={0.24} />
            </mesh>
            <mesh position={[0.017, 1.745, 0.088]}>
              <boxGeometry args={[0.036, 3.17, 0.016]} />
              <meshStandardMaterial color="#d8c08a" metalness={0.78} roughness={0.24} />
            </mesh>
            {/* Clean champagne-gold corner wrap lining the inner doorway reveal */}
            <mesh position={[-0.175, 1.745, innerSign * 0.095]}>
              <boxGeometry args={[0.33, 3.17, 0.018]} />
              <meshStandardMaterial color="#e3d5b7" metalness={0.42} roughness={0.30} />
            </mesh>
          </group>
        );
      })}

      {/* ── Refined Inner Vestibule Center Wall Trim (clean hairline champagne-gold border) ── */}
      {([-42.58, -39.42] as const).map((vz, idx) => (
        <group key={`vestibule-trim-${idx}`} position={[-13.80, 0, vz]}>
          <mesh position={[0, 1.745, 0]}>
            <boxGeometry args={[0.032, 3.17, 0.09]} />
            <meshStandardMaterial map={vertTrimTex} roughness={0.22} metalness={0.12} />
          </mesh>
          <mesh position={[0.012, 1.745, 0.05]}>
            <boxGeometry args={[0.022, 3.17, 0.012]} />
            <meshStandardMaterial color="#d8c08a" metalness={0.78} roughness={0.24} />
          </mesh>
          <mesh position={[0.012, 1.745, -0.05]}>
            <boxGeometry args={[0.022, 3.17, 0.012]} />
            <meshStandardMaterial color="#d8c08a" metalness={0.78} roughness={0.24} />
          </mesh>
        </group>
      ))}
      {/* Matching hairline top trim bar on inner vestibule wall */}
      <mesh position={[-13.79, 3.33, -41.0]}>
        <boxGeometry args={[0.032, 0.016, 3.26]} />
        <meshStandardMaterial color="#d8c08a" metalness={0.78} roughness={0.24} />
      </mesh>
    </group>
  );
}

/**
 * Complete Upgraded MEN'S & WOMEN'S RESTROOMS (X ∈ [-18.8, -13.0], Z ∈ [-48.5, -33.5])
 * - Seamless luminous white stone exterior facade (ZERO dark gray grout lines!) + gilded floral ornamental portal molding
 * - Concave wall-mounted Men's ceramic urinals with deep inward bowl cavity
 * - Proximity-activated live-reflective panoramic vanity mirrors in BOTH Men's & Women's restrooms
 * - Always-visible, zero-flicker stall privacy partitions & automatic stall door stand-up/close after player exits
 * - Zero overhead screaming text boxes above NPCs
 */
export function MallRestroomInterior() {
  const whiteFloralFacadeTex = useMemo(() => createRestroomTileTexture('white_floral_facade'), []);
  const creamVestibuleTex = useMemo(() => createRestroomTileTexture('cream_vestibule'), []);
  const terrazzoFloorTex = useMemo(() => createRestroomTileTexture('terrazzo_floor'), []);
  const slateTileTex = useMemo(() => createRestroomTileTexture('slate_tile'), []);
  const whiteTileTex = useMemo(() => createRestroomTileTexture('white_tile'), []);
  const lightOakTex = useMemo(() => createRestroomTileTexture('light_oak'), []);
  const blueMaleSignTex = useMemo(() => createBlueBladeSignTexture('male'), []);
  const blueFemaleSignTex = useMemo(() => createBlueBladeSignTexture('female'), []);
  const horizTrimTex = useMemo(() => createEntranceOrnamentalTrimTexture('horizontal'), []);
  const vertTrimTex = useMemo(() => createEntranceOrnamentalTrimTexture('vertical'), []);
  const urinalShellGeo = useMemo(() => createConcaveUrinalShellGeo(), []);
  const urinalCavityGeo = useMemo(() => createConcaveUrinalInnerCavityGeo(), []);

  useEffect(() => {
    return () => {
      whiteFloralFacadeTex.dispose();
      creamVestibuleTex.dispose();
      terrazzoFloorTex.dispose();
      slateTileTex.dispose();
      whiteTileTex.dispose();
      lightOakTex.dispose();
      blueMaleSignTex.dispose();
      blueFemaleSignTex.dispose();
      horizTrimTex.dispose();
      vertTrimTex.dispose();
      urinalShellGeo.dispose();
      urinalCavityGeo.dispose();
    };
  }, [
    whiteFloralFacadeTex,
    creamVestibuleTex,
    terrazzoFloorTex,
    slateTileTex,
    whiteTileTex,
    lightOakTex,
    blueMaleSignTex,
    blueFemaleSignTex,
    horizTrimTex,
    vertTrimTex,
    urinalShellGeo,
    urinalCavityGeo
  ]);

  const menStalls = useMemo(() => RESTROOM_STALLS.filter((s) => s.gender === 'male'), []);
  const womenStalls = useMemo(() => RESTROOM_STALLS.filter((s) => s.gender === 'female'), []);

  return (
    <group name="mall-wc-restroom-blender-detailed">
      {/* ══ 1. FLOORS & CEILING LIGHT PANELS ══ */}
      <mesh position={[-15.9, 0.017, -41.0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.8, 15.0]} />
        <meshStandardMaterial map={terrazzoFloorTex} roughness={0.34} metalness={0.08} />
      </mesh>
      {([-46.4, -43.4, -38.6, -35.6] as const).map((lz, i) => (
        <group key={`wc-ceil-light-${i}`} position={[-15.8, 4.66, lz]}>
          <mesh>
            <boxGeometry args={[1.35, 0.04, 0.36]} />
            <meshStandardMaterial color="#ffffff" emissive="#f8fafc" emissiveIntensity={1.65} />
          </mesh>
        </group>
      ))}

      {/* ══ 2. UNIFIED PERIMETER STRUCTURAL WALLS (BOTH MEN'S & WOMEN'S MATCH MEN'S CLEAN STYLE) ══ */}
      {/* North Wall (Men's Urinal Wall, Z = -48.42) */}
      <mesh position={[-15.9, 2.37, -48.42]} receiveShadow>
        <boxGeometry args={[5.8, 4.74, 0.22]} />
        <meshStandardMaterial map={whiteTileTex} roughness={0.38} />
      </mesh>
      {/* South Wall (Women's End Wall — unified bright white rectangular ceramic tiles matching Men's!) */}
      <mesh position={[-15.9, 2.37, -33.58]} receiveShadow>
        <boxGeometry args={[5.8, 4.74, 0.22]} />
        <meshStandardMaterial map={whiteTileTex} roughness={0.38} />
      </mesh>
      {/* West Wall behind ALL 6 stalls: unified architectural slate-grey tiles matching Men's! */}
      <mesh
        name="wc-divider-wall-west"
        userData={{ occlusionExempt: true }}
        frustumCulled={false}
        position={[-18.74, 2.37, -41.0]}
        receiveShadow
      >
        <boxGeometry args={[0.22, 4.74, 14.8]} />
        <meshStandardMaterial map={slateTileTex} roughness={0.44} />
      </mesh>
      {/* Central Divider Wall separating Men's & Women's Vanities (Z = -41.0, X ∈ [-18.7, -14.0]) — ALWAYS visible! */}
      <mesh
        name="wc-divider-wall-center"
        userData={{ occlusionExempt: true }}
        frustumCulled={false}
        position={[-16.35, 2.37, -41.0]}
        receiveShadow
      >
        <boxGeometry args={[4.75, 4.74, 0.24]} />
        <meshStandardMaterial map={whiteTileTex} roughness={0.38} />
      </mesh>

      {/* ══ 3. SEAMLESS WHITE STONE MAIN ENTRANCE FACADE (ZERO DARK GRAY GROUT LINES!) + ORNATE PORTAL BORDER ══ */}
      {/* Outer Bright Seamless White Stone Columns flanking entrance portal (X = -13.06, facing +X) */}
      <mesh position={[-13.06, 2.37, -47.05]} receiveShadow>
        <boxGeometry args={[0.32, 4.74, 2.9]} />
        <meshStandardMaterial map={whiteFloralFacadeTex} roughness={0.20} metalness={0.04} />
      </mesh>
      <mesh position={[-13.06, 2.37, -34.95]} receiveShadow>
        <boxGeometry args={[0.32, 4.74, 2.9]} />
        <meshStandardMaterial map={whiteFloralFacadeTex} roughness={0.20} metalness={0.04} />
      </mesh>
      {/* Top Seamless White Stone Header Lintel spanning entire entrance portal */}
      <mesh position={[-13.06, 4.04, -41.0]}>
        <boxGeometry args={[0.32, 1.40, 9.25]} />
        <meshStandardMaterial map={whiteFloralFacadeTex} roughness={0.20} metalness={0.04} />
      </mesh>
      {/* Center Vestibule Back Wall facing East (+X) clad in matching seamless white stone */}
      <mesh position={[-13.92, 2.37, -41.0]} receiveShadow>
        <boxGeometry args={[0.22, 4.74, 3.25]} />
        <meshStandardMaterial map={whiteFloralFacadeTex} roughness={0.22} metalness={0.04} />
      </mesh>
      {/* Carved Champagne-Gold & Ivory Botanical Ornamental Border around Restroom Main Entrance */}
      <RestroomEntranceOrnamentalBorder horizTrimTex={horizTrimTex} vertTrimTex={vertTrimTex} />

      {/* Subtle warm-white hidden cove LED strip along top of vestibule wall */}
      <mesh position={[-13.78, 3.36, -41.0]}>
        <boxGeometry args={[0.04, 0.05, 3.15]} />
        <meshStandardMaterial color="#ffffff" emissive="#fff4dc" emissiveIntensity={1.85} />
      </mesh>
      {/* Sleek Flush Architectural Marble & Brushed Champagne-Gold Skirting Baseboards ("chân tường") */}
      {([-47.05, -34.95] as const).map((rz, i) => (
        <group key={`facade-baseboard-${i}`} position={[-12.885, 0, rz]}>
          {/* Honed warm travertine stone skirting plinth flush to floor */}
          <mesh position={[0, 0.075, 0]} receiveShadow>
            <boxGeometry args={[0.048, 0.15, 2.92]} />
            <meshStandardMaterial color="#eae2d4" roughness={0.24} metalness={0.08} />
          </mesh>
          {/* Hairline brushed champagne-gold top cap trim */}
          <mesh position={[0.008, 0.156, 0]}>
            <boxGeometry args={[0.052, 0.016, 2.93]} />
            <meshStandardMaterial color="#d8c08a" metalness={0.80} roughness={0.22} />
          </mesh>
          {/* Return wrap around the doorway opening edge */}
          <mesh position={[-0.175, 0.075, i === 0 ? 1.46 : -1.46]} receiveShadow>
            <boxGeometry args={[0.35, 0.15, 0.036]} />
            <meshStandardMaterial color="#eae2d4" roughness={0.24} metalness={0.08} />
          </mesh>
          <mesh position={[-0.175, 0.156, i === 0 ? 1.46 : -1.46]}>
            <boxGeometry args={[0.36, 0.016, 0.040]} />
            <meshStandardMaterial color="#d8c08a" metalness={0.80} roughness={0.22} />
          </mesh>
        </group>
      ))}
      {/* Matching flush marble & champagne-gold skirting along the center vestibule back wall */}
      <group position={[-13.80, 0, -41.0]}>
        <mesh position={[0, 0.075, 0]} receiveShadow>
          <boxGeometry args={[0.042, 0.15, 3.26]} />
          <meshStandardMaterial color="#eae2d4" roughness={0.24} metalness={0.08} />
        </mesh>
        <mesh position={[0.006, 0.156, 0]}>
          <boxGeometry args={[0.046, 0.016, 3.27]} />
          <meshStandardMaterial color="#d8c08a" metalness={0.80} roughness={0.22} />
        </mesh>
      </group>
      {/* Twin Vertical Glowing Cobalt-Blue Projecting Lightbox Signs (metallic-grey brackets) */}
      <group position={[-12.76, 2.88, -46.15]}>
        <mesh castShadow>
          <boxGeometry args={[0.30, 0.86, 0.14]} />
          <meshStandardMaterial color="#8f99a6" metalness={0.76} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, 0.074]}>
          <planeGeometry args={[0.26, 0.80]} />
          <meshStandardMaterial map={blueMaleSignTex} emissive="#3b82f6" emissiveMap={blueMaleSignTex} emissiveIntensity={1.15} />
        </mesh>
        <mesh position={[0, 0, -0.074]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.26, 0.80]} />
          <meshStandardMaterial map={blueMaleSignTex} emissive="#3b82f6" emissiveMap={blueMaleSignTex} emissiveIntensity={1.15} />
        </mesh>
      </group>
      <group position={[-12.76, 2.88, -35.85]}>
        <mesh castShadow>
          <boxGeometry args={[0.30, 0.86, 0.14]} />
          <meshStandardMaterial color="#8f99a6" metalness={0.76} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, 0.074]}>
          <planeGeometry args={[0.26, 0.80]} />
          <meshStandardMaterial map={blueFemaleSignTex} emissive="#3b82f6" emissiveMap={blueFemaleSignTex} emissiveIntensity={1.15} />
        </mesh>
        <mesh position={[0, 0, -0.074]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.26, 0.80]} />
          <meshStandardMaterial map={blueFemaleSignTex} emissive="#3b82f6" emissiveMap={blueFemaleSignTex} emissiveIntensity={1.15} />
        </mesh>
      </group>
      {/* Central Tall Service Door with Stainless Kickplate & Lever Handle */}
      <group position={[-13.80, 0, -41.0]}>
        <mesh position={[0, 1.56, 0]}>
          <boxGeometry args={[0.04, 3.12, 0.82]} />
          <meshStandardMaterial map={creamVestibuleTex} color="#f5f6f4" roughness={0.30} />
        </mesh>
        <mesh position={[0.025, 0.16, 0]}>
          <boxGeometry args={[0.01, 0.32, 0.78]} />
          <meshStandardMaterial color="#b4bcc6" metalness={0.86} roughness={0.22} />
        </mesh>
        <mesh position={[0.045, 1.04, 0.28]}>
          <boxGeometry args={[0.05, 0.04, 0.14]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.16} />
        </mesh>
      </group>
      {/* Sculpted 3D Royal-Blue Male Pictogram (North) & Crimson-Red Female Pictogram (South) */}
      <SculptedPictogram3D position={[-13.78, 1.98, -42.05]} rotationY={Math.PI / 2} gender="male" />
      <SculptedPictogram3D position={[-13.78, 1.98, -39.95]} rotationY={Math.PI / 2} gender="female" />

      {/* ══ 4. MEN'S RESTROOM INTERIOR (WC NAM: Z ∈ [-48.3, -41.1]) ══ */}
      {menStalls.map((stall) => (
        <InteractiveRestroomStall key={stall.id} stall={stall} lightOakTex={lightOakTex} />
      ))}
      {([-16.45, -15.55, -14.65] as const).map((ux, ui) => (
        <SculptedMensUrinal
          key={`men-urinal-${ui}`}
          position={[ux, 0.86, -48.31]}
          shellGeo={urinalShellGeo}
          cavityGeo={urinalCavityGeo}
          showDividerRight={ui < 2}
        />
      ))}
      <UnifiedVanitySinkRow gender="male" />
      <RecessedHandDryerCabinet position={[-13.24, 0, -46.8]} rotationY={-Math.PI / 2} />

      {/* ══ 5. WOMEN'S RESTROOM INTERIOR (WC NỮ: Z ∈ [-40.9, -33.7]) — UNIFIED TO MATCH MEN'S! ══ */}
      {womenStalls.map((stall) => (
        <InteractiveRestroomStall key={stall.id} stall={stall} lightOakTex={lightOakTex} />
      ))}
      <UnifiedVanitySinkRow gender="female" />
      <RecessedHandDryerCabinet position={[-13.24, 0, -35.2]} rotationY={-Math.PI / 2} />
    </group>
  );
}
