import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  useGameStore,
  type FacialExpression,
  type PlayableCharacterId,
  type PlayableOutfitPreset
} from '../store/useGameStore';
import { useSafeExpressionTextures, useSafeGLTF } from './safeTextureLoader';
import {
  CHARACTER_REFINEMENT_CONFIG,
  configureRefinedBodySkinMaterial,
  configureRefinedFaceMaterial,
  configureRefinedHairMaterial,
  configureRefinedHuongBodySkinMaterial,
  configureRefinedHuongFaceMaterial,
  createBlackLotusTopTexture,
  createRefinedExpressionTexture,
  sculptStudioFaceGeometry,
  sculptStudioHairGeometry,
  type FaceBlendShaderUniforms,
  type HuongSkinSyncUniform
} from './characterRefinement';

const KJJ_MODEL_URL = '/models/characters/kjjm/character-studio.glb?v=11';
const KJJ_OUTFIT_CHIC_URL = KJJ_MODEL_URL;

function resolveRoyalCharacterModelUrl(
  _characterId: PlayableCharacterId,
  preset: PlayableOutfitPreset
): string {
  if (preset === 'elegant') return KJJ_OUTFIT_CHIC_URL;
  return KJJ_MODEL_URL;
}

const EXPRESSION_URLS: Record<FacialExpression, string> = {
  neutral: '/textures/expressions/neutral.png',
  smile: '/textures/expressions/smile.png',
  serious: '/textures/expressions/serious.png',
  surprised: '/textures/expressions/surprised.png',
  shy: '/textures/expressions/shy.png',
  thinking: '/textures/expressions/thinking.png',
  puzzled: '/textures/expressions/puzzled.png',
  sad: '/textures/expressions/sad.png',
  calm: '/textures/expressions/calm.png'
};

interface StageBoneEntry {
  bone: THREE.Bone;
  restLocalQuat: THREE.Quaternion;
  parentCharQuat: THREE.Quaternion;
  parentCharQuatInv: THREE.Quaternion;
}

const PEDESTAL_X: Record<PlayableCharacterId, number> = {
  huong: 0.0,
  kjj: 0.0
};
const PEDESTAL_Z = 0.15;
const PEDESTAL_TOP_Y = 0.42;

const _stageEuler = new THREE.Euler();
const _stageDeltaQ = new THREE.Quaternion();
const _stageOutQ = new THREE.Quaternion();

function setStageBoneCharRot(
  rig: Record<string, StageBoneEntry>,
  name: string,
  pitchX: number,
  yawY: number,
  rollZ: number
) {
  const entry = rig[name];
  if (!entry) return;
  _stageEuler.set(pitchX, yawY, rollZ, 'YXZ');
  _stageDeltaQ.setFromEuler(_stageEuler);
  _stageOutQ
    .copy(entry.parentCharQuatInv)
    .multiply(_stageDeltaQ)
    .multiply(entry.parentCharQuat)
    .multiply(entry.restLocalQuat);
  entry.bone.quaternion.copy(_stageOutQ);
}

/**
 * Generates a rich dark obsidian-marble & 24K gold royal lotus/fretwork floor texture.
 */
function createRoyalFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Bright Carrara white-ivory marble gallery floor
    const bg = ctx.createRadialGradient(size * 0.5, size * 0.5, 40, size * 0.5, size * 0.5, size * 0.72);
    bg.addColorStop(0, '#f8fafc');
    bg.addColorStop(0.55, '#eef2f6');
    bg.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Subtle pearl-silver marble veining
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 28; i++) {
      const y = (i / 28) * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.33, y + ((i % 3) - 1) * 26, size * 0.66, y - ((i % 2) - 0.5) * 24, size, y + 8);
      ctx.stroke();
    }

    // Concentric brushed silver-champagne inlay rings & lotus compass
    const cx = size * 0.5;
    const cy = size * 0.5;
    ctx.save();
    ctx.translate(cx, cy);

    const radii = [455, 436, 330, 316, 205, 192, 86];
    radii.forEach((r, idx) => {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = idx % 2 === 0 ? 'rgba(148, 163, 184, 0.36)' : 'rgba(148, 163, 184, 0.20)';
      ctx.lineWidth = idx === 0 || idx === 2 ? 3.5 : 1.8;
      ctx.stroke();
    });

    // 16-petal pearl lotus medallion
    for (let p = 0; p < 16; p++) {
      ctx.save();
      ctx.rotate((p * Math.PI * 2) / 16);
      ctx.beginPath();
      ctx.moveTo(0, -90);
      ctx.quadraticCurveTo(32, -148, 0, -190);
      ctx.quadraticCurveTo(-32, -148, 0, -90);
      ctx.strokeStyle = p % 2 === 0 ? 'rgba(148, 163, 184, 0.32)' : 'rgba(148, 163, 184, 0.18)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    // 24 radial fretwork ticks between outer rings
    for (let k = 0; k < 24; k++) {
      const ang = (k * Math.PI * 2) / 24;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * 332, Math.sin(ang) * 332);
      ctx.lineTo(Math.cos(ang) * 434, Math.sin(ang) * 434);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();

    // Outer architectural border
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.30)';
    ctx.lineWidth = 6;
    ctx.strokeRect(22, 22, size - 44, size - 44);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, size - 72, size - 72);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an organic, soft multi-puff smoke sprite texture with zero hard square borders.
 */
function createAtmosphericSmokeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const puffs: ReadonlyArray<[number, number, number, number]> = [
      [0.50, 0.50, 0.44, 0.34],
      [0.38, 0.46, 0.30, 0.22],
      [0.62, 0.48, 0.29, 0.22],
      [0.47, 0.38, 0.28, 0.18],
      [0.53, 0.60, 0.31, 0.20],
      [0.34, 0.57, 0.24, 0.14],
      [0.65, 0.58, 0.24, 0.14]
    ];
    for (const [px, py, pr, alpha] of puffs) {
      const gx = px * size;
      const gy = py * size;
      const gr = pr * size;
      const grad = ctx.createRadialGradient(gx, gy, gr * 0.06, gx, gy, gr);
      grad.addColorStop(0, `rgba(246, 236, 222, ${alpha})`);
      grad.addColorStop(0.45, `rgba(225, 212, 198, ${alpha * 0.52})`);
      grad.addColorStop(0.78, `rgba(195, 182, 172, ${alpha * 0.16})`);
      grad.addColorStop(1, 'rgba(180, 168, 160, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a vertical volumetric god-ray cone gradient texture (soft top & bottom fade).
 */
function createVolumetricBeamTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, 'rgba(255, 232, 178, 0.0)');
    grad.addColorStop(0.14, 'rgba(255, 230, 170, 0.48)');
    grad.addColorStop(0.55, 'rgba(255, 218, 142, 0.26)');
    grad.addColorStop(0.88, 'rgba(255, 206, 120, 0.09)');
    grad.addColorStop(1.0, 'rgba(255, 198, 108, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft circular golden dust-mote sprite texture for floating particles inside the spotlight beam.
 */
function createGoldMoteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 248, 220, 1)');
    g.addColorStop(0.35, 'rgba(255, 215, 128, 0.72)');
    g.addColorStop(1, 'rgba(255, 190, 80, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Traditional Royal Lattice Screen Backdrop Panel ("Bình phong gỗ gụ sơn son thếp vàng").
 */
function RoyalFoldingScreen({
  position,
  rotationY = 0
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Bright ivory-alabaster outer frame */}
      <mesh position={[0, 1.55, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.52, 3.1, 0.08]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.34} metalness={0.12} />
      </mesh>
      {/* Clean pearl-white inner panel */}
      <mesh position={[0, 1.55, 0.045]}>
        <boxGeometry args={[1.34, 2.86, 0.02]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.55} metalness={0.05} />
      </mesh>
      {/* Brushed champagne-silver inner border moldings */}
      <mesh position={[0, 2.99, 0.055]}>
        <boxGeometry args={[1.42, 0.045, 0.035]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.55} />
      </mesh>
      <mesh position={[0, 0.12, 0.055]}>
        <boxGeometry args={[1.42, 0.05, 0.035]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.55} />
      </mesh>
      {([-0.68, 0.68] as const).map((sx, idx) => (
        <mesh key={idx} position={[sx, 1.55, 0.055]}>
          <boxGeometry args={[0.042, 2.92, 0.035]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.55} />
        </mesh>
      ))}
      {/* Minimalist silver lattice bars & central medallion */}
      {([0.75, 1.55, 2.35] as const).map((ly, idx) => (
        <mesh key={`hbar-${idx}`} position={[0, ly, 0.06]}>
          <boxGeometry args={[1.28, 0.024, 0.02]} />
          <meshStandardMaterial color="#d4dce6" roughness={0.32} metalness={0.48} />
        </mesh>
      ))}
      {([-0.34, 0, 0.34] as const).map((lx, idx) => (
        <mesh key={`vbar-${idx}`} position={[lx, 1.55, 0.06]}>
          <boxGeometry args={[0.022, 2.78, 0.02]} />
          <meshStandardMaterial color="#d4dce6" roughness={0.32} metalness={0.48} />
        </mesh>
      ))}
      <mesh position={[0, 1.72, 0.068]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.22, 0.22, 0.022, 24]} />
        <meshStandardMaterial color="#dbe3ee" roughness={0.24} metalness={0.62} />
      </mesh>
    </group>
  );
}

/**
 * Bright Architectural Limestone & Brushed Silver Gallery Column.
 */
function RoyalPalaceColumn({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.14, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.34, 0.40, 0.28, 20]} />
        <meshStandardMaterial color="#dce3ec" roughness={0.36} metalness={0.14} />
      </mesh>
      <mesh position={[0, 0.30, 0]}>
        <torusGeometry args={[0.32, 0.032, 10, 24]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.26} metalness={0.58} />
      </mesh>
      <mesh position={[0, 2.45, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.26, 0.29, 4.3, 22]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.34} metalness={0.08} />
      </mesh>
      {([1.15, 2.45, 3.75] as const).map((by, idx) => (
        <mesh key={idx} position={[0, by, 0]}>
          <cylinderGeometry args={[0.282, 0.286, 0.085, 22]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.26} metalness={0.58} />
        </mesh>
      ))}
      <mesh position={[0, 4.58, 0]}>
        <cylinderGeometry args={[0.38, 0.27, 0.24, 20]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.30} metalness={0.35} />
      </mesh>
      <mesh position={[0, 4.78, 0]}>
        <boxGeometry args={[0.92, 0.20, 0.92]} />
        <meshStandardMaterial color="#e8eef5" roughness={0.40} metalness={0.12} />
      </mesh>
    </group>
  );
}

/**
 * Soft Pearl-White Modern Gallery Pendant Globe.
 */
function RoyalSilkLantern({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.52, 8]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.17, 0]}>
        <cylinderGeometry args={[0.10, 0.14, 0.05, 14]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.55} roughness={0.32} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.18, 16, 14]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#f1f5f9"
          emissiveIntensity={0.85}
          roughness={0.28}
        />
      </mesh>
    </group>
  );
}

/**
 * Bright Marble & Brushed Silver Gallery Pedestal Urn.
 */
function RoyalBronzeCenser({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <cylinderGeometry args={[0.24, 0.28, 0.12, 18]} />
        <meshStandardMaterial color="#dce3ec" roughness={0.32} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.34, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.15, 0.46, 16]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.30} metalness={0.45} />
      </mesh>
      <mesh position={[0, 0.62, 0]} castShadow>
        <cylinderGeometry args={[0.23, 0.14, 0.22, 20]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.26} metalness={0.4} />
      </mesh>
      <mesh position={[0, 0.73, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.23, 0.022, 10, 24]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.22} metalness={0.68} />
      </mesh>
    </group>
  );
}

/**
 * Generates a photorealistic soft elliptical contact shadow texture for glossy showroom floors:
 * dense central foot umbra + feathered penumbra with zero hard edges.
 */
function createEllipticalFloorShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cx = size * 0.5;
    const cy = size * 0.5;
    const grad = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.48);
    grad.addColorStop(0.0, 'rgba(15, 20, 28, 0.56)');
    grad.addColorStop(0.28, 'rgba(20, 25, 34, 0.36)');
    grad.addColorStop(0.58, 'rgba(28, 34, 44, 0.14)');
    grad.addColorStop(0.82, 'rgba(34, 40, 50, 0.04)');
    grad.addColorStop(1.0, 'rgba(34, 40, 50, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft Egg-Shaped (Ovoid) Radiant Aura Shell enveloping the selected character from head to toe.
 */
/**
 * Generates a soft radial pale warm-white floor spotlight pool texture for overlapping ground glow circles.
 */
function createSpotlightPoolTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size * 0.49);
    g.addColorStop(0.0, 'rgba(255, 252, 238, 0.46)');
    g.addColorStop(0.38, 'rgba(255, 246, 214, 0.28)');
    g.addColorStop(0.72, 'rgba(255, 238, 192, 0.11)');
    g.addColorStop(1.0, 'rgba(255, 235, 180, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 3 Overhead Pale Warm-White Ceiling Spotlights aimed directly at the selected character.
 * Casts REAL intersecting directional spotlights + shadows onto the character & floor,
 * volumetric distance-fading light beams, and 3 overlapping glowing floor circles around the feet!
 */
const CEILING_SPOT_CONFIGS: ReadonlyArray<{
  pos: [number, number, number];
  target: [number, number, number];
  floorPool: [number, number];
  poolRadius: number;
  length: number;
  bottomRadius: number;
  intensity: number;
}> = [
  {
    pos: [0.0, 3.35, 0.78],
    target: [0.0, 0.58, 0.0],
    floorPool: [0.0, -0.18],
    poolRadius: 1.02,
    length: 3.46,
    bottomRadius: 0.72,
    intensity: 2.8
  },
  {
    pos: [-1.18, 3.28, 0.40],
    target: [0.0, 0.62, 0.0],
    floorPool: [0.24, 0.08],
    poolRadius: 0.98,
    length: 3.52,
    bottomRadius: 0.68,
    intensity: 2.1
  },
  {
    pos: [1.18, 3.28, 0.40],
    target: [0.0, 0.62, 0.0],
    floorPool: [-0.24, 0.08],
    poolRadius: 0.98,
    length: 3.52,
    bottomRadius: 0.68,
    intensity: 2.1
  }
];

function SelectedCeilingSpotlights() {
  const poolTex = useMemo(() => createSpotlightPoolTexture(), []);
  const spotTarget = useMemo(() => {
    const obj = new THREE.Object3D();
    // Aim spotlights cleanly below the neck (from neck/chest down to feet) so head & face never blow out!
    obj.position.set(0, 0.60, 0);
    return obj;
  }, []);

  const beamMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColorCore: { value: new THREE.Color('#fffdf5') },
        uColorOuter: { value: new THREE.Color('#ffefc6') },
        uTime: { value: 0 }
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying float vAlong;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          // CylinderGeometry uv.y = 1.0 at lamp lens (top), 0.0 at far bottom end
          vAlong = 1.0 - uv.y;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColorCore;
        uniform vec3 uColorOuter;
        uniform float uTime;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        varying float vAlong;
        void main() {
          float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
          // Silky radial edge feathering (brightest along beam axis, soft fade toward beam edge)
          float radialSoft = pow(ndotv, 1.70);
          // Smooth emergence right out of lamp lens + clear natural falloff with distance from lamp center
          float lensEntry = smoothstep(0.0, 0.045, vAlong);
          float distFalloff = pow(clamp(1.0 - vAlong, 0.0, 1.0), 1.65);
          float shimmer = 0.96 + 0.04 * sin(uTime * 1.4 + vAlong * 4.0);
          // Soft, translucent volumetric beams (gentle & airy, never glaring)
          float alpha = lensEntry * distFalloff * radialSoft * 0.13 * shimmer;
          vec3 col = mix(uColorCore, uColorOuter, smoothstep(0.0, 0.78, vAlong));
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
  }, []);

  const beams = useMemo(() => {
    const up = new THREE.Vector3(0, 1, 0);
    return CEILING_SPOT_CONFIGS.map((cfg) => {
      const origin = new THREE.Vector3(...cfg.pos);
      const tgt = new THREE.Vector3(...cfg.target);
      const dir = tgt.clone().sub(origin).normalize();
      // Cylinder axis is +Y (top lens) -> -Y (far end), so align -Y with dir (i.e. +Y with -dir)
      const quat = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().negate());
      const center = origin.clone().addScaledVector(dir, cfg.length * 0.5);
      return {
        ...cfg,
        origin,
        center,
        quat
      };
    });
  }, []);

  useEffect(() => {
    return () => {
      beamMat.dispose();
      poolTex.dispose();
    };
  }, [beamMat, poolTex]);

  useFrame(({ clock }) => {
    beamMat.uniforms.uTime.value = clock.getElapsedTime();
  });

  return (
    <group name="selected-ceiling-spotlights">
      <primitive object={spotTarget} />

      {/* Real shadow-receiving glossy stage surface capturing all 3 intersecting spotlight shadows */}
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow renderOrder={1}>
        <planeGeometry args={[4.4, 4.4]} />
        <shadowMaterial transparent opacity={0.22} />
      </mesh>

      {beams.map((b, idx) => (
        <group key={`ceiling-spot-${idx}`}>
          {/* REAL Shadow-Casting Three.js SpotLight illuminating the character from this exact lamp angle */}
          <spotLight
            position={b.pos}
            target={spotTarget}
            color="#fff9e8"
            intensity={b.intensity}
            distance={6.8}
            angle={0.34}
            penumbra={0.78}
            decay={1.55}
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
            shadow-bias={-0.0004}
            shadow-normalBias={0.025}
          />

          {/* Sleek overhead recessed ceiling lamp housing + bright warm-white glowing lens */}
          <group position={b.origin} quaternion={b.quat}>
            <mesh position={[0, 0.05, 0]}>
              <cylinderGeometry args={[0.075, 0.095, 0.11, 20]} />
              <meshStandardMaterial color="#dce2ec" roughness={0.26} metalness={0.66} />
            </mesh>
            <mesh position={[0, -0.008, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.074, 20]} />
              <meshBasicMaterial color="#fffdf2" toneMapped={false} />
            </mesh>
          </group>

          {/* Volumetric distance-fading pale warm-white light cone */}
          <mesh position={b.center} quaternion={b.quat} renderOrder={4}>
            <cylinderGeometry args={[0.074, b.bottomRadius, b.length, 32, 1, true]} />
            <primitive object={beamMat} attach="material" />
          </mesh>

          {/* Overlapping soft glowing circular floor light pool where this beam hits the stage around the feet */}
          <mesh
            position={[b.floorPool[0], 0.010 + idx * 0.001, b.floorPool[1]]}
            rotation={[-Math.PI / 2, 0, 0]}
            renderOrder={3}
          >
            <planeGeometry args={[b.poolRadius * 2, b.poolRadius * 2]} />
            <meshBasicMaterial
              map={poolTex}
              color="#fff6db"
              transparent
              opacity={0.18}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Ground-level Soft Elliptical Contact Shadow + Invisible 360° Turntable Pivot + Egg-Shaped Hero Aura
 * (NO physical 3D pedestal disc — characters stand directly on the glossy showroom stage!).
 */
function RoyalCharacterPedestal({
  positionX,
  isSelected,
  turntableRef,
  shadowTex
}: {
  positionX: number;
  isSelected: boolean;
  turntableRef: React.RefObject<THREE.Group | null>;
  shadowTex: THREE.Texture;
}) {
  return (
    <group position={[positionX, PEDESTAL_TOP_Y, PEDESTAL_Z]}>
      {/* Invisible turntable pivot so 360° auto-spin & drag-to-spin work seamlessly */}
      <group ref={turntableRef} position={[0, 0, 0]} />

      {/* Outer soft diffused glossy-floor ambient penumbra ellipse */}
      <mesh
        position={[0, 0.003, 0.02]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[1.24, 0.76, 1]}
        renderOrder={1}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={shadowTex}
          transparent
          opacity={isSelected ? 0.42 : 0.22}
          depthWrite={false}
        />
      </mesh>

      {/* Inner crisp elliptical human-stance contact shadow directly under the feet */}
      <mesh
        position={[0, 0.006, 0.0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[0.80, 0.48, 1]}
        renderOrder={2}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={shadowTex}
          transparent
          opacity={isSelected ? 0.78 : 0.36}
          depthWrite={false}
        />
      </mesh>

      {/* Gentle Neck-to-Feet Warm-White Illumination + 3 Soft Shadow-Casting Overhead Spotlights */}
      {isSelected && (
        <>
          <pointLight position={[0, 0.88, 1.25]} color="#fffbf0" intensity={0.45} distance={4.5} decay={1.8} />
          <pointLight position={[0, 1.08, -0.85]} color="#fff4d6" intensity={0.35} distance={4.2} decay={1.8} />
          <SelectedCeilingSpotlights />
        </>
      )}
    </group>
  );
}

/**
 * Cloned, independently posed & animated 3D playable protagonist on her Royal Pedestal.
 */
function StageCharacterAvatar({
  characterId,
  outfitPreset,
  isSelected,
  maxAnisotropy,
  exprTextures,
  onSelect
}: {
  characterId: PlayableCharacterId;
  outfitPreset: PlayableOutfitPreset;
  isSelected: boolean;
  maxAnisotropy: number;
  exprTextures: Record<FacialExpression, THREE.Texture>;
  onSelect: () => void;
}) {
  const url = resolveRoyalCharacterModelUrl(characterId, outfitPreset);
  const gltf = useSafeGLTF(url);
  const rigRef = useRef<Record<string, StageBoneEntry>>({});
  const faceMeshRef = useRef<THREE.Mesh | null>(null);
  const kjjFaceUniformsRef = useRef<FaceBlendShaderUniforms>({
    uTexNext: { value: null },
    uTexCurrent: { value: null },
    uTexNeutral: { value: null },
    uMix: { value: 0 },
    uBlinkL: { value: 0 },
    uBlinkR: { value: 0 },
    uMouthOpen: { value: 0 },
    uSmile: { value: 0.25 },
    uGaze: { value: new THREE.Vector2(0, 0) }
  });
  const blinkStateRef = useRef({
    nextBlinkAt: characterId === 'huong' ? 1.6 : 2.7,
    blinkProgress: -1
  });

  const clonedScene = useMemo(() => {
    if (!gltf) return null;
    const clone = SkeletonUtils.clone(gltf.scene) as THREE.Group;
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    clone.scale.set(1, 1, 1);
    clone.updateMatrixWorld(true);

    const rootQuatInv = new THREE.Quaternion();
    clone.getWorldQuaternion(rootQuatInv).invert();

    const boneMap: Record<string, StageBoneEntry> = {};
    let foundFace: THREE.Mesh | null = null;
    const isPreBakedSculpt =
      characterId === 'kjj' ||
      Boolean(
        (gltf.asset as { extras?: { aeonSculptBaked?: boolean } } | undefined)?.extras?.aeonSculptBaked
      );
    const isPreFittedOutfit = outfitPreset !== 'default';

    let refinedNeutralTex: THREE.Texture | null = null;
    let refinedCalmTex: THREE.Texture | null = null;
    if (characterId === 'kjj') {
      refinedNeutralTex = createRefinedExpressionTexture(exprTextures.neutral, 'neutral', maxAnisotropy);
      refinedCalmTex = createRefinedExpressionTexture(exprTextures.calm, 'calm', maxAnisotropy);
      kjjFaceUniformsRef.current.uTexCurrent.value = refinedNeutralTex;
      kjjFaceUniformsRef.current.uTexNeutral.value = refinedNeutralTex;
      kjjFaceUniformsRef.current.uTexNext.value = refinedCalmTex;
    }
    const lotusTex = characterId === 'kjj' ? createBlackLotusTopTexture(maxAnisotropy) : null;
    const huongSkinSync: HuongSkinSyncUniform = { value: null };

    clone.traverse((child) => {
      if ((child as THREE.Bone).isBone) {
        const bone = child as THREE.Bone;
        const parentWorldQ = new THREE.Quaternion();
        if (bone.parent) {
          bone.parent.getWorldQuaternion(parentWorldQ);
          parentWorldQ.premultiply(rootQuatInv);
        }
        boneMap[bone.name] = {
          bone,
          restLocalQuat: bone.quaternion.clone(),
          parentCharQuat: parentWorldQ.clone(),
          parentCharQuatInv: parentWorldQ.clone().invert()
        };
      }

      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;

        if (mesh.geometry) {
          mesh.geometry = mesh.geometry.clone();
        }
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => m.clone());
        } else if (mesh.material) {
          mesh.material = mesh.material.clone();
        }

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

        if (characterId === 'kjj') {
          const isHairStrand =
            child.name.includes('Fine strands') ||
            child.name.includes('Fine_strands') ||
            child.name === 'Mesh_Hair_Strands' ||
            mats.some((m) => (m as THREE.MeshStandardMaterial)?.name?.startsWith('Hair strands'));
          if (isHairStrand) {
            mesh.visible = false;
          }

          mats.forEach((m) => {
            const mat = m as THREE.MeshStandardMaterial;
            if (!mat) return;
            if (mat.map) mat.map.anisotropy = maxAnisotropy;
            if (mat.name === 'Mat_Hair_Studio') {
              if (!isPreBakedSculpt && !isPreFittedOutfit) sculptStudioHairGeometry(mesh);
              configureRefinedHairMaterial(mat, maxAnisotropy);
            } else if (child.name === 'Mesh_Top_Default' && lotusTex) {
              mat.map = lotusTex;
              mat.color.set('#ffffff');
              mat.roughness = 0.88;
              mat.metalness = 0.0;
              mat.needsUpdate = true;
            } else if (child.name === 'Mesh_Top_Default_Collar') {
              mat.map = null;
              mat.color.set('#14151a');
              mat.roughness = 0.88;
              mat.needsUpdate = true;
            } else if (mat.name === 'Mat_Body_Kjjm') {
              configureRefinedBodySkinMaterial(mat, mesh, kjjFaceUniformsRef);
            } else if (mat.name === 'Mat_Face_Studio') {
              if (!isPreBakedSculpt && !isPreFittedOutfit) sculptStudioFaceGeometry(mesh);
              configureRefinedFaceMaterial(mat, mesh, kjjFaceUniformsRef, maxAnisotropy);
              foundFace = mesh;
            }
          });
        } else {
          // Hương (`huong.glb`): unified face & neck skin shading + dark espresso-brown hair matching Kjjm
          mats.forEach((m) => {
            const mat = m as THREE.MeshStandardMaterial;
            if (!mat) return;
            if (mat.map) {
              mat.map.anisotropy = maxAnisotropy;
            }
            if (mat.name === 'Mat_Face_Huong' || mat.name === 'Warm peach') {
              if (mat.name === 'Mat_Face_Huong') {
                configureRefinedHuongFaceMaterial(mat, mesh, huongSkinSync);
                foundFace = mesh;
              } else {
                configureRefinedHuongBodySkinMaterial(mat, mesh, huongSkinSync);
              }
            } else if (
              child.name === 'Mesh_Hair_Huong' ||
              mat.name.startsWith('Chestnut') ||
              mat.name.startsWith('Espresso')
            ) {
              mat.map = null;
              mat.color.set('#261712');
              mat.roughness = 0.48;
              mat.metalness = 0.0;
              mat.envMapIntensity = 0.26;
              mat.needsUpdate = true;
            }
          });
        }
      }
    });

    rigRef.current = boneMap;
    faceMeshRef.current = foundFace;
    return clone;
  }, [gltf, characterId, outfitPreset, exprTextures, maxAnisotropy]);

  // Selected character: crisp, vivid, full opacity; Unselected character: soft, semi-transparent fade!
  useEffect(() => {
    if (!clonedScene) return;
    clonedScene.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (!m) return;
        const std = m as THREE.MeshStandardMaterial;
        if (
          mesh.name === 'Mesh_WatchStrap' ||
          std.name === 'Watch | metallic silver strap' ||
          /watch.*strap/i.test(std.name)
        ) {
          std.color.set('#e8451c');
          std.metalness = 0.08;
          std.roughness = 0.42;
        }
        const isAlphaOverlay = std.alphaMap !== null;

        if (isAlphaOverlay) {
          // Preserve PNG alpha transparency on 3D lips & embroidered chest badge so they NEVER render as opaque smudged rectangles!
          std.transparent = true;
          std.opacity = isSelected ? 1.0 : 0.50;
          std.depthWrite = false;
          if ('emissive' in std && std.emissive) {
            std.emissive.set('#000000');
            std.emissiveIntensity = 0;
          }
        } else if (isSelected) {
          std.transparent = false;
          std.opacity = 1.0;
          std.depthWrite = true;
          if ('emissive' in std && std.emissive) {
            std.emissive.set('#2a2010');
            std.emissiveIntensity = 0.16;
          }
        } else {
          std.transparent = true;
          std.opacity = 0.50;
          std.depthWrite = true;
          if ('emissive' in std && std.emissive) {
            std.emissive.set('#000000');
            std.emissiveIntensity = 0;
          }
        }
        std.needsUpdate = true;
      });
    });
  }, [clonedScene, isSelected]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime + (characterId === 'huong' ? 0 : 1.9);
    const rig = rigRef.current;
    if (!clonedScene) return;

    // Graceful living royal exhibition pose: relaxed feminine arms, gentle breathing & head poise
    const breath = Math.sin(t * 1.65) * 0.014;
    const sway = Math.sin(t * 0.85) * 0.018;

    setStageBoneCharRot(rig, 'pelvis', 0, sway * 0.6, sway * 0.7);
    setStageBoneCharRot(rig, 'spine_01', 0.015 + breath * 0.4, -sway * 0.3, -sway * 0.4);
    setStageBoneCharRot(rig, 'spine_02', 0.01 + breath * 0.6, -sway * 0.3, -sway * 0.3);
    setStageBoneCharRot(rig, 'spine_03', -0.015 + breath * 0.5, 0, 0);
    setStageBoneCharRot(rig, 'neck_01', -0.02, sway * 0.5, 0);
    setStageBoneCharRot(
      rig,
      'head',
      isSelected ? -0.028 + Math.sin(t * 1.1) * 0.012 : 0.02,
      Math.sin(t * 0.65) * 0.045,
      isSelected ? 0.022 * Math.sin(t * 0.75) : 0
    );

    // Relax A-pose arms gently to a natural poised hang
    const armAdduct = -0.095;
    const legAdduct = 0.012;
    setStageBoneCharRot(rig, 'clavicle_l', 0, 0, -0.02);
    setStageBoneCharRot(rig, 'clavicle_r', 0, 0, 0.02);
    setStageBoneCharRot(rig, 'upperarm_l', 0.03 + breath * 0.3, 0.03, armAdduct - breath * 0.35);
    setStageBoneCharRot(rig, 'upperarm_r', 0.04 - breath * 0.3, -0.03, -armAdduct + breath * 0.35);
    setStageBoneCharRot(rig, 'lowerarm_l', -0.08, -0.04, -0.03);
    setStageBoneCharRot(rig, 'lowerarm_r', -0.09, 0.04, 0.03);
    setStageBoneCharRot(rig, 'hand_l', 0.02, 0, -0.04);
    setStageBoneCharRot(rig, 'hand_r', 0.02, 0, 0.04);

    // Balanced upright standing leg posture
    setStageBoneCharRot(rig, 'thigh_l', -0.012, 0.024, legAdduct);
    setStageBoneCharRot(rig, 'thigh_r', 0.014, -0.028, -legAdduct);
    setStageBoneCharRot(rig, 'calf_l', 0.018, 0, 0);
    setStageBoneCharRot(rig, 'calf_r', 0.024, 0, 0);

    // Natural 3D eyelid blinking & warm confident smile morphs
    const face = faceMeshRef.current;
    const dict = face?.morphTargetDictionary;
    const inf = face?.morphTargetInfluences;
    if (dict && inf) {
      const bs = blinkStateRef.current;
      if (bs.blinkProgress < 0 && t >= bs.nextBlinkAt) {
        bs.blinkProgress = 0;
        bs.nextBlinkAt = t + 2.5 + Math.random() * 2.4;
      }
      let blinkVal = 0;
      if (bs.blinkProgress >= 0) {
        bs.blinkProgress += dt / 0.17;
        if (bs.blinkProgress >= 1) {
          bs.blinkProgress = -1;
        } else {
          blinkVal = Math.sin(bs.blinkProgress * Math.PI);
        }
      }

      const setMorph = (name: string, target: number, speed = 10) => {
        const idx = dict[name];
        if (idx !== undefined) {
          inf[idx] = THREE.MathUtils.damp(inf[idx] ?? 0, target, speed, dt);
        }
      };

      const lipWaveA = Math.sin(t * 0.37 + 0.8) * Math.cos(t * 0.21);
      const lipWaveB = Math.sin(t * 0.53 + 2.1) * Math.cos(t * 0.17);
      const lipWaveC = Math.sin(t * 0.43 + 1.3) * Math.cos(t * 0.29);

      setMorph('eyeBlinkLeft', blinkVal, 32);
      setMorph('eyeBlinkRight', blinkVal, 32);
      const smileTarget = (isSelected ? 0.30 : 0.08) + 0.055 * Math.max(0, lipWaveC);
      const openTarget = 0.012 + 0.032 * Math.max(0, lipWaveA);
      setMorph('mouthSmile', smileTarget, 5.5);
      setMorph('mouthOpen', openTarget, 4.5);
      setMorph('mouthPucker', 0.045 * Math.max(0, lipWaveB), 4.5);
      setMorph('eyeSquintSmile', isSelected ? 0.20 + 0.04 * Math.max(0, lipWaveC) : 0.04, 6);
      setMorph('browOuterUpL', isSelected ? 0.08 : 0, 6);
      setMorph('browOuterUpR', isSelected ? 0.08 : 0, 6);

      if (characterId === 'kjj') {
        const u = kjjFaceUniformsRef.current;
        u.uBlinkL.value = blinkVal;
        u.uBlinkR.value = blinkVal;
        u.uSmile.value = isSelected ? 0.42 : 0.14;
        u.uMouthOpen.value = openTarget;
        u.uGaze.value.set(Math.sin(t * 0.55) * 0.0012, Math.cos(t * 0.42) * 0.0006);
      }
    }
  });

  if (!clonedScene) return null;

  return (
    <group
      position={[0, PEDESTAL_TOP_Y, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      <primitive object={clonedScene} />
    </group>
  );
}

/**
 * Grand 3D Royal Traditional Exhibition Hall Character-Selection Scene:
 * - Deep moody royal palace colonnade, obsidian-gold inlaid floor, folding lattice screens & glowing silk lanterns
 * - Volumetric overhead spotlight beam + golden dust motes tracking the selected character
 * - Multi-layered drifting floor & mid-air smoke/mist clouds
 * - Slow 360-degree auto-rotation (plus drag-to-spin) of the selected protagonist ("Hương" or "Kjj")
 */
export function RoyalCharacterSelectStage() {
  const { camera, gl } = useThree();
  const selectedCharacterId = useGameStore((s) => s.selectedCharacterId);
  const setSelectedCharacterId = useGameStore((s) => s.setSelectedCharacterId);
  const selectedOutfitPreset = useGameStore((s) => s.selectedOutfitPreset);

  const maxAnisotropy = useMemo(() => Math.min(8, gl.capabilities.getMaxAnisotropy()), [gl]);
  const exprTextures = useSafeExpressionTextures(EXPRESSION_URLS);
  const shadowTex = useMemo(() => createEllipticalFloorShadowTexture(), []);
  const moteTex = useMemo(() => createGoldMoteTexture(), []);
  const smokeTex = useMemo(() => createAtmosphericSmokeTexture(), []);
  const [backdropTex, setBackdropTex] = useState<THREE.Texture | null>(null);
  const motesPointsRef = useRef<THREE.Points>(null);

  useEffect(() => {
    return () => {
      shadowTex.dispose();
      moteTex.dispose();
      smokeTex.dispose();
    };
  }, [shadowTex, moteTex, smokeTex]);

  useEffect(() => {
    let active = true;
    const loader = new THREE.TextureLoader();
    let loadedTex: THREE.Texture | null = null;
    loader.load('/textures/character_select_bg.jpg?v=4', (tex) => {
      if (!active) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAnisotropy;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      // Flip horizontally so concave BackSide cylinder displays image un-mirrored
      tex.repeat.set(-1, 1);
      tex.offset.set(1, 0);
      tex.needsUpdate = true;
      loadedTex = tex;
      setBackdropTex(tex);
    });
    return () => {
      active = false;
      if (loadedTex) loadedTex.dispose();
    };
  }, [maxAnisotropy]);

  const kjjTurntableRef = useRef<THREE.Group>(null);

  // Interactive horizontal drag-to-rotate state on top of automatic 360° slow rotation
  const dragStateRef = useRef({
    dragging: false,
    lastX: 0,
    manualVel: 0
  });

  useEffect(() => {
    const dom = gl.domElement;
    const onDown = (e: PointerEvent) => {
      dragStateRef.current.dragging = true;
      dragStateRef.current.lastX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragStateRef.current.dragging) return;
      const dx = e.clientX - dragStateRef.current.lastX;
      dragStateRef.current.lastX = e.clientX;
      dragStateRef.current.manualVel = dx * 0.012;
      const activeGroup = kjjTurntableRef.current;
      if (activeGroup) {
        activeGroup.rotation.y += dx * 0.011;
      }
    };
    const onUp = () => {
      dragStateRef.current.dragging = false;
    };
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [gl]);

  // Pre-build 38 atmospheric drifting smoke puffs (low floor mist + rising incense haze)
  const smokeClouds = useMemo(() => {
    return Array.from({ length: 38 }).map((_, idx) => {
      const isFloorMist = idx < 24;
      const angle = (idx / (isFloorMist ? 24 : 14)) * Math.PI * 2 + idx * 0.61;
      const radius = isFloorMist ? 0.55 + (idx % 6) * 0.44 : 0.35 + (idx % 5) * 0.48;
      return {
        baseX: Math.cos(angle) * radius * 1.35,
        baseY: isFloorMist ? 0.16 + (idx % 4) * 0.11 : 0.65 + (idx % 5) * 0.34,
        baseZ: PEDESTAL_Z + Math.sin(angle) * radius * 0.95 - (isFloorMist ? 0.15 : 0.35),
        scale: isFloorMist ? 1.35 + (idx % 5) * 0.32 : 1.05 + (idx % 4) * 0.28,
        speed: 0.18 + (idx % 7) * 0.045,
        phase: idx * 1.37,
        baseOpacity: isFloorMist ? 0.22 + (idx % 3) * 0.045 : 0.13 + (idx % 3) * 0.035,
        isFloorMist
      };
    });
  }, []);
  const smokeRefs = useRef<Array<THREE.Mesh | null>>([]);

  // Floating 24K golden dust motes inside the active spotlight cone
  const moteCount = 56;
  const { moteGeo, moteMeta } = useMemo(() => {
    const positions = new Float32Array(moteCount * 3);
    const meta: Array<{ r: number; ang: number; y: number; wy: number; wang: number }> = [];
    for (let i = 0; i < moteCount; i++) {
      const r = 0.12 + ((i * 37) % 100) / 100 * 0.68;
      const ang = (i * 2.39996) % (Math.PI * 2);
      const y = 0.22 + ((i * 53) % 100) / 100 * 3.2;
      positions[i * 3] = Math.cos(ang) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(ang) * r;
      meta.push({
        r,
        ang,
        y,
        wy: 0.12 + (i % 5) * 0.04,
        wang: (i % 2 === 0 ? 1 : -1) * (0.22 + (i % 4) * 0.06)
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return { moteGeo: geo, moteMeta: meta };
  }, []);

  useEffect(() => {
    return () => {
      moteGeo.dispose();
    };
  }, [moteGeo]);

  const smoothFocusXRef = useRef<number>(PEDESTAL_X[selectedCharacterId]);
  const lookAtVecRef = useRef(new THREE.Vector3(PEDESTAL_X[selectedCharacterId] * 0.5, 1.02, PEDESTAL_Z));

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    const targetPedestalX = PEDESTAL_X[selectedCharacterId];

    // 1. Smoothly glide camera focus toward the selected protagonist (creating 3D parallax against curved backdrop!)
    smoothFocusXRef.current = THREE.MathUtils.damp(smoothFocusXRef.current, targetPedestalX, 5.0, dt);
    const fx = smoothFocusXRef.current;

    // 2. Slow, majestic 360-degree auto-rotation of the SELECTED character (~0.40 rad/s)
    //    while unselected character eases smoothly back to a poised museum angle
    const autoSpinSpeed = 0.40;
    if (!dragStateRef.current.dragging) {
      dragStateRef.current.manualVel = THREE.MathUtils.damp(dragStateRef.current.manualVel, 0, 5, dt);
    }

    const kjjGroup = kjjTurntableRef.current;
    if (kjjGroup && !dragStateRef.current.dragging) {
      kjjGroup.rotation.y += autoSpinSpeed * dt + dragStateRef.current.manualVel;
    }

    // Animate 3D depth-layered ambient dust motes behind the character for genuine spatial depth
    const motes = motesPointsRef.current;
    if (motes) {
      const posAttr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        const mm = moteMeta[i];
        const a = mm.ang + t * mm.wang * 0.45;
        const y = 0.35 + ((mm.y + t * mm.wy * 0.35) % 3.2);
        // Spread in a deep 3D horseshoe behind the character (z from -1.4 to -5.4)
        posAttr.setXYZ(
          i,
          Math.cos(a) * (1.2 + mm.r * 3.8),
          y,
          -1.4 - Math.abs(Math.sin(a)) * (1.2 + mm.r * 3.4)
        );
      }
      posAttr.needsUpdate = true;
    }

    // 3. Smooth 3D panoramic camera pan + subtle orbital parallax so foreground, mid-ground & recessed backdrop feel truly 3D!
    const aspect = state.size.width / Math.max(1, state.size.height);
    const isPortrait = aspect < 0.88;
    const camZ = isPortrait ? 5.35 : 4.25;
    const camY = isPortrait ? 1.54 : 1.48;
    const desiredCamX = fx * (isPortrait ? 0.86 : 0.66) + Math.sin(t * 0.32) * 0.14;
    const desiredCamY = camY + Math.cos(t * 0.40) * 0.028;

    camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamX, 4.4, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamY, 4.4, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, camZ, 4.4, dt);

    const persp = camera as THREE.PerspectiveCamera;
    const desiredFov = isPortrait ? 48 : 42;
    if (Math.abs(persp.fov - desiredFov) > 0.1) {
      persp.fov = THREE.MathUtils.damp(persp.fov, desiredFov, 6, dt);
      persp.updateProjectionMatrix();
    }

    const lookTargetX = fx * (isPortrait ? 0.88 : 0.72);
    const lookTargetY = isPortrait ? 1.06 : 1.12;
    lookAtVecRef.current.x = THREE.MathUtils.damp(lookAtVecRef.current.x, lookTargetX, 5.2, dt);
    lookAtVecRef.current.y = THREE.MathUtils.damp(lookAtVecRef.current.y, lookTargetY, 5.2, dt);
    lookAtVecRef.current.z = PEDESTAL_Z;
    camera.lookAt(lookAtVecRef.current);
  });

  return (
    <group name="royal-character-select-hall">
      {/* Balanced Gallery Studio Lighting: gentle & natural so skin tones stay crisp without glare */}
      <ambientLight color="#eef2f7" intensity={0.68} />
      <hemisphereLight args={['#f8fafc', '#b8c4d4', 0.54]} />

      {/* Clean neutral-white key, soft daylight fill & subtle rim light */}
      <directionalLight
        position={[2.4, 5.2, 4.2]}
        color="#ffffff"
        intensity={0.82}
      />
      <directionalLight position={[-3.6, 3.8, 3.2]} color="#e2ebf6" intensity={0.42} />
      <directionalLight position={[0.0, 3.6, -3.4]} color="#fff7e6" intensity={0.38} />

      {/* Deep Recessed 3D Curved Showroom Backdrop (always crisp & full-frame) */}
      {backdropTex && (
        <mesh position={[0, 0.35, 3.4]} renderOrder={-4}>
          <cylinderGeometry args={[17.5, 17.5, 15.6, 64, 1, true, Math.PI - 0.88, 1.76]} />
          <meshBasicMaterial
            map={backdropTex}
            color="#d8e0eb"
            side={THREE.BackSide}
            toneMapped={false}
            fog={false}
          />
        </mesh>
      )}

      {/* Subtle Floor Perspective Depth Mist behind the character */}
      <mesh
        position={[0, PEDESTAL_TOP_Y - 0.012, -1.65]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={-2}
      >
        <planeGeometry args={[12.5, 7.5]} />
        <meshBasicMaterial
          map={smokeTex}
          color="#c8d4e3"
          transparent
          opacity={0.12}
          depthWrite={false}
        />
      </mesh>

      {/* Recessed 3D Architectural Glass Depth Frames flanking the rear hall for real parallax depth */}
      {([-3.8, 3.8] as const).map((px, idx) => (
        <mesh key={`depth-glass-${idx}`} position={[px, 2.2, -3.4]} rotation={[0, idx === 0 ? 0.24 : -0.24, 0]} renderOrder={-2}>
          <boxGeometry args={[0.14, 5.4, 0.65]} />
          <meshStandardMaterial
            color="#94a3b8"
            transparent
            opacity={0.14}
            roughness={0.22}
            metalness={0.35}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* 3D Depth-Layered Floating Light Motes drifting behind the hero */}
      <points ref={motesPointsRef} geometry={moteGeo} renderOrder={-1}>
        <pointsMaterial
          map={moteTex}
          color="#f8f2dc"
          size={0.11}
          transparent
          opacity={0.38}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          sizeAttenuation
        />
      </points>

      {/* Selectable Protagonist Standing Directly on the Showroom Stage with Soft Elliptical Contact Shadow */}
      <RoyalCharacterPedestal
        positionX={PEDESTAL_X.kjj}
        isSelected={true}
        turntableRef={kjjTurntableRef}
        shadowTex={shadowTex}
      />
      <CharacterTurntableMount
        turntableRef={kjjTurntableRef}
        characterId="kjj"
        outfitPreset="default"
        isSelected={true}
        maxAnisotropy={maxAnisotropy}
        exprTextures={exprTextures}
        onSelect={() => setSelectedCharacterId('kjj')}
      />
    </group>
  );
}

/**
 * Mounts the 3D character avatar cleanly inside the pedestal's rotating turntable transform.
 */
function CharacterTurntableMount({
  turntableRef,
  characterId,
  outfitPreset,
  isSelected,
  maxAnisotropy,
  exprTextures,
  onSelect
}: {
  turntableRef: React.RefObject<THREE.Group | null>;
  characterId: PlayableCharacterId;
  outfitPreset: PlayableOutfitPreset;
  isSelected: boolean;
  maxAnisotropy: number;
  exprTextures: Record<FacialExpression, THREE.Texture>;
  onSelect: () => void;
}) {
  const followerRef = useRef<THREE.Group>(null);
  useFrame(() => {
    if (followerRef.current && turntableRef.current) {
      followerRef.current.rotation.y = turntableRef.current.rotation.y;
    }
  });

  return (
    <group ref={followerRef} position={[PEDESTAL_X[characterId], 0, PEDESTAL_Z]}>
      <StageCharacterAvatar
        characterId={characterId}
        outfitPreset={outfitPreset}
        isSelected={isSelected}
        maxAnisotropy={maxAnisotropy}
        exprTextures={exprTextures}
        onSelect={onSelect}
      />
    </group>
  );
}
