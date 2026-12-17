import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { markSharedGpuAsset } from './staticModelLocalCache';
import { isPointInsideBounds2D, liveLodCameraState } from './MallLodEngine';

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _worldPos = new THREE.Vector3();

let sharedBroadLeafGeo: THREE.BufferGeometry | null = null;
let sharedArchBladeGeo: THREE.BufferGeometry | null = null;
let sharedStemGeo: THREE.BufferGeometry | null = null;
let sharedPebbleGeo: THREE.BufferGeometry | null = null;

let sharedStemMat: THREE.MeshStandardMaterial | null = null;
let sharedBroadLeafMat: THREE.MeshStandardMaterial | null = null;
let sharedBladeMat: THREE.MeshStandardMaterial | null = null;
let sharedPebbleMat: THREE.MeshStandardMaterial | null = null;

function getSharedStemMaterial(): THREE.MeshStandardMaterial {
  if (!sharedStemMat) {
    sharedStemMat = markSharedGpuAsset(
      new THREE.MeshStandardMaterial({ color: '#4e3d28', roughness: 0.86 })
    );
  }
  return sharedStemMat;
}

function getSharedBroadLeafMaterial(): THREE.MeshStandardMaterial {
  if (!sharedBroadLeafMat) {
    sharedBroadLeafMat = markSharedGpuAsset(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.38,
        metalness: 0.04,
        side: THREE.DoubleSide
      })
    );
  }
  return sharedBroadLeafMat;
}

function getSharedBladeMaterial(): THREE.MeshStandardMaterial {
  if (!sharedBladeMat) {
    sharedBladeMat = markSharedGpuAsset(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.42,
        metalness: 0.03,
        side: THREE.DoubleSide
      })
    );
  }
  return sharedBladeMat;
}

function getSharedPebbleMaterial(): THREE.MeshStandardMaterial {
  if (!sharedPebbleMat) {
    sharedPebbleMat = markSharedGpuAsset(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.62 })
    );
  }
  return sharedPebbleMat;
}

/**
 * Blender-sculpted arched broad tropical leaf (Ficus / Philodendron / Monstera style)
 * with tapered tip, curved central midrib, and gentle outward V-cup cross-section.
 */
function getBroadLeafGeometry(): THREE.BufferGeometry {
  if (sharedBroadLeafGeo) return sharedBroadLeafGeo;
  const segL = 7;
  const segW = 4;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segL; i++) {
    const v = i / segL; // 0 = base at petiole, 1 = pointed leaf tip
    // Natural teardrop-heart width envelope
    const halfW = Math.sin(Math.pow(v, 0.72) * Math.PI) * 0.088;
    // Graceful upward then drooping parabolic arch along leaf length
    const z = v * 0.27;
    const archY = Math.sin(v * Math.PI * 0.88) * 0.055 - v * v * 0.042;
    for (let j = 0; j <= segW; j++) {
      const u = j / segW; // 0..1 across width
      const s = u * 2 - 1; // -1..1
      const x = s * halfW;
      // Subtle upward V-cup across midrib so light catches both halves realistically
      const cupY = Math.abs(s) * 0.012 * Math.sin(v * Math.PI);
      positions.push(x, archY + cupY, z);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segW; j++) {
      const a = i * (segW + 1) + j;
      const b = a + 1;
      const c = a + (segW + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  sharedBroadLeafGeo = markSharedGpuAsset(geo);
  return geo;
}

/**
 * Tall slender arching ornamental blade (Dracaena / Areca / Sansevieria frond)
 * for layered vertical silhouette accents.
 */
function getArchBladeGeometry(): THREE.BufferGeometry {
  if (sharedArchBladeGeo) return sharedArchBladeGeo;
  const segL = 7;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segL; i++) {
    const v = i / segL;
    const halfW = (1 - Math.pow(v, 1.35)) * 0.028 * (0.45 + Math.sin(Math.min(1, v * 2.2) * Math.PI * 0.5) * 0.55);
    const y = v * 0.36;
    const z = Math.pow(v, 1.85) * 0.14;
    positions.push(-halfW, y, z, 0, y + 0.004, z - 0.005, halfW, y, z);
  }

  for (let i = 0; i < segL; i++) {
    const r0 = i * 3;
    const r1 = (i + 1) * 3;
    indices.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1, r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  sharedArchBladeGeo = markSharedGpuAsset(geo);
  return geo;
}

function getStemGeometry(): THREE.BufferGeometry {
  if (sharedStemGeo) return sharedStemGeo;
  const geo = new THREE.CylinderGeometry(0.007, 0.014, 0.28, 6);
  geo.translate(0, 0.14, 0);
  sharedStemGeo = markSharedGpuAsset(geo);
  return geo;
}

function getPebbleGeometry(): THREE.BufferGeometry {
  if (sharedPebbleGeo) return sharedPebbleGeo;
  const geo = new THREE.DodecahedronGeometry(0.022, 1);
  geo.scale(1.25, 0.55, 0.95);
  sharedPebbleGeo = markSharedGpuAsset(geo);
  return geo;
}

/**
 * Deterministic pseudo-random helper so every planter has organic botanical variation without flicker.
 */
function seededRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

const BROAD_LEAF_PALETTE = ['#1b4d22', '#26652c', '#337c34', '#46963e', '#59ad4a', '#2c6f33'];
const BLADE_PALETTE = ['#2b7330', '#3f8f3b', '#5fb04c', '#7bc45c', '#205b26'];
const PEBBLE_PALETTE = ['#231a13', '#2d2219', '#19120d', '#36291f'];

interface PlanterLayoutTemplate {
  stemsCount: number;
  broadCount: number;
  bladesCount: number;
  pebblesCount: number;
  stemMatrices: Float32Array;
  broadMatrices: Float32Array;
  broadColors: Float32Array;
  bladeMatrices: Float32Array;
  bladeColors: Float32Array;
  pebbleMatrices: Float32Array;
  pebbleColors: Float32Array;
}

// Reused layout templates shared across planters in distant shops/zones (at most 4 visual variants per size)
const planterTemplateCache = new Map<string, PlanterLayoutTemplate>();

function getOrBuildPlanterTemplate(
  length: number,
  width: number,
  soilY: number,
  heightScale: number,
  variantBucket: number
): PlanterLayoutTemplate {
  const key = `${length.toFixed(2)}_${width.toFixed(2)}_${soilY.toFixed(2)}_${heightScale.toFixed(2)}_${variantBucket}`;
  const cached = planterTemplateCache.get(key);
  if (cached) return cached;

  const seedOffset = 1 + variantBucket * 37;
  const clusters = Math.max(4, Math.round(length * 3.0));
  const stemsCount = clusters * 3;
  const broadCount = clusters * 12;
  const bladesCount = clusters * 6;
  const pebblesCount = Math.max(5, Math.round(length * 4));

  const stemMatrices = new Float32Array(stemsCount * 16);
  const broadMatrices = new Float32Array(broadCount * 16);
  const broadColors = new Float32Array(broadCount * 3);
  const bladeMatrices = new Float32Array(bladesCount * 16);
  const bladeColors = new Float32Array(bladesCount * 3);
  const pebbleMatrices = new Float32Array(pebblesCount * 16);
  const pebbleColors = new Float32Array(pebblesCount * 3);

  const usableL = Math.max(0.4, length - 0.24);
  const usableW = Math.max(0.14, width - 0.08);
  let stemIdx = 0;
  let broadIdx = 0;
  let bladeIdx = 0;

  for (let c = 0; c < clusters; c++) {
    const frac = clusters === 1 ? 0.5 : c / (clusters - 1);
    const baseX = -usableL * 0.5 + frac * usableL + (seededRand(seedOffset + c * 11) - 0.5) * 0.09;
    const baseZ = (seededRand(seedOffset + c * 17 + 3) - 0.5) * usableW * 0.45;
    const clusterH = (0.88 + seededRand(seedOffset + c * 23) * 0.34) * heightScale;

    for (let s = 0; s < 3; s++) {
      const sSeed = seedOffset + c * 41 + s * 13;
      const leanX = (seededRand(sSeed + 1) - 0.5) * 0.42;
      const leanZ = (seededRand(sSeed + 2) - 0.5) * 0.42;
      const sH = (0.72 + seededRand(sSeed + 3) * 0.52) * clusterH;
      const sx = baseX + (s - 1) * 0.055;
      const sz = baseZ + (seededRand(sSeed + 4) - 0.5) * 0.06;

      _pos.set(sx, soilY - 0.01, sz);
      _euler.set(leanZ, seededRand(sSeed + 5) * Math.PI * 2, leanX);
      _quat.setFromEuler(_euler);
      _scale.set(1, sH, 1);
      _mat4.compose(_pos, _quat, _scale);
      _mat4.toArray(stemMatrices, stemIdx * 16);
      stemIdx++;

      const tipX = sx - Math.sin(leanX) * 0.22 * sH;
      const tipZ = sz + Math.sin(leanZ) * 0.22 * sH;
      for (let l = 0; l < 4; l++) {
        const lSeed = sSeed * 7 + l * 19;
        const hFrac = 0.38 + (l / 3) * 0.62;
        const ly = soilY + hFrac * 0.28 * sH;
        const lx = THREE.MathUtils.lerp(sx, tipX, hFrac);
        const lz = THREE.MathUtils.lerp(sz, tipZ, hFrac);
        const yaw = (l * 1.57 + s * 2.1 + seededRand(lSeed) * 0.75) % (Math.PI * 2);
        const pitch = -0.32 + hFrac * 0.46 + (seededRand(lSeed + 1) - 0.5) * 0.26;
        const roll = (seededRand(lSeed + 2) - 0.5) * 0.34;
        const leafScale =
          (0.76 + seededRand(lSeed + 3) * 0.46) *
          (0.85 + (1 - hFrac) * 0.25) *
          Math.min(1.2, heightScale);

        _pos.set(lx, ly, lz);
        _euler.set(pitch, yaw, roll);
        _quat.setFromEuler(_euler);
        _scale.set(leafScale, leafScale, leafScale);
        _mat4.compose(_pos, _quat, _scale);
        _mat4.toArray(broadMatrices, broadIdx * 16);
        _color.set(BROAD_LEAF_PALETTE[(c + s + l) % BROAD_LEAF_PALETTE.length]);
        broadColors[broadIdx * 3] = _color.r;
        broadColors[broadIdx * 3 + 1] = _color.g;
        broadColors[broadIdx * 3 + 2] = _color.b;
        broadIdx++;
      }
    }

    for (let b = 0; b < 6; b++) {
      const bSeed = seedOffset + c * 97 + b * 29;
      const yaw = (b / 6) * Math.PI * 2 + seededRand(bSeed) * 0.45;
      const tilt = 0.08 + seededRand(bSeed + 1) * 0.30;
      const bScale = (0.78 + seededRand(bSeed + 2) * 0.52) * clusterH;
      _pos.set(
        baseX + (seededRand(bSeed + 3) - 0.5) * 0.08,
        soilY,
        baseZ + (seededRand(bSeed + 4) - 0.5) * 0.08
      );
      _euler.set(tilt, yaw, (seededRand(bSeed + 5) - 0.5) * 0.16);
      _quat.setFromEuler(_euler);
      _scale.set(bScale * 0.9, bScale, bScale);
      _mat4.compose(_pos, _quat, _scale);
      _mat4.toArray(bladeMatrices, bladeIdx * 16);
      _color.set(BLADE_PALETTE[(c + b) % BLADE_PALETTE.length]);
      bladeColors[bladeIdx * 3] = _color.r;
      bladeColors[bladeIdx * 3 + 1] = _color.g;
      bladeColors[bladeIdx * 3 + 2] = _color.b;
      bladeIdx++;
    }
  }

  for (let p = 0; p < pebblesCount; p++) {
    const pSeed = seedOffset + p * 53 + 7;
    const px = (seededRand(pSeed) - 0.5) * (length - 0.16);
    const pz = (seededRand(pSeed + 1) - 0.5) * usableW;
    const ps = 0.72 + seededRand(pSeed + 2) * 0.75;
    _pos.set(px, soilY + 0.012, pz);
    _euler.set(0, seededRand(pSeed + 3) * Math.PI * 2, 0);
    _quat.setFromEuler(_euler);
    _scale.setScalar(ps);
    _mat4.compose(_pos, _quat, _scale);
    _mat4.toArray(pebbleMatrices, p * 16);
    _color.set(PEBBLE_PALETTE[p % PEBBLE_PALETTE.length]);
    pebbleColors[p * 3] = _color.r;
    pebbleColors[p * 3 + 1] = _color.g;
    pebbleColors[p * 3 + 2] = _color.b;
  }

  const tpl: PlanterLayoutTemplate = {
    stemsCount,
    broadCount,
    bladesCount,
    pebblesCount,
    stemMatrices,
    broadMatrices,
    broadColors,
    bladeMatrices,
    bladeColors,
    pebbleMatrices,
    pebbleColors
  };
  planterTemplateCache.set(key, tpl);
  return tpl;
}

/**
 * Detailed Blender-style indoor tropical foliage row rendered via 4 compact InstancedMeshes
 * sharing singleton GPU geometries, singleton GPU materials, and cached botanical templates
 * across distant shops/zones, with automatic distance-based detail & shadow LOD.
 */
export function DetailedPlanterFoliage({
  length,
  width = 0.30,
  soilY = 0.49,
  heightScale = 1.0,
  seedOffset = 1
}: {
  length: number;
  width?: number;
  soilY?: number;
  heightScale?: number;
  seedOffset?: number;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const broadRef = useRef<THREE.InstancedMesh>(null);
  const bladeRef = useRef<THREE.InstancedMesh>(null);
  const stemRef = useRef<THREE.InstancedMesh>(null);
  const pebbleRef = useRef<THREE.InstancedMesh>(null);

  const worldCenterRef = useRef<{ ready: boolean; x: number; y: number; z: number }>({
    ready: false,
    x: 0,
    y: 0,
    z: 0
  });
  const lodTimerRef = useRef((Math.abs(seedOffset) % 7) * 0.037);

  const broadGeo = useMemo(getBroadLeafGeometry, []);
  const bladeGeo = useMemo(getArchBladeGeometry, []);
  const stemGeo = useMemo(getStemGeometry, []);
  const pebbleGeo = useMemo(getPebbleGeometry, []);

  const stemMat = useMemo(getSharedStemMaterial, []);
  const broadMat = useMemo(getSharedBroadLeafMaterial, []);
  const bladeMat = useMemo(getSharedBladeMaterial, []);
  const pebbleMat = useMemo(getSharedPebbleMaterial, []);

  // Reuse at most 4 shared foliage layout variants across distant planters of the same dimension
  const variantBucket = Math.abs(Math.floor(seedOffset)) % 4;
  const template = useMemo(
    () => getOrBuildPlanterTemplate(length, width, soilY, heightScale, variantBucket),
    [length, width, soilY, heightScale, variantBucket]
  );

  useEffect(() => {
    if (stemRef.current) {
      stemRef.current.instanceMatrix.array.set(template.stemMatrices);
      stemRef.current.instanceMatrix.needsUpdate = true;
      stemRef.current.computeBoundingSphere();
    }
    if (broadRef.current) {
      broadRef.current.instanceMatrix.array.set(template.broadMatrices);
      broadRef.current.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < template.broadCount; i++) {
        _color.setRGB(
          template.broadColors[i * 3],
          template.broadColors[i * 3 + 1],
          template.broadColors[i * 3 + 2]
        );
        broadRef.current.setColorAt(i, _color);
      }
      if (broadRef.current.instanceColor) broadRef.current.instanceColor.needsUpdate = true;
      broadRef.current.computeBoundingSphere();
    }
    if (bladeRef.current) {
      bladeRef.current.instanceMatrix.array.set(template.bladeMatrices);
      bladeRef.current.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < template.bladesCount; i++) {
        _color.setRGB(
          template.bladeColors[i * 3],
          template.bladeColors[i * 3 + 1],
          template.bladeColors[i * 3 + 2]
        );
        bladeRef.current.setColorAt(i, _color);
      }
      if (bladeRef.current.instanceColor) bladeRef.current.instanceColor.needsUpdate = true;
      bladeRef.current.computeBoundingSphere();
    }
    if (pebbleRef.current) {
      pebbleRef.current.instanceMatrix.array.set(template.pebbleMatrices);
      pebbleRef.current.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < template.pebblesCount; i++) {
        _color.setRGB(
          template.pebbleColors[i * 3],
          template.pebbleColors[i * 3 + 1],
          template.pebbleColors[i * 3 + 2]
        );
        pebbleRef.current.setColorAt(i, _color);
      }
      if (pebbleRef.current.instanceColor) pebbleRef.current.instanceColor.needsUpdate = true;
      pebbleRef.current.computeBoundingSphere();
    }
  }, [template]);

  useFrame((_, rawDelta) => {
    lodTimerRef.current += Math.min(rawDelta, 0.1);
    if (lodTimerRef.current < 0.24) return;
    lodTimerRef.current = 0;

    const root = rootRef.current;
    if (!root) return;
    if (!worldCenterRef.current.ready) {
      root.getWorldPosition(_worldPos);
      worldCenterRef.current.x = _worldPos.x;
      worldCenterRef.current.y = _worldPos.y;
      worldCenterRef.current.z = _worldPos.z;
      worldCenterRef.current.ready = true;
    }

    const wx = worldCenterRef.current.x;
    const wz = worldCenterRef.current.z;
    const dx = wx - liveLodCameraState.ax;
    const dz = wz - liveLodCameraState.az;
    const distSq = dx * dx + dz * dz;

    // Never hide foliage inside the shop/zone the player is currently standing in
    const inActiveZone =
      liveLodCameraState.activeInsideZoneBounds !== null &&
      isPointInsideBounds2D(wx, wz, liveLodCameraState.activeInsideZoneBounds, 2.0);

    const showRoot = inActiveZone || distSq <= 35 * 35;
    if (root.visible !== showRoot) root.visible = showRoot;
    if (!showRoot) return;

    const showFineLayers = inActiveZone || distSq <= 19 * 19;
    const castShadows = distSq <= 12.5 * 12.5;

    if (bladeRef.current && bladeRef.current.visible !== showFineLayers) {
      bladeRef.current.visible = showFineLayers;
    }
    if (pebbleRef.current && pebbleRef.current.visible !== showFineLayers) {
      pebbleRef.current.visible = showFineLayers;
    }
    if (stemRef.current && stemRef.current.castShadow !== castShadows) {
      stemRef.current.castShadow = castShadows;
    }
    if (broadRef.current && broadRef.current.castShadow !== castShadows) {
      broadRef.current.castShadow = castShadows;
    }
    if (bladeRef.current && bladeRef.current.castShadow !== castShadows) {
      bladeRef.current.castShadow = castShadows;
    }
  });

  return (
    <group ref={rootRef} name="detailed-planter-foliage">
      <instancedMesh ref={stemRef} args={[stemGeo, stemMat, template.stemsCount]} castShadow />
      <instancedMesh
        ref={broadRef}
        args={[broadGeo, broadMat, template.broadCount]}
        castShadow
        receiveShadow
      />
      <instancedMesh ref={bladeRef} args={[bladeGeo, bladeMat, template.bladesCount]} castShadow />
      <instancedMesh ref={pebbleRef} args={[pebbleGeo, pebbleMat, template.pebblesCount]} />
    </group>
  );
}
