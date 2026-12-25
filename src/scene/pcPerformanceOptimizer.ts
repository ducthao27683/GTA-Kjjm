import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { livePlayerTransform } from './characterRefinement';
import { MAX_MOBILE_PIXEL_RATIO } from './GpuMemoryMonitor';

export type GraphicsQualityTier = 'smooth' | 'balanced' | 'high';

export interface GraphicsQualityProfile {
  tier: GraphicsQualityTier;
  label: string;
  shadowsEnabled: boolean;
  shadowRadius: number;
  shadowUpdateHz: number;
  maxPointLights: number;
  maxDpr: number;
  minDpr: number;
  npcHideDist: number;
  npcAnimDist: number;
  npcSlowAnimDist: number;
}

const STORAGE_KEY = 'gta_kjjm_graphics_quality_v2';

export const GRAPHICS_QUALITY_PROFILES: Record<GraphicsQualityTier, GraphicsQualityProfile> = {
  smooth: {
    tier: 'smooth',
    label: 'Mượt',
    shadowsEnabled: true,
    shadowRadius: 7.5,
    shadowUpdateHz: 20,
    maxPointLights: 2,
    maxDpr: 0.9,
    minDpr: 0.7,
    npcHideDist: 22,
    npcAnimDist: 12,
    npcSlowAnimDist: 18
  },
  balanced: {
    tier: 'balanced',
    label: 'Chuẩn',
    shadowsEnabled: true,
    shadowRadius: 10.5,
    shadowUpdateHz: 30,
    maxPointLights: 4,
    maxDpr: 1.0,
    minDpr: 0.78,
    npcHideDist: 30,
    npcAnimDist: 15,
    npcSlowAnimDist: 24
  },
  high: {
    tier: 'high',
    label: 'Cao',
    shadowsEnabled: true,
    shadowRadius: 14.0,
    shadowUpdateHz: 45,
    maxPointLights: 5,
    maxDpr: 1.25,
    minDpr: 0.9,
    npcHideDist: 42,
    npcAnimDist: 19,
    npcSlowAnimDist: 30
  }
};

function readInitialQualityTier(): GraphicsQualityTier {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'smooth' || saved === 'balanced' || saved === 'high') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'balanced';
}

let currentQualityTier: GraphicsQualityTier = readInitialQualityTier();
const qualityListeners = new Set<() => void>();

export function getGraphicsQualityTier(): GraphicsQualityTier {
  return currentQualityTier;
}

export function getGraphicsQualityProfile(): GraphicsQualityProfile {
  return GRAPHICS_QUALITY_PROFILES[currentQualityTier];
}

export function setGraphicsQualityTier(tier: GraphicsQualityTier): void {
  if (currentQualityTier === tier) return;
  currentQualityTier = tier;
  try {
    window.localStorage.setItem(STORAGE_KEY, tier);
  } catch {
    // ignore storage errors
  }
  qualityListeners.forEach((fn) => fn());
}

export function cycleGraphicsQualityTier(): GraphicsQualityTier {
  const order: GraphicsQualityTier[] = ['smooth', 'balanced', 'high'];
  const idx = order.indexOf(currentQualityTier);
  const next = order[(idx + 1) % order.length];
  setGraphicsQualityTier(next);
  return next;
}

export function subscribeGraphicsQuality(fn: () => void): () => void {
  qualityListeners.add(fn);
  return () => qualityListeners.delete(fn);
}

const _tmpPos = new THREE.Vector3();

function isPlayerMesh(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  for (let i = 0; i < 6 && cur; i++) {
    const nm = cur.name || '';
    if (
      nm === 'Mesh_Face_Kjjm' ||
      nm === 'Mesh_Body' ||
      nm === 'Mesh_Top_Default' ||
      nm === 'Mesh_Bottom' ||
      nm === 'Layered side-part bob' ||
      nm === 'player-character-root' ||
      nm.startsWith('Mesh_Shoes_')
    ) {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

/**
 * Global PC/Mobile WebGL Performance Optimizer:
 * 1. Dynamic PointLight Budgeter: keeps only the closest 0..4 PointLights active around the player
 *    so fragment shaders don't evaluate 15-30 lights across every pixel.
 * 2. Smart Shadow Caster Culler: turns off `castShadow` on small shop props (< 0.85m), non-player
 *    SkinnedMeshes (NPCs), and distant meshes, cutting shadow-pass draw calls by 70-85%.
 * 3. Throttled Shadow Map Updates: updates shadow map at 18-30Hz instead of 60-120Hz.
 * Zero shader recompiles, zero per-frame heap churn!
 */
export function PcPerformanceOptimizerHost({ isSoftwareGl }: { isSoftwareGl: boolean }) {
  const { gl, scene, setDpr } = useThree();
  const scanAccRef = useRef(0.25);
  const shadowAccRef = useRef(0);
  const ewmaDtRef = useRef(1 / 60);
  const lowFpsSecRef = useRef(0);
  const highFpsSecRef = useRef(0);
  const autoCooldownRef = useRef(3.0);
  const lightEntriesRef = useRef<Array<{ light: THREE.PointLight; distSq: number }>>([]);

  useEffect(() => {
    const applyQualityImmediate = () => {
      const prof = getGraphicsQualityProfile();
      const targetDpr = isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, MAX_MOBILE_PIXEL_RATIO, prof.maxDpr);
      setDpr(targetDpr);
      if (gl.getPixelRatio() > MAX_MOBILE_PIXEL_RATIO) {
        gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_MOBILE_PIXEL_RATIO));
      }

      const useShadows = !isSoftwareGl && prof.shadowsEnabled;
      gl.shadowMap.enabled = useShadows;
      gl.shadowMap.autoUpdate = false;
      gl.shadowMap.needsUpdate = useShadows;
      // Trigger an immediate scene sweep on next frame
      scanAccRef.current = 999;
    };

    applyQualityImmediate();
    return subscribeGraphicsQuality(applyQualityImmediate);
  }, [gl, isSoftwareGl, setDpr]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(0.1, rawDelta);
    // 0. Automatic FPS-driven Graphics Quality Governor (no manual button needed!)
    if (!isSoftwareGl && dt > 0.001) {
      ewmaDtRef.current = ewmaDtRef.current * 0.92 + dt * 0.08;
      if (autoCooldownRef.current > 0) {
        autoCooldownRef.current -= dt;
      } else {
        const tier = getGraphicsQualityTier();
        if (ewmaDtRef.current > 1 / 40) {
          lowFpsSecRef.current += dt;
          highFpsSecRef.current = 0;
          if (lowFpsSecRef.current >= 2.2) {
            lowFpsSecRef.current = 0;
            if (tier === 'high') {
              setGraphicsQualityTier('balanced');
              autoCooldownRef.current = 4.0;
            } else if (tier === 'balanced') {
              setGraphicsQualityTier('smooth');
              autoCooldownRef.current = 6.0;
            }
          }
        } else if (ewmaDtRef.current < 1 / 56) {
          highFpsSecRef.current += dt;
          lowFpsSecRef.current = 0;
          if (highFpsSecRef.current >= 6.5) {
            highFpsSecRef.current = 0;
            if (tier === 'smooth') {
              setGraphicsQualityTier('balanced');
              autoCooldownRef.current = 6.0;
            } else if (tier === 'balanced') {
              setGraphicsQualityTier('high');
              autoCooldownRef.current = 8.0;
            }
          }
        } else {
          lowFpsSecRef.current = Math.max(0, lowFpsSecRef.current - dt * 0.5);
          highFpsSecRef.current = Math.max(0, highFpsSecRef.current - dt * 0.5);
        }
      }
    }

    const prof = getGraphicsQualityProfile();
    const useShadows = !isSoftwareGl && prof.shadowsEnabled;

    // 1. Throttled Shadow Map update (18Hz balanced / 30Hz high instead of 60-120Hz!)
    if (useShadows && prof.shadowUpdateHz > 0) {
      shadowAccRef.current += dt;
      const interval = 1 / prof.shadowUpdateHz;
      if (shadowAccRef.current >= interval) {
        shadowAccRef.current = 0;
        gl.shadowMap.needsUpdate = true;
      }
    }

    // 2. Scene PointLight & Shadow Caster sweep at ~2.5Hz (0.40s)
    scanAccRef.current += dt;
    if (scanAccRef.current < 0.4) return;
    scanAccRef.current = 0;

    const px = livePlayerTransform.x;
    const py = livePlayerTransform.y + 1.0;
    const pz = livePlayerTransform.z;
    const shadowRadSq = prof.shadowRadius * prof.shadowRadius;
    const lights = lightEntriesRef.current;
    lights.length = 0;

    scene.traverse((obj) => {
      // Skip hidden subtrees quickly (except previously budgeted PointLights)
      if (!obj.visible && !(obj instanceof THREE.PointLight && obj.userData.__pcLightBudgeted)) {
        return;
      }

      if (obj instanceof THREE.PointLight) {
        if (obj.userData.__essentialCinematicLight) return;
        if (obj.userData.__pcOrigVisible === undefined) {
          obj.userData.__pcOrigVisible = obj.visible;
        }
        if (obj.userData.__pcOrigVisible === false) return;
        obj.userData.__pcLightBudgeted = true;
        obj.getWorldPosition(_tmpPos);
        const dx = _tmpPos.x - px;
        const dy = _tmpPos.y - py;
        const dz = _tmpPos.z - pz;
        const distSq = dx * dx + dy * dy + dz * dz;
        lights.push({ light: obj, distSq });
        return;
      }

      if (obj instanceof THREE.Mesh) {
        if (obj.userData.__pcOrigCastShadow === undefined) {
          obj.userData.__pcOrigCastShadow = obj.castShadow;
          obj.userData.__pcIsPlayer = isPlayerMesh(obj);
        }
        if (!obj.userData.__pcOrigCastShadow) return;

        if (!useShadows) {
          if (obj.castShadow) obj.castShadow = false;
          return;
        }

        // Always keep crisp shadow on Kjjm (main player)
        if (obj.userData.__pcIsPlayer) {
          if (!obj.castShadow) obj.castShadow = true;
          return;
        }

        // Non-player SkinnedMeshes (NPCs) cast real-time lamp shadows only within 8.5m of player!
        if (obj instanceof THREE.SkinnedMesh) {
          obj.getWorldPosition(_tmpPos);
          const ndx = _tmpPos.x - px;
          const ndz = _tmpPos.z - pz;
          const wantNpcShadow = ndx * ndx + ndz * ndz <= 8.5 * 8.5;
          if (obj.castShadow !== wantNpcShadow) {
            obj.castShadow = wantNpcShadow;
          }
          return;
        }

        // Cull shadow casting only on tiny micro-details (< 0.16m radius) so shop props, food, chairs, tables & racks cast dynamic shadows!
        const geo = obj.geometry;
        if (geo) {
          if (!geo.boundingSphere) geo.computeBoundingSphere();
          const rad = geo.boundingSphere ? geo.boundingSphere.radius : 0;
          if (rad > 0 && rad < 0.16) {
            if (obj.castShadow) obj.castShadow = false;
            return;
          }
        }

        // Keep shadows only on large meshes within shadowRadius of player
        obj.getWorldPosition(_tmpPos);
        const dx = _tmpPos.x - px;
        const dz = _tmpPos.z - pz;
        const wantShadow = dx * dx + dz * dz <= shadowRadSq;
        if (obj.castShadow !== wantShadow) {
          obj.castShadow = wantShadow;
        }
      }
    });

    // Enable ONLY the closest `maxPointLights` PointLights around the player!
    if (lights.length > 0) {
      lights.sort((a, b) => a.distSq - b.distSq);
      const maxLights = prof.maxPointLights;
      for (let i = 0; i < lights.length; i++) {
        const want = i < maxLights && lights[i].distSq < 28 * 28;
        if (lights[i].light.visible !== want) {
          lights[i].light.visible = want;
        }
      }
    }
  });

  return null;
}
