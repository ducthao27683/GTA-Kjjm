import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, MeshReflectorMaterial, Text } from '@react-three/drei';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import {
  getLightSoftPatternWallTexture,
  getSharedPhotoTexture,
  getSubtleCabinetPatternTexture,
  getSubtlePlanterPatternTexture,
  PHOTO_ASSETS
} from './mallTextures';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiExpression,
  type ChibiRigRefs
} from './ChibiAvatar';
import { LIVE_NPC_COLLIDERS, SHOP_SHIFT } from './mallLayout';
import { livePlayerTransform } from './characterRefinement';
import { DetailedPlanterFoliage } from './RealisticPlanterFoliage';
import { ShopSignboardBackPanel } from './ShopSignboardBackPanel';
import {
  BeautySalonInteractiveLayer,
  SalonRealMirrorPanel
} from './BeautySalonInteractiveSystem';
import {
  getSharedHollowBowlGeo,
  getSharedPaddedDiskGeo,
  getSharedRoundedBoxGeo
} from './roundedCushionGeo';

interface BottleInstance {
  pos: [number, number, number];
  scale: [number, number, number];
  color: string;
}

/**
 * High-performance GPU-instanced cosmetic / shampoo / nail-polish bottle batch.
 */
function InstancedSalonBottles({
  items,
  metalness = 0.08,
  roughness = 0.24
}: {
  items: BottleInstance[];
  metalness?: number;
  roughness?: number;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    items.forEach((it, idx) => {
      dummy.position.set(it.pos[0], it.pos[1], it.pos[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(it.scale[0], it.scale[1], it.scale[2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      color.set(it.color);
      mesh.setColorAt(idx, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items, dummy, color]);

  if (items.length === 0) return null;
  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, items.length]}>
      <cylinderGeometry args={[0.5, 0.52, 1, 10]} />
      <meshStandardMaterial color="#ffffff" roughness={roughness} metalness={metalness} />
    </instancedMesh>
  );
}

/**
 * Reusable warm-beige travertine / walnut wood plank floor texture for JR Beauty Salon.
 */
function createSalonFloorTexture(mode: 'marble' | 'walnut' | 'stone' | 'moon'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (mode === 'marble') {
    ctx.fillStyle = '#efe8de';
    ctx.fillRect(0, 0, 512, 512);
    // Warm cream travertine marble tiles with subtle golden veins
    ctx.strokeStyle = 'rgba(180, 158, 132, 0.28)';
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
    ctx.strokeStyle = 'rgba(196, 172, 140, 0.22)';
    ctx.lineWidth = 3;
    for (let v = 0; v < 26; v++) {
      ctx.beginPath();
      const sy = (v * 37) % 512;
      ctx.moveTo(0, sy);
      ctx.bezierCurveTo(160, sy + ((v % 3) - 1) * 28, 340, sy - ((v % 2) * 20), 512, sy + 14);
      ctx.stroke();
    }
  } else if (mode === 'walnut') {
    ctx.fillStyle = '#6d472b';
    ctx.fillRect(0, 0, 512, 512);
    for (let p = 0; p < 8; p++) {
      const y = p * 64;
      ctx.fillStyle = p % 2 === 0 ? '#744c2f' : '#654025';
      ctx.fillRect(0, y, 512, 62);
      ctx.fillStyle = 'rgba(42, 24, 12, 0.35)';
      ctx.fillRect(0, y + 62, 512, 2);
      ctx.strokeStyle = 'rgba(148, 102, 64, 0.24)';
      ctx.lineWidth = 2;
      for (let g = 0; g < 6; g++) {
        ctx.beginPath();
        ctx.moveTo(0, y + 8 + g * 9);
        ctx.bezierCurveTo(170, y + 4 + g * 9, 340, y + 12 + g * 9, 512, y + 7 + g * 9);
        ctx.stroke();
      }
    }
  } else if (mode === 'stone') {
    // Natural stacked travertine stone accent slab (Images 4 & 7)
    ctx.fillStyle = '#d8d0c5';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 65; i++) {
      const x = (i * 73) % 512;
      const y = (i * 41) % 512;
      const w = 90 + (i % 5) * 26;
      const h = 42 + (i % 4) * 14;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(195, 184, 170, 0.45)' : 'rgba(235, 228, 218, 0.42)';
      ctx.fillRect(x, y, w, h);
    }
    ctx.strokeStyle = 'rgba(130, 118, 104, 0.32)';
    ctx.lineWidth = 2;
    for (let y = 0; y < 512; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(180, y + 10, 340, y - 10, 512, y + 4);
      ctx.stroke();
    }
  } else {
    // Illuminated circular Moon Art texture (Image 8)
    const grad = ctx.createRadialGradient(220, 210, 30, 256, 256, 250);
    grad.addColorStop(0, '#f3efe9');
    grad.addColorStop(0.6, '#c7bfb5');
    grad.addColorStop(1, '#7c746c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    for (let c = 0; c < 42; c++) {
      const cx = 70 + ((c * 97) % 370);
      const cy = 70 + ((c * 131) % 370);
      const r = 10 + (c % 5) * 12;
      ctx.fillStyle = c % 2 === 0 ? 'rgba(92, 85, 78, 0.28)' : 'rgba(245, 240, 232, 0.20)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (mode === 'marble') tex.repeat.set(5, 5);
  else if (mode === 'walnut') tex.repeat.set(3, 3);
  else if (mode === 'stone') tex.repeat.set(1, 2);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Blender-sculpted Hydraulic Cream-Leather Swivel Salon Styling Chair with Brass Round Base (Images 1, 5, 6)
 */
function LuxurySalonChair({
  position,
  rotationY = 0,
  seatColor = '#efe7dc',
  metalColor = '#d4af37'
}: {
  position: [number, number, number];
  rotationY?: number;
  seatColor?: string;
  metalColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Polished brass disc hydraulic base */}
      <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.29, 0.31, 0.06, 24]} />
        <meshStandardMaterial color={metalColor} metalness={0.88} roughness={0.18} />
      </mesh>
      {/* Hydraulic chrome/brass pump column */}
      <mesh position={[0, 0.24, 0]}>
        <cylinderGeometry args={[0.042, 0.052, 0.42, 14]} />
        <meshStandardMaterial color={metalColor} metalness={0.9} roughness={0.16} />
      </mesh>
      {/* U-shaped brass footrest bar */}
      <mesh position={[0, 0.22, 0.30]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.012, 0.36, 10]} />
        <meshStandardMaterial color={metalColor} metalness={0.88} roughness={0.2} />
      </mesh>
      <mesh position={[-0.17, 0.29, 0.20]} rotation={[0.45, 0, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 0.26, 8]} />
        <meshStandardMaterial color={metalColor} metalness={0.88} roughness={0.2} />
      </mesh>
      <mesh position={[0.17, 0.29, 0.20]} rotation={[0.45, 0, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 0.26, 8]} />
        <meshStandardMaterial color={metalColor} metalness={0.88} roughness={0.2} />
      </mesh>
      {/* Plush contoured rounded leather seat cushion */}
      <mesh
        geometry={getSharedRoundedBoxGeo(0.56, 0.13, 0.54, 0.042, 0.018)}
        position={[0, 0.50, 0.02]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={seatColor} roughness={0.38} metalness={0.04} />
      </mesh>
      {/* Rounded padded leather backrest */}
      <mesh
        geometry={getSharedRoundedBoxGeo(0.56, 0.50, 0.125, 0.052, 0.02)}
        position={[0, 0.78, -0.22]}
        rotation={[-0.12, 0, 0]}
        castShadow
      >
        <meshStandardMaterial color={seatColor} roughness={0.38} metalness={0.04} />
      </mesh>
      {/* Softly-rounded padded leather armrests with champagne-gold outer accent trim */}
      {([-0.29, 0.29] as const).map((ax, i) => (
        <group key={i} position={[ax, 0.66, 0.02]}>
          <mesh
            geometry={getSharedRoundedBoxGeo(0.088, 0.24, 0.48, 0.036, 0.014)}
            castShadow
          >
            <meshStandardMaterial color={seatColor} roughness={0.38} metalness={0.04} />
          </mesh>
          <mesh
            geometry={getSharedRoundedBoxGeo(0.016, 0.17, 0.42, 0.006, 0.004)}
            position={[ax > 0 ? 0.048 : -0.048, 0.02, 0]}
          >
            <meshStandardMaterial color={metalColor} metalness={0.86} roughness={0.2} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const _salonMirrorWorldPos = new THREE.Vector3();
const _salonMirrorNormal = new THREE.Vector3();
const _salonMirrorQuat = new THREE.Quaternion();

/**
 * Arched Champagne-Gold LED Backlit Salon Mirror Station (Images 1, 2, 5, 6)
 * Activates real-time mirror reflection automatically whenever the player steps in front of the station!
 */
function ArchedGoldMirrorStation({
  position,
  rotationY = 0
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  const mirrorMeshRef = useRef<THREE.Mesh>(null);
  const [isNearFront, setIsNearFront] = useState(false);
  const isNearRef = useRef(false);
  const lastCheckRef = useRef(0);

  const archGlassGeo = useMemo(() => {
    const shape = new THREE.Shape();
    const hw = 0.44;
    const rectH = 1.22;
    shape.moveTo(-hw, -rectH * 0.5);
    shape.lineTo(hw, -rectH * 0.5);
    shape.lineTo(hw, rectH * 0.5);
    shape.absarc(0, rectH * 0.5, hw, 0, Math.PI, false);
    shape.lineTo(-hw, -rectH * 0.5);
    return new THREE.ShapeGeometry(shape, 24);
  }, []);

  useEffect(() => {
    return () => archGlassGeo.dispose();
  }, [archGlassGeo]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (t - lastCheckRef.current < 0.16 || !mirrorMeshRef.current) return;
    lastCheckRef.current = t;

    mirrorMeshRef.current.getWorldPosition(_salonMirrorWorldPos);
    mirrorMeshRef.current.getWorldQuaternion(_salonMirrorQuat);
    _salonMirrorNormal.set(0, 0, 1).applyQuaternion(_salonMirrorQuat);

    const dx = livePlayerTransform.x - _salonMirrorWorldPos.x;
    const dz = livePlayerTransform.z - _salonMirrorWorldPos.z;
    const distSq = dx * dx + dz * dz;
    const inFront = dx * _salonMirrorNormal.x + dz * _salonMirrorNormal.z > 0.05;
    const seatedSalon = Boolean(useGameStore.getState().seatedSalonStationId);
    // Load live real-time reflection whenever seated at a styling/dyeing chair or stepping in front of mirror!
    const nextNear = seatedSalon
      ? inFront && distSq <= 6.25
      : isNearRef.current
        ? inFront && distSq <= 4.0
        : inFront && distSq <= 2.89;

    if (nextNear !== isNearRef.current) {
      isNearRef.current = nextNear;
      setIsNearFront(nextNear);
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Fluted warm-oak vanity console cabinet */}
      <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.18, 0.88, 0.36]} />
        <meshStandardMaterial color="#e8d9c5" roughness={0.46} />
      </mesh>
      {/* Drawer front + slim metallic handle */}
      <mesh position={[0, 0.76, 0.185]}>
        <boxGeometry args={[1.08, 0.18, 0.02]} />
        <meshStandardMaterial color="#decbb2" roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.76, 0.202]}>
        <boxGeometry args={[0.24, 0.02, 0.016]} />
        <meshStandardMaterial color="#949eab" metalness={0.78} roughness={0.26} />
      </mesh>
      {/* Blush-white rear mirror panel */}
      <mesh position={[0, 1.54, -0.028]}>
        <boxGeometry args={[0.98, 1.28, 0.024]} />
        <meshStandardMaterial color="#faf0f2" roughness={0.30} />
      </mesh>
      <mesh position={[0, 2.20, -0.028]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.49, 0.49, 0.024, 24, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#faf0f2" roughness={0.30} />
      </mesh>
      {/* Sparkling gold-plated arched outer mirror rim */}
      <mesh position={[0, 1.54, 0]}>
        <boxGeometry args={[1.04, 1.34, 0.056]} />
        <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} />
      </mesh>
      <mesh position={[0, 2.20, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.52, 0.52, 0.056, 24, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} />
      </mesh>
      {/* Warm LED halo backing strip */}
      <mesh position={[0, 1.56, 0.032]}>
        <planeGeometry args={[0.95, 1.26]} />
        <meshStandardMaterial color="#fff8e8" emissive="#ffe4b0" emissiveIntensity={1.45} />
      </mesh>
      <mesh position={[0, 2.20, 0.032]}>
        <circleGeometry args={[0.475, 24, 0, Math.PI]} />
        <meshStandardMaterial color="#fff8e8" emissive="#ffe4b0" emissiveIntensity={1.45} />
      </mesh>
      {/* Single unified arched mirror glass (sparkling silver-grey default, live reflection within ~1m!) */}
      <mesh
        ref={mirrorMeshRef}
        name="mirror-salon-arched"
        userData={{ occlusionExempt: true }}
        geometry={archGlassGeo}
        position={[0, 1.54, 0.039]}
      >
        {isNearFront ? (
          <MeshReflectorMaterial
            mirror={0.96}
            resolution={256}
            mixBlur={0}
            mixStrength={1.0}
            roughness={0.02}
            metalness={0.04}
            color="#f8fbff"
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
      {/* Countertop styling bottles & ceramic cup */}
      <mesh position={[-0.36, 0.96, 0.06]}>
        <cylinderGeometry args={[0.03, 0.032, 0.16, 10]} />
        <meshStandardMaterial color="#8c5a34" roughness={0.22} />
      </mesh>
      <mesh position={[-0.27, 0.94, 0.08]}>
        <cylinderGeometry args={[0.025, 0.028, 0.12, 10]} />
        <meshStandardMaterial color="#f8f5f0" roughness={0.25} />
      </mesh>
      <mesh position={[0.36, 0.94, 0.06]}>
        <cylinderGeometry args={[0.034, 0.03, 0.11, 12]} />
        <meshStandardMaterial color="#ffffff" roughness={0.2} />
      </mesh>
    </group>
  );
}

/**
 * Blender-detailed Luxury Hair Wash / Shampoo Reclining Bed (Images 4, 5, 8)
 */
function ShampooWashBed({
  position,
  rotationY = 0,
  leatherColor = '#b07b4f'
}: {
  position: [number, number, number];
  rotationY?: number;
  leatherColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Warm wood / steel bed frame */}
      <mesh position={[0, 0.30, 0.16]} castShadow receiveShadow>
        <boxGeometry args={[0.78, 0.56, 1.48]} />
        <meshStandardMaterial color="#423228" roughness={0.48} />
      </mesh>
      {/* Thick softly-rounded padded leather mattress */}
      <mesh
        geometry={getSharedRoundedBoxGeo(0.82, 0.14, 1.52, 0.046, 0.018)}
        position={[0, 0.62, 0.16]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={leatherColor} roughness={0.40} metalness={0.04} />
      </mesh>
      {/* Lowered ceramic pedestal (top Y = 0.62m) supporting open-top concave hollow porcelain shampoo bowl */}
      <mesh position={[0, 0.31, -0.78]} castShadow receiveShadow>
        <boxGeometry args={[0.50, 0.62, 0.46]} />
        <meshStandardMaterial color="#f5f3ef" roughness={0.24} />
      </mesh>
      {/* Genuine open-top deep concave hollow glossy white porcelain shampoo bowl (`lõm lòng trong`, rim Y = 0.84, inner floor Y = 0.642) */}
      <mesh
        geometry={getSharedHollowBowlGeo(0.29, 0.23, 0.22, 0.022, 0.014, 28)}
        position={[0, 0.62, -0.78]}
        scale={[1.14, 1, 1.0]}
        castShadow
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
      {/* Recessed chrome drain strainer & dark drain aperture at bottom of hollow shampoo basin */}
      <mesh position={[0, 0.646, -0.78]}>
        <cylinderGeometry args={[0.038, 0.038, 0.008, 16]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.16} />
      </mesh>
      <mesh position={[0, 0.651, -0.78]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.024, 14]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} />
      </mesh>
      {/* Subtle recessed warm rinse-water sheen deep inside the hollow shampoo basin */}
      <mesh position={[0, 0.672, -0.78]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.14, 1, 1]}>
        <circleGeometry args={[0.175, 20]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.56} roughness={0.08} metalness={0.18} />
      </mesh>
      {/* Soft contoured dark-charcoal elastomer neck-rest cushion on front rim so head nestles into hollow basin */}
      <mesh
        geometry={getSharedRoundedBoxGeo(0.22, 0.068, 0.095, 0.028, 0.014)}
        position={[0, 0.828, -0.505]}
        castShadow
      >
        <meshStandardMaterial color="#27272a" roughness={0.48} />
      </mesh>
      {/* Chrome gooseneck mixer faucet + handheld shower sprayer mounted on rear basin rim */}
      <mesh position={[0, 0.88, -0.98]}>
        <cylinderGeometry args={[0.015, 0.02, 0.20, 10]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.14} />
      </mesh>
      <mesh position={[0, 0.96, -0.90]} rotation={[Math.PI / 2.4, 0, 0]}>
        <cylinderGeometry args={[0.014, 0.014, 0.18, 10]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.14} />
      </mesh>
      {/* Floor-grounded technician rolling stool with rounded cream-leather cushion at head of wash basin */}
      <group position={[0, 0, -1.32]}>
        {[0, 1, 2, 3, 4].map((ci) => {
          const ang = (ci / 5) * Math.PI * 2;
          return (
            <mesh key={ci} position={[Math.cos(ang) * 0.21, 0.02, Math.sin(ang) * 0.21]}>
              <sphereGeometry args={[0.02, 8, 8]} />
              <meshStandardMaterial color="#1f2937" roughness={0.55} />
            </mesh>
          );
        })}
        <mesh position={[0, 0.045, 0]}>
          <cylinderGeometry args={[0.22, 0.23, 0.03, 14]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.86} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.25, 0]}>
          <cylinderGeometry args={[0.028, 0.032, 0.40, 10]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.16} />
        </mesh>
        <mesh
          geometry={getSharedPaddedDiskGeo(0.195, 0.09, 0.022, 22)}
          position={[0, 0.46, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#efe6da" roughness={0.40} metalness={0.04} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Blender-sculpted Standing Digital Setting Perm Machine & Overhead Hooded Hair Dryer
 */
function PermAndDryerMachines({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* 1. Digital Setting Perm Machine (Máy uốn setting đa cần treo cuộn nhiệt) */}
      <group position={[-0.78, 0, 0.15]}>
        {/* Rolling 5-star caster base */}
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.28, 0.30, 0.05, 16]} />
          <meshStandardMaterial color="#949eab" metalness={0.78} roughness={0.26} />
        </mesh>
        {/* Main curved vertical tower & LCD screen */}
        <mesh position={[0, 0.68, 0]} castShadow>
          <cylinderGeometry args={[0.075, 0.095, 1.24, 16]} />
          <meshStandardMaterial color="#f5f1eb" roughness={0.26} metalness={0.12} />
        </mesh>
        <mesh position={[0, 1.32, 0.04]} castShadow>
          <boxGeometry args={[0.34, 0.26, 0.20]} />
          <meshStandardMaterial color="#f8f6f2" roughness={0.22} />
        </mesh>
        {/* Glowing digital temperature screen */}
        <mesh position={[0, 1.34, 0.145]}>
          <planeGeometry args={[0.24, 0.14]} />
          <meshStandardMaterial color="#0f172a" emissive="#38bdf8" emissiveIntensity={0.85} />
        </mesh>
        {/* Twin articulated heating-rod arms with hanging perm rollers */}
        {([-1, 1] as const).map((side) => (
          <group key={side} position={[side * 0.24, 1.46, 0.06]}>
            <mesh rotation={[0, 0, side * -0.35]}>
              <cylinderGeometry args={[0.015, 0.015, 0.42, 8]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.18} />
            </mesh>
            {([-0.10, 0, 0.10] as const).map((rx, ri) => (
              <mesh key={ri} position={[side * 0.16 + rx * 0.45, -0.08, 0.05 * (ri - 1)]}>
                <cylinderGeometry args={[0.018, 0.018, 0.09, 8]} />
                <meshStandardMaterial
                  color={ri === 1 ? '#f472b6' : '#f59e0b'}
                  emissive={ri === 1 ? '#ec4899' : '#d97706'}
                  emissiveIntensity={0.35}
                />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* 2. Overhead Hooded Hair Dryer / Hair Steamer (Máy sấy chụp đầu / hấp dầu) */}
      <group position={[0.78, 0, -0.15]}>
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.26, 0.28, 0.05, 16]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.78, 0]}>
          <cylinderGeometry args={[0.025, 0.032, 1.48, 12]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.18} />
        </mesh>
        {/* Articulated top arm reaching forward over customer chair */}
        <mesh position={[0, 1.54, 0.24]} rotation={[Math.PI / 2.2, 0, 0]}>
          <cylinderGeometry args={[0.024, 0.024, 0.56, 10]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.88} roughness={0.2} />
        </mesh>
        {/* Sculpted white + clear dome hood */}
        <mesh position={[0, 1.46, 0.48]} rotation={[0.28, 0, 0]} castShadow>
          <sphereGeometry args={[0.24, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
          <meshStandardMaterial color="#f8f5f0" roughness={0.2} metalness={0.1} />
        </mesh>
        <mesh position={[0, 1.38, 0.54]} rotation={[0.28, 0, 0]}>
          <cylinderGeometry args={[0.23, 0.21, 0.12, 18, 1, true]} />
          <meshPhysicalMaterial color="#e0f2fe" transparent opacity={0.42} roughness={0.08} />
        </mesh>
        {/* Warm infrared heating ring glow inside hood */}
        <mesh position={[0, 1.46, 0.48]} rotation={[Math.PI / 2 + 0.28, 0, 0]}>
          <torusGeometry args={[0.16, 0.015, 8, 20]} />
          <meshStandardMaterial color="#fb923c" emissive="#f97316" emissiveIntensity={1.8} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Animated Beauty Salon NPC (Stylist, Nail Tech, Wash Tech, Esthetician, or Seated/Reclining Customer)
 */
function BeautySalonNpc({
  id,
  name,
  role,
  position,
  rotationY = 0,
  seed,
  pose = 'standing',
  recline = false,
  facialMaskColor = null,
  gender = 'female',
  hairStyle = 'low_bun'
}: {
  id: string;
  name: string;
  role: 'staff' | 'customer';
  position: [number, number, number];
  rotationY?: number;
  seed: number;
  pose?: 'standing' | 'seated';
  recline?: boolean;
  facialMaskColor?: string | null;
  gender?: 'female' | 'male';
  hairStyle?: 'long_straight' | 'ponytail_neat' | 'shoulder_layered' | 'low_bun' | 'side_lob' | 'half_up' | 'short_male';
}) {
  const rigRefs = useRef<ChibiRigRefs>({
    torso: null,
    head: null,
    leftArm: null,
    leftForearm: null,
    rightArm: null,
    rightForearm: null,
    leftLeg: null,
    leftCalf: null,
    rightLeg: null,
    rightCalf: null,
    faceMat: null
  });
  const isCharacterView = useGameStore((s) => s.isCharacterView);
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
  const isInCar = useGameStore((s) => s.carBoardingState !== 'outside');
  const isBeautyMirror = useGameStore((s) => s.isMirrorMode && s.mirrorShopId === 'beauty');

  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed,
        role,
        shopId: role === 'staff' ? 'beauty' : undefined,
        gender,
        hairStyle
      }),
    [seed, role, gender, hairStyle]
  );
  const exprTextures = useChibiExpressionTextures(palette);
  const exprRef = useRef<{ applied: ChibiExpression; nextBlink: number; blinkUntil: number }>({
    applied: 'smile',
    nextBlink: 2.2 + (seed % 5) * 0.4,
    blinkUntil: 0
  });

  useEffect(() => {
    if (!recline) {
      LIVE_NPC_COLLIDERS.set(id, {
        x: position[0] + SHOP_SHIFT.westColDx,
        z: position[2] + SHOP_SHIFT.southRowDz,
        radius: 0.34,
        isStaff: role === 'staff'
      });
    }
    return () => {
      LIVE_NPC_COLLIDERS.delete(id);
    };
  }, [id, position, role, recline]);

  useFrame((state) => {
    const t = state.clock.elapsedTime + (seed % 19) * 0.37;
    const rig = rigRefs.current;
    if (recline) {
      if (rig.head) {
        rig.head.rotation.x = 0.04;
        rig.head.rotation.y = Math.sin(t * 0.4) * 0.04;
      }
      if (rig.leftArm) rig.leftArm.rotation.x = 0.1;
      if (rig.rightArm) rig.rightArm.rotation.x = 0.1;
      return;
    }

    if (role === 'staff') {
      if (rig.torso) rig.torso.rotation.x = 0.06 + Math.sin(t * 1.8) * 0.025;
      if (rig.head) rig.head.rotation.y = Math.sin(t * 0.85) * 0.14;
      // Gentle hair-cutting / nail-painting / skincare working arms
      if (rig.leftArm) rig.leftArm.rotation.x = -0.58 + Math.sin(t * 2.4) * 0.12;
      if (rig.rightArm) rig.rightArm.rotation.x = -0.66 + Math.cos(t * 2.8) * 0.14;
      if (rig.leftForearm) rig.leftForearm.rotation.x = -0.68;
      if (rig.rightForearm) rig.rightForearm.rotation.x = -0.74;
    } else if (pose === 'seated') {
      const driftL = Math.sin(t * 0.44 + seed) * 0.045 + Math.sin(t * 0.25 + 1.4) * 0.028;
      const driftR = Math.cos(t * 0.38 + seed) * 0.045 + Math.sin(t * 0.22 + 2.7) * 0.028;
      const atNailTable = id === 'beauty_nail_tech';
      if (rig.torso) rig.torso.rotation.x = Math.sin(t * 0.95) * 0.018;
      if (rig.head) rig.head.rotation.y = Math.sin(t * 0.55) * 0.12;
      if (rig.leftArm) rig.leftArm.rotation.set((atNailTable ? -0.82 : -0.54) + driftL, 0.10, 0.12);
      if (rig.rightArm) rig.rightArm.rotation.set((atNailTable ? -0.82 : -0.54) + driftR, -0.10, -0.12);
      if (rig.leftForearm) rig.leftForearm.rotation.x = (atNailTable ? -0.98 : -1.00) + driftR * 0.6;
      if (rig.rightForearm) rig.rightForearm.rotation.x = (atNailTable ? -0.98 : -1.00) + driftL * 0.6;
    }

    if (rig.faceMat) {
      const es = exprRef.current;
      if (t >= es.nextBlink) {
        es.blinkUntil = t + 0.14;
        es.nextBlink = t + 3.0 + (seed % 4) * 0.6;
      }
      const next: ChibiExpression = t < es.blinkUntil ? 'blink' : 'smile';
      if (next !== es.applied) {
        es.applied = next;
        rig.faceMat.map = exprTextures[next];
        rig.faceMat.needsUpdate = true;
      }
    }
  });

  if (recline) {
    // Lying comfortably on Shampoo Wash Bed or Facial Mask Treatment Bed (z = +0.76 centers head on pillow!)
    return (
      <group position={position} rotation={[0, rotationY, 0]} name={`beauty-npc-${id}`} visible={!isInCar && !isBeautyMirror}>
        <group position={[0, 0.77, 0.76]} rotation={[-Math.PI / 2, 0, 0]}>
          <ChibiAvatar
            palette={palette}
            pose="standing"
            isStaff={false}
            initialTexture={exprTextures.blink}
            rigRefs={rigRefs}
          />
          {/* Optional white facial sheet mask + green cucumber slices on eyes (Khu đắp mặt nạ) */}
          {facialMaskColor && (
            <group position={[0, 1.44, 0.102]}>
              <mesh scale={[1, 1.16, 0.45]}>
                <sphereGeometry args={[0.082, 16, 14]} />
                <meshStandardMaterial color={facialMaskColor} roughness={0.35} />
              </mesh>
              {/* Fresh green cucumber eye slices */}
              <mesh position={[-0.032, 0.018, 0.036]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.022, 0.022, 0.008, 14]} />
                <meshStandardMaterial color="#86efac" roughness={0.4} />
              </mesh>
              <mesh position={[0.032, 0.018, 0.036]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.022, 0.022, 0.008, 14]} />
                <meshStandardMaterial color="#86efac" roughness={0.4} />
              </mesh>
            </group>
          )}
        </group>
      </group>
    );
  }

  const idleSeatH = id === 'beauty_wash_tech' ? 0.505 : 0.56;

  return (
    <group position={position} rotation={[0, rotationY, 0]} name={`beauty-npc-${id}`}>
      <group position={[0, 0, 0]}>
        <ChibiAvatar
          palette={palette}
          pose={pose}
          seatHeight={idleSeatH}
          seatedAtTable={id === 'beauty_nail_tech'}
          isStaff={role === 'staff'}
          initialTexture={exprTextures.smile}
          rigRefs={rigRefs}
        />
      </group>
      {role === 'staff' && !isCharacterView && !isMirrorMode && !isInCar && (
        <Billboard position={[0, 1.88, 0]}>
          <Text fontSize={0.095} fontWeight={700} color="#fef3c7" anchorX="center" anchorY="middle">
            {name}
          </Text>
        </Billboard>
      )}
    </group>
  );
}

/**
 * Complete Blender-Detailed JR BEAUTY SALON (Ô 11: X ∈ [-46.5, -31.5], Z ∈ [+33.5, +48.5])
 * Faithfully designed from all 9 uploaded Beauty Salon reference photos:
 * - Curved cream & champagne-gold Reception Desk + backlit JR medallion + Consultant NPC
 * - Hair Cutting & Styling Zone (arched gold LED mirrors, plush cream swivel chairs, rolling trolleys, lounge sofa)
 * - Giant Wall-Mounted Round LED Try-On Mirror Showcase (East wall, X = -31.86, Z = 38.2)
 * - Shampoo & Head Spa Room (reclining wash beds, white ceramic basins, glowing moon art)
 * - Drying & Perming Zone (digital setting perm machine + overhead hooded hair dryer)
 * - Manicure & Pedicure Spa Zone (marble nail table, UV gel lamps, 48-bottle gel rack, 2 pedicure footbath chairs)
 * - Facial Mask & Skincare Spa Alcove (draped curtains, 2 facial beds, steamer + ring lamp, customer wearing facial mask)
 */
export function BeautySalonInterior({
  onActivateMirror
}: {
  onActivateMirror?: () => void;
}) {
  const openShopCatalog = useGameStore((s) => s.openShopCatalog);
  const seatedSalonStationId = useGameStore((s) => s.seatedSalonStationId);
  const isHairStaffBusy = Boolean(
    seatedSalonStationId?.startsWith('salon-cut-') || seatedSalonStationId?.startsWith('salon-dye-')
  );
  const isDryStaffBusy = Boolean(seatedSalonStationId?.startsWith('salon-dry-'));
  const isNailStaffBusy = Boolean(seatedSalonStationId?.startsWith('salon-manicure-'));
  const isWashStaffBusy = Boolean(seatedSalonStationId?.startsWith('salon-wash-'));
  const lightCreamWallTex = useMemo(() => getLightSoftPatternWallTexture('blush', 4, 2), []);
  const marbleFloorTex = useMemo(() => createSalonFloorTexture('marble'), []);
  const walnutFloorTex = useMemo(() => createSalonFloorTexture('walnut'), []);
  const stoneAccentTex = useMemo(() => createSalonFloorTexture('stone'), []);
  const moonArtTex = useMemo(() => createSalonFloorTexture('moon'), []);

  // Uploaded real Beauty Salon reference photos for framed artwork & campaign posters
  const photoArched = useMemo(() => getSharedPhotoTexture(PHOTO_ASSETS.beautyArchedMirrors), []);
  const photoLounge = useMemo(() => getSharedPhotoTexture(PHOTO_ASSETS.beautyLoungeSalon), []);
  const photoSofaArt = useMemo(() => getSharedPhotoTexture(PHOTO_ASSETS.beautySofaArt), []);

  useEffect(() => {
    return () => {
      marbleFloorTex.dispose();
      walnutFloorTex.dispose();
      stoneAccentTex.dispose();
      moonArtTex.dispose();
    };
  }, [marbleFloorTex, walnutFloorTex, stoneAccentTex, moonArtTex]);

  // GPU-instanced apothecary shampoo/serum bottles along West wall & Shampoo Room shelves (Images 2, 4, 5, 8)
  const skincareShelfBottles = useMemo<BottleInstance[]>(() => {
    const out: BottleInstance[] = [];
    const palette = ['#4b3828', '#e8e2d5', '#c8b89d', '#3e4f3c', '#d4af37', '#f7f3ed'];
    // Shampoo Room West Wall backlit niche shelves (X = -46.15, Z ∈ [43.2, 47.4])
    for (let row = 0; row < 3; row++) {
      const y = 1.24 + row * 0.44;
      for (let col = 0; col < 10; col++) {
        const z = 43.45 + col * 0.38;
        out.push({
          pos: [-46.12, y, z],
          scale: [0.075, 0.16 + (col % 3) * 0.03, 0.075],
          color: palette[(row * 5 + col) % palette.length]
        });
      }
    }
    // Reception Skincare Display Shelf (X = -46.15, Z ∈ [34.4, 37.6])
    for (let row = 0; row < 3; row++) {
      const y = 1.22 + row * 0.42;
      for (let col = 0; col < 8; col++) {
        const z = 34.6 + col * 0.36;
        out.push({
          pos: [-46.12, y, z],
          scale: [0.068, 0.14 + (row % 2) * 0.04, 0.068],
          color: palette[(row * 3 + col + 2) % palette.length]
        });
      }
    }
    return out;
  }, []);

  // GPU-instanced 48 colorful nail-polish bottles on the Manicure Zone wall display rack
  const nailPolishBottles = useMemo<BottleInstance[]>(() => {
    const out: BottleInstance[] = [];
    const colors = [
      '#881337', '#e11d48', '#f472b6', '#fbcfe8', '#ffffff', '#d4af37',
      '#fb923c', '#facc15', '#86b993', '#38bdf8', '#b784e8', '#1f2937'
    ];
    for (let row = 0; row < 4; row++) {
      const y = 1.32 + row * 0.24;
      for (let col = 0; col < 12; col++) {
        const x = -39.0 + col * 0.17;
        out.push({
          pos: [x, y, 33.76],
          scale: [0.042, 0.095, 0.042],
          color: colors[(row * 3 + col) % colors.length]
        });
      }
    }
    return out;
  }, []);

  return (
    <group name="shop-o11-jr-beauty-salon">
      {/* ══ 1. FLOORS: Warm Cream Travertine Marble + Warm Walnut Wood Spa Zone (Images 2, 5, 6) ══ */}
      <mesh position={[-39.0, 0.014, 41.0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[15.0, 15.0]} />
        <meshStandardMaterial map={marbleFloorTex} roughness={0.26} metalness={0.08} />
      </mesh>
      {/* Walnut hardwood plank inlay under Shampoo Room & Facial Spa */}
      <mesh position={[-39.0, 0.019, 46.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[14.4, 4.4]} />
        <meshStandardMaterial map={walnutFloorTex} roughness={0.34} metalness={0.06} />
      </mesh>

      {/* ══ 2. EXACT-FIT FIXTURE BACKINGS ONLY (NO CONTINUOUS 15m WALLS!) + REAL REAR PHOTO POSTERS ══ */}
      {/* South backing behind Shampoo Room & Facial Spa zone (X ∈ [-45.6, -32.4], height 3.35m) */}
      <mesh position={[-39.0, 1.675, 48.42]} receiveShadow>
        <boxGeometry args={[13.2, 3.35, 0.18]} />
        <meshStandardMaterial map={lightCreamWallTex} color="#f7f1e8" roughness={0.62} />
      </mesh>
      <mesh position={[-39.0, 1.675, 48.525]} receiveShadow>
        <planeGeometry args={[13.08, 3.24]} />
        <meshStandardMaterial map={getSharedPhotoTexture(PHOTO_ASSETS.hairSalon)} color="#fffdf9" roughness={0.44} metalness={0.04} />
      </mesh>
      {/* West backing behind Reception Skincare Display Shelf & Waiting Sofa Art (Z ∈ [34.2, 41.2], height 3.35m) */}
      <mesh position={[-46.42, 1.675, 37.7]} receiveShadow>
        <boxGeometry args={[0.18, 3.35, 7.0]} />
        <meshStandardMaterial map={lightCreamWallTex} color="#f7f1e8" roughness={0.62} />
      </mesh>
      <mesh position={[-46.525, 1.675, 37.7]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[6.88, 3.24]} />
        <meshStandardMaterial map={photoLounge} color="#fffdf9" roughness={0.44} metalness={0.04} />
      </mesh>
      {/* East backing strictly behind Giant Round Try-On Mirror Bay (Z ∈ [35.0, 39.8], height 3.35m) */}
      <mesh position={[-31.58, 1.675, 37.4]} receiveShadow>
        <boxGeometry args={[0.18, 3.35, 4.8]} />
        <meshStandardMaterial map={lightCreamWallTex} color="#f7f1e8" roughness={0.58} />
      </mesh>
      <mesh position={[-31.475, 1.675, 37.4]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[4.68, 3.24]} />
        <meshStandardMaterial map={photoArched} color="#fffdf9" roughness={0.44} metalness={0.04} />
      </mesh>
      {/* Gold brushed baseboard trims matching kept backings */}
      <mesh position={[-39.0, 0.07, 48.31]}>
        <boxGeometry args={[13.1, 0.14, 0.03]} />
        <meshStandardMaterial color="#d4af37" metalness={0.8} roughness={0.25} />
      </mesh>
      <mesh position={[-46.31, 0.07, 37.7]}>
        <boxGeometry args={[0.03, 0.14, 6.9]} />
        <meshStandardMaterial color="#d4af37" metalness={0.8} roughness={0.25} />
      </mesh>

      {/* North Open Frontage Fascia Header ("JR BEAUTY SALON") */}
      <group position={[-39.0, 4.22, 33.48]} rotation={[0, Math.PI, 0]}>
        <mesh castShadow>
          <boxGeometry args={[15.0, 0.92, 0.24]} />
          <meshStandardMaterial color="#f4ede4" roughness={0.42} />
        </mesh>
        {/* Warm champagne-gold backlit fascia plaque */}
        <mesh position={[0, 0, 0.135]}>
          <boxGeometry args={[8.8, 0.68, 0.06]} />
          <meshStandardMaterial color="#8f99a6" roughness={0.28} metalness={0.76} />
        </mesh>
        <Text position={[0, 0.09, 0.175]} fontSize={0.31} fontWeight={800} color="#fff7e0" anchorX="center" anchorY="middle" letterSpacing={0.14}>
          JR BEAUTY SALON
        </Text>
        <Text position={[0, -0.17, 0.175]} fontSize={0.11} fontWeight={600} color="#f5ebd6" anchorX="center" anchorY="middle" letterSpacing={0.08}>
          HAIR STYLING · HEAD SPA · PERM · NAILS · FACIAL CARE
        </Text>
        {/* Back face (facing into salon): Blended illustrated salon photo + shop name */}
        <ShopSignboardBackPanel
          photoUrl={PHOTO_ASSETS.hairSalon}
          shopName="JR BEAUTY SALON"
          subtitle="HAIR STYLING · HEAD SPA · NAILS · FACIAL CARE"
          width={14.6}
          height={0.84}
          position={[0, 0, -0.128]}
          accentColor="#f5d07a"
          tintColor="#2c1d24"
        />
      </group>

      {/* Warm Ceiling Cove Lighting Rings & Linear Metallic-Grey Pendants */}
      <mesh position={[-42.2, 4.62, 36.8]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.35, 0.06, 10, 36]} />
        <meshStandardMaterial color="#fff8e8" emissive="#ffe2a8" emissiveIntensity={1.65} />
      </mesh>
      <mesh position={[-35.4, 4.62, 38.2]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.15, 0.055, 10, 32]} />
        <meshStandardMaterial color="#fff8e8" emissive="#ffe2a8" emissiveIntensity={1.65} />
      </mesh>
      {([-41.6, -39.6, -35.8] as const).map((lx, i) => (
        <group key={`pendant-${i}`} position={[lx, 3.65, 40.8]}>
          <mesh>
            <boxGeometry args={[1.4, 0.055, 0.07]} />
            <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.78} />
          </mesh>
          <mesh position={[0, -0.032, 0]}>
            <boxGeometry args={[1.34, 0.015, 0.05]} />
            <meshStandardMaterial color="#fff9eb" emissive="#ffebb8" emissiveIntensity={1.8} />
          </mesh>
        </group>
      ))}

      {/* Front Entry Welcome Planter Boxes with Rich Dark Black Organic Soil & Realistic Foliage */}
      {([-45.2, -32.8] as const).map((px, i) => (
        <group key={`bs-planter-${i}`} position={[px, 0, 33.65]}>
          <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.0, 0.68, 0.44]} />
            <meshStandardMaterial map={getSubtlePlanterPatternTexture(2, 1)} color="#ede5da" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.682, 0]}>
            <boxGeometry args={[1.90, 0.045, 0.36]} />
            <meshStandardMaterial color="#17110c" roughness={0.96} />
          </mesh>
          <DetailedPlanterFoliage length={1.9} width={0.32} soilY={0.70} heightScale={1.08} seedOffset={610 + i * 23} />
        </group>
      ))}

      {/* ══ 3. ZONE 1 — CURVED RECEPTION & CONSULTATION DESK (NW Corner, Image 9) ══ */}
      <group
        position={[-43.35, 0, 36.15]}
        onClick={(e) => {
          e.stopPropagation();
          openShopCatalog('beauty', null);
        }}
      >
        {/* Rounded matte-cream curved reception counter */}
        <mesh position={[0, 0.54, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.15, 1.04, 0.78]} />
          <meshStandardMaterial map={getSubtleCabinetPatternTexture(2, 1)} color="#f5f0e8" roughness={0.32} />
        </mesh>
        {([-1.07, 1.07] as const).map((rx, i) => (
          <mesh key={i} position={[rx, 0.54, 0]} castShadow>
            <cylinderGeometry args={[0.39, 0.39, 1.04, 20]} />
            <meshStandardMaterial color="#f5f0e8" roughness={0.32} />
          </mesh>
        ))}
        {/* Horizontal brushed champagne-gold inlay strip (Image 9) */}
        <mesh position={[0, 0.80, 0.395]}>
          <boxGeometry args={[2.22, 0.035, 0.02]} />
          <meshStandardMaterial color="#d4af37" metalness={0.9} roughness={0.18} />
        </mesh>
        {/* Warm recessed base toe-kick LED glow */}
        <mesh position={[0, 0.035, 0.38]}>
          <boxGeometry args={[2.2, 0.05, 0.04]} />
          <meshStandardMaterial color="#fff3cf" emissive="#ffd98a" emissiveIntensity={1.7} />
        </mesh>
        {/* Sleek white reception POS monitor */}
        <mesh position={[0.18, 1.24, -0.05]} castShadow>
          <boxGeometry args={[0.52, 0.34, 0.035]} />
          <meshStandardMaterial color="#e8eaed" roughness={0.22} metalness={0.25} />
        </mesh>
        <mesh position={[0.18, 1.08, -0.06]}>
          <boxGeometry args={[0.10, 0.14, 0.08]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.25} />
        </mesh>
        {/* Fluted white ceramic vase with greenery on counter corner (Images 1 & 9) */}
        <mesh position={[-0.78, 1.20, 0.08]} castShadow>
          <cylinderGeometry args={[0.09, 0.12, 0.28, 16]} />
          <meshStandardMaterial color="#faf7f2" roughness={0.35} />
        </mesh>
        <mesh position={[-0.78, 1.44, 0.08]}>
          <sphereGeometry args={[0.18, 12, 10]} />
          <meshStandardMaterial color="#4e7c44" roughness={0.68} />
        </mesh>
        {/* Backlit Stone Feature Panel + Circular JR Gold Medallion behind reception (Images 7 & 9) */}
        <group position={[-2.92, 0, -0.20]} rotation={[0, Math.PI / 2, 0]}>
          <mesh position={[0, 2.32, 0.06]}>
            <boxGeometry args={[2.4, 4.4, 0.08]} />
            <meshStandardMaterial map={stoneAccentTex} roughness={0.55} />
          </mesh>
          {/* Glowing circular JR medallion */}
          <mesh position={[0, 2.55, 0.12]}>
            <torusGeometry args={[0.52, 0.028, 12, 36]} />
            <meshStandardMaterial color="#d4af37" emissive="#f5d08a" emissiveIntensity={1.15} metalness={0.85} roughness={0.2} />
          </mesh>
          <Text position={[0, 2.55, 0.13]} fontSize={0.44} fontWeight={700} color="#4d3d2e" anchorX="center" anchorY="middle">
            JR
          </Text>
          <Text position={[0, 1.88, 0.13]} fontSize={0.14} fontWeight={700} color="#6b5642" anchorX="center" anchorY="middle" letterSpacing={0.12}>
            BEAUTY SALON
          </Text>
        </group>
      </group>

      {/* Recessed Skincare & Cosmetics Display Shelving on West Wall (clickable -> opens Skincare catalog!) */}
      <group
        onClick={(e) => {
          e.stopPropagation();
          openShopCatalog('beauty', { groupId: 'kem-duong-da', groupLabel: 'KEM DƯỠNG DA' });
        }}
      >
        <mesh position={[-46.22, 1.75, 36.1]}>
          <boxGeometry args={[0.24, 2.4, 3.2]} />
          <meshStandardMaterial color="#e6d6c1" roughness={0.52} />
        </mesh>
        {([1.14, 1.56, 1.98] as const).map((sy, i) => (
          <group key={`skin-shelf-${i}`} position={[-46.12, sy, 36.1]}>
            <mesh>
              <boxGeometry args={[0.24, 0.035, 3.05]} />
              <meshStandardMaterial color="#f5efe6" roughness={0.35} />
            </mesh>
            <mesh position={[0.04, -0.022, 0]}>
              <boxGeometry args={[0.02, 0.012, 2.95]} />
              <meshStandardMaterial color="#fff7df" emissive="#ffe29e" emissiveIntensity={1.45} />
            </mesh>
          </group>
        ))}
        <InstancedSalonBottles items={skincareShelfBottles} />
      </group>

      {/* Waiting Lounge Sofa (grounded on 4 champagne-gold legs + softly-rounded camel leather cushions!) */}
      <group position={[-45.45, 0, 39.5]} rotation={[0, Math.PI / 2, 0]} name="salon-waiting-sofa">
        {/* 4 floor-grounded tapered champagne-gold sofa legs */}
        {([-0.94, 0.94] as const).map((lx) =>
          ([-0.31, 0.31] as const).map((lz) => (
            <mesh key={`${lx}-${lz}`} position={[lx, 0.06, lz]} castShadow>
              <cylinderGeometry args={[0.026, 0.018, 0.12, 10]} />
              <meshStandardMaterial color="#d4af37" metalness={0.88} roughness={0.20} />
            </mesh>
          ))
        )}
        {/* Upholstered walnut/leather base frame */}
        <mesh
          geometry={getSharedRoundedBoxGeo(2.08, 0.14, 0.78, 0.032, 0.014)}
          position={[0, 0.18, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#8c6246" roughness={0.48} />
        </mesh>
        {/* Plush rounded camel-leather seat cushion */}
        <mesh
          geometry={getSharedRoundedBoxGeo(1.86, 0.16, 0.74, 0.052, 0.02)}
          position={[0, 0.32, 0.03]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#c99672" roughness={0.40} metalness={0.04} />
        </mesh>
        {/* Plush rounded camel-leather backrest */}
        <mesh
          geometry={getSharedRoundedBoxGeo(2.10, 0.52, 0.18, 0.062, 0.022)}
          position={[0, 0.63, -0.31]}
          rotation={[-0.06, 0, 0]}
          castShadow
        >
          <meshStandardMaterial color="#c4906c" roughness={0.42} metalness={0.04} />
        </mesh>
        {/* Twin softly-rounded padded leather armrests */}
        {([-0.98, 0.98] as const).map((ax, i) => (
          <mesh
            key={i}
            geometry={getSharedRoundedBoxGeo(0.18, 0.40, 0.80, 0.05, 0.018)}
            position={[ax, 0.44, 0]}
            castShadow
          >
            <meshStandardMaterial color="#be8a66" roughness={0.42} metalness={0.04} />
          </mesh>
        ))}
        {/* Soft cream leather throw pillows */}
        {([-0.72, 0.72] as const).map((px, pi) => (
          <mesh
            key={`pill-${pi}`}
            geometry={getSharedRoundedBoxGeo(0.30, 0.26, 0.11, 0.06, 0.02)}
            position={[px, 0.52, -0.15]}
            rotation={[0.14, pi === 0 ? 0.24 : -0.24, 0]}
            castShadow
          >
            <meshStandardMaterial color="#f5ebe0" roughness={0.46} />
          </mesh>
        ))}
        {/* Round marble & gold coffee table in front of sofa */}
        <group position={[0, 0, 0.82]}>
          <mesh position={[0, 0.42, 0]} castShadow>
            <cylinderGeometry args={[0.38, 0.38, 0.035, 24]} />
            <meshStandardMaterial color="#faf6f0" roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.21, 0]}>
            <cylinderGeometry args={[0.32, 0.32, 0.40, 16, 1, true]} />
            <meshStandardMaterial color="#d4af37" metalness={0.86} roughness={0.22} wireframe />
          </mesh>
        </group>
        {/* Arched Illuminated Wall Niche + Real Beauty Salon Photo Poster (Image 2 & 6) */}
        <mesh position={[0, 2.08, -0.80]}>
          <planeGeometry args={[1.38, 1.72]} />
          <meshStandardMaterial map={photoSofaArt} roughness={0.42} />
        </mesh>
        <mesh position={[0, 2.08, -0.82]}>
          <boxGeometry args={[1.48, 1.82, 0.04]} />
          <meshStandardMaterial color="#b08968" roughness={0.42} />
        </mesh>
      </group>

      {/* ══ 4. ZONE 2 — HAIR CUTTING & STYLING ISLAND (Center-West, Images 1, 2, 6, 7) ══ */}
      <group
        onClick={(e) => {
          e.stopPropagation();
          openShopCatalog('beauty', { groupId: 'kieu-toc', groupLabel: 'KIỂU TÓC' });
        }}
      >
        {([-42.2, -40.7, -39.2] as const).map((mx, idx) => (
          <group key={`cut-bay-${idx}`} position={[mx, 0, 40.8]}>
            {/* Double-sided arched champagne-gold LED mirrors */}
            <ArchedGoldMirrorStation position={[0, 0, -0.18]} rotationY={Math.PI} />
            <ArchedGoldMirrorStation position={[0, 0, 0.18]} rotationY={0} />
            {/* Plush cream hydraulic swivel salon chairs facing each mirror */}
            <LuxurySalonChair position={[0, 0, -1.12]} rotationY={0} />
            <LuxurySalonChair position={[0, 0, 1.12]} rotationY={Math.PI} />
          </group>
        ))}
        {/* Black rolling stylist tool trolley with scissors, hairdryer, brushes & spray bottles (Image 1) */}
        <group position={[-43.25, 0, 39.9]}>
          <mesh position={[0, 0.44, 0]} castShadow>
            <boxGeometry args={[0.38, 0.78, 0.44]} />
            <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.76} />
          </mesh>
          <mesh position={[0.06, 0.87, -0.06]}>
            <cylinderGeometry args={[0.028, 0.032, 0.15, 10]} />
            <meshStandardMaterial color="#38bdf8" roughness={0.25} />
          </mesh>
          <mesh position={[-0.08, 0.87, 0.06]} rotation={[0, 0.4, Math.PI / 2]}>
            <cylinderGeometry args={[0.032, 0.025, 0.16, 10]} />
            <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.25} />
          </mesh>
        </group>

        {/* Idle NPC Hair Stylist ("Thợ Tay Kéo Vàng") — smoothly hands over to ActiveSalonServiceStaff when player sits! */}
        {!isHairStaffBusy && (
          <BeautySalonNpc
            id="beauty_hair_stylist"
            name="Thợ Tay Kéo Vàng"
            role="staff"
            position={[-40.7, 0, 39.05]}
            rotationY={0}
            seed={9301}
            gender="male"
            hairStyle="short_male"
          />
        )}
      </group>

      {/* ══ 5. ZONE 3 — GIANT WALL-MOUNTED ROUND LED TRY-ON MIRROR SHOWCASE (East Wall, Image 3) ══ */}
      {/* The actual interactive reflective round mirror is mounted by FullLengthMirror at [-31.86, 0, 38.2],
          while here we build the sculptural rounded vanity backdrop, floating white console, perfume bottles & white calla lilies vase! */}
      <group
        position={[-31.74, 0, 38.2]}
        rotation={[0, -Math.PI / 2, 0]}
        onClick={(e) => {
          e.stopPropagation();
          if (onActivateMirror) onActivateMirror();
          else openShopCatalog('beauty', { groupId: 'kieu-toc', groupLabel: 'KIỂU TÓC' });
        }}
      >
        {/* Sculpted rounded champagne-gold wall surround framing the giant circular try-on mirror */}
        <mesh position={[0, 1.75, -0.06]}>
          <boxGeometry args={[2.95, 3.45, 0.06]} />
          <meshStandardMaterial color="#f5eee6" roughness={0.34} />
        </mesh>
        <mesh position={[0, 3.48, -0.02]}>
          <boxGeometry args={[2.98, 0.06, 0.10]} />
          <meshStandardMaterial color="#d4af37" metalness={0.85} roughness={0.2} />
        </mesh>
        {/* Floating glossy white rounded vanity console under the giant round mirror (Image 3) */}
        <mesh position={[0, 0.74, 0.24]} castShadow receiveShadow>
          <boxGeometry args={[2.25, 0.18, 0.44]} />
          <meshStandardMaterial color="#ffffff" roughness={0.18} metalness={0.05} />
        </mesh>
        {/* Luxury perfume bottles & white calla-lily floral vase on floating shelf (Image 3) */}
        <mesh position={[-0.78, 0.92, 0.22]}>
          <boxGeometry args={[0.10, 0.16, 0.07]} />
          <meshStandardMaterial color="#d4af37" metalness={0.75} roughness={0.2} />
        </mesh>
        <mesh position={[-0.62, 0.90, 0.26]}>
          <boxGeometry args={[0.08, 0.12, 0.06]} />
          <meshStandardMaterial color="#949eab" roughness={0.28} metalness={0.74} />
        </mesh>
        <mesh position={[0.78, 0.94, 0.22]}>
          <boxGeometry args={[0.18, 0.20, 0.18]} />
          <meshPhysicalMaterial color="#eef6ff" transparent opacity={0.45} roughness={0.08} />
        </mesh>
        <mesh position={[0.78, 1.12, 0.22]}>
          <sphereGeometry args={[0.15, 12, 10]} />
          <meshStandardMaterial color="#fdfbf7" roughness={0.5} />
        </mesh>
        {/* Clean signage above giant round mirror inviting players to try hairstyles */}
        <Text position={[0, 3.24, 0.02]} fontSize={0.16} fontWeight={800} color="#6b5134" anchorX="center" anchorY="middle" letterSpacing={0.09}>
          GƯƠNG TRÒN THỬ KIỂU TÓC
        </Text>
      </group>

      {/* ══ 6. ZONE 4 — DRYING & PERMING ZONE (Center-East, Khu sấy & uốn tóc + Real Mirrors) ══ */}
      <group position={[-35.8, 0, 41.15]}>
        <LuxurySalonChair position={[-0.72, 0, 0.65]} rotationY={Math.PI} seatColor="#ece3d6" />
        <LuxurySalonChair position={[0.72, 0, 0.65]} rotationY={Math.PI} seatColor="#ece3d6" />
        {/* Real reflective vanity mirrors facing both Blow-Dry chairs */}
        <SalonRealMirrorPanel position={[-0.72, 1.48, -0.52]} rotationY={0} width={0.68} height={0.96} />
        <SalonRealMirrorPanel position={[0.72, 1.48, -0.52]} rotationY={0} width={0.68} height={0.96} />
        <PermAndDryerMachines position={[0, 0, -0.22]} />
        {/* Idle Perm/Dryer Technician — hands over to ActiveSalonServiceStaff when player sits to blow-dry! */}
        {!isDryStaffBusy && (
          <BeautySalonNpc
            id="beauty_perm_tech"
            name="KTV Sấy Tóc Ngọc Mai"
            role="staff"
            position={[-0.72, 0, 1.32]}
            rotationY={Math.PI}
            seed={9211}
            hairStyle="ponytail_neat"
          />
        )}
      </group>

      {/* ══ 6B. ZONE 4B — LUXURY HOLLYWOOD MAKEUP VANITY BAY (East-Center, Khu Bàn Trang Điểm + Gương thật!) ══ */}
      <group position={[-31.92, 0, 41.85]}>
        {/* Cream & champagne-gold makeup console desk */}
        <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.56, 0.84, 2.75]} />
          <meshStandardMaterial map={getSubtleCabinetPatternTexture(2, 1)} color="#f6efe6" roughness={0.34} />
        </mesh>
        <mesh position={[-0.29, 0.72, 0]}>
          <boxGeometry args={[0.02, 0.03, 2.68]} />
          <meshStandardMaterial color="#d4af37" metalness={0.88} roughness={0.18} />
        </mesh>
        {/* Twin Real Reflective Hollywood Vanity Mirrors facing West (-X) toward the 2 makeup chairs */}
        <SalonRealMirrorPanel
          position={[0.14, 1.46, -0.70]}
          rotationY={-Math.PI / 2}
          width={0.82}
          height={0.96}
          withBulbs
        />
        <SalonRealMirrorPanel
          position={[0.14, 1.46, 0.70]}
          rotationY={-Math.PI / 2}
          width={0.82}
          height={0.96}
          withBulbs
        />
        <Text
          position={[0.10, 2.18, 0]}
          rotation={[0, -Math.PI / 2, 0]}
          fontSize={0.13}
          fontWeight={800}
          color="#6b5134"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.08}
        >
          KHU TRANG ĐIỂM · MAKEUP
        </Text>
        {/* Makeup lipsticks, foundation bottles & brush cup */}
        {([-0.70, 0.70] as const).map((mz, mi) => (
          <group key={`mk-props-${mi}`} position={[-0.08, 0.90, mz]}>
            <mesh position={[0, 0, -0.24]}>
              <cylinderGeometry args={[0.024, 0.026, 0.11, 10]} />
              <meshStandardMaterial color="#e11d48" roughness={0.2} metalness={0.2} />
            </mesh>
            <mesh position={[0, 0.01, -0.15]}>
              <cylinderGeometry args={[0.032, 0.028, 0.13, 12]} />
              <meshStandardMaterial color="#d4af37" metalness={0.85} roughness={0.2} />
            </mesh>
            <mesh position={[0, -0.04, 0.22]}>
              <boxGeometry args={[0.16, 0.024, 0.12]} />
              <meshStandardMaterial color="#1f2937" roughness={0.28} />
            </mesh>
          </group>
        ))}
        {/* 2 Plush Makeup Swivel Chairs facing East (+X) into the Hollywood Mirrors */}
        <LuxurySalonChair position={[-1.00, 0, -0.70]} rotationY={Math.PI / 2} seatColor="#f5e3e8" />
        <LuxurySalonChair position={[-1.00, 0, 0.70]} rotationY={Math.PI / 2} seatColor="#f5e3e8" />
      </group>

      {/* ══ 7. ZONE 5 — MANICURE & PEDICURE SPA ZONE (North-East, Khu sơn móng tay chân) ══ */}
      <group
        onClick={(e) => {
          e.stopPropagation();
          openShopCatalog('beauty', { groupId: 'son-mong', groupLabel: 'SƠN MÓNG TAY CHÂN' });
        }}
      >
        {/* 4-tier wall-mounted Nail Polish Rack (48 instanced bottles!) */}
        <mesh position={[-38.05, 1.68, 33.65]}>
          <boxGeometry args={[2.35, 1.18, 0.14]} />
          <meshStandardMaterial color="#faf5ee" roughness={0.35} />
        </mesh>
        {([1.26, 1.50, 1.74, 1.98] as const).map((ny, i) => (
          <mesh key={`nail-row-${i}`} position={[-38.05, ny, 33.76]}>
            <boxGeometry args={[2.22, 0.025, 0.12]} />
            <meshStandardMaterial color="#d4af37" metalness={0.82} roughness={0.22} />
          </mesh>
        ))}
        <InstancedSalonBottles items={nailPolishBottles} metalness={0.18} roughness={0.16} />

        {/* Marble Manicure Table with Gold Frame, UV Gel Curing Lamps & Cushion Hand Rests */}
        <group position={[-38.0, 0, 35.6]}>
          <mesh position={[0, 0.76, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.15, 0.06, 0.68]} />
            <meshStandardMaterial color="#faf8f5" roughness={0.18} metalness={0.08} />
          </mesh>
          {([-0.96, 0.96] as const).map((lx, i) => (
            <mesh key={i} position={[lx, 0.38, 0]}>
              <boxGeometry args={[0.06, 0.76, 0.60]} />
              <meshStandardMaterial color="#d4af37" metalness={0.86} roughness={0.2} />
            </mesh>
          ))}
          {/* 2 White/Blush UV-LED Nail Curing Lamps + Tabletop Real Reflective Mirrors + Cushion Hand Rests */}
          {([-0.55, 0.55] as const).map((ux, i) => (
            <group key={i} position={[ux, 0.84, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.24, 0.12, 0.20]} />
                <meshStandardMaterial color="#fff1f5" roughness={0.22} />
              </mesh>
              <mesh position={[0, -0.02, 0.09]}>
                <planeGeometry args={[0.18, 0.07]} />
                <meshStandardMaterial color="#c084fc" emissive="#a855f7" emissiveIntensity={1.6} />
              </mesh>
              {/* Soft beige wrist pillow */}
              <mesh position={[0, -0.02, 0.22]}>
                <boxGeometry args={[0.32, 0.06, 0.10]} />
                <meshStandardMaterial color="#f5e6e8" roughness={0.55} />
              </mesh>
              {/* Sleek Champagne-Gold Tabletop Real Reflective Mirror beside UV Lamp! */}
              <group position={[0.34, 0.24, -0.08]} rotation={[0, -0.22, 0]}>
                <mesh position={[0, -0.22, 0]}>
                  <cylinderGeometry args={[0.04, 0.055, 0.08, 12]} />
                  <meshStandardMaterial color="#d4af37" metalness={0.88} roughness={0.18} />
                </mesh>
                <SalonRealMirrorPanel position={[0, 0.02, 0]} rotationY={0} width={0.30} height={0.40} />
              </group>
            </group>
          ))}
          {/* Nail Tech Stool + Customer Plush Chairs (clean clearance from 0.68m-deep marble table) */}
          <LuxurySalonChair position={[-0.55, 0, -0.82]} rotationY={0} seatColor="#f5e1e6" />
          <LuxurySalonChair position={[0.55, 0, -0.82]} rotationY={0} seatColor="#f5e1e6" />
          <LuxurySalonChair position={[-0.55, 0, 0.82]} rotationY={Math.PI} seatColor="#efe6dc" />
          <LuxurySalonChair position={[0.55, 0, 0.82]} rotationY={Math.PI} seatColor="#efe6dc" />
        </group>

        {/* 2 ELEVATED Luxury Pedicure Spa Thrones (Player sits UP HIGH at y=0.90; Tech sits LOW on floor cushion!) */}
        {([-35.1, -33.7] as const).map((px, pi) => (
          <group key={`pedi-${pi}`} position={[px, 0, 35.0]}>
            {/* Tall raised white marble spa throne plinth (0.44m high!) + front brass trim */}
            <mesh position={[0, 0.22, 0.16]} castShadow receiveShadow>
              <boxGeometry args={[1.08, 0.44, 1.38]} />
              <meshStandardMaterial color="#f5efe8" roughness={0.30} />
            </mesh>
            <mesh position={[0, 0.43, 0.855]}>
              <boxGeometry args={[1.08, 0.035, 0.02]} />
              <meshStandardMaterial color="#d4af37" metalness={0.88} roughness={0.18} />
            </mesh>
            {/* Plush blush-cream elevated pedicure throne armchair */}
            <LuxurySalonChair position={[0, 0.40, -0.24]} rotationY={0} seatColor="#f3e2e4" />
            {/* Genuine open-top concave hollow ceramic footbath basin (`lõm lòng trong`, rim Y = 0.63, inner floor Y = 0.462) */}
            <mesh
              geometry={getSharedHollowBowlGeo(0.29, 0.23, 0.19, 0.022, 0.014, 28)}
              position={[0, 0.44, 0.48]}
              castShadow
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
            {/* Recessed gold drain strainer at bottom of hollow pedicure basin */}
            <mesh position={[0, 0.466, 0.48]}>
              <cylinderGeometry args={[0.036, 0.036, 0.008, 16]} />
              <meshStandardMaterial color="#d4af37" metalness={0.9} roughness={0.18} />
            </mesh>
            {/* Recessed warm translucent turquoise spa water 9.5cm below rim so feet visibly enter inside hollow bowl! */}
            <mesh position={[0, 0.535, 0.48]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[0.236, 24]} />
              <meshStandardMaterial
                color="#67e8f9"
                transparent
                opacity={0.76}
                roughness={0.08}
                metalness={0.18}
              />
            </mesh>
            {/* Champagne-gold pedicure faucet riser + arched spout projecting over hollow basin */}
            <mesh position={[0, 0.56, 0.77]}>
              <cylinderGeometry args={[0.015, 0.018, 0.24, 10]} />
              <meshStandardMaterial color="#d4af37" metalness={0.88} roughness={0.18} />
            </mesh>
            <mesh position={[0, 0.67, 0.70]} rotation={[-Math.PI / 2.3, 0, 0]}>
              <cylinderGeometry args={[0.013, 0.013, 0.16, 10]} />
              <meshStandardMaterial color="#d4af37" metalness={0.88} roughness={0.18} />
            </mesh>
            {/* Rounded padded blush-leather floor cushion mat directly on the floor where the Pedicure Tech NPC sits */}
            <mesh
              geometry={getSharedPaddedDiskGeo(0.25, 0.09, 0.022, 22)}
              position={[0, 0.055, 1.04]}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial color="#f3dce2" roughness={0.44} metalness={0.04} />
            </mesh>
            <mesh position={[0, 0.01, 1.04]}>
              <cylinderGeometry args={[0.27, 0.27, 0.02, 20]} />
              <meshStandardMaterial color="#d4af37" metalness={0.86} roughness={0.22} />
            </mesh>
          </group>
        ))}

        {/* Real Gold-Framed Mirror Panel on East Pedicure Bay Wall facing the Pedicure Thrones! */}
        <SalonRealMirrorPanel
          position={[-31.74, 1.56, 35.6]}
          rotationY={-Math.PI / 2}
          width={1.26}
          height={1.18}
        />

        {/* Idle Nail Technician NPC (hands over smoothly when player sits for Manicure!) */}
        {!isNailStaffBusy && (
          <BeautySalonNpc
            id="beauty_nail_tech"
            name="KTV Nail Bảo Trâm"
            role="staff"
            position={[-38.55, 0, 34.92]}
            rotationY={0}
            seed={9221}
            pose="seated"
            hairStyle="half_up"
          />
        )}
      </group>

      {/* ══ 8. ZONE 6 — SHAMPOO ROOM / KHU GỘI ĐẦU DƯỠNG SINH (South-West, Images 4, 5, 8) ══ */}
      <group position={[-42.6, 0, 46.2]}>
        {/* Vertical Backlit "SHAMPOO ROOM" Architectural Partition (Image 4) */}
        <mesh position={[3.35, 2.35, 0.4]} castShadow>
          <boxGeometry args={[0.18, 4.7, 3.8]} />
          <meshStandardMaterial color="#e5dacb" roughness={0.55} />
        </mesh>
        <Text position={[3.22, 2.75, -1.25]} rotation={[0, -Math.PI / 2, 0]} fontSize={0.17} fontWeight={800} color="#6b5134" anchorX="center" anchorY="middle" letterSpacing={0.15}>
          SHAMPOO ROOM
        </Text>
        {/* Glowing Circular Lunar Moon Art Disc on South Wall (Image 8!) */}
        <mesh position={[0, 2.18, 2.04]} rotation={[0, Math.PI, 0]}>
          <circleGeometry args={[0.72, 32]} />
          <meshStandardMaterial map={moonArtTex} emissive="#fff2d6" emissiveMap={moonArtTex} emissiveIntensity={0.45} roughness={0.45} />
        </mesh>
        <mesh position={[0, 2.18, 2.06]} rotation={[0, Math.PI, 0]}>
          <ringGeometry args={[0.72, 0.77, 36]} />
          <meshStandardMaterial color="#fff8e8" emissive="#ffe29a" emissiveIntensity={1.85} />
        </mesh>
        {/* 3 Luxury Reclining Leather Shampoo Wash Beds */}
        <ShampooWashBed position={[-2.05, 0, 0.35]} rotationY={0} leatherColor="#b07b4f" />
        <ShampooWashBed position={[0.0, 0, 0.35]} rotationY={0} leatherColor="#d4c5b2" />
        <ShampooWashBed position={[2.05, 0, 0.35]} rotationY={0} leatherColor="#b07b4f" />
        {/* Idle Shampoo Technician NPC (hands over smoothly when player lies on a Shampoo Bed!) */}
        {!isWashStaffBusy && (
          <BeautySalonNpc
            id="beauty_wash_tech"
            name="KTV Gội Đầu Lan Chi"
            role="staff"
            position={[0.0, 0, -1.05]}
            rotationY={0}
            seed={9231}
            pose="seated"
            hairStyle="low_bun"
          />
        )}
      </group>

      {/* ══ 9. ZONE 7 — FACIAL MASK & SKINCARE SPA ALCOVE (South-East, Khu đắp mặt nạ) ══ */}
      <group
        position={[-35.0, 0, 46.2]}
        onClick={(e) => {
          e.stopPropagation();
          openShopCatalog('beauty', { groupId: 'kem-duong-da', groupLabel: 'KEM DƯỠNG DA' });
        }}
      >
        {/* Sheer draped spa curtains framing the facial skincare sanctuary (Image 8) */}
        {([-2.55, 2.55] as const).map((cx, i) => (
          <mesh key={`curtain-${i}`} position={[cx, 2.25, -1.85]}>
            <cylinderGeometry args={[0.22, 0.28, 4.4, 12]} />
            <meshStandardMaterial color="#f5eee6" roughness={0.82} transparent opacity={0.82} />
          </mesh>
        ))}
        {/* Framed Salon Editorial Photo Posters on South Wall */}
        <mesh position={[-1.15, 2.35, 2.06]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[1.55, 1.15]} />
          <meshStandardMaterial map={photoLounge} roughness={0.4} />
        </mesh>
        <mesh position={[1.15, 2.35, 2.06]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[1.55, 1.15]} />
          <meshStandardMaterial map={photoArched} roughness={0.4} />
        </mesh>

        {/* 2 White Upholstered Facial Mask Treatment Beds */}
        {([-1.15, 1.15] as const).map((fx, fi) => (
          <group key={`facial-bed-${fi}`} position={[fx, 0, 0.35]}>
            <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.84, 0.62, 1.88]} />
              <meshStandardMaterial color="#f6f1ea" roughness={0.48} />
            </mesh>
            {/* Plush white mattress + folded warm-taupe spa blanket */}
            <mesh position={[0, 0.68, 0]} castShadow>
              <boxGeometry args={[0.88, 0.12, 1.92]} />
              <meshStandardMaterial color="#ffffff" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.75, 0.36]}>
              <boxGeometry args={[0.86, 0.06, 1.12]} />
              <meshStandardMaterial color="#c8b39b" roughness={0.72} />
            </mesh>
            {/* White pillow */}
            <mesh position={[0, 0.78, -0.70]}>
              <boxGeometry args={[0.52, 0.11, 0.30]} />
              <meshStandardMaterial color="#ffffff" roughness={0.6} />
            </mesh>
            {/* Articulated Facial Steamer & Magnifying Ring Light beside bed */}
            <group position={[0.62, 0, -0.58]}>
              <mesh position={[0, 0.56, 0]}>
                <cylinderGeometry args={[0.022, 0.026, 1.12, 10]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.2} />
              </mesh>
              <mesh position={[-0.22, 1.18, 0]} rotation={[0, 0, Math.PI / 3]}>
                <cylinderGeometry args={[0.014, 0.014, 0.48, 8]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.2} />
              </mesh>
              {/* Warm LED magnifying facial lamp ring */}
              <mesh position={[-0.44, 1.24, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.13, 0.018, 10, 20]} />
                <meshStandardMaterial color="#fff9eb" emissive="#fff0c2" emissiveIntensity={1.85} />
              </mesh>
            </group>
          </group>
        ))}

        {/* Esthetician Technician NPC + Reclining Facial Mask Customer NPC wearing White Mask & Cucumber Slices! */}
        <BeautySalonNpc
          id="beauty_facial_tech"
          name="KTV Spa Thảo Vy"
          role="staff"
          position={[-1.15, 0, -1.02]}
          rotationY={0}
          seed={9241}
          pose="seated"
          hairStyle="ponytail_neat"
        />
        <BeautySalonNpc
          id="beauty_facial_customer"
          name="Khách đắp mặt nạ"
          role="customer"
          position={[-1.15, 0, 0.35]}
          rotationY={0}
          seed={9242}
          recline
          facialMaskColor="#ffffff"
          hairStyle="low_bun"
        />
      </group>

      {/* ══ 10. INTERACTIVE SALON SERVICE SYSTEM (Chaseable Customers, Live Service Staff & Guided Markers) ══ */}
      <BeautySalonInteractiveLayer />
    </group>
  );
}
