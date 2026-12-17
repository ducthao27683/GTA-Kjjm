import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { liveCarState, registerDynamicProp } from './carState';
import { markSharedGpuAsset } from './staticModelLocalCache';

let cachedMirrorCrackTex: THREE.CanvasTexture | null = null;

function getSharedMirrorCrackTexture(): THREE.CanvasTexture {
  if (cachedMirrorCrackTex) return cachedMirrorCrackTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 512);
    // Milky frosted glass fracture glaze around impact center
    const grad = ctx.createRadialGradient(256, 260, 8, 256, 260, 235);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.78)');
    grad.addColorStop(0.28, 'rgba(225, 240, 255, 0.34)');
    grad.addColorStop(1, 'rgba(210, 230, 250, 0.08)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Jagged radial spiderweb fracture lines
    const rays = 15;
    for (let i = 0; i < rays; i++) {
      const baseAng = (i / rays) * Math.PI * 2 + (i % 3) * 0.11;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.92)' : 'rgba(60,75,95,0.75)';
      ctx.lineWidth = i % 3 === 0 ? 3.2 : 1.9;
      ctx.beginPath();
      ctx.moveTo(256, 260);
      let px = 256;
      let py = 260;
      for (let s = 1; s <= 6; s++) {
        const dist = s * 44;
        const jitter = Math.sin(i * 4.3 + s * 2.1) * 14;
        px = 256 + Math.cos(baseAng) * dist + jitter;
        py = 260 + Math.sin(baseAng) * dist - jitter * 0.6;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Concentric fracture rings
    [48, 96, 152, 212].forEach((r, ri) => {
      ctx.strokeStyle = ri % 2 === 0 ? 'rgba(255,255,255,0.82)' : 'rgba(72,88,108,0.58)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let k = 0; k <= 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const rr = r + Math.sin(k * 3.7 + ri) * 9;
        const vx = 256 + Math.cos(a) * rr;
        const vy = 260 + Math.sin(a) * rr;
        if (k === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.stroke();
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  markSharedGpuAsset(tex);
  cachedMirrorCrackTex = tex;
  return tex;
}

const MIRROR_SHARDS: Array<{
  pos: [number, number, number];
  rot: [number, number, number];
  scale: [number, number, number];
}> = [
  { pos: [-0.52, 0.015, 0.44], rot: [-Math.PI / 2, 0.25, 0.3], scale: [0.22, 0.16, 1] },
  { pos: [0.46, 0.015, 0.58], rot: [-Math.PI / 2, -0.4, 0.8], scale: [0.19, 0.14, 1] },
  { pos: [-0.14, 0.016, 0.86], rot: [-Math.PI / 2, 0.1, -0.5], scale: [0.26, 0.18, 1] },
  { pos: [0.74, 0.015, 0.16], rot: [-Math.PI / 2, 0.3, 1.1], scale: [0.15, 0.11, 1] },
  { pos: [-0.78, 0.015, 0.12], rot: [-Math.PI / 2, -0.2, 0.4], scale: [0.17, 0.13, 1] },
  { pos: [0.18, 0.016, 1.18], rot: [-Math.PI / 2, 0.18, -0.9], scale: [0.21, 0.14, 1] },
  { pos: [-0.42, 0.016, 1.12], rot: [-Math.PI / 2, -0.25, 0.6], scale: [0.16, 0.12, 1] },
  { pos: [0.58, 0.015, -0.35], rot: [-Math.PI / 2, 0.35, -0.2], scale: [0.14, 0.10, 1] },
  { pos: [-0.28, 0.015, -0.44], rot: [-Math.PI / 2, -0.15, 0.7], scale: [0.18, 0.12, 1] },
  { pos: [0.05, 0.016, 0.32], rot: [-Math.PI / 2, 0.05, 1.4], scale: [0.24, 0.15, 1] }
];

/**
 * Reusable dynamic wrapper for freestanding shop display cabinets, racks, tables, showcases,
 * benches, planters, dump bins, counters, AND shatterable fitting/try-on mirrors
 * ("được húc đổ tủ kệ nhỏ hoặc làm đổ vỡ gương thử đồ").
 *
 * Keeps exact original local transform while intact, registers world coordinates into
 * `liveCarState.dynamicProps`, and violently slides, spins, and topples onto its side
 * when struck by the Hyundai Tucson or VinFast scooter.
 * When `kind === 'mirror'`, displays radial shattered-glass cracks & glistening floor shards!
 */
const _fixtureWorldPos = new THREE.Vector3();
const _fixtureLocalPos = new THREE.Vector3();

export function KnockableShopFixture({
  id,
  kind = 'fixture',
  localPos,
  rotationY = 0,
  worldOffsetX = 0,
  worldOffsetZ = 0,
  radius = 0.65,
  bumpHeight = 0.24,
  fallLift = 0.26,
  mirrorCrackOverlay,
  children
}: {
  id: string;
  kind?: 'fixture' | 'mirror';
  localPos: [number, number, number];
  rotationY?: number;
  worldOffsetX?: number;
  worldOffsetZ?: number;
  radius?: number;
  bumpHeight?: number;
  fallLift?: number;
  mirrorCrackOverlay?: {
    position: [number, number, number];
    width: number;
    height: number;
    circular?: boolean;
  };
  children: ReactNode;
}) {
  const grpRef = useRef<THREE.Group | null>(null);
  const shardGrpRef = useRef<THREE.Group | null>(null);
  const worldSyncedRef = useRef(false);
  const baseWorldX = localPos[0] + worldOffsetX;
  const baseWorldZ = localPos[2] + worldOffsetZ;
  const [isShattered, setIsShattered] = useState(
    () => Boolean(liveCarState.dynamicProps.get(id)?.knocked)
  );
  const shatteredRef = useRef(isShattered);
  const crackTex = useMemo(
    () => (kind === 'mirror' ? getSharedMirrorCrackTexture() : null),
    [kind]
  );

  useEffect(() => {
    worldSyncedRef.current = false;
    const prop = registerDynamicProp(id, kind, baseWorldX, baseWorldZ, radius, bumpHeight);
    prop.mounted = false;
    const grp = grpRef.current;
    if (grp) {
      grp.position.set(localPos[0], localPos[1], localPos[2]);
      grp.updateWorldMatrix(true, false);
      grp.getWorldPosition(_fixtureWorldPos);
      prop.homeX = _fixtureWorldPos.x;
      prop.homeZ = _fixtureWorldPos.z;
      if (!prop.knocked) {
        prop.x = _fixtureWorldPos.x;
        prop.z = _fixtureWorldPos.z;
      }
      prop.mounted = true;
      worldSyncedRef.current = true;
    }
    return () => {
      // Preserve knocked state across LOD transitions, but disable collision while unmounted!
      const p = liveCarState.dynamicProps.get(id);
      if (p) p.mounted = false;
    };
  }, [id, kind, baseWorldX, baseWorldZ, localPos, radius, bumpHeight]);

  useFrame((_, rawDelta) => {
    const grp = grpRef.current;
    if (!grp) return;
    const prop = liveCarState.dynamicProps.get(id);
    if (!prop) return;

    if (!worldSyncedRef.current) {
      grp.updateWorldMatrix(true, false);
      grp.getWorldPosition(_fixtureWorldPos);
      prop.homeX = _fixtureWorldPos.x;
      prop.homeZ = _fixtureWorldPos.z;
      if (!prop.knocked) {
        prop.x = _fixtureWorldPos.x;
        prop.z = _fixtureWorldPos.z;
      }
      prop.mounted = true;
      worldSyncedRef.current = true;
    }

    if (prop.knocked) {
      if (kind === 'mirror' && !shatteredRef.current) {
        shatteredRef.current = true;
        setIsShattered(true);
      }
      const dt = Math.min(rawDelta, 0.05);
      prop.x += prop.vx * dt;
      prop.z += prop.vz * dt;
      // Clamp safely inside outer mall walls so knocked fixtures stay inside the building
      prop.x = THREE.MathUtils.clamp(prop.x, -61.5, 61.5);
      prop.z = THREE.MathUtils.clamp(prop.z, -61.5, 61.5);
      const drag = Math.exp(-3.8 * dt);
      prop.vx *= drag;
      prop.vz *= drag;
      prop.tiltAngle = THREE.MathUtils.damp(prop.tiltAngle, Math.PI * 0.48, 7.2, dt);

      let lx = prop.x - worldOffsetX;
      let lz = prop.z - worldOffsetZ;
      if (grp.parent) {
        _fixtureLocalPos.set(prop.x, localPos[1], prop.z);
        grp.parent.worldToLocal(_fixtureLocalPos);
        lx = _fixtureLocalPos.x;
        lz = _fixtureLocalPos.z;
      }
      grp.position.set(lx, localPos[1] + Math.sin(prop.tiltAngle) * fallLift, lz);
      grp.rotation.order = 'YXZ';
      grp.rotation.set(
        Math.cos(prop.tiltYaw) * prop.tiltAngle,
        rotationY + prop.tiltAngle * 0.42,
        -Math.sin(prop.tiltYaw) * prop.tiltAngle
      );

      if (shardGrpRef.current) {
        shardGrpRef.current.position.set(lx, localPos[1], lz);
        shardGrpRef.current.rotation.set(0, prop.tiltYaw, 0);
      }
    } else {
      if (shatteredRef.current) {
        shatteredRef.current = false;
        setIsShattered(false);
      }
      grp.position.set(localPos[0], localPos[1], localPos[2]);
      grp.rotation.set(0, rotationY, 0);
    }
  });

  return (
    <>
      <group ref={grpRef} position={localPos} rotation={[0, rotationY, 0]}>
        {children}
        {kind === 'mirror' && isShattered && crackTex && mirrorCrackOverlay && (
          <mesh position={mirrorCrackOverlay.position} renderOrder={8}>
            {mirrorCrackOverlay.circular ? (
              <circleGeometry args={[mirrorCrackOverlay.width * 0.5, 32]} />
            ) : (
              <planeGeometry args={[mirrorCrackOverlay.width, mirrorCrackOverlay.height]} />
            )}
            <meshBasicMaterial
              map={crackTex}
              transparent
              opacity={0.94}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>

      {kind === 'mirror' && isShattered && (
        <group ref={shardGrpRef} position={localPos} name={`${id}-glass-shards`}>
          {MIRROR_SHARDS.map((sh, idx) => (
            <mesh key={idx} position={sh.pos} rotation={sh.rot} scale={sh.scale}>
              <circleGeometry args={[0.55, 3]} />
              <meshPhysicalMaterial
                color={idx % 2 === 0 ? '#e4f2ff' : '#c6d8ec'}
                roughness={0.06}
                metalness={0.85}
                clearcoat={1}
                transparent
                opacity={0.88}
                side={THREE.DoubleSide}
              />
            </mesh>
          ))}
        </group>
      )}
    </>
  );
}
