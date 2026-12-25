import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import { getSharedRoundedBoxGeo } from './roundedCushionGeo';
import {
  KICK_SCOOTER_PALETTES,
  PATIN_PALETTES,
  type KickScooterColorId,
  type PatinColorId,
  type SportTryOnItem
} from './sportGearState';

const sportPatternTexCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates crisp athletic patterned CanvasTextures (stripes, chevron, lightning, mesh_grid,
 * geo_court, carbon_neon) for Sport Shop try-on jerseys, shorts, caps, gloves, sneakers & paddles!
 */
export function getSportPatternTexture(item: SportTryOnItem): THREE.CanvasTexture {
  const key = `${item.id}:${item.pattern}:${item.primaryHex}:${item.secondaryHex}:${item.accentHex}`;
  const cached = sportPatternTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Rich athletic base gradient
    const baseGrad = ctx.createLinearGradient(0, 0, 512, 512);
    baseGrad.addColorStop(0, item.primaryHex);
    baseGrad.addColorStop(1, item.secondaryHex);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, 512, 512);

    if (item.pattern === 'stripes') {
      ctx.fillStyle = item.secondaryHex;
      for (let i = -512; i < 1024; i += 44) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 18, 0);
        ctx.lineTo(i - 160, 512);
        ctx.lineTo(i - 178, 512);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = item.accentHex;
      ctx.lineWidth = 6;
      for (let i = -256; i < 768; i += 88) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i - 170, 512);
        ctx.stroke();
      }
    } else if (item.pattern === 'chevron') {
      ctx.strokeStyle = item.accentHex;
      ctx.lineWidth = 14;
      for (let y = -64; y < 576; y += 64) {
        ctx.beginPath();
        for (let x = 0; x <= 512; x += 64) {
          const cy = x % 128 === 0 ? y : y + 32;
          if (x === 0) ctx.moveTo(x, cy);
          else ctx.lineTo(x, cy);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 5;
      for (let y = -44; y < 576; y += 64) {
        ctx.beginPath();
        for (let x = 0; x <= 512; x += 64) {
          const cy = x % 128 === 0 ? y : y + 32;
          if (x === 0) ctx.moveTo(x, cy);
          else ctx.lineTo(x, cy);
        }
        ctx.stroke();
      }
    } else if (item.pattern === 'lightning') {
      ctx.strokeStyle = item.accentHex;
      ctx.lineWidth = 12;
      for (let x = 32; x < 512; x += 96) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 30, 128);
        ctx.lineTo(x - 18, 256);
        ctx.lineTo(x + 34, 384);
        ctx.lineTo(x - 12, 512);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      for (let y = 0; y < 512; y += 32) {
        ctx.fillRect(0, y, 512, 4);
      }
    } else if (item.pattern === 'mesh_grid') {
      ctx.strokeStyle = item.accentHex;
      ctx.lineWidth = 3;
      for (let i = 0; i < 512; i += 24) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 512);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(512, i);
        ctx.stroke();
      }
      ctx.fillStyle = item.accentHex;
      ctx.globalAlpha = 0.25;
      for (let y = 0; y < 512; y += 48) {
        for (let x = 0; x < 512; x += 48) {
          ctx.fillRect(x, y, 24, 24);
        }
      }
      ctx.globalAlpha = 1;
    } else if (item.pattern === 'geo_court') {
      ctx.fillStyle = item.secondaryHex;
      for (let y = 0; y < 512; y += 128) {
        for (let x = 0; x < 512; x += 128) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 128, y);
          ctx.lineTo(x + 64, y + 64);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.strokeStyle = item.accentHex;
      ctx.lineWidth = 8;
      ctx.strokeRect(18, 18, 476, 476);
      ctx.beginPath();
      ctx.moveTo(0, 256);
      ctx.lineTo(512, 256);
      ctx.stroke();
    } else {
      // carbon_neon weave + neon slash
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let y = 0; y < 512; y += 16) {
        for (let x = (y % 32 === 0 ? 0 : 8); x < 512; x += 16) {
          ctx.fillRect(x, y, 8, 8);
        }
      }
      ctx.strokeStyle = item.accentHex;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(20, 440);
      ctx.lineTo(492, 72);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(20, 472);
      ctx.lineTo(492, 104);
      ctx.stroke();
    }

    // Sport emblem badge on chest/fabric
    ctx.fillStyle = item.accentHex;
    ctx.fillRect(190, 224, 132, 34);
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 20px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SPORT PRO', 256, 248);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  sportPatternTexCache.set(key, tex);
  return tex;
}

/**
 * 1. Sculpted 3D Patterned Athletic Cap ("Mũ thể thao họa tiết") mounted on head bone
 */
export function SportTryOnCapAttachment({ item }: { item: SportTryOnItem }) {
  const patternTex = useMemo(() => getSportPatternTexture(item), [item]);
  return (
    <group position={[0, 0.145, 0.008]} rotation={[-0.08, 0, 0]} name="sport-tryon-cap">
      {/* Main 6-panel athletic crown */}
      <mesh position={[0, 0.015, 0]} scale={[1.04, 0.82, 1.12]} castShadow>
        <sphereGeometry args={[0.104, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
        <meshStandardMaterial map={patternTex} roughness={0.55} />
      </mesh>
      {/* Top button */}
      <mesh position={[0, 0.098, 0]}>
        <sphereGeometry args={[0.012, 10, 8]} />
        <meshStandardMaterial color={item.accentHex} roughness={0.35} />
      </mesh>
      {/* Reflective athletic sweatband trim */}
      <mesh position={[0, 0.016, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.105, 0.007, 8, 28]} />
        <meshStandardMaterial
          color={item.accentHex}
          emissive={item.accentHex}
          emissiveIntensity={0.45}
          roughness={0.3}
        />
      </mesh>
      {/* Curved forward athletic visor brim */}
      <mesh position={[0, 0.014, 0.118]} rotation={[0.16, 0, 0]} scale={[1.0, 0.16, 0.92]} castShadow>
        <cylinderGeometry args={[0.095, 0.102, 0.075, 22, 1, false, -Math.PI * 0.45, Math.PI * 0.9]} />
        <meshStandardMaterial color={item.secondaryHex} roughness={0.45} />
      </mesh>
      {/* Accent racing stripe along visor tip */}
      <mesh position={[0, 0.006, 0.172]} rotation={[0.16, 0, 0]}>
        <boxGeometry args={[0.115, 0.009, 0.016]} />
        <meshStandardMaterial color={item.accentHex} emissive={item.accentHex} emissiveIntensity={0.35} />
      </mesh>
    </group>
  );
}

/**
 * 2. Sculpted 3D Patterned Fingerless Gym Gloves ("Găng tay tập gym họa tiết") on handL & handR
 */
export function SportTryOnGloveAttachment({
  item,
  side
}: {
  item: SportTryOnItem;
  side: 'left' | 'right';
}) {
  const patternTex = useMemo(() => getSportPatternTexture(item), [item]);
  const sign = side === 'left' ? 1 : -1;
  return (
    <group position={[0, 0.035, 0]} name={`sport-tryon-glove-${side}`}>
      {/* Reinforced velcro wrist wrap */}
      <mesh position={[0, -0.025, 0]} castShadow>
        <cylinderGeometry args={[0.032, 0.034, 0.036, 14]} />
        <meshStandardMaterial color={item.secondaryHex} roughness={0.55} />
      </mesh>
      {/* Bright accent wrist strap tab */}
      <mesh position={[0, -0.025, 0.033]}>
        <boxGeometry args={[0.044, 0.016, 0.008]} />
        <meshStandardMaterial color={item.accentHex} emissive={item.accentHex} emissiveIntensity={0.35} />
      </mesh>
      {/* Patterned breathable dorsal hand sleeve */}
      <mesh position={[0, 0.022, 0]} scale={[1.05, 1.0, 0.72]} castShadow>
        <boxGeometry args={[0.074, 0.072, 0.056]} />
        <meshStandardMaterial map={patternTex} roughness={0.48} />
      </mesh>
      {/* Knuckle armor accent bar */}
      <mesh position={[0, 0.048, 0.022]}>
        <boxGeometry args={[0.068, 0.014, 0.012]} />
        <meshStandardMaterial color={item.accentHex} roughness={0.3} />
      </mesh>
      {/* Anti-slip grip palm cushion */}
      <mesh position={[0, 0.02, -0.02]}>
        <boxGeometry args={[0.064, 0.056, 0.01]} />
        <meshStandardMaterial color="#111827" roughness={0.85} />
      </mesh>
      {/* Thumb sleeve guard */}
      <mesh position={[sign * 0.042, 0.014, 0.008]} rotation={[0, 0, sign * -0.45]}>
        <cylinderGeometry args={[0.014, 0.015, 0.036, 10]} />
        <meshStandardMaterial color={item.primaryHex} roughness={0.5} />
      </mesh>
    </group>
  );
}

/**
 * 3. Sculpted 3D Patterned Athletic Running Sneakers ("Giầy thể thao họa tiết") on footL & footR
 */
export function SportTryOnSneakerAttachment({
  item,
  side,
  bindInvMatrix
}: {
  item: SportTryOnItem;
  side: 'left' | 'right';
  bindInvMatrix: THREE.Matrix4;
}) {
  const patternTex = useMemo(() => getSportPatternTexture(item), [item]);
  const { pos, quat, scl } = useMemo(() => {
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    bindInvMatrix.decompose(p, q, s);
    return { pos: p, quat: q, scl: s };
  }, [bindInvMatrix]);

  const sign = side === 'left' ? 1 : -1;
  const cx = sign * 0.0928;

  return (
    <group position={pos} quaternion={quat} scale={scl} name={`sport-tryon-sneaker-${side}`}>
      <group position={[cx, 0.046, 0.042]}>
        {/* Sculpted white responsive foam midsole */}
        <mesh position={[0, -0.024, 0.012]} castShadow>
          <boxGeometry args={[0.098, 0.036, 0.255]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.36} />
        </mesh>
        {/* High-grip rubber outsole */}
        <mesh position={[0, -0.042, 0.012]}>
          <boxGeometry args={[0.10, 0.009, 0.26]} />
          <meshStandardMaterial color={item.secondaryHex} roughness={0.82} />
        </mesh>
        {/* Visible Air-cushion neon heel capsule */}
        <mesh position={[0, -0.024, -0.068]}>
          <boxGeometry args={[0.102, 0.016, 0.068]} />
          <meshStandardMaterial
            color={item.accentHex}
            emissive={item.accentHex}
            emissiveIntensity={0.65}
            roughness={0.2}
          />
        </mesh>
        {/* Patterned engineered mesh upper */}
        <mesh position={[0, 0.018, 0.008]} castShadow>
          <boxGeometry args={[0.092, 0.068, 0.228]} />
          <meshStandardMaterial map={patternTex} roughness={0.44} />
        </mesh>
        {/* Rounded sculpted toe box */}
        <mesh position={[0, 0.006, 0.116]} scale={[1.0, 0.72, 1.15]} castShadow>
          <sphereGeometry args={[0.046, 16, 12]} />
          <meshStandardMaterial map={patternTex} roughness={0.44} />
        </mesh>
        {/* Padded ankle collar */}
        <mesh position={[0, 0.056, -0.052]}>
          <cylinderGeometry args={[0.046, 0.05, 0.036, 16]} />
          <meshStandardMaterial color={item.secondaryHex} roughness={0.5} />
        </mesh>
        {/* Crisp white athletic laces */}
        {([0.005, 0.035, 0.065, 0.092] as const).map((lz, li) => (
          <mesh key={li} position={[0, 0.054 - li * 0.005, lz]}>
            <boxGeometry args={[0.054, 0.008, 0.011]} />
            <meshStandardMaterial color="#ffffff" roughness={0.6} />
          </mesh>
        ))}
        {/* Side speed-flash swoosh accent */}
        <mesh position={[sign * 0.048, 0.016, 0.018]} rotation={[0.16, 0, 0]}>
          <boxGeometry args={[0.006, 0.018, 0.115]} />
          <meshStandardMaterial color={item.accentHex} emissive={item.accentHex} emissiveIntensity={0.4} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * 4. Detailed 3D Patterned Carbon Pickleball Paddle ("Vợt Pickle Ball họa tiết") in Right Hand
 */
export function SportTryOnPickleballAttachment({ item }: { item: SportTryOnItem }) {
  const patternTex = useMemo(() => getSportPatternTexture(item), [item]);
  return (
    <group position={[0.012, 0.06, 0.03]} rotation={[0.38, 0.18, -0.24]} name="sport-tryon-pickleball">
      {/* Cushioned ribbed grip handle */}
      <mesh position={[0, 0.02, 0]} castShadow>
        <cylinderGeometry args={[0.016, 0.018, 0.135, 14]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>
      {/* Colored grip collar ring */}
      <mesh position={[0, 0.085, 0]}>
        <cylinderGeometry args={[0.018, 0.018, 0.016, 14]} />
        <meshStandardMaterial color={item.accentHex} roughness={0.3} />
      </mesh>
      {/* Butt cap */}
      <mesh position={[0, -0.048, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.014, 14]} />
        <meshStandardMaterial color={item.primaryHex} roughness={0.4} />
      </mesh>
      {/* Paddle throat */}
      <mesh position={[0, 0.115, 0]}>
        <boxGeometry args={[0.046, 0.05, 0.016]} />
        <meshStandardMaterial color={item.secondaryHex} roughness={0.35} />
      </mesh>
      {/* Wide rounded carbon-fiber patterned paddle blade */}
      <mesh position={[0, 0.245, 0]} castShadow>
        <boxGeometry args={[0.195, 0.255, 0.015]} />
        <meshStandardMaterial map={patternTex} roughness={0.28} metalness={0.22} />
      </mesh>
      {/* Protective neon edge guard frame */}
      <mesh position={[0, 0.375, 0]}>
        <boxGeometry args={[0.20, 0.014, 0.018]} />
        <meshStandardMaterial color={item.accentHex} emissive={item.accentHex} emissiveIntensity={0.45} />
      </mesh>
      {([-0.10, 0.10] as const).map((ex, ei) => (
        <mesh key={ei} position={[ex, 0.245, 0]}>
          <boxGeometry args={[0.012, 0.265, 0.018]} />
          <meshStandardMaterial color={item.accentHex} emissive={item.accentHex} emissiveIntensity={0.4} />
        </mesh>
      ))}
      {/* Signature neon-lime perforated Pickleball hovering right beside blade face! */}
      <mesh position={[0.045, 0.265, 0.046]} castShadow>
        <sphereGeometry args={[0.036, 16, 14]} />
        <meshStandardMaterial
          color="#bef264"
          emissive="#84cc16"
          emissiveIntensity={0.35}
          roughness={0.35}
        />
      </mesh>
    </group>
  );
}

let _sharedTranslucentHaloRingTex: THREE.CanvasTexture | null = null;
function getSharedTranslucentHaloRingTex(): THREE.CanvasTexture {
  if (_sharedTranslucentHaloRingTex) return _sharedTranslucentHaloRingTex;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size * 0.5;

  // Soft Gaussian-feathered translucent halo ring + subtle misty interior (zero sharp border!)
  const g = ctx.createRadialGradient(half, half, size * 0.06, half, half, half * 0.98);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.08)');
  g.addColorStop(0.45, 'rgba(255, 255, 255, 0.14)');
  g.addColorStop(0.68, 'rgba(255, 255, 255, 0.56)');
  g.addColorStop(0.80, 'rgba(255, 255, 255, 0.68)');
  g.addColorStop(0.92, 'rgba(255, 255, 255, 0.22)');
  g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _sharedTranslucentHaloRingTex = tex;
  return tex;
}

let _sharedVerticalAuraTex: THREE.CanvasTexture | null = null;
function getSharedVerticalAuraTex(): THREE.CanvasTexture {
  if (_sharedVerticalAuraTex) return _sharedVerticalAuraTex;
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.42)');
  g.addColorStop(0.45, 'rgba(255, 255, 255, 0.16)');
  g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _sharedVerticalAuraTex = tex;
  return tex;
}

let _sharedGearShadowTex: THREE.CanvasTexture | null = null;
function getSharedGearShadowTex(): THREE.CanvasTexture {
  if (_sharedGearShadowTex) return _sharedGearShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(8, 12, 22, 0.56)');
  g.addColorStop(0.55, 'rgba(8, 12, 22, 0.24)');
  g.addColorStop(1.0, 'rgba(8, 12, 22, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _sharedGearShadowTex = tex;
  return tex;
}

/**
 * Soft, translucent glowing halo ring & gentle floor contact shadow surrounding any Patin or Scooter
 * left resting on the floor after dismounting ("nằm dưới sàn và có vòng sáng mờ trong suốt bao quanh").
 */
export function SoftTranslucentGearHalo({
  radius = 0.48,
  colorHex = '#7dd3fc',
  isNear = false,
  offsetZ = 0
}: {
  radius?: number;
  colorHex?: string;
  isNear?: boolean;
  offsetZ?: number;
}) {
  const haloDiscRef = useRef<THREE.Mesh>(null);
  const auraCylRef = useRef<THREE.Mesh>(null);
  const ringTex = useMemo(() => getSharedTranslucentHaloRingTex(), []);
  const auraTex = useMemo(() => getSharedVerticalAuraTex(), []);
  const shadowTex = useMemo(() => getSharedGearShadowTex(), []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pulse = 1 + Math.sin(t * 2.8) * 0.055;
    if (haloDiscRef.current) {
      haloDiscRef.current.scale.set(pulse, pulse, 1);
      (haloDiscRef.current.material as THREE.MeshBasicMaterial).opacity =
        (isNear ? 0.68 : 0.48) + Math.sin(t * 2.8) * 0.08;
    }
    if (auraCylRef.current) {
      auraCylRef.current.scale.set(pulse, 1, pulse);
      (auraCylRef.current.material as THREE.MeshBasicMaterial).opacity =
        (isNear ? 0.34 : 0.22) + Math.sin(t * 2.8) * 0.05;
    }
  });

  const activeHex = isNear ? '#6ee7b7' : colorHex;

  return (
    <group position={[0, 0, offsetZ]}>
      {/* Grounded contact shadow directly beneath the resting skates/scooter */}
      <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
        <planeGeometry args={[radius * 1.45, radius * 1.45]} />
        <meshBasicMaterial
          map={shadowTex}
          transparent
          opacity={0.72}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-5}
          polygonOffsetUnits={-5}
        />
      </mesh>
      {/* Feathered Translucent Floor Halo Ring (zero sharp border!) */}
      <mesh
        ref={haloDiscRef}
        position={[0, 0.029, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={12}
      >
        <planeGeometry args={[radius * 2.25, radius * 2.25]} />
        <meshBasicMaterial
          map={ringTex}
          color={activeHex}
          transparent
          opacity={0.52}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-6}
          polygonOffsetUnits={-6}
        />
      </mesh>
      {/* Low Dreamy Translucent Vertical Aura Curtain rising gently around the resting gear */}
      <mesh ref={auraCylRef} position={[0, 0.11, 0]} renderOrder={13}>
        <cylinderGeometry args={[radius * 0.94, radius * 0.88, 0.19, 32, 1, true]} />
        <meshBasicMaterial
          map={auraTex}
          color={activeHex}
          transparent
          opacity={0.24}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

/**
 * Physical 3D Parked Kick Scooter resting on its kickstand on the floor (where the player dismounted!)
 */
function ParkedKickScooterWorldMesh({
  x,
  y,
  z,
  rotY,
  colorId,
  isNear
}: {
  x: number;
  y: number;
  z: number;
  rotY: number;
  colorId: KickScooterColorId;
  isNear: boolean;
}) {
  const pal = KICK_SCOOTER_PALETTES[colorId] ?? KICK_SCOOTER_PALETTES.cyan;

  return (
    <group position={[x, y, z]} rotation={[0, rotY, 0]} name="parked-kick-scooter-floor">
      {/* Soft translucent glowing halo ring surrounding the parked Scooter on the floor */}
      <SoftTranslucentGearHalo radius={0.54} colorHex={pal.deckHex} isNear={isNear} offsetZ={0.05} />
      {/* Scooter tilted slightly on kickstand with smoothly rounded deck */}
      <group rotation={[0, 0, 0.14]}>
        {/* Kickstand leg */}
        <mesh position={[-0.08, 0.055, -0.05]} rotation={[0, 0, 0.42]}>
          <cylinderGeometry args={[0.008, 0.008, 0.13, 10]} />
          <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.3} />
        </mesh>
        {/* Smoothly Rounded Deck */}
        <mesh
          position={[0, 0.095, 0.04]}
          castShadow
          geometry={getSharedRoundedBoxGeo(0.195, 0.034, 0.65, 0.016, 0.010)}
        >
          <meshPhysicalMaterial color={pal.deckHex} roughness={0.26} metalness={0.25} clearcoat={0.65} />
        </mesh>
        <mesh
          position={[0, 0.114, 0.03]}
          geometry={getSharedRoundedBoxGeo(0.152, 0.006, 0.54, 0.010, 0.003)}
        >
          <meshStandardMaterial color="#1e293b" roughness={0.92} />
        </mesh>
        {/* Rounded Urethane Wheels */}
        {([-0.32, 0.43] as const).map((wz, wi) => (
          <group key={wi} position={[0, 0.082, wz]} rotation={[0, Math.PI / 2, 0]}>
            <mesh castShadow>
              <torusGeometry args={[0.062, 0.020, 12, 24]} />
              <meshStandardMaterial color="#1e293b" roughness={0.62} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.048, 0.048, 0.028, 18]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.22} />
            </mesh>
          </group>
        ))}
        {/* Stem + T-bar */}
        <group position={[0, 0.20, 0.43]} rotation={[-0.14, 0, 0]}>
          <mesh position={[0, 0.44, 0]} castShadow>
            <cylinderGeometry args={[0.018, 0.022, 0.88, 16]} />
            <meshPhysicalMaterial color={pal.stemHex} roughness={0.24} metalness={0.45} clearcoat={0.6} />
          </mesh>
          <mesh position={[0, 0.88, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.015, 0.015, 0.44, 16]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.2} />
          </mesh>
          {([-0.165, 0.165] as const).map((gx, gi) => (
            <mesh key={gi} position={[gx, 0.88, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.022, 0.022, 0.125, 14]} />
              <meshStandardMaterial color="#1f2937" roughness={0.85} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

/**
 * Physical 3D Parked Pair of Patin Roller Skates resting neatly on the floor (where the player took them off!),
 * redesigned with:
 * - Shorter low-cut ankle cuff ("ống ngắn hơn" — top collar at y = 0.174m instead of 0.269m)
 * - Wider, chunkier cushioned footbed & sole/frame base ("bàn/đế to hơn" — 0.122m wide × 0.282m long)
 * - Generously rounded corners & smooth organic domes ("các góc bo tròn hơn")
 * - Soft translucent glowing halo ring surrounding the resting pair!
 */
function ParkedPatinSkatesWorldMesh({
  x,
  y,
  z,
  rotY,
  colorId,
  isNear
}: {
  x: number;
  y: number;
  z: number;
  rotY: number;
  colorId: PatinColorId;
  isNear: boolean;
}) {
  const pal = PATIN_PALETTES[colorId] ?? PATIN_PALETTES.pink;

  return (
    <group position={[x, y, z]} rotation={[0, rotY, 0]} name="parked-patin-skates-floor">
      {/* Soft translucent glowing halo ring surrounding the resting Patin skates */}
      <SoftTranslucentGearHalo radius={0.46} colorHex={pal.bootHex} isNear={isNear} />

      {([-0.128, 0.128] as const).map((sx, si) => (
        <group
          key={si}
          position={[sx, 0, si === 0 ? 0.022 : -0.022]}
          rotation={[0, si === 0 ? 0.12 : -0.14, 0]}
        >
          {/* 4 Plump Rounded Torus-Profile PU Wheels with Metallic Hub Bearings */}
          {([-0.106, -0.035, 0.036, 0.108] as const).map((wz, wi) => (
            <group key={wi} position={[0, 0.036, wz]}>
              <mesh rotation={[0, Math.PI / 2, 0]} castShadow>
                <torusGeometry args={[0.0235, 0.0125, 12, 24]} />
                <meshStandardMaterial
                  color={pal.wheelHex}
                  emissive={pal.wheelHex}
                  emissiveIntensity={0.28}
                  roughness={0.24}
                />
              </mesh>
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.017, 0.017, 0.025, 16]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.88} roughness={0.18} />
              </mesh>
            </group>
          ))}

          {/* Smoothly Rounded Rear Rubber Heel Brake Stopper */}
          <mesh
            position={[0, 0.044, -0.158]}
            rotation={[0.26, 0, 0]}
            geometry={getSharedRoundedBoxGeo(0.048, 0.036, 0.040, 0.012, 0.008)}
          >
            <meshStandardMaterial color="#18181b" roughness={0.85} />
          </mesh>

          {/* Wider, Beefier Rounded Brushed-Aluminum Chassis Base ("bàn/đế to hơn, bo tròn hơn") */}
          <mesh
            position={[0, 0.064, 0.002]}
            geometry={getSharedRoundedBoxGeo(0.062, 0.028, 0.284, 0.014, 0.008)}
          >
            <meshStandardMaterial color="#e2e8f0" metalness={0.86} roughness={0.2} />
          </mesh>

          {/* Wide Chunky Cushioned Midsole Platform ("bàn/đế to hơn") */}
          <mesh
            position={[0, 0.088, 0.008]}
            castShadow
            geometry={getSharedRoundedBoxGeo(0.122, 0.024, 0.282, 0.018, 0.009)}
          >
            <meshPhysicalMaterial color={pal.cuffHex} roughness={0.30} clearcoat={0.45} />
          </mesh>

          {/* Plump, Smoothly Rounded Hard-Shell Lower Boot Body */}
          <mesh
            position={[0, 0.118, 0.006]}
            castShadow
            geometry={getSharedRoundedBoxGeo(0.116, 0.072, 0.248, 0.032, 0.022)}
          >
            <meshPhysicalMaterial
              color={pal.bootHex}
              roughness={0.25}
              clearcoat={0.70}
              clearcoatRoughness={0.14}
            />
          </mesh>

          {/* Wide Sculpted Rounded Toe Dome */}
          <mesh position={[0, 0.112, 0.112]} scale={[1.04, 0.76, 1.18]} castShadow>
            <sphereGeometry args={[0.056, 20, 14]} />
            <meshPhysicalMaterial color={pal.bootHex} roughness={0.25} clearcoat={0.70} />
          </mesh>

          {/* Wide Sculpted Rounded Heel Cup */}
          <mesh position={[0, 0.124, -0.096]} scale={[1.02, 0.92, 0.96]} castShadow>
            <sphereGeometry args={[0.056, 18, 14]} />
            <meshPhysicalMaterial color={pal.cuffHex} roughness={0.32} clearcoat={0.42} />
          </mesh>

          {/* Rounded 45-deg Instep Buckle Strap */}
          <mesh
            position={[0, 0.148, 0.034]}
            rotation={[-0.42, 0, 0]}
            geometry={getSharedRoundedBoxGeo(0.118, 0.020, 0.036, 0.008, 0.006)}
          >
            <meshStandardMaterial color="#1e293b" roughness={0.40} metalness={0.35} />
          </mesh>

          {/* SHORT Low-Cut Rounded Ankle Cuff Shell + Soft Padded Collar ("ống ngắn hơn" — top at 0.174m!) */}
          <mesh position={[0, 0.150, -0.056]} castShadow>
            <cylinderGeometry args={[0.055, 0.058, 0.048, 24, 1, true]} />
            <meshPhysicalMaterial
              color={pal.cuffHex}
              roughness={0.32}
              clearcoat={0.42}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[0, 0.174, -0.056]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.052, 0.0105, 12, 26]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.52} />
          </mesh>

          {/* Deep Dark Hollow Foot-Entry Cavity */}
          <mesh position={[0, 0.148, -0.056]}>
            <cylinderGeometry args={[0.046, 0.044, 0.052, 20, 1, true]} />
            <meshBasicMaterial color="#040508" side={THREE.BackSide} />
          </mesh>
          <mesh position={[0, 0.124, -0.056]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.045, 20]} />
            <meshBasicMaterial color="#020305" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Renders any Kick Scooter or Patin Roller Skates currently left parked on the mall floor.
 */
export function ParkedSportGearWorldProps() {
  const parkedScooter = useGameStore((s) => s.parkedScooter);
  const parkedPatin = useGameStore((s) => s.parkedPatin);
  const nearbyParkedScooter = useGameStore((s) => s.nearbyParkedScooter);
  const nearbyParkedPatin = useGameStore((s) => s.nearbyParkedPatin);

  return (
    <group name="parked-sport-gear-world-props">
      {parkedScooter && (
        <ParkedKickScooterWorldMesh
          x={parkedScooter.x}
          y={parkedScooter.y}
          z={parkedScooter.z}
          rotY={parkedScooter.rotY}
          colorId={parkedScooter.colorId}
          isNear={nearbyParkedScooter}
        />
      )}
      {parkedPatin && (
        <ParkedPatinSkatesWorldMesh
          x={parkedPatin.x}
          y={parkedPatin.y}
          z={parkedPatin.z}
          rotY={parkedPatin.rotY}
          colorId={parkedPatin.colorId}
          isNear={nearbyParkedPatin}
        />
      )}
    </group>
  );
}
