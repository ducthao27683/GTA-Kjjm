import { useEffect, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { liveCarState, registerDynamicProp } from './carState';

/**
 * Reusable dynamic wrapper for freestanding shop display cabinets, racks, tables, showcases,
 * benches, planters, dump bins, and counters ("có thể lái vào trong shop và có hiệu ứng đâm đổ các tủ đồ, sạp hàng").
 *
 * Keeps exact original local transform while intact, registers world coordinates into
 * `liveCarState.dynamicProps` (kind = 'fixture'), and violently slides, spins, and topples onto its side
 * when struck by the Hyundai Tucson!
 */
export function KnockableShopFixture({
  id,
  localPos,
  rotationY = 0,
  worldOffsetX = 0,
  worldOffsetZ = 0,
  radius = 0.65,
  bumpHeight = 0.24,
  fallLift = 0.26,
  children
}: {
  id: string;
  localPos: [number, number, number];
  rotationY?: number;
  worldOffsetX?: number;
  worldOffsetZ?: number;
  radius?: number;
  bumpHeight?: number;
  fallLift?: number;
  children: ReactNode;
}) {
  const grpRef = useRef<THREE.Group | null>(null);
  const baseWorldX = localPos[0] + worldOffsetX;
  const baseWorldZ = localPos[2] + worldOffsetZ;

  useEffect(() => {
    registerDynamicProp(id, 'fixture', baseWorldX, baseWorldZ, radius, bumpHeight);
    return () => {
      // Keep knocked state in liveCarState across LOD zone mount/unmount transitions
    };
  }, [id, baseWorldX, baseWorldZ, radius, bumpHeight]);

  useFrame((_, rawDelta) => {
    const grp = grpRef.current;
    if (!grp) return;
    const prop = liveCarState.dynamicProps.get(id);
    if (!prop) return;

    if (prop.knocked) {
      const dt = Math.min(rawDelta, 0.05);
      prop.x += prop.vx * dt;
      prop.z += prop.vz * dt;
      // Clamp safely inside outer mall walls so knocked fixtures stay inside the building
      prop.x = THREE.MathUtils.clamp(prop.x, -19.0, 19.0);
      prop.z = THREE.MathUtils.clamp(prop.z, -19.8, 47.8);
      const drag = Math.exp(-3.8 * dt);
      prop.vx *= drag;
      prop.vz *= drag;
      prop.tiltAngle = THREE.MathUtils.damp(prop.tiltAngle, Math.PI * 0.48, 7.2, dt);

      const lx = prop.x - worldOffsetX;
      const lz = prop.z - worldOffsetZ;
      grp.position.set(lx, localPos[1] + Math.sin(prop.tiltAngle) * fallLift, lz);
      grp.rotation.order = 'YXZ';
      grp.rotation.set(
        Math.cos(prop.tiltYaw) * prop.tiltAngle,
        rotationY + prop.tiltAngle * 0.42,
        -Math.sin(prop.tiltYaw) * prop.tiltAngle
      );
    } else {
      grp.position.set(localPos[0], localPos[1], localPos[2]);
      grp.rotation.set(0, rotationY, 0);
    }
  });

  return (
    <group ref={grpRef} position={localPos} rotation={[0, rotationY, 0]}>
      {children}
    </group>
  );
}
