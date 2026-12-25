import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { LayeredZoneGroup, useZoneLodTier } from './MallLodEngine';
import {
  createLocalCachedProceduralTexture,
  markSharedGpuAsset,
  StaticBakedModelGroup
} from './staticModelLocalCache';
import { createCanvasSignTexture } from './mallTextures';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiExpression,
  type ChibiRigRefs
} from './ChibiAvatar';
import { LIVE_NPC_COLLIDERS } from './mallLayout';
import { liveCombatBus } from './combatState';
import { requestAsyncShaderCompile } from './gpuStreamingScheduler';
import { useGameStore } from '../store/useGameStore';
import { soundManager } from '../audio/soundManager';
import {
  FLOOR2_DECK_Y,
  FLOOR4_DECK_Y,
  ESCALATOR_STEP_COUNT,
  ESCALATOR_SPEED,
  ESCALATOR_RISE_Y,
  ESCALATOR_TREAD_TOP_BASE_Y,
  liveEscalatorState,
  FOUNTAIN_BENCHES,
  FOUNTAIN_BENCH_SEATS,
  getFloorElevationY,
  liveElevatorState,
  liveFountainBenchState,
  type FountainBenchSeatSpec
} from './verticalTransportState';
import { liveCarState, registerDynamicProp } from './carState';
import { getSharedRoundedBoxGeo } from './roundedCushionGeo';
import { useSafeGLTF } from './safeTextureLoader';
import { calibrateHeroGlbAsset } from './heroAssetAndArchPolish';
import createVerdantRestorationVFX from '../vfx/verdant-restoration';

const FOUNTAIN_BENCH_GLB_URL = '/models/dovat/tang1/ghe_bang_dai_phun_nuoc.glb';
const GLASS_ELEVATOR_CABIN_GLB_URL = '/models/dovat/tang1/thang_may_kinh_cabin.glb';
const GLASS_ELEVATOR_SHAFT_GLB_URL = '/models/dovat/tang1/thang_may_kinh_shaft.glb';

const _dummy = new THREE.Object3D();

/**
 * Generates a high-resolution warm brown-dominant patterned granite & sandstone radial mosaic stone texture
 * ("Nền lát đá xung quanh Đài phun nước lấy tông màu nâu làm chủ đạo và có hoa văn").
 */
function createDarkPatternedStonePlazaTexture(): THREE.Texture {
  const size = 1024;
  const tex = createLocalCachedProceduralTexture(
    'landmark_fountain_stone_plaza_v2',
    size,
    size,
    (ctx) => {
  const cx = size / 2;
  const cy = size / 2;

  // Soft pale warm taupe-beige honed limestone base (subtle & understated)
  const radGrad = ctx.createRadialGradient(cx, cy, 70, cx, cy, size * 0.5);
  radGrad.addColorStop(0, '#d9d3ca');
  radGrad.addColorStop(0.45, '#ded8d0');
  radGrad.addColorStop(0.78, '#d4cec4');
  radGrad.addColorStop(1, '#cbc4ba');
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, size, size);

  // Delicate fine stone mineral grain
  for (let i = 0; i < 8500; i++) {
    const x = (i * 1973) % size;
    const y = (i * 4219) % size;
    const shade =
      i % 3 === 0
        ? 'rgba(255, 252, 246, 0.055)'
        : i % 3 === 1
          ? 'rgba(130, 122, 112, 0.045)'
          : 'rgba(175, 166, 155, 0.04)';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, 2.2, 2.2);
  }

  // Faint concentric pale limestone radial bands & whisper-soft seams
  const rings = [220, 290, 362, 434, 496];
  rings.forEach((r, idx) => {
    const prevR = idx === 0 ? 186 : rings[idx - 1];
    const sectors = 16 + idx * 8;
    for (let s = 0; s < sectors; s++) {
      const a0 = (s / sectors) * Math.PI * 2;
      const a1 = ((s + 1) / sectors) * Math.PI * 2;
      ctx.fillStyle =
        (s + idx) % 2 === 0 ? 'rgba(226, 220, 212, 0.14)' : 'rgba(196, 189, 179, 0.12)';
      ctx.beginPath();
      ctx.arc(cx, cy, r - 2, a0, a1);
      ctx.arc(cx, cy, prevR + 2, a1, a0, true);
      ctx.closePath();
      ctx.fill();

      // Delicate pale stone joint seam
      ctx.strokeStyle = 'rgba(138, 130, 120, 0.14)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a0) * prevR, cy + Math.sin(a0) * prevR);
      ctx.lineTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
      ctx.stroke();
    }

    // Muted champagne-limestone inlaid divider rings
    ctx.strokeStyle = idx % 2 === 0 ? 'rgba(192, 180, 162, 0.20)' : 'rgba(166, 156, 142, 0.16)';
    ctx.lineWidth = idx === rings.length - 1 ? 4.5 : 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Understated 16-petal soft champagne-stone compass motif
  const petals = 16;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    const aL = a - Math.PI / petals;
    const aR = a + Math.PI / petals;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(224, 216, 204, 0.18)' : 'rgba(192, 183, 172, 0.16)';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 222, cy + Math.sin(a) * 222);
    ctx.lineTo(cx + Math.cos(aL) * 326, cy + Math.sin(aL) * 326);
    ctx.lineTo(cx + Math.cos(a) * 412, cy + Math.sin(a) * 412);
    ctx.lineTo(cx + Math.cos(aR) * 326, cy + Math.sin(aR) * 326);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(198, 188, 172, 0.16)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Subtle inlaid stone dot inside each petal
    ctx.fillStyle = 'rgba(196, 184, 168, 0.18)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 322, cy + Math.sin(a) * 322, 7.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faint outer decorative diamond border frieze (r = 446..484)
  const borderSteps = 48;
  for (let b = 0; b < borderSteps; b++) {
    const ang = (b / borderSteps) * Math.PI * 2;
    const bx = cx + Math.cos(ang) * 464;
    const by = cy + Math.sin(ang) * 464;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ang);
    ctx.fillStyle = b % 2 === 0 ? 'rgba(218, 210, 198, 0.16)' : 'rgba(182, 174, 164, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(14, 0);
    ctx.lineTo(0, 14);
    ctx.lineTo(-14, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

    },
    (t) => {
      t.anisotropy = 4;
    }
  );
  return markSharedGpuAsset(tex);
}

/**
 * Generates a delicate shimmering wave-caustic texture for the fountain pool water surface ("sóng sánh").
 */
function createWaterRippleTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, size * 0.5);
  grad.addColorStop(0, '#1e88b8');
  grad.addColorStop(0.45, '#156f9e');
  grad.addColorStop(0.82, '#105882');
  grad.addColorStop(1, '#0c4366');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Soft concentric shimmering wave crests
  for (let r = 24; r < 248; r += 16) {
    ctx.strokeStyle = r % 32 === 0 ? 'rgba(186, 238, 255, 0.28)' : 'rgba(125, 211, 252, 0.16)';
    ctx.lineWidth = r % 32 === 0 ? 2.4 : 1.4;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.05; a += 0.12) {
      const wobble = Math.sin(a * 12 + r * 0.1) * 3.5;
      const px = cx + Math.cos(a) * (r + wobble);
      const py = cy + Math.sin(a) * (r + wobble);
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Sparkling sunlight glint speckles across ripples
  for (let i = 0; i < 420; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const rr = 30 + ((i * 73) % 210);
    ctx.fillStyle = 'rgba(240, 252, 255, 0.34)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a rounded-rectangle hollow collar ExtrudeGeometry for the twin-shaft elevator steel frame
 * ("bo tròn nhẹ các mép khung sắt").
 */
function createRoundedRectCollarGeometry(
  halfW: number,
  halfD: number,
  thickness: number,
  cornerR: number,
  height: number
): THREE.ExtrudeGeometry {
  const makeRoundedRect = (hw: number, hd: number, r: number): THREE.Path => {
    const p = new THREE.Path();
    p.moveTo(-hw + r, -hd);
    p.lineTo(hw - r, -hd);
    p.quadraticCurveTo(hw, -hd, hw, -hd + r);
    p.lineTo(hw, hd - r);
    p.quadraticCurveTo(hw, hd, hw - r, hd);
    p.lineTo(-hw + r, hd);
    p.quadraticCurveTo(-hw, hd, -hw, hd - r);
    p.lineTo(-hw, -hd + r);
    p.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
    return p;
  };

  const outerShape = new THREE.Shape(makeRoundedRect(halfW, halfD, cornerR).getPoints(28));
  const hole = makeRoundedRect(
    halfW - thickness,
    halfD - thickness,
    Math.max(0.08, cornerR - thickness * 0.7)
  );
  outerShape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outerShape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.026,
    bevelSegments: 3,
    curveSegments: 10
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, height * 0.5, 0);
  return geo;
}

/**
 * Verdant Restoration magical emerald-mint VFX mounted at the exact center of the main lobby
 * fountain water surface (Y = 0.455m), scaled so its apex (~3.50m) stays slightly below
 * the existing central water jet apex (3.92m–4.18m).
 */
function VerdantRestorationFountainVfx({ active }: { active: boolean }) {
  const fxRef = useRef<ReturnType<typeof createVerdantRestorationVFX> | null>(null);
  const [fxGroup, setFxGroup] = useState<THREE.Group | null>(null);

  useEffect(() => {
    const instance = createVerdantRestorationVFX({ size: 1.15, speed: 0.95 });
    // Enhance luminous ribbons & sprites for crisp additive glow inside R3F without replacing renderer.render()
    instance.group.traverse((obj) => {
      const mat = (obj as THREE.Mesh | THREE.Sprite).material as THREE.Material | undefined;
      if (mat) {
        mat.transparent = true;
        mat.depthWrite = false;
        mat.toneMapped = false;
        mat.blending = THREE.AdditiveBlending;
        mat.needsUpdate = true;
      }
      obj.renderOrder = 4;
    });
    fxRef.current = instance;
    setFxGroup(instance.group);
    return () => {
      fxRef.current = null;
      setFxGroup(null);
      try {
        instance.dispose();
      } catch {
        // already disposed
      }
    };
  }, []);

  useFrame(({ camera }, rawDelta) => {
    const fx = fxRef.current;
    if (!active || !fx) return;
    const dt = Math.min(rawDelta, 0.05);
    try {
      fx.prepareRender(camera);
      fx.update(dt);
    } catch {
      fxRef.current = null;
    }
  });

  if (!fxGroup) return null;

  return (
    <group position={[0, 0.455, 0]} name="central-fountain-verdant-restoration-vfx">
      <primitive object={fxGroup} />
    </group>
  );
}

/**
 * 1. CENTRAL FOUNTAIN (Faithfully matching reference image `/assets/Tang1/aistudio/image_81818532.png`)
 *    - Low circular white-stone basin surrounded by lush floral shrub collar & dark patterned stone plaza
 *    - Animated shimmering rippling water surface ("mặt hồ nước có sóng sánh")
 *    - 3 airy, fine, translucent parabolic water-jet crowns (tall central parabolic dome + braided mid collar + sweeping outer 48-jet lace ring)
 *    - 180 fine, tiny translucent water droplets ("các tia nước, hạt nước có độ trong suốt và nhỏ")
 *    - 6 curved backless benches (metallic grey legs + golden-orange wood slats) + 6 seated young women
 */
function CentralFountainAndBenches() {
  const waterRef = useRef<THREE.Mesh>(null);
  const ripple1Ref = useRef<THREE.Mesh>(null);
  const ripple2Ref = useRef<THREE.Mesh>(null);
  const ripple3Ref = useRef<THREE.Mesh>(null);
  const jetsRef = useRef<THREE.Group>(null);
  const centerJetColRef = useRef<THREE.Mesh>(null);
  const centerJetFoamRef = useRef<THREE.Mesh>(null);
  const dropletsRef = useRef<THREE.InstancedMesh>(null);
  const tier = useZoneLodTier(0, 0, 34, 66);

  const darkPlazaTex = useMemo(createDarkPatternedStonePlazaTexture, []);
  const waterRippleTex = useMemo(createWaterRippleTexture, []);

  // Build crisp sculpted basin coping + 3 ultra-fine translucent parabolic water jet crowns (matching attached photo!)
  const fountainGeos = useMemo(() => {
    // Low circular white-stone stepped basin rim (like reference photo!)
    const rimPts = [
      new THREE.Vector2(3.98, 0.0),
      new THREE.Vector2(4.56, 0.0),
      new THREE.Vector2(4.56, 0.22),
      new THREE.Vector2(4.46, 0.26),
      new THREE.Vector2(4.44, 0.52),
      new THREE.Vector2(4.50, 0.56),
      new THREE.Vector2(4.46, 0.62),
      new THREE.Vector2(4.10, 0.62),
      new THREE.Vector2(4.02, 0.54),
      new THREE.Vector2(4.02, 0.08)
    ];
    const outerRim = new THREE.LatheGeometry(rimPts, 56);

    // Subtle submerged central nozzle manifold ring
    const innerRingPts = [
      new THREE.Vector2(1.18, 0.08),
      new THREE.Vector2(1.48, 0.08),
      new THREE.Vector2(1.48, 0.44),
      new THREE.Vector2(1.22, 0.44),
      new THREE.Vector2(1.18, 0.08)
    ];
    const innerManifold = new THREE.LatheGeometry(innerRingPts, 36);

    // Helper to merge multiple fine TubeGeometries into ONE single draw call for silky 60fps!
    const buildJetRingMeshData = (curves: THREE.CatmullRomCurve3[], radius: number, tubularSegs: number) => {
      const geometries = curves.map((c) => new THREE.TubeGeometry(c, tubularSegs, radius, 5, false));
      let totalVerts = 0;
      let totalIdx = 0;
      for (const g of geometries) {
        totalVerts += g.attributes.position.count;
        totalIdx += g.index ? g.index.count : 0;
      }
      const pos = new Float32Array(totalVerts * 3);
      const norm = new Float32Array(totalVerts * 3);
      const idx = new Uint32Array(totalIdx);
      let vOff = 0;
      let iOff = 0;
      for (const g of geometries) {
        const p = g.attributes.position.array as Float32Array;
        const n = g.attributes.normal.array as Float32Array;
        pos.set(p, vOff * 3);
        norm.set(n, vOff * 3);
        if (g.index) {
          const gi = g.index.array;
          for (let k = 0; k < gi.length; k++) {
            idx[iOff + k] = gi[k] + vOff;
          }
          iOff += gi.length;
        }
        vOff += g.attributes.position.count;
        g.dispose();
      }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
      merged.setIndex(new THREE.BufferAttribute(idx, 1));
      return merged;
    };

    // Crown A: 48 ultra-fine outer sweeping parabolic water arcs (creating the lacy arching dome-ring from the photo!)
    const outerCurves: THREE.CatmullRomCurve3[] = [];
    for (let i = 0; i < 48; i++) {
      const ang = (i / 48) * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cos * 1.44, 0.44, sin * 1.44),
        new THREE.Vector3(cos * 2.02, 1.56, sin * 2.02),
        new THREE.Vector3(cos * 2.94, 1.72, sin * 2.94),
        new THREE.Vector3(cos * 3.58, 1.18, sin * 3.58),
        new THREE.Vector3(cos * 3.84, 0.44, sin * 3.84)
      ]);
      outerCurves.push(curve);
    }
    const outerCrownGeo = buildJetRingMeshData(outerCurves, 0.011, 14);

    // Crown B: 32 mid-level flared/braided criss-cross delicate arcs framing the waist of the central dome
    const midCurves: THREE.CatmullRomCurve3[] = [];
    for (let i = 0; i < 32; i++) {
      const ang = (i / 32) * Math.PI * 2;
      const twist = (i % 2 === 0 ? 1 : -1) * 0.24;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * 1.24, 0.44, Math.sin(ang) * 1.24),
        new THREE.Vector3(Math.cos(ang + twist * 0.5) * 1.66, 1.38, Math.sin(ang + twist * 0.5) * 1.66),
        new THREE.Vector3(Math.cos(ang + twist) * 2.18, 1.12, Math.sin(ang + twist) * 2.18),
        new THREE.Vector3(Math.cos(ang + twist * 1.2) * 2.45, 0.44, Math.sin(ang + twist * 1.2) * 2.45)
      ]);
      midCurves.push(curve);
    }
    const midCrownGeo = buildJetRingMeshData(midCurves, 0.0095, 12);

    // Crown C: 36 tall central parabolic dome streams soaring smoothly to a sparkling curved dome peak (matching photo center!)
    const domeCurves: THREE.CatmullRomCurve3[] = [];
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cos * 1.18, 0.44, sin * 1.18),
        new THREE.Vector3(cos * 0.94, 1.92, sin * 0.94),
        new THREE.Vector3(cos * 0.52, 3.24, sin * 0.52),
        new THREE.Vector3(cos * 0.14, 3.84, sin * 0.14),
        new THREE.Vector3(cos * 0.02, 3.92, sin * 0.02)
      ]);
      domeCurves.push(curve);
    }
    const domeCrownGeo = buildJetRingMeshData(domeCurves, 0.0115, 14);

    // Animated ring-subdivided circular water mesh for live "sóng sánh" surface ripple undulation
    const waterGeo = new THREE.CircleGeometry(4.02, 48);

    return { outerRim, innerManifold, outerCrownGeo, midCrownGeo, domeCrownGeo, waterGeo };
  }, []);

  useEffect(() => {
    return () => {
      darkPlazaTex.dispose();
      waterRippleTex.dispose();
      fountainGeos.outerRim.dispose();
      fountainGeos.innerManifold.dispose();
      fountainGeos.outerCrownGeo.dispose();
      fountainGeos.midCrownGeo.dispose();
      fountainGeos.domeCrownGeo.dispose();
      fountainGeos.waterGeo.dispose();
    };
  }, [darkPlazaTex, waterRippleTex, fountainGeos]);

  // 210 fine, tiny translucent water droplets streaming continuously along all 3 crowns + central white vertical jet
  const dropletSeeds = useMemo(
    () =>
      Array.from({ length: 210 }, (_, i) => ({
        tierKind: (i < 72 ? 'outer' : i < 126 ? 'dome' : i < 176 ? 'mid' : 'center') as
          | 'outer'
          | 'dome'
          | 'mid'
          | 'center',
        angle: ((i * 2.39996) % (Math.PI * 2)),
        phase: (i * 0.173) % 1,
        speed: 0.46 + (i % 7) * 0.06,
        size: 0.016 + (i % 5) * 0.0045
      })),
    []
  );

  // Lush circular floral shrub collar framing the white fountain rim (as in reference image!)
  const floralShrubs = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => {
        const ang = (i / 36) * Math.PI * 2;
        const r = 4.86 + (i % 2) * 0.16;
        return {
          x: Math.cos(ang) * r,
          z: Math.sin(ang) * r,
          scale: 0.28 + (i % 3) * 0.055,
          flowerColor: i % 3 === 0 ? '#fde047' : i % 3 === 1 ? '#fef9c3' : '#f8fafc'
        };
      }),
    []
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    // Gently shimmering & rotating rippling water surface ("mặt hồ nước có sóng sánh")
    if (waterRef.current) {
      waterRef.current.position.y = 0.44 + Math.sin(t * 2.1) * 0.012;
      waterRef.current.rotation.z = t * 0.075;
    }

    // 3 overlapping concentric shimmering wave rings on the water surface
    if (ripple1Ref.current) {
      const p1 = (t * 0.36) % 1;
      ripple1Ref.current.scale.setScalar(0.55 + p1 * 3.35);
      (ripple1Ref.current.material as THREE.MeshBasicMaterial).opacity = Math.sin(p1 * Math.PI) * 0.34;
    }
    if (ripple2Ref.current) {
      const p2 = (t * 0.36 + 0.33) % 1;
      ripple2Ref.current.scale.setScalar(0.55 + p2 * 3.35);
      (ripple2Ref.current.material as THREE.MeshBasicMaterial).opacity = Math.sin(p2 * Math.PI) * 0.32;
    }
    if (ripple3Ref.current) {
      const p3 = (t * 0.36 + 0.66) % 1;
      ripple3Ref.current.scale.setScalar(0.55 + p3 * 3.35);
      (ripple3Ref.current.material as THREE.MeshBasicMaterial).opacity = Math.sin(p3 * Math.PI) * 0.30;
    }

    if (jetsRef.current && tier >= 1) {
      const pulse = 0.978 + Math.sin(t * 3.6) * 0.022;
      jetsRef.current.scale.set(1, pulse, 1);
    }
    if (centerJetColRef.current && tier >= 1) {
      centerJetColRef.current.rotation.y = t * 1.9;
      const colPulse = 0.96 + Math.sin(t * 5.2) * 0.04;
      centerJetColRef.current.scale.set(colPulse, 0.985 + Math.sin(t * 4.1) * 0.025, colPulse);
    }
    if (centerJetFoamRef.current && tier >= 1) {
      centerJetFoamRef.current.rotation.y = -t * 2.4;
      const foamScale = 0.92 + Math.sin(t * 6.0) * 0.10;
      centerJetFoamRef.current.scale.set(foamScale, 1 + Math.cos(t * 5.0) * 0.08, foamScale);
    }

    // Animate 210 fine, tiny translucent water droplets streaming along all 3 water crowns + center vertical column
    if (dropletsRef.current && tier >= 1) {
      for (let i = 0; i < dropletSeeds.length; i++) {
        const s = dropletSeeds[i];
        const p = (t * s.speed + s.phase) % 1;
        let r = 0;
        let y = 0.46;
        if (s.tierKind === 'outer') {
          r = 1.44 + p * 2.42;
          y = 0.44 + Math.sin(p * Math.PI) * 1.38;
        } else if (s.tierKind === 'dome') {
          r = 1.18 * (1 - p * 0.92);
          y = 0.44 + Math.sin(p * Math.PI * 0.85) * 3.55;
        } else if (s.tierKind === 'center') {
          r = 0.05 + p * p * 0.24;
          y = 0.48 + Math.sin(p * Math.PI * 0.92) * 3.88;
        } else {
          r = 1.24 + p * 1.22;
          y = 0.44 + Math.sin(p * Math.PI) * 1.02;
        }
        _dummy.position.set(Math.cos(s.angle) * r, Math.max(0.45, y), Math.sin(s.angle) * r);
        const sc = s.size * (0.75 + Math.sin(p * Math.PI) * 0.55);
        _dummy.scale.setScalar(sc);
        _dummy.rotation.set(0, 0, 0);
        _dummy.updateMatrix();
        dropletsRef.current.setMatrixAt(i, _dummy.matrix);
      }
      dropletsRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const benches = FOUNTAIN_BENCHES;
  const occupiedBenchSeats = useMemo(
    () => FOUNTAIN_BENCH_SEATS.filter((s) => s.initiallyOccupiedByNpc && s.npc),
    []
  );

  return (
    <LayeredZoneGroup
      name="central-fountain-plaza"
      centerX={0}
      centerZ={0}
      nearDist={34}
      midDist={66}
      shell={
        <group>
          {/* Soft Pale Limestone & Travertine Radial Plaza Floor */}
          <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <circleGeometry args={[10.55, 64]} />
            <meshStandardMaterial map={darkPlazaTex} color="#ffffff" roughness={0.48} metalness={0.05} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
          </mesh>
          {/* Subtle metallic-grey outer ring inlay border */}
          <mesh position={[0, 0.022, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[10.45, 10.68, 64]} />
            <meshStandardMaterial color="#a6aeb8" roughness={0.36} metalness={0.48} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
          </mesh>
          {/* Decorative circular flowerbed stone curb & green turf apron (matching reference photo!) */}
          <mesh position={[0, 0.045, 0]} receiveShadow>
            <cylinderGeometry args={[5.35, 5.44, 0.09, 56]} />
            <meshStandardMaterial color="#4e694a" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.055, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[5.24, 5.48, 56]} />
            <meshStandardMaterial color="#e5e0d8" roughness={0.44} />
          </mesh>

          {/* Clean Circular White-Stone Fountain Basin Rim (matching reference photo!) */}
          <mesh geometry={fountainGeos.outerRim} castShadow receiveShadow>
            <meshStandardMaterial color="#f2f4f7" roughness={0.28} metalness={0.08} />
          </mesh>
          {/* Subtle submerged inner manifold collar */}
          <mesh geometry={fountainGeos.innerManifold}>
            <meshStandardMaterial color="#cbd5e1" roughness={0.34} metalness={0.24} />
          </mesh>
          {/* Deep ocean-blue tiled inner basin floor */}
          <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[4.04, 48]} />
            <meshStandardMaterial color="#0b496b" roughness={0.26} metalness={0.14} />
          </mesh>
          {/* Shimmering, Gently Rippling Translucent Water Surface ("mặt hồ nước có sóng sánh") */}
          <mesh
            ref={waterRef}
            geometry={fountainGeos.waterGeo}
            position={[0, 0.44, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <meshPhysicalMaterial
              map={waterRippleTex}
              color="#7dd3fc"
              roughness={0.06}
              metalness={0.14}
              clearcoat={1.0}
              clearcoatRoughness={0.05}
              transparent
              opacity={0.78}
            />
          </mesh>
          {/* 3 Overlapping Concentric Animated Ripple Shimmer Rings */}
          <mesh ref={ripple1Ref} position={[0, 0.468, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.93, 0.99, 44]} />
            <meshBasicMaterial color="#e0f7ff" transparent opacity={0.32} depthWrite={false} />
          </mesh>
          <mesh ref={ripple2Ref} position={[0, 0.469, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.93, 0.99, 44]} />
            <meshBasicMaterial color="#bae6fd" transparent opacity={0.30} depthWrite={false} />
          </mesh>
          <mesh ref={ripple3Ref} position={[0, 0.470, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.93, 0.99, 44]} />
            <meshBasicMaterial color="#f0f9ff" transparent opacity={0.28} depthWrite={false} />
          </mesh>
        </group>
      }
      midDetail={
        <group>
          {/* 3 Airy Translucent Fine Water-Jet Crowns matching `/assets/Tang1/aistudio/image_81818532.png`! */}
          <group ref={jetsRef}>
            {/* Outer 48-jet wide parabolic lacy dome-ring */}
            <mesh geometry={fountainGeos.outerCrownGeo}>
              <meshPhysicalMaterial
                color="#e6f7ff"
                emissive="#bae6fd"
                emissiveIntensity={0.24}
                roughness={0.08}
                transparent
                opacity={0.44}
                depthWrite={false}
              />
            </mesh>
            {/* Mid 32-jet criss-cross flared collar */}
            <mesh geometry={fountainGeos.midCrownGeo}>
              <meshPhysicalMaterial
                color="#f0faff"
                emissive="#cffafe"
                emissiveIntensity={0.22}
                roughness={0.08}
                transparent
                opacity={0.38}
                depthWrite={false}
              />
            </mesh>
            {/* Tall central 36-jet parabolic water dome */}
            <mesh geometry={fountainGeos.domeCrownGeo}>
              <meshPhysicalMaterial
                color="#f5fbff"
                emissive="#e0f2fe"
                emissiveIntensity={0.28}
                roughness={0.06}
                transparent
                opacity={0.48}
                depthWrite={false}
              />
            </mesh>
            {/* PROMINENT CENTRAL ROUND WHITE VERTICAL WATER COLUMN JET ("vòi nước trắng tròn phun lên") */}
            <group position={[0, 0, 0]} name="central-white-vertical-jet">
              {/* Submerged stainless central geyser nozzle base */}
              <mesh position={[0, 0.32, 0]}>
                <cylinderGeometry args={[0.18, 0.24, 0.32, 18]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.26} metalness={0.82} />
              </mesh>
              {/* Frothy white bubbling collar at water surface */}
              <mesh position={[0, 0.48, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.24, 0.075, 10, 24]} />
                <meshStandardMaterial color="#ffffff" emissive="#e0f2fe" emissiveIntensity={0.45} transparent opacity={0.82} depthWrite={false} />
              </mesh>
              {/* Main opaque-frothy round white vertical water geyser shaft soaring from pool center to apex (Y = 0.44 .. 4.18) */}
              <mesh ref={centerJetColRef} position={[0, 2.30, 0]}>
                <cylinderGeometry args={[0.095, 0.165, 3.74, 20, 1, false]} />
                <meshPhysicalMaterial
                  color="#ffffff"
                  emissive="#f0f9ff"
                  emissiveIntensity={0.42}
                  roughness={0.14}
                  transparent
                  opacity={0.78}
                  depthWrite={false}
                />
              </mesh>
              {/* Outer swirling white spray mist sheath around central round jet */}
              <mesh ref={centerJetFoamRef} position={[0, 2.38, 0]}>
                <cylinderGeometry args={[0.21, 0.28, 3.68, 16, 1, true]} />
                <meshBasicMaterial
                  color="#ffffff"
                  transparent
                  opacity={0.34}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                />
              </mesh>
              {/* Frothy white plume apex crown uniting seamlessly with the 36 radiating dome arcs! */}
              <mesh position={[0, 4.02, 0]}>
                <sphereGeometry args={[0.32, 16, 14]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.68} depthWrite={false} />
              </mesh>
              <mesh position={[0, 3.82, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.34, 0.085, 10, 24]} />
                <meshBasicMaterial color="#f0faff" transparent opacity={0.44} depthWrite={false} />
              </mesh>
            </group>

            {/* Soft airy white-aqua translucent mist glow inside the apex of the central parabolic dome */}
            <mesh position={[0, 3.15, 0]}>
              <sphereGeometry args={[0.58, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65]} />
              <meshBasicMaterial color="#f0faff" transparent opacity={0.22} depthWrite={false} />
            </mesh>
          </group>

          {/* Verdant Restoration VFX at the exact center of the fountain pool water surface */}
          <VerdantRestorationFountainVfx active={tier >= 1} />

          {/* 180 Fine Tiny Translucent Sparkling Water Droplets ("hạt nước có độ trong suốt và nhỏ") */}
          <instancedMesh
            ref={dropletsRef}
            args={[undefined, undefined, dropletSeeds.length]}
            frustumCulled={false}
          >
            <sphereGeometry args={[1, 6, 6]} />
            <meshBasicMaterial color="#e8f8ff" transparent opacity={0.54} depthWrite={false} />
          </instancedMesh>

          {/* Lush Circular Floral Planting Collar around the Fountain Rim (matching attached photo!) */}
          {floralShrubs.map((sh, idx) => (
            <group key={`f-shrub-${idx}`} position={[sh.x, 0.18, sh.z]}>
              <mesh scale={[sh.scale, sh.scale * 0.82, sh.scale]} castShadow>
                <dodecahedronGeometry args={[1, 0]} />
                <meshStandardMaterial color={idx % 2 === 0 ? '#3f7d41' : '#53944f'} roughness={0.82} />
              </mesh>
              <mesh position={[0.05, sh.scale * 0.56, 0.04]}>
                <sphereGeometry args={[0.065, 7, 7]} />
                <meshStandardMaterial color={sh.flowerColor} roughness={0.62} />
              </mesh>
              <mesh position={[-0.07, sh.scale * 0.48, -0.05]}>
                <sphereGeometry args={[0.055, 7, 7]} />
                <meshStandardMaterial color="#fef08a" roughness={0.62} />
              </mesh>
            </group>
          ))}

          {/* 6 Sleek Curved BACKLESS Benches — ALL knockable by Hyundai Tucson! */}
          {benches.map((b) => (
            <KnockableFountainBench key={b.id} bench={b} />
          ))}
        </group>
      }
      nearDetail={
        <group>
          {/* Submerged Underwater Aquamarine Accent Spotlights */}
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * Math.PI * 2;
            return (
              <mesh key={`led-${i}`} position={[Math.cos(a) * 2.55, 0.34, Math.sin(a) * 2.55]}>
                <cylinderGeometry args={[0.09, 0.10, 0.05, 12]} />
                <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={1.5} />
              </mesh>
            );
          })}

          {occupiedBenchSeats.map((seat) => (
            <FountainBenchChibiNpc key={seat.id} seat={seat} />
          ))}
        </group>
      }
    />
  );
}

function KnockableFountainBench({ bench }: { bench: (typeof FOUNTAIN_BENCHES)[number] }) {
  const ref = useRef<THREE.Group>(null);
  const propId = `fountain-${bench.id}`;
  const benchGltf = useSafeGLTF(FOUNTAIN_BENCH_GLB_URL);

  const benchModel = useMemo(() => {
    if (!benchGltf?.scene) return null;
    const cloned = benchGltf.scene.clone(true);
    calibrateHeroGlbAsset(cloned);
    return cloned;
  }, [benchGltf]);

  useEffect(() => {
    registerDynamicProp(propId, 'bench', bench.x, bench.z, 1.18, 0.24);
    return () => {
      liveCarState.dynamicProps.delete(propId);
    };
  }, [propId, bench.x, bench.z]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const prop = liveCarState.dynamicProps.get(propId);
    const grp = ref.current;
    if (!prop || !grp) return;

    if (prop.knocked) {
      prop.x += prop.vx * dt;
      prop.z += prop.vz * dt;
      prop.x = THREE.MathUtils.clamp(prop.x, -60.5, 60.5);
      prop.z = THREE.MathUtils.clamp(prop.z, -60.5, 60.5);
      const drag = Math.exp(-3.6 * dt);
      prop.vx *= drag;
      prop.vz *= drag;
      prop.tiltAngle = THREE.MathUtils.damp(prop.tiltAngle, Math.PI * 0.48, 7.2, dt);
      grp.position.set(prop.x, 0.24 * Math.sin(prop.tiltAngle), prop.z);
      grp.rotation.set(
        Math.cos(prop.tiltYaw) * prop.tiltAngle,
        bench.rotY + prop.tiltAngle * 0.42,
        -Math.sin(prop.tiltYaw) * prop.tiltAngle
      );
    }
  });

  return (
    <group ref={ref} name={`fountain-bench-${bench.id}`} position={[bench.x, 0, bench.z]} rotation={[0, bench.rotY, 0]}>
      {benchModel ? (
        <primitive object={benchModel} />
      ) : (
        <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.65, 0.48, 0.58]} />
          <meshStandardMaterial color="#c87a32" roughness={0.44} metalness={0.12} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Diverse seated NPC on a central fountain bench (men, women, children, multiple shopping bags).
 * Registers in LIVE_NPC_COLLIDERS so player can't walk through them, and reacts to combat punches
 * OR an approaching Hyundai Tucson by jumping up, panicking, and scattering away!
 */
function FountainBenchChibiNpc({ seat }: { seat: FountainBenchSeatSpec }) {
  const npc = seat.npc!;
  const rootRef = useRef<THREE.Group | null>(null);
  const [poseMode, setPoseMode] = useState<'seated' | 'standing'>('seated');
  const [panickedState, setPanickedState] = useState(false);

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

  const simRef = useRef({
    panicked: false,
    worldX: seat.worldX,
    worldZ: seat.worldZ,
    rotY: seat.facingYaw,
    vx: 0,
    vz: 0,
    runCycle: 0,
    fleeUntil: 0,
    lastHitProcessed: 0,
    appliedExpr: 'smile' as ChibiExpression
  });

  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: npc.seed,
        role: 'customer',
        gender: npc.gender,
        isChild: npc.isChild,
        hairStyle: npc.hairStyle,
        propKind: npc.pose === 'drink' ? 'cup' : 'none'
      }),
    [npc.seed, npc.gender, npc.isChild, npc.hairStyle, npc.pose]
  );
  const exprTextures = useChibiExpressionTextures(palette);

  useEffect(() => {
    LIVE_NPC_COLLIDERS.set(npc.id, {
      x: seat.worldX,
      z: seat.worldZ,
      radius: npc.isChild ? 0.28 : 0.36,
      isStaff: false
    });
    return () => {
      LIVE_NPC_COLLIDERS.delete(npc.id);
      liveFountainBenchState.vacatedSeatIds.delete(seat.id);
    };
  }, [npc.id, npc.isChild, seat.id, seat.worldX, seat.worldZ]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const sim = simRef.current;
    const rig = rigRefs.current;
    const root = rootRef.current;
    if (!root) return;

    const store = useGameStore.getState();
    const isTargeted =
      store.activeAngryNpcId === npc.id || store.nearbyFightableNpcId === npc.id;

    if (
      !sim.panicked &&
      isTargeted &&
      liveCombatBus.attackSeq > sim.lastHitProcessed &&
      (liveCombatBus.attackMove === 'punch' || liveCombatBus.attackMove === 'kick')
    ) {
      const elapsedAttack = performance.now() - liveCombatBus.attackStartedAtMs;
      if (elapsedAttack >= 110 && elapsedAttack <= liveCombatBus.attackDurationMs) {
        sim.lastHitProcessed = liveCombatBus.attackSeq;
        sim.panicked = true;
        setPanickedState(true);
        setPoseMode('standing');
        liveFountainBenchState.vacatedSeatIds.add(seat.id);
        liveFountainBenchState.version += 1;
        soundManager.playPunchHit();
        soundManager.playCrowdPanicScream(npc.gender === 'male', npc.seed, npc.isChild);

        store.exitCombatMode();
        if (store.nearbyFightableNpcId === npc.id) {
          store.setNearbyFightableNpcId(null);
        }

        // Step off bench and sprint outward away from fountain
        sim.worldX = seat.exitWorldX;
        sim.worldZ = seat.exitWorldZ;
        const len = Math.hypot(sim.worldX, sim.worldZ) || 1;
        sim.vx = (sim.worldX / len) * 3.2;
        sim.vz = (sim.worldZ / len) * 3.2;
        sim.fleeUntil = t + 5.2;
      }
    }

    // Hide & disable collision/panic for atrium bench NPCs while player drives car or scooter
    const driveSt = useGameStore.getState();
    const isDrivingVehicle = driveSt.carBoardingState !== 'outside' || driveSt.isRidingScooter;
    if (isDrivingVehicle) {
      LIVE_NPC_COLLIDERS.delete(npc.id);
      return;
    }

    // Panic scatter if the Hyundai Tucson approaches near this bench or knocks the bench over!
    if (!sim.panicked) {
      const benchProp = liveCarState.dynamicProps.get(`fountain-bench-${seat.benchIndex}`);
      const cdx = seat.worldX - liveCarState.x;
      const cdz = seat.worldZ - liveCarState.z;
      const carDistSq = cdx * cdx + cdz * cdz;
      const carThreat =
        (benchProp && benchProp.knocked) ||
        (Math.abs(liveCarState.speed) > 0.35 && carDistSq < 7.8 * 7.8);
      if (carThreat) {
        sim.panicked = true;
        setPanickedState(true);
        setPoseMode('standing');
        liveFountainBenchState.vacatedSeatIds.add(seat.id);
        liveFountainBenchState.version += 1;
        soundManager.playCrowdPanicScream(npc.gender === 'male', npc.seed, npc.isChild);

        sim.worldX = seat.exitWorldX;
        sim.worldZ = seat.exitWorldZ;
        const awayLen = Math.hypot(cdx, cdz) || 1;
        const scatterAngle = ((npc.seed % 7) - 3) * 0.24;
        const ax = cdx / awayLen;
        const az = cdz / awayLen;
        const cosA = Math.cos(scatterAngle);
        const sinA = Math.sin(scatterAngle);
        sim.vx = (ax * cosA - az * sinA) * 4.2;
        sim.vz = (ax * sinA + az * cosA) * 4.2;
        sim.fleeUntil = t + 6.0;
      }
    }

    if (sim.panicked) {
      const stillRunning = t < sim.fleeUntil;
      if (stillRunning) {
        sim.worldX = THREE.MathUtils.clamp(sim.worldX + sim.vx * dt, -14.5, 14.5);
        sim.worldZ = THREE.MathUtils.clamp(sim.worldZ + sim.vz * dt, -14.5, 14.5);
        sim.runCycle += dt * 13.5;
        const targetYaw = Math.atan2(sim.vx, sim.vz);
        let diff = targetYaw - sim.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        sim.rotY += diff * Math.min(1, dt * 10);
      }

      root.position.set(
        sim.worldX,
        stillRunning ? Math.abs(Math.sin(sim.runCycle)) * 0.045 : 0,
        sim.worldZ
      );
      root.rotation.set(0, sim.rotY, 0);

      LIVE_NPC_COLLIDERS.set(npc.id, {
        x: sim.worldX,
        z: sim.worldZ,
        radius: 0.34,
        isStaff: false
      });

      if (rig.faceMat && sim.appliedExpr !== 'surprised') {
        sim.appliedExpr = 'surprised';
        rig.faceMat.map = exprTextures.surprised;
        rig.faceMat.needsUpdate = true;
      }

      if (rig.torso && rig.head) {
        if (stillRunning) {
          const swing = Math.sin(sim.runCycle);
          rig.torso.rotation.set(0.22, 0, swing * 0.06);
          rig.head.rotation.set(-0.04, Math.sin(t * 7 + npc.seed) * 0.22, 0);
          if (rig.leftLeg && rig.rightLeg && rig.leftCalf && rig.rightCalf) {
            rig.leftLeg.rotation.set(swing * 0.72, 0, 0);
            rig.rightLeg.rotation.set(-swing * 0.72, 0, 0);
            rig.leftCalf.rotation.set(Math.max(0, -swing) * 0.85 + 0.1, 0, 0);
            rig.rightCalf.rotation.set(Math.max(0, swing) * 0.85 + 0.1, 0, 0);
          }
          if (rig.leftArm && rig.rightArm && rig.leftForearm && rig.rightForearm) {
            rig.leftArm.rotation.set(-2.0 + swing * 0.25, 0, -0.36);
            rig.rightArm.rotation.set(-0.6 - swing * 0.2, 0, 0.24);
            rig.leftForearm.rotation.set(-0.55, 0, 0);
            rig.rightForearm.rotation.set(-0.75, 0, 0);
          }
        } else {
          rig.torso.rotation.set(0.05, 0, 0);
          rig.head.rotation.set(0, Math.sin(t * 1.8 + npc.seed) * 0.25, 0);
          if (rig.leftLeg && rig.rightLeg && rig.leftCalf && rig.rightCalf) {
            rig.leftLeg.rotation.set(0, 0, 0);
            rig.rightLeg.rotation.set(0, 0, 0);
            rig.leftCalf.rotation.set(0, 0, 0);
            rig.rightCalf.rotation.set(0, 0, 0);
          }
        }
      }
      return;
    }

    // Calm seated posture directly on golden wood bench slats (seat surface Y = 0.49m — zero sinking for children & adults!)
    root.position.set(seat.worldX, 0, seat.worldZ);
    root.rotation.set(0, seat.facingYaw, 0);
    if (!rig.torso || !rig.head) return;
    const ct = t + (npc.seed % 11) * 1.37;
    const slowL = Math.sin(ct * 0.43 + 0.7) * 0.055 + Math.sin(ct * 0.27 + 2.1) * 0.035;
    const slowR = Math.sin(ct * 0.39 + 2.4) * 0.055 + Math.cos(ct * 0.23 + 1.1) * 0.035;
    rig.torso.rotation.x = npc.pose === 'relax' ? -0.05 : 0.02;
    rig.head.rotation.y = Math.sin(ct * 0.62) * 0.20;
    rig.head.rotation.x = npc.pose === 'phone' ? 0.22 : Math.sin(ct * 0.75) * 0.04;
    if (rig.leftArm && rig.leftForearm) {
      rig.leftArm.rotation.set(-0.52 + slowL, 0.06 + slowR * 0.4, 0.13 + slowL * 0.3);
      rig.leftForearm.rotation.set(-1.02 + slowR * 0.7, 0, 0);
    }
    if (rig.rightArm && rig.rightForearm) {
      if (npc.pose === 'phone') {
        rig.rightArm.rotation.set(-0.74 + slowR * 0.35, -0.18, -0.12);
        rig.rightForearm.rotation.set(-1.14 + slowL * 0.3, 0, 0);
      } else if (npc.pose === 'chat') {
        rig.rightArm.rotation.set(-0.56 + Math.sin(ct * 0.85) * 0.09 + slowR * 0.5, -0.06, -0.12);
        rig.rightForearm.rotation.set(-1.04 + slowL * 0.6, 0, 0);
      } else {
        rig.rightArm.rotation.set(-0.52 + slowR, -0.06 - slowL * 0.4, -0.13 - slowR * 0.3);
        rig.rightForearm.rotation.set(-1.02 + slowL * 0.7, 0, 0);
      }
    }
  });

  const bench = FOUNTAIN_BENCHES[seat.benchIndex];
  const isDrivingVehicle = useGameStore(
    (s) => s.carBoardingState !== 'outside' || s.isRidingScooter
  );

  return (
    <group visible={!isDrivingVehicle}>
      <group
        ref={rootRef}
        position={[seat.worldX, 0, seat.worldZ]}
        rotation={[0, seat.facingYaw, 0]}
      >
        <ChibiAvatar
          palette={palette}
          pose={poseMode}
          seatHeight={seat.seatHeight}
          initialTexture={exprTextures.smile}
          rigRefs={rigRefs}
        />
        {panickedState && npc.bagColors[0] && (
          <mesh position={[-0.24, 0.76, 0.14]} castShadow>
            <boxGeometry args={[0.18, 0.24, 0.09]} />
            <meshStandardMaterial color={npc.bagColors[0]} roughness={0.42} />
          </mesh>
        )}
      </group>

      {/* Shopping bags placed naturally on the bench & near feet while seated */}
      {!panickedState && npc.bagsCount > 0 && (
        <group position={[bench.x, 0, bench.z]} rotation={[0, bench.rotY, 0]}>
          {npc.bagColors.slice(0, npc.bagsCount).map((bagCol, bi) => {
            const onFloor = bi % 2 === 1;
            const sideDir = seat.seatOff >= 0 ? 1 : -1;
            const bx = seat.seatOff + sideDir * (0.28 + bi * 0.11);
            return (
              <group
                key={bi}
                position={[
                  THREE.MathUtils.clamp(bx, -1.16, 1.16),
                  onFloor ? 0.14 : 0.61,
                  onFloor ? 0.42 : -0.02 + (bi % 2) * 0.08
                ]}
                rotation={[0, (bi - 0.5) * 0.35, 0]}
              >
                <mesh castShadow>
                  <boxGeometry args={[0.20, 0.24, 0.10]} />
                  <meshStandardMaterial color={bagCol} roughness={0.44} />
                </mesh>
                <mesh position={[0, 0.14, 0]}>
                  <torusGeometry args={[0.048, 0.008, 6, 12, Math.PI]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.35} />
                </mesh>
              </group>
            );
          })}
        </group>
      )}
    </group>
  );
}

/**
 * 2. TWIN-SHAFT PANORAMIC OBSERVATION GLASS ELEVATOR ("Thang máy chia làm 2 ngăn với 2 thang")
 *    - 2 side-by-side glass bays (North Shaft Z = -1.26, South Shaft Z = +1.26) divided by a brushed metallic-grey frame
 *    - Softly rounded metallic-grey steel corner columns & beveled collar frames (NO black frames!)
 *    - 2 independent cabins running out-of-phase with periodic dwell/door-open/ride cycles!
 */
export function PanoramicGlassElevator() {
  const cabinARef = useRef<THREE.Group>(null);
  const doorALRef = useRef<THREE.Mesh>(null);
  const doorARRef = useRef<THREE.Mesh>(null);
  const doorALWRef = useRef<THREE.Mesh>(null);
  const doorARWRef = useRef<THREE.Mesh>(null);
  const counterARef = useRef<THREE.Mesh>(null);

  const cabinBRef = useRef<THREE.Group>(null);
  const doorBLRef = useRef<THREE.Mesh>(null);
  const doorBRRef = useRef<THREE.Mesh>(null);
  const doorBLWRef = useRef<THREE.Mesh>(null);
  const doorBRWRef = useRef<THREE.Mesh>(null);
  const counterBRef = useRef<THREE.Mesh>(null);

  const cabinGltf = useSafeGLTF(GLASS_ELEVATOR_CABIN_GLB_URL);
  const shaftGltf = useSafeGLTF(GLASS_ELEVATOR_SHAFT_GLB_URL);

  const { cabinAModel, cabinBModel, shaftAModel, shaftBModel } = useMemo(() => {
    const prep = (scene: THREE.Group | undefined | null) => {
      if (!scene) return null;
      const c = scene.clone(true);
      calibrateHeroGlbAsset(c);
      c.traverse((ch) => {
        if ((ch as THREE.Mesh).isMesh) {
          const m = ch as THREE.Mesh;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mt) => {
            const std = mt as THREE.MeshStandardMaterial;
            if (std && std.transparent) {
              std.depthWrite = false;
              std.side = THREE.DoubleSide;
            }
          });
        }
      });
      return c;
    };
    return {
      cabinAModel: prep(cabinGltf?.scene),
      cabinBModel: prep(cabinGltf?.scene),
      shaftAModel: prep(shaftGltf?.scene),
      shaftBModel: prep(shaftGltf?.scene)
    };
  }, [cabinGltf, shaftGltf]);

  const tier = useZoneLodTier(-18.5, 0, 34, 66);

  // Twin-shaft outer collar (X half = 2.40m, Z half = 2.66m) + snug full-bay cabin roof/floor collar (4.42m x 2.36m)
  const outerCollarGeo = useMemo(() => createRoundedRectCollarGeometry(2.40, 2.66, 0.16, 0.24, 0.14), []);
  const cabinCollarGeo = useMemo(() => createRoundedRectCollarGeometry(2.21, 1.18, 0.09, 0.10, 0.10), []);

  const elevatorSignTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const bg = ctx.createLinearGradient(0, 0, 1024, 256);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.5, '#1e293b');
    bg.addColorStop(1, '#0f172a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 256);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 1004, 236);
    ctx.strokeStyle = '#f5d07a';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, 980, 212);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde68a';
    ctx.font = '900 72px "Segoe UI", sans-serif';
    ctx.fillText('THANG MÁY', 512, 118);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 44px "Segoe UI", sans-serif';
    ctx.fillText('T1  ·  T2  ·  T4', 512, 194);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      outerCollarGeo.dispose();
      cabinCollarGeo.dispose();
      elevatorSignTex.dispose();
    };
  }, [outerCollarGeo, cabinCollarGeo, elevatorSignTex]);

  const computeAutoElevatorState = (sec: number) => {
    let p = 0;
    let doorOpen = 0;
    if (sec < 9.5) {
      p = 0;
      if (sec > 1.2 && sec < 8.2) {
        doorOpen = sec < 2.2 ? sec - 1.2 : sec > 7.2 ? 8.2 - sec : 1;
      }
    } else if (sec < 14.0) {
      p = THREE.MathUtils.smoothstep((sec - 9.5) / 4.5, 0, 1);
    } else if (sec < 23.5) {
      p = 1;
      if (sec > 15.2 && sec < 22.2) {
        doorOpen = sec < 16.2 ? sec - 15.2 : sec > 21.2 ? 22.2 - sec : 1;
      }
    } else {
      p = 1 - THREE.MathUtils.smoothstep((sec - 23.5) / 4.5, 0, 1);
    }
    return { y: p * FLOOR2_DECK_Y, p, slide: doorOpen * 0.50, doorOpen };
  };

  // Co-riding NPC inside Cabin A (interactive combat-capable NPC!) & Cabin B
  const ELEVATOR_NPC_ID = 'elevator_cabin_a_rider';
  const riderARef = useRef<THREE.Group>(null);
  const riderARigRef = useRef<ChibiRigRefs>({
    torso: null,
    head: null,
    faceMat: null,
    leftArm: null,
    leftForearm: null,
    rightArm: null,
    rightForearm: null,
    leftLeg: null,
    leftCalf: null,
    rightLeg: null,
    rightCalf: null
  });
  const riderACombatRef = useRef({
    hits: 0,
    phase: 'idle' as 'idle' | 'stagger' | 'knockdown',
    phaseUntil: 0,
    lastHitSeq: 0,
    expr: 'smile' as ChibiExpression
  });
  const riderBRef = useRef<THREE.Group>(null);
  const riderAPalette = useMemo(
    () => resolveChibiPalette({ seed: 9101, role: 'customer', gender: 'male', hairStyle: 'short_male', propKind: 'none' }),
    []
  );
  const riderBPalette = useMemo(
    () => resolveChibiPalette({ seed: 9102, role: 'customer', gender: 'female', hairStyle: 'long_straight', propKind: 'bag' }),
    []
  );
  const riderATex = useChibiExpressionTextures(riderAPalette);
  const riderBTex = useChibiExpressionTextures(riderBPalette);

  useEffect(() => {
    return () => {
      const st = useGameStore.getState();
      if (st.nearbyFightableNpcId === ELEVATOR_NPC_ID) {
        st.setNearbyFightableNpcId(null);
      }
      if (liveCombatBus.activeNpcId === ELEVATOR_NPC_ID) {
        liveCombatBus.activeNpcId = null;
      }
    };
  }, []);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime();
    const nowMs = performance.now();

    // 1. Update Interactive Cabin A via liveElevatorState (player-controlled T1 / T2 / T4 & Doors!)
    const st = liveElevatorState;
    const targetY = getFloorElevationY(st.targetFloor);
    const doorSpeed = 2.45;
    // Smooth express travel speed when riding up/down to Floor 4 Luxury Residences (~3.6s ride)
    const cabinSpeed = st.targetFloor === 4 || st.currentFloor === 4 || st.cabinY > 7.0 ? 3.85 : 1.85;

    if (st.phase === 'doors_opening') {
      if (st.doorOpen < 0.05) {
        // Airlock pre-warm: compile destination floor shaders asynchronously while doors slide open (~0.42s)!
        requestAsyncShaderCompile();
      }
      st.doorOpen = Math.min(1, st.doorOpen + dt * doorSpeed);
      if (st.doorOpen >= 0.999) {
        st.doorOpen = 1;
        st.phase = 'doors_open';
        st.dwellTimer = Math.max(st.dwellTimer, 12.0);
        st.version += 1;
      }
    } else if (st.phase === 'doors_open') {
      if (!st.playerInside) {
        st.dwellTimer -= dt;
        if (st.dwellTimer <= 0) {
          st.phase = 'doors_closing';
          st.version += 1;
        }
      }
    } else if (st.phase === 'doors_closing') {
      st.doorOpen = Math.max(0, st.doorOpen - dt * doorSpeed);
      if (st.doorOpen <= 0.001) {
        st.doorOpen = 0;
        if (Math.abs(st.cabinY - targetY) > 0.05) {
          st.phase = 'moving';
        } else {
          st.phase = 'idle_closed';
        }
        st.version += 1;
      }
    } else if (st.phase === 'moving') {
      const diff = targetY - st.cabinY;
      const step = Math.sign(diff) * Math.min(Math.abs(diff), cabinSpeed * dt);
      st.cabinY += step;
      if (Math.abs(targetY - st.cabinY) < 0.02) {
        st.cabinY = targetY;
        st.currentFloor = st.targetFloor;
        st.phase = 'doors_opening';
        st.dwellTimer = 12.0;
        st.version += 1;
      }
    }

    const pA = st.cabinY / FLOOR2_DECK_Y;
    // On Floor 4 (Y = 18.2m), ONLY open the single East glass door leading straight out to the corridor
    // ("chỉ mở 1 cửa đi thẳng ra hành lang"), keeping the West back glass door 100% closed!
    const atFloor4 = st.cabinY > 12.0;
    const slideEast = st.doorOpen * (atFloor4 ? 0.76 : 0.76);
    const slideWest = atFloor4 ? 0 : st.doorOpen * 0.76;
    if (cabinARef.current) cabinARef.current.position.y = st.cabinY;
    if (doorALRef.current) doorALRef.current.position.z = -0.53 - slideEast;
    if (doorARRef.current) doorARRef.current.position.z = 0.53 + slideEast;
    if (doorALWRef.current) doorALWRef.current.position.z = -0.53 - slideWest;
    if (doorARWRef.current) doorARWRef.current.position.z = 0.53 + slideWest;
    if (counterARef.current && tier >= 1) counterARef.current.position.y = 8.4 - pA * FLOOR2_DECK_Y;

    // Cabin A co-riding NPC: stands neatly inside corner & reacts to player proximity + combat hits!
    if (riderARef.current) {
      const combat = riderACombatRef.current;
      const rig = riderARigRef.current;
      const store = useGameStore.getState();

      const wantStepOut =
        combat.phase === 'idle' && st.doorOpen > 0.72 && !st.playerInside && Math.sin(t * 0.35) > 0.45;
      const baseTargetX = wantStepOut ? 2.95 : -1.08;
      const baseTargetZ = wantStepOut ? -0.32 : -0.52;

      if (combat.phase !== 'idle' && t >= combat.phaseUntil) {
        combat.phase = 'idle';
        if (combat.hits >= 3) combat.hits = 0;
      }

      if (combat.phase === 'idle') {
        riderARef.current.position.x = THREE.MathUtils.lerp(riderARef.current.position.x, baseTargetX, Math.min(1, dt * 3.2));
        riderARef.current.position.y = THREE.MathUtils.lerp(riderARef.current.position.y, 0.01, Math.min(1, dt * 8));
        riderARef.current.position.z = THREE.MathUtils.lerp(riderARef.current.position.z, baseTargetZ, Math.min(1, dt * 3.2));
        riderARef.current.rotation.x = THREE.MathUtils.lerp(riderARef.current.rotation.x, 0, Math.min(1, dt * 8));
        riderARef.current.rotation.z = THREE.MathUtils.lerp(riderARef.current.rotation.z, 0, Math.min(1, dt * 8));
        if (rig.leftArm) rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, 0, Math.min(1, dt * 8));
        if (rig.rightArm) rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, 0, Math.min(1, dt * 8));
      } else if (combat.phase === 'stagger') {
        const shake = Math.sin(t * 28) * 0.14;
        riderARef.current.rotation.x = -0.22 + shake * 0.4;
        riderARef.current.rotation.z = shake;
        if (rig.leftArm) rig.leftArm.rotation.x = -1.75;
        if (rig.rightArm) rig.rightArm.rotation.x = -1.75;
      } else if (combat.phase === 'knockdown') {
        riderARef.current.position.y = THREE.MathUtils.lerp(riderARef.current.position.y, 0.24, Math.min(1, dt * 7));
        riderARef.current.rotation.x = THREE.MathUtils.lerp(riderARef.current.rotation.x, -Math.PI * 0.46, Math.min(1, dt * 8));
        if (rig.leftArm) rig.leftArm.rotation.x = -1.1;
        if (rig.rightArm) rig.rightArm.rotation.x = -1.1;
      }

      // Compute Rider A world coordinates (elevator center = [-18.5, 0, 0], North shaft = z - 1.26)
      const npcWorldX = -18.5 + riderARef.current.position.x;
      const npcWorldY = st.cabinY;
      const npcWorldZ = -1.26 + riderARef.current.position.z;

      const [px, py, pz] = store.playerPosition;
      const distXZ = Math.hypot(px - npcWorldX, pz - npcWorldZ);
      const distY = Math.abs(py - npcWorldY);
      const isFightingElevatorNpc = store.activeAngryNpcId === ELEVATOR_NPC_ID;
      const isFallenOnElevatorFloor =
        combat.phase === 'knockdown' && combat.phaseUntil - t <= 4.75;
      const canFightInside =
        distXZ <= (isFightingElevatorNpc ? 3.2 : 1.35) &&
        distY <= 1.15 &&
        !isFallenOnElevatorFloor &&
        !store.isMirrorMode &&
        !store.isCharacterView &&
        store.carBoardingState === 'outside' &&
        !store.isRidingScooter;

      if (canFightInside) {
        // Face player while inside elevator!
        const faceYaw = Math.atan2(px - npcWorldX, pz - npcWorldZ);
        if (combat.phase === 'idle') {
          riderARef.current.rotation.y = faceYaw;
        }
        if (combat.phase !== 'knockdown' && store.nearbyFightableNpcId !== ELEVATOR_NPC_ID && !store.activeAngryNpcId) {
          store.setNearbyFightableNpcId(ELEVATOR_NPC_ID);
        }
        if (store.activeAngryNpcId === ELEVATOR_NPC_ID) {
          liveCombatBus.activeNpcId = ELEVATOR_NPC_ID;
          liveCombatBus.targetX = npcWorldX;
          liveCombatBus.targetZ = npcWorldZ;
        } else if (store.nearbyFightableNpcId === ELEVATOR_NPC_ID) {
          liveCombatBus.targetX = npcWorldX;
          liveCombatBus.targetZ = npcWorldZ;
        }

        // Handle incoming punch / kick / slap / knee hits!
        if (
          combat.phase !== 'knockdown' &&
          liveCombatBus.attackSeq > liveCombatBus.consumedImpactSeq &&
          liveCombatBus.attackSeq > combat.lastHitSeq &&
          liveCombatBus.attackMove !== null &&
          nowMs - liveCombatBus.attackStartedAtMs >= 115 &&
          nowMs - liveCombatBus.attackStartedAtMs <= 460 &&
          (liveCombatBus.attackTargetNpcId === ELEVATOR_NPC_ID ||
            store.activeAngryNpcId === ELEVATOR_NPC_ID ||
            store.nearbyFightableNpcId === ELEVATOR_NPC_ID)
        ) {
          liveCombatBus.consumedImpactSeq = liveCombatBus.attackSeq;
          combat.lastHitSeq = liveCombatBus.attackSeq;
          combat.hits += 1;
          const move = liveCombatBus.attackMove;
          if (move === 'kick') soundManager.playKickHit();
          else if (move === 'slap') soundManager.playSlapHit();
          else if (move === 'knee') soundManager.playKneeStrike();
          else soundManager.playPunchHit();
          soundManager.playCrowdPanicScream(true, 9101 + combat.hits, false);

          // Push back slightly inside cabin bounds
          const awayX = npcWorldX - px;
          const awayZ = npcWorldZ - pz;
          const awayLen = Math.hypot(awayX, awayZ) || 1;
          riderARef.current.position.x = THREE.MathUtils.clamp(
            riderARef.current.position.x + (awayX / awayLen) * 0.35,
            -1.78,
            1.78
          );
          riderARef.current.position.z = THREE.MathUtils.clamp(
            riderARef.current.position.z + (awayZ / awayLen) * 0.35,
            -0.84,
            0.84
          );

          if (combat.hits >= 3) {
            combat.phase = 'knockdown';
            combat.phaseUntil = t + 5.2;
          } else {
            combat.phase = 'stagger';
            combat.phaseUntil = t + 1.15;
          }
        }
      } else {
        if (combat.phase === 'idle') {
          riderARef.current.rotation.y = Math.PI * 0.5;
        }
        if (store.nearbyFightableNpcId === ELEVATOR_NPC_ID) {
          store.setNearbyFightableNpcId(null);
        }
        if (store.activeAngryNpcId === ELEVATOR_NPC_ID) {
          store.exitCombatMode();
        }
        if (liveCombatBus.activeNpcId === ELEVATOR_NPC_ID) {
          liveCombatBus.activeNpcId = null;
        }
      }

      // Sync facial expression texture
      const desiredExpr: ChibiExpression =
        combat.phase === 'knockdown'
          ? 'pain'
          : combat.phase === 'stagger'
            ? 'surprised'
            : store.activeAngryNpcId === ELEVATOR_NPC_ID
              ? 'angry'
              : 'smile';
      if (rig.faceMat && combat.expr !== desiredExpr) {
        combat.expr = desiredExpr;
        rig.faceMat.map = riderATex[desiredExpr];
        rig.faceMat.needsUpdate = true;
      }
    }

    // 2. Cabin B (South Bay, Z = +1.26) runs autonomous panoramic trips with its own NPC passenger
    const stB = computeAutoElevatorState((t + 14.0) % 28.0);
    if (cabinBRef.current) cabinBRef.current.position.y = stB.y;
    if (doorBLRef.current) doorBLRef.current.position.z = -0.53 - stB.slide;
    if (doorBRRef.current) doorBRRef.current.position.z = 0.53 + stB.slide;
    if (doorBLWRef.current) doorBLWRef.current.position.z = -0.53 - stB.slide;
    if (doorBRWRef.current) doorBRWRef.current.position.z = 0.53 + stB.slide;
    if (counterBRef.current && tier >= 1) counterBRef.current.position.y = 8.4 - stB.p * FLOOR2_DECK_Y;
    if (riderBRef.current) {
      const outB = stB.doorOpen > 0.75;
      const targetBX = outB ? 2.95 : -0.92;
      riderBRef.current.position.x = THREE.MathUtils.lerp(riderBRef.current.position.x, targetBX, Math.min(1, dt * 3.0));
      riderBRef.current.position.y = 0.01;
      riderBRef.current.rotation.y = Math.PI * 0.5;
    }
  });

  const renderCabin = (
    bayKey: string,
    zCenter: number,
    counterZ: number,
    refCabin: React.RefObject<THREE.Group | null>,
    refDoorL: React.RefObject<THREE.Mesh | null>,
    refDoorR: React.RefObject<THREE.Mesh | null>,
    refDoorLW: React.RefObject<THREE.Mesh | null>,
    refDoorRW: React.RefObject<THREE.Mesh | null>,
    refCounter: React.RefObject<THREE.Mesh | null>,
    riderRef: React.RefObject<THREE.Group | null>,
    riderPalette: ReturnType<typeof resolveChibiPalette>,
    riderTex: ReturnType<typeof useChibiExpressionTextures>,
    rigRef?: React.RefObject<ChibiRigRefs>
  ) => (
    <group key={bayKey} position={[0, 0, zCenter]}>
      <group ref={refCabin} position={[0, 0, 0]}>
        {/* Architectural Cylindrical Brushed-Steel & Curved Tempered-Glass Panoramic Cabin GLB */}
        {bayKey === 'bay-a' && cabinAModel ? (
          <primitive object={cabinAModel} />
        ) : bayKey === 'bay-b' && cabinBModel ? (
          <primitive object={cabinBModel} />
        ) : (
          <mesh position={[0, -0.024, 0]} receiveShadow>
            <boxGeometry args={[4.46, 0.068, 2.36]} />
            <meshStandardMaterial color="#cfd7e2" roughness={0.26} metalness={0.68} />
          </mesh>
        )}
        {/* Flush grooved stainless-steel cabin doorway sill lips on BOTH East & West edges */}
        <mesh position={[2.215, 0.002, 0]} receiveShadow>
          <boxGeometry args={[0.075, 0.022, 2.26]} />
          <meshStandardMaterial color="#c0cad6" roughness={0.22} metalness={0.86} />
        </mesh>
        <mesh position={[-2.215, 0.002, 0]} receiveShadow>
          <boxGeometry args={[0.075, 0.022, 2.26]} />
          <meshStandardMaterial color="#c0cad6" roughness={0.22} metalness={0.86} />
        </mesh>
        {/* Interior illuminated floor button panels right beside BOTH East and West doors */}
        <mesh position={[1.98, 1.25, -1.04]}>
          <boxGeometry args={[0.24, 0.42, 0.04]} />
          <meshStandardMaterial color="#1e293b" emissive="#38bdf8" emissiveIntensity={0.65} />
        </mesh>
        <mesh position={[-1.98, 1.25, -1.04]}>
          <boxGeometry args={[0.24, 0.42, 0.04]} />
          <meshStandardMaterial color="#1e293b" emissive="#38bdf8" emissiveIntensity={0.65} />
        </mesh>
        {/* Co-riding NPC passenger inside elevator (feet flush on floor) */}
        <group ref={riderRef} position={[-1.08, 0.01, -0.52]} rotation={[0, Math.PI * 0.5, 0]}>
          <ChibiAvatar
            palette={riderPalette}
            pose="standing"
            initialTexture={riderTex.smile}
            rigRefs={rigRef}
          />
        </group>
        {/* Animated sliding brushed-steel framed tempered-glass doors on EAST side (+X) */}
        <mesh ref={refDoorL} position={[2.20, 1.34, -0.53]}>
          <boxGeometry args={[0.048, 2.60, 1.06]} />
          <meshPhysicalMaterial color="#d8e4f0" roughness={0.12} metalness={0.58} transparent opacity={0.54} depthWrite={false} />
        </mesh>
        <mesh ref={refDoorR} position={[2.20, 1.34, 0.53]}>
          <boxGeometry args={[0.048, 2.60, 1.06]} />
          <meshPhysicalMaterial color="#d8e4f0" roughness={0.12} metalness={0.58} transparent opacity={0.54} depthWrite={false} />
        </mesh>
        {/* Animated sliding brushed-steel framed tempered-glass doors on WEST side (-X) */}
        <mesh ref={refDoorLW} position={[-2.20, 1.34, -0.53]}>
          <boxGeometry args={[0.048, 2.60, 1.06]} />
          <meshPhysicalMaterial color="#d8e4f0" roughness={0.12} metalness={0.58} transparent opacity={0.54} depthWrite={false} />
        </mesh>
        <mesh ref={refDoorRW} position={[-2.20, 1.34, 0.53]}>
          <boxGeometry args={[0.048, 2.60, 1.06]} />
          <meshPhysicalMaterial color="#d8e4f0" roughness={0.12} metalness={0.58} transparent opacity={0.54} depthWrite={false} />
        </mesh>
      </group>

      {/* Slim guide rails & side-mounted counterweight tucked tight between cabin & outer glass */}
      <mesh position={[0, 7.2, -1.21]}>
        <cylinderGeometry args={[0.032, 0.032, 14.2, 10]} />
        <meshStandardMaterial color="#b4beca" roughness={0.26} metalness={0.84} />
      </mesh>
      <mesh position={[0, 7.2, 1.21]}>
        <cylinderGeometry args={[0.032, 0.032, 14.2, 10]} />
        <meshStandardMaterial color="#b4beca" roughness={0.26} metalness={0.84} />
      </mesh>
      <mesh ref={refCounter} position={[0, 6.2, counterZ]}>
        <boxGeometry args={[0.92, 2.0, 0.06]} />
        <meshStandardMaterial color="#aeb8c4" roughness={0.28} metalness={0.82} />
      </mesh>
    </group>
  );

  return (
    <LayeredZoneGroup
      name="panoramic-glass-elevator"
      centerX={-18.5}
      centerZ={0}
      nearDist={34}
      midDist={66}
      shell={
        <group position={[-18.5, 0, 0]}>
          {/* Flush Ground Floor architectural steel pit baseplate (zero raised lip!) */}
          <mesh position={[0, 0.004, 0]} receiveShadow>
            <boxGeometry args={[5.04, 0.008, 5.26]} />
            <meshStandardMaterial color="#b8c2ce" roughness={0.28} metalness={0.74} />
          </mesh>

          {/* Seamless Brushed-Steel Landing Threshold Sill Plates on Floor 1 & Floor 2 (BOTH East & West!) */}
          {/* Bridges directly from cabin doorway (±2.23) onto Floor 1 marble & Floor 2 slab (±2.35..±2.50) — ZERO GAP! */}
          {([-2.36, 2.36] as const).map((sx, si) => (
            <group key={`landing-sills-${si}`}>
              {/* Floor 1 flush threshold sill */}
              <mesh position={[sx, 0.005, 0]} receiveShadow>
                <boxGeometry args={[0.26, 0.012, 5.14]} />
                <meshStandardMaterial color="#c4cdd8" roughness={0.22} metalness={0.86} />
              </mesh>
              {/* Floor 2 flush threshold sill & solid slab-edge apron closing 100% of gap to Floor 2 deck */}
              <mesh position={[sx, FLOOR2_DECK_Y - 0.004, 0]} receiveShadow>
                <boxGeometry args={[0.28, 0.022, 5.16]} />
                <meshStandardMaterial color="#c4cdd8" roughness={0.22} metalness={0.86} />
              </mesh>
              <mesh position={[sx, FLOOR2_DECK_Y - 0.22, 0]} receiveShadow>
                <boxGeometry args={[0.26, 0.42, 5.12]} />
                <meshStandardMaterial color="#b0bac6" roughness={0.28} metalness={0.78} />
              </mesh>
            </group>
          ))}
          {/* Floor 2 North & South shaft-edge closing aprons (seamless join to Floor 2 slab at Z = ±2.55) */}
          {([-2.54, 2.54] as const).map((sz, si) => (
            <mesh key={`f2-side-apron-${si}`} position={[0, FLOOR2_DECK_Y - 0.22, sz]} receiveShadow>
              <boxGeometry args={[4.98, 0.43, 0.14]} />
              <meshStandardMaterial color="#b4beca" roughness={0.26} metalness={0.80} />
            </mesh>
          ))}

          {/* Twin Cylindrical Panoramic Brushed-Steel & Tempered-Glass Elevator Shaft Tubes (GLB) */}
          {shaftAModel && <primitive object={shaftAModel} position={[0, 0, -1.26]} />}
          {shaftBModel && <primitive object={shaftBModel} position={[0, 0, 1.26]} />}

          {/* West shaft glass panels cleanly segmented above Floor 1 & Floor 2 doorways */}
          <mesh position={[-2.26, 2.75 + (FLOOR2_DECK_Y - 2.75) * 0.5, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[4.88, FLOOR2_DECK_Y - 2.75]} />
            <meshPhysicalMaterial color="#dbeafe" roughness={0.05} metalness={0.12} transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <mesh position={[-2.26, (FLOOR2_DECK_Y + 2.75 + FLOOR4_DECK_Y) * 0.5, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[4.88, FLOOR4_DECK_Y - (FLOOR2_DECK_Y + 2.75)]} />
            <meshPhysicalMaterial color="#dbeafe" roughness={0.05} metalness={0.12} transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          {/* East shaft glass panels cleanly segmented above Floor 1 & Floor 2 doorways */}
          <mesh position={[2.26, 2.75 + (FLOOR2_DECK_Y - 2.75) * 0.5, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[4.88, FLOOR2_DECK_Y - 2.75]} />
            <meshPhysicalMaterial color="#dbeafe" roughness={0.05} metalness={0.12} transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <mesh position={[2.26, (FLOOR2_DECK_Y + 2.75 + FLOOR4_DECK_Y) * 0.5, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[4.88, FLOOR4_DECK_Y - (FLOOR2_DECK_Y + 2.75)]} />
            <meshPhysicalMaterial color="#dbeafe" roughness={0.05} metalness={0.12} transparent opacity={0.22} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>

          {/* Detailed 3D Framed Header Signage on West & East faces (Floor 1 & Floor 2) */}
          {([3.42, FLOOR2_DECK_Y + 3.22] as const).map((sy) => (
            <group key={`elev-header-sign-${sy}`} position={[0, sy, 0]}>
              {([-1, 1] as const).map((dir) => (
                <group
                  key={`face-${dir}`}
                  position={[dir * 2.44, 0, 0]}
                  rotation={[0, dir * (Math.PI / 2), 0]}
                >
                  <mesh>
                    <boxGeometry args={[4.16, 0.86, 0.08]} />
                    <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.22} />
                  </mesh>
                  <mesh position={[0, 0, 0.025]}>
                    <boxGeometry args={[4.02, 0.74, 0.05]} />
                    <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.3} />
                  </mesh>
                  <mesh position={[0, 0, 0.054]}>
                    <planeGeometry args={[3.92, 0.68]} />
                    <meshStandardMaterial
                      map={elevatorSignTex}
                      emissiveMap={elevatorSignTex}
                      emissive="#ffffff"
                      emissiveIntensity={0.42}
                      roughness={0.25}
                    />
                  </mesh>
                </group>
              ))}
            </group>
          ))}
        </group>
      }
      midDetail={
        <group position={[-18.5, 0, 0]}>
          {renderCabin(
            'shaft-north',
            -1.26,
            -1.22,
            cabinARef,
            doorALRef,
            doorARRef,
            doorALWRef,
            doorARWRef,
            counterARef,
            riderARef,
            riderAPalette,
            riderATex,
            riderARigRef
          )}
          {renderCabin(
            'shaft-south',
            1.26,
            1.22,
            cabinBRef,
            doorBLRef,
            doorBRRef,
            doorBLWRef,
            doorBRWRef,
            counterBRef,
            riderBRef,
            riderBPalette,
            riderBTex
          )}
        </group>
      }
      nearDetail={
        <group position={[-18.5, 0, 0]}>
          {/* Floor 1 & Floor 2 Call Pedestals on East (+2.56) and West (-2.56) entrances (Floor 4 uses its own wall-mounted call panel beside the steel door!) */}
          {([0, FLOOR2_DECK_Y] as const).map((fy, fi) => (
            <group key={`call-peds-${fi}`}>
              <group position={[2.56, fy, 0]}>
                <mesh position={[0, 1.12, 0]}>
                  <cylinderGeometry args={[0.10, 0.11, 2.24, 16]} />
                  <meshStandardMaterial color="#b2bcc8" roughness={0.22} metalness={0.85} />
                </mesh>
                <mesh position={[0.11, 1.32, 0]} rotation={[0, Math.PI / 2, 0]}>
                  <planeGeometry args={[0.14, 0.24]} />
                  <meshStandardMaterial color="#1e293b" emissive="#38bdf8" emissiveIntensity={1.4} />
                </mesh>
              </group>
              <group position={[-2.56, fy, 0]}>
                <mesh position={[0, 1.12, 0]}>
                  <cylinderGeometry args={[0.10, 0.11, 2.24, 16]} />
                  <meshStandardMaterial color="#b2bcc8" roughness={0.22} metalness={0.85} />
                </mesh>
                <mesh position={[-0.11, 1.32, 0]} rotation={[0, -Math.PI / 2, 0]}>
                  <planeGeometry args={[0.14, 0.24]} />
                  <meshStandardMaterial color="#1e293b" emissive="#38bdf8" emissiveIntensity={1.4} />
                </mesh>
              </group>
            </group>
          ))}
        </group>
      }
    />
  );
}

/**
 * 3. DUAL MOVING ESCALATORS ("THANG CUỘN LÊN TẦNG TRÊN")
 *    - Matte metallic grey blended with satin silver cladding ("xám kim loại nhám pha lẫn màu bạc")
 *    - Thick architectural tempered glass balustrades ("thành cuốn là kính dầy")
 *    - Matte black vulcanized rubber handrails curving over rounded newels ("tay vịn cao su")
 *    - Calm slow realistic speed + larger chunky metallic steps with yellow safety nose strips
 */
function DualMovingEscalators() {
  const upTreadRef = useRef<THREE.InstancedMesh>(null);
  const downTreadRef = useRef<THREE.InstancedMesh>(null);
  const upRiserRef = useRef<THREE.InstancedMesh>(null);
  const downRiserRef = useRef<THREE.InstancedMesh>(null);
  const tier = useZoneLodTier(24.5, 0, 34, 66);
  const STEP_COUNT = ESCALATOR_STEP_COUNT;

  const { signTex, treadTex, riserTex, upBalustradeTex, downBalustradeTex, safetyWarnTex } = useMemo(() => {
    const sTex = createCanvasSignTexture({
      title: 'THANG CUỐN LÊN TẦNG 2',
      subtitle: '↑ LÊN TẦNG TRÊN  ·  ↓ XUỐNG TẦNG 1',
      bg: '#334155',
      fg: '#ffffff',
      accent: '#facc15'
    });

    // 1) Bright ribbed brushed-aluminum horizontal step tread with crisp yellow safety side & nose border
    const tc = document.createElement('canvas');
    tc.width = 256;
    tc.height = 512;
    const tctx = tc.getContext('2d')!;
    tctx.fillStyle = '#d6dce4';
    tctx.fillRect(0, 0, 256, 512);
    // Longitudinal anti-slip brushed aluminum grooves
    for (let y = 0; y < 512; y += 8) {
      tctx.fillStyle = y % 16 === 0 ? '#eef2f7' : '#a8b2bf';
      tctx.fillRect(0, y, 256, 4);
    }
    // Crisp yellow safety demarcation stripes on left/right edges & step front nose (matching real mall escalators!)
    tctx.fillStyle = '#facc15';
    tctx.fillRect(0, 0, 256, 22);
    tctx.fillRect(0, 490, 256, 22);
    tctx.fillRect(0, 0, 18, 512);
    const tTex = new THREE.CanvasTexture(tc);
    tTex.colorSpace = THREE.SRGBColorSpace;
    tTex.anisotropy = 8;
    tTex.needsUpdate = true;

    // 2) Dark charcoal vertical ribbed riser texture (high contrast vs bright horizontal tread!)
    const rc = document.createElement('canvas');
    rc.width = 128;
    rc.height = 256;
    const rctx = rc.getContext('2d')!;
    rctx.fillStyle = '#1f242c';
    rctx.fillRect(0, 0, 128, 256);
    for (let y = 0; y < 256; y += 8) {
      rctx.fillStyle = y % 16 === 0 ? '#323a46' : '#14181f';
      rctx.fillRect(0, y, 128, 4);
    }
    const rTex = new THREE.CanvasTexture(rc);
    rTex.colorSpace = THREE.SRGBColorSpace;
    rTex.anisotropy = 4;
    rTex.needsUpdate = true;

    // 3) UP Escalator Glass Balustrade Promo Wrap (inspired by Reference Photo 1: VNPAY Taxi / Bike / Banking Deal)
    const uc = document.createElement('canvas');
    uc.width = 2048;
    uc.height = 384;
    const uctx = uc.getContext('2d')!;
    const ubg = uctx.createLinearGradient(0, 0, 2048, 0);
    ubg.addColorStop(0.0, '#f8fafc');
    ubg.addColorStop(0.24, '#f1f5f9');
    ubg.addColorStop(0.25, '#0f3f8c');
    ubg.addColorStop(0.60, '#1d4ed8');
    ubg.addColorStop(0.61, '#dc2626');
    ubg.addColorStop(0.84, '#b91c1c');
    ubg.addColorStop(0.85, '#f8fafc');
    ubg.addColorStop(1.0, '#e2e8f0');
    uctx.fillStyle = ubg;
    uctx.fillRect(0, 0, 2048, 384);

    // Top & bottom thin white architectural framing strips
    uctx.fillStyle = 'rgba(255,255,255,0.92)';
    uctx.fillRect(0, 0, 2048, 14);
    uctx.fillRect(0, 370, 2048, 14);

    // Left panel: Banking App Grid ("Vào APP NGÂN HÀNG · Đặt xe ngay!")
    uctx.fillStyle = '#0f3f8c';
    uctx.font = '900 28px "Inter", "Segoe UI", Arial, sans-serif';
    uctx.textAlign = 'left';
    uctx.fillText('VÀO APP NGÂN HÀNG', 44, 66);
    uctx.fillStyle = '#dc2626';
    uctx.beginPath();
    uctx.roundRect(330, 36, 152, 42, 10);
    uctx.fill();
    uctx.fillStyle = '#ffffff';
    uctx.font = '800 22px "Inter", "Segoe UI", Arial, sans-serif';
    uctx.fillText('Đặt xe ngay!', 344, 65);
    const bankColors = ['#16a34a', '#2563eb', '#dc2626', '#047857', '#ca8a04', '#0284c7', '#be123c', '#1d4ed8'];
    const bankLabels = ['VCB', 'VNPAY', 'BIDV', 'Agri', 'HD', 'Vietin', 'Exim', 'MB'];
    bankLabels.forEach((lbl, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const bx = 54 + col * 104;
      const by = 104 + row * 118;
      uctx.fillStyle = bankColors[idx];
      uctx.beginPath();
      uctx.roundRect(bx, by, 84, 84, 20);
      uctx.fill();
      uctx.fillStyle = '#ffffff';
      uctx.font = '900 24px "Inter", "Segoe UI", Arial, sans-serif';
      uctx.textAlign = 'center';
      uctx.fillText(lbl, bx + 42, by + 51);
    });

    // Center hero panel: "Taxi · Bike" + "Anh nằm đây từ chiều — tặng em Deal"
    uctx.textAlign = 'left';
    uctx.fillStyle = '#ffffff';
    uctx.font = 'italic 900 108px "Inter", "Segoe UI", Arial, sans-serif';
    uctx.fillText('Taxi', 560, 148);
    uctx.fillStyle = '#facc15';
    uctx.fillText('Bike', 845, 148);
    uctx.fillStyle = '#ffffff';
    uctx.font = '800 44px "Inter", "Segoe UI", Arial, sans-serif';
    uctx.fillText('Anh nằm đây từ chiều · tặng em Deal!', 560, 245);
    uctx.fillStyle = '#bae6fd';
    uctx.font = '700 30px "Inter", "Segoe UI", Arial, sans-serif';
    uctx.fillText('★ GỌI XE SIÊU TỐC · AN TOÀN · TIỆN LỢI ★', 560, 316);

    // Right red promo burst: "GIẢM 50%"
    uctx.fillStyle = '#fef08a';
    uctx.beginPath();
    uctx.arc(1490, 192, 134, 0, Math.PI * 2);
    uctx.fill();
    uctx.fillStyle = '#b91c1c';
    uctx.textAlign = 'center';
    uctx.font = '900 40px "Inter", "Segoe UI", Arial, sans-serif';
    uctx.fillText('GIẢM TỚI', 1490, 145);
    uctx.font = '900 104px "Inter", "Segoe UI", Arial, sans-serif';
    uctx.fillText('50%', 1490, 246);

    // Far-right VNPAY Taxi logo badge
    uctx.fillStyle = '#dc2626';
    uctx.font = '900 56px "Inter", "Segoe UI", Arial, sans-serif';
    uctx.fillText('VNPAY', 1885, 175);
    uctx.fillStyle = '#0f3f8c';
    uctx.font = '900 46px "Inter", "Segoe UI", Arial, sans-serif';
    uctx.fillText('TAXI', 1885, 242);

    const uTex = new THREE.CanvasTexture(uc);
    uTex.colorSpace = THREE.SRGBColorSpace;
    uTex.anisotropy = 8;
    uTex.needsUpdate = true;

    // 4) DOWN Escalator Glass Balustrade Promo Wrap (inspired by Reference Photo 2: BHD STAR 45.000Đ "SAO PHẢI LỚN")
    const dc = document.createElement('canvas');
    dc.width = 2048;
    dc.height = 384;
    const dctx = dc.getContext('2d')!;
    const dbg = dctx.createLinearGradient(0, 0, 2048, 0);
    dbg.addColorStop(0.0, '#b91c1c');
    dbg.addColorStop(0.28, '#dc2626');
    dbg.addColorStop(0.29, '#f8fafc');
    dbg.addColorStop(0.68, '#f1f5f9');
    dbg.addColorStop(0.69, '#0284c7');
    dbg.addColorStop(1.0, '#16a34a');
    dctx.fillStyle = dbg;
    dctx.fillRect(0, 0, 2048, 384);

    // Retro cinema pixel border along top & bottom
    dctx.fillStyle = '#0f172a';
    dctx.fillRect(0, 0, 2048, 16);
    dctx.fillRect(0, 368, 2048, 16);
    for (let x = 24; x < 2048; x += 56) {
      dctx.fillStyle = '#facc15';
      dctx.fillRect(x, 4, 24, 8);
      dctx.fillRect(x, 372, 24, 8);
    }

    // Left red price banner: "VÉ CHỈ 45.000Đ"
    dctx.fillStyle = '#ffffff';
    dctx.textAlign = 'center';
    dctx.font = '900 38px "Inter", "Segoe UI", Arial, sans-serif';
    dctx.fillText('THỨ 2 · VÉ CHỈ', 290, 96);
    dctx.fillStyle = '#fde047';
    dctx.font = '900 112px "Inter", "Segoe UI", Arial, sans-serif';
    dctx.fillText('45.000Đ', 290, 224);
    dctx.fillStyle = '#ffffff';
    dctx.font = '800 30px "Inter", "Segoe UI", Arial, sans-serif';
    dctx.fillText('★ BHD STAR CINEPLEX ★', 290, 306);

    // Center crisp white bold headline: "SAO PHẢI LỚN KHI GIÁ CỨ 'TEEN'!!!"
    dctx.fillStyle = '#dc2626';
    dctx.textAlign = 'center';
    dctx.font = '900 76px "Inter", "Segoe UI", Arial, sans-serif';
    dctx.fillText('SAO PHẢI LỚN', 995, 148);
    dctx.fillStyle = '#0f172a';
    dctx.font = '900 56px "Inter", "Segoe UI", Arial, sans-serif';
    dctx.fillText('KHI GIÁ CỨ "TEEN"!!!', 995, 238);
    dctx.fillStyle = '#15803d';
    dctx.font = '800 32px "Inter", "Segoe UI", Arial, sans-serif';
    dctx.fillText('🍿 BẮP NƯỚC COMBO SIÊU HỜI · PHIM BOM TẤN MỖI NGÀY 🎬', 995, 316);

    // Right blue-green fun badge
    dctx.fillStyle = '#fde047';
    dctx.font = '900 72px "Inter", "Segoe UI", Arial, sans-serif';
    dctx.fillText('U22 · 45K', 1730, 165);
    dctx.fillStyle = '#ffffff';
    dctx.font = '800 36px "Inter", "Segoe UI", Arial, sans-serif';
    dctx.fillText('NGÀY THỨ 2 VUI VẺ!', 1730, 250);

    const dTex = new THREE.CanvasTexture(dc);
    dTex.colorSpace = THREE.SRGBColorSpace;
    dTex.anisotropy = 8;
    dTex.needsUpdate = true;

    // 5) Clear Glass Entry Safety Warning Decal ("CẢNH BÁO / WARNING" matching Photo 1 bottom left)
    const wc = document.createElement('canvas');
    wc.width = 512;
    wc.height = 256;
    const wctx = wc.getContext('2d')!;
    wctx.clearRect(0, 0, 512, 256);
    wctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    wctx.beginPath();
    wctx.roundRect(14, 18, 484, 220, 18);
    wctx.fill();
    wctx.strokeStyle = '#dc2626';
    wctx.lineWidth = 6;
    wctx.stroke();
    wctx.fillStyle = '#facc15';
    wctx.fillRect(22, 26, 468, 52);
    wctx.fillStyle = '#111827';
    wctx.textAlign = 'center';
    wctx.font = '900 28px "Inter", "Segoe UI", Arial, sans-serif';
    wctx.fillText('⚠ CẢNH BÁO · WARNING', 256, 62);
    wctx.fillStyle = '#1f2937';
    wctx.font = '700 22px "Inter", "Segoe UI", Arial, sans-serif';
    wctx.fillText('ĐỨNG ĐÚNG TRONG VẠCH VÀNG', 256, 128);
    wctx.fillText('NẮM TAY VỊN · TRÔNG TRẺ NHỎ', 256, 168);
    wctx.fillStyle = '#dc2626';
    wctx.font = '800 20px "Inter", "Segoe UI", Arial, sans-serif';
    wctx.fillText('HOLD HANDRAIL · STAND INSIDE YELLOW LINE', 256, 208);
    const wTex = new THREE.CanvasTexture(wc);
    wTex.colorSpace = THREE.SRGBColorSpace;
    wTex.needsUpdate = true;

    return {
      signTex: sTex,
      treadTex: tTex,
      riserTex: rTex,
      upBalustradeTex: uTex,
      downBalustradeTex: dTex,
      safetyWarnTex: wTex
    };
  }, []);

  useEffect(() => {
    return () => {
      signTex.dispose();
      treadTex.dispose();
      riserTex.dispose();
      upBalustradeTex.dispose();
      downBalustradeTex.dispose();
      safetyWarnTex.dispose();
    };
  }, [signTex, treadTex, riserTex, upBalustradeTex, downBalustradeTex, safetyWarnTex]);

  useFrame(({ clock }) => {
    // Always keep shared beltPhase updated even if mid-distance so player step-locking is 100% deterministic!
    const t = (clock.getElapsedTime() * ESCALATOR_SPEED) % 1;
    liveEscalatorState.beltPhase = t;
    if (tier < 1) return;

    const startX = -5.2;
    const spanX = 10.4;
    const riseY = ESCALATOR_RISE_Y;
    const treadHalfH = 0.03;

    if (upTreadRef.current && upRiserRef.current) {
      for (let i = 0; i < STEP_COUNT; i++) {
        const p = (i / STEP_COUNT + t) % 1;
        const sx = startX + p * spanX;
        const topY = ESCALATOR_TREAD_TOP_BASE_Y + p * riseY;
        // Bright flat horizontal tread (0.56m deep, overlapping cleanly under the next riser -> ZERO gap!)
        _dummy.position.set(sx + 0.03, topY - treadHalfH, -1.14);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        upTreadRef.current.setMatrixAt(i, _dummy.matrix);

        // Dark vertical grooved riser right on the West/front face of each step, extending well below the previous tread -> ZERO gap!
        _dummy.position.set(sx - 0.24, topY - 0.165, -1.14);
        _dummy.updateMatrix();
        upRiserRef.current.setMatrixAt(i, _dummy.matrix);
      }
      upTreadRef.current.instanceMatrix.needsUpdate = true;
      upRiserRef.current.instanceMatrix.needsUpdate = true;
    }

    if (downTreadRef.current && downRiserRef.current) {
      for (let i = 0; i < STEP_COUNT; i++) {
        const p = (i / STEP_COUNT - t + 1) % 1;
        const sx = startX + p * spanX;
        const topY = ESCALATOR_TREAD_TOP_BASE_Y + p * riseY;
        // Bright flat horizontal tread
        _dummy.position.set(sx + 0.03, topY - treadHalfH, 1.14);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        downTreadRef.current.setMatrixAt(i, _dummy.matrix);

        // Dark vertical grooved riser
        _dummy.position.set(sx - 0.24, topY - 0.165, 1.14);
        _dummy.updateMatrix();
        downRiserRef.current.setMatrixAt(i, _dummy.matrix);
      }
      downTreadRef.current.instanceMatrix.needsUpdate = true;
      downRiserRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const escRiseY = FLOOR2_DECK_Y - 0.28;
  const slopeAngle = Math.atan2(escRiseY, 10.4);
  const slopeLen = Math.hypot(10.4, escRiseY);

  // Exact right-trapezoid side enclosure geometries sealing the triangular space under the inclined escalator
  const { triSideGeo, triSideNorthGeo, southPosterTex, northPosterTex, rearPosterTex } = useMemo(() => {
    const xMin = -5.05;
    const xTop = 5.20;
    const xMax = 7.15;
    const yMax = FLOOR2_DECK_Y - 0.31;
    const shape = new THREE.Shape();
    shape.moveTo(xMin, 0);
    shape.lineTo(xMax, 0);
    shape.lineTo(xMax, yMax);
    shape.lineTo(xTop, yMax);
    shape.lineTo(xMin, 0.06);
    shape.closePath();

    // South side geometry (normal +Z): viewed from +Z, West (xMin) is LEFT (u=0) and East (xMax) is RIGHT (u=1)
    const geoSouth = new THREE.ShapeGeometry(shape);
    const posSouth = geoSouth.attributes.position;
    const uvSouth = geoSouth.attributes.uv;
    for (let i = 0; i < posSouth.count; i++) {
      const px = posSouth.getX(i);
      const py = posSouth.getY(i);
      const u = (px - xMin) / (xMax - xMin);
      const v = py / yMax;
      uvSouth.setXY(i, u, v);
    }
    uvSouth.needsUpdate = true;

    // North side geometry (normal -Z): viewed from -Z, East (xMax, tall) is LEFT (u=0) and West (xMin, low) is RIGHT (u=1)
    // Reversing triangle winding + flipping u = 1 - u ensures every letter reads cleanly left-to-right!
    const geoNorth = new THREE.ShapeGeometry(shape);
    const idxNorth = geoNorth.getIndex();
    if (idxNorth) {
      const arr = idxNorth.array as Uint16Array | Uint32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const tmp = arr[i + 1];
        arr[i + 1] = arr[i + 2];
        arr[i + 2] = tmp;
      }
      idxNorth.needsUpdate = true;
    }
    const posNorth = geoNorth.attributes.position;
    const uvNorth = geoNorth.attributes.uv;
    for (let i = 0; i < posNorth.count; i++) {
      const px = posNorth.getX(i);
      const py = posNorth.getY(i);
      const u = 1.0 - (px - xMin) / (xMax - xMin);
      const v = py / yMax;
      uvNorth.setXY(i, u, v);
    }
    uvNorth.needsUpdate = true;
    geoNorth.computeVertexNormals();

    const makeSupermarketPoster = (theme: 'aeon_sale' | 'winmart_fresh' | 'mall_directory') => {
      const cw = theme === 'mall_directory' ? 1024 : 2048;
      const ch = 1024;
      const c = document.createElement('canvas');
      c.width = cw;
      c.height = ch;
      const ctx = c.getContext('2d')!;

      if (theme === 'aeon_sale') {
        // ── SOUTH RIGHT-TRIANGLE POSTER (+Z, facing Central Atrium): Vibrant Supermarket MEGA SALE Billboard ──
        // Exact right-triangle silhouette: bottom-left (0, ch) rises diagonally to top-right (1720, 0) -> (cw, 0), right angle at (cw, ch).
        const bg = ctx.createLinearGradient(0, ch, cw, 0);
        bg.addColorStop(0, '#7f0633');
        bg.addColorStop(0.35, '#be123c');
        bg.addColorStop(0.68, '#e11d48');
        bg.addColorStop(1, '#f97316');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, cw, ch);

        // Dynamic radial sunburst rays centered at the tall right-angle hero focal point (1620, 480)
        ctx.save();
        ctx.translate(1620, 480);
        for (let r = 0; r < 18; r++) {
          ctx.rotate((Math.PI * 2) / 18);
          ctx.fillStyle = r % 2 === 0 ? 'rgba(254, 240, 138, 0.14)' : 'rgba(255, 255, 255, 0.05)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(1400, -75);
          ctx.lineTo(1400, 75);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Bold diagonal promotional ribbon parallel to the right-triangle hypotenuse!
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, ch);
        ctx.lineTo(1720, 0);
        ctx.lineTo(1890, 0);
        ctx.lineTo(195, ch);
        ctx.closePath();
        const ribGrad = ctx.createLinearGradient(120, ch, 1780, 0);
        ribGrad.addColorStop(0, '#facc15');
        ribGrad.addColorStop(0.5, '#fef08a');
        ribGrad.addColorStop(1, '#fb923c');
        ctx.fillStyle = ribGrad;
        ctx.fill();

        // Angled promotional tagline running cleanly along the diagonal hypotenuse!
        ctx.translate(860, 520);
        ctx.rotate(-0.525);
        ctx.fillStyle = '#881337';
        ctx.font = '900 44px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★  SIÊU HỘI MUA SẮM  ·  GAME CENTER  ·  THỜI TRANG  ·  ẨM THỰC  ★', 0, 0);
        ctx.restore();

        // Crisp glowing gold right-triangle inner border frame hugging the exact escalator triangle!
        ctx.save();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(65, ch - 26);
        ctx.lineTo(cw - 26, ch - 26);
        ctx.lineTo(cw - 26, 26);
        ctx.lineTo(1735, 26);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();

        // Starburst "50% OFF" Price-Explosion Badge inside upper-right safe triangle
        ctx.save();
        ctx.translate(1785, 235);
        ctx.fillStyle = '#fde047';
        ctx.shadowColor = 'rgba(0,0,0,0.42)';
        ctx.shadowBlur = 22;
        ctx.beginPath();
        const spikes = 16;
        for (let i = 0; i < spikes * 2; i++) {
          const rad = i % 2 === 0 ? 158 : 124;
          const a = (i * Math.PI) / spikes;
          if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#9f1239';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 34px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('GIẢM TỚI', 0, -48);
        ctx.font = '900 94px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('50%', 0, 22);
        ctx.font = '800 28px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('HOT DEAL!', 0, 82);
        ctx.restore();

        // Bold Supermarket Advertising Headline nested cleanly in the wide right-bottom triangle (x ∈ [960..1970], y ∈ [360..930])
        ctx.save();
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(69, 10, 30, 0.72)';
        ctx.shadowBlur = 20;
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 116px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('MEGA SALE', 1975, 485);

        const subG = ctx.createLinearGradient(1120, 560, 1975, 650);
        subG.addColorStop(0, '#fef08a');
        subG.addColorStop(1, '#ffffff');
        ctx.fillStyle = subG;
        ctx.font = '900 72px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('AEON SUPER MALL', 1975, 602);
        ctx.shadowBlur = 0;

        // 3 Vibrant Promotional Pill Badges stepped cleanly inside the lower right-triangle base!
        const southTags = [
          { x: 670, y: 745, w: 390, bg: '#ffffff', fg: '#be123c', text: '🛍️ THỜI TRANG -50%' },
          { x: 1090, y: 745, w: 410, bg: '#fde047', fg: '#7f1d1d', text: '🎮 XÈNG GAME 5.000Đ' },
          { x: 1530, y: 745, w: 445, bg: '#1e1b4b', fg: '#fde047', text: '✨ PHƯỢNG HOÀNG T2' }
        ];
        southTags.forEach((tg) => {
          ctx.fillStyle = tg.bg;
          ctx.beginPath();
          ctx.roundRect(tg.x, tg.y, tg.w, 86, 43);
          ctx.fill();
          ctx.fillStyle = tg.fg;
          ctx.textAlign = 'center';
          ctx.font = '900 32px "Inter", "Segoe UI", Arial, sans-serif';
          ctx.fillText(tg.text, tg.x + tg.w * 0.5, tg.y + 44);
        });

        // Bottom supermarket footer bar
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.textAlign = 'right';
        ctx.font = '800 32px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('MỞ CỬA 09:00 – 22:00   ·   MUA SẮM THẢ GA · QUÀ TẶNG MỖI NGÀY', 1975, 912);
        ctx.restore();
      } else if (theme === 'winmart_fresh') {
        // ── NORTH RIGHT-TRIANGLE POSTER (-Z, facing WinMart, BBQ, Highlands, Sport): Vibrant Supermarket FRESH & PLAY Billboard ──
        // Exact mirrored right-triangle silhouette: tall left edge (0, 0) -> (328, 0) slopes diagonally DOWN to bottom-right (cw, ch), right angle at (0, ch).
        const bg = ctx.createLinearGradient(0, 0, cw, ch);
        bg.addColorStop(0, '#0284c7');
        bg.addColorStop(0.42, '#0369a1');
        bg.addColorStop(0.75, '#0f766e');
        bg.addColorStop(1, '#065f46');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, cw, ch);

        // Radiant supermarket promo sunburst centered at the tall left-hand focal area (430, 480)
        ctx.save();
        ctx.translate(430, 480);
        for (let r = 0; r < 18; r++) {
          ctx.rotate((Math.PI * 2) / 18);
          ctx.fillStyle = r % 2 === 0 ? 'rgba(125, 211, 252, 0.14)' : 'rgba(253, 224, 71, 0.06)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(1450, -75);
          ctx.lineTo(1450, 75);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Bold diagonal yellow-orange promotional ribbon hugging the North hypotenuse!
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(328, 0);
        ctx.lineTo(cw, ch);
        ctx.lineTo(cw - 195, ch);
        ctx.lineTo(155, 0);
        ctx.closePath();
        const nRib = ctx.createLinearGradient(220, 0, cw - 80, ch);
        nRib.addColorStop(0, '#f97316');
        nRib.addColorStop(0.5, '#facc15');
        nRib.addColorStop(1, '#fde047');
        ctx.fillStyle = nRib;
        ctx.fill();

        ctx.translate(1165, 515);
        ctx.rotate(0.525);
        ctx.fillStyle = '#0c4a6e';
        ctx.font = '900 44px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★  WINMART TƯƠI NGON  ·  BBQ NƯỚNG LẨU  ·  HIGHLANDS  ·  SPORT  ★', 0, 0);
        ctx.restore();

        // Crisp glowing white-cyan right-triangle inner border frame
        ctx.save();
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(26, 26);
        ctx.lineTo(312, 26);
        ctx.lineTo(cw - 65, ch - 26);
        ctx.lineTo(26, ch - 26);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();

        // Starburst "MUA 1 TẶNG 1" Badge inside upper-left safe triangle
        ctx.save();
        ctx.translate(225, 225);
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 8;
        ctx.shadowColor = 'rgba(0,0,0,0.38)';
        ctx.shadowBlur = 20;
        ctx.beginPath();
        const nSpikes = 16;
        for (let i = 0; i < nSpikes * 2; i++) {
          const rad = i % 2 === 0 ? 148 : 118;
          const a = (i * Math.PI) / nSpikes;
          if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 34px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('ƯU ĐÃI', 0, -48);
        ctx.fillStyle = '#fde047';
        ctx.font = '900 58px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('MUA 1', 0, 8);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 44px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('TẶNG 1', 0, 62);
        ctx.restore();

        // Giant Bold Supermarket Advertising Headline nested cleanly in the wide left-bottom triangle!
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(2, 44, 68, 0.72)';
        ctx.shadowBlur = 20;
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 106px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('SUPER SALE', 72, 475);

        const subGrad = ctx.createLinearGradient(72, 550, 960, 640);
        subGrad.addColorStop(0, '#fde047');
        subGrad.addColorStop(1, '#5eead4');
        ctx.fillStyle = subGrad;
        ctx.font = '900 68px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('SIÊU THỊ & ẨM THỰC', 72, 592);
        ctx.shadowBlur = 0;

        // 3 Vibrant Promotional Pills cleanly along the wide lower base of the North right-triangle
        const northTags = [
          { x: 72, y: 742, w: 390, bg: '#fde047', fg: '#0f172a', text: '🛒 WINMART GIÁ SỐC' },
          { x: 492, y: 742, w: 420, bg: '#ffffff', fg: '#0369a1', text: '🍖 BBQ & HIGHLANDS' },
          { x: 942, y: 742, w: 410, bg: '#f97316', fg: '#ffffff', text: '🛼 SPORT & PATIN' }
        ];
        northTags.forEach((tg) => {
          ctx.fillStyle = tg.bg;
          ctx.beginPath();
          ctx.roundRect(tg.x, tg.y, tg.w, 86, 43);
          ctx.fill();
          ctx.fillStyle = tg.fg;
          ctx.textAlign = 'center';
          ctx.font = '900 32px "Inter", "Segoe UI", Arial, sans-serif';
          ctx.fillText(tg.text, tg.x + tg.w * 0.5, tg.y + 44);
        });

        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.textAlign = 'left';
        ctx.font = '800 32px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('TƯƠI NGON MỖI NGÀY   ·   ĐẠI LỘ ẨM THỰC & GIẢI TRÍ HÀNG ĐẦU', 72, 912);
        ctx.restore();
      } else {
        // Rear East wall (4.68m × 4.69m square panel) -> Crisp Architectural Ground Floor Shop Map (Sơ đồ mặt bằng Tầng 1)
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, cw, ch);

        // Outer architectural frame
        ctx.strokeStyle = '#9b0f6c';
        ctx.lineWidth = 14;
        ctx.strokeRect(14, 14, cw - 28, ch - 28);

        // Top AEON MALL header banner
        const hdr = ctx.createLinearGradient(0, 0, cw, 0);
        hdr.addColorStop(0, '#7e0d59');
        hdr.addColorStop(0.55, '#a80f7d');
        hdr.addColorStop(1, '#c81d77');
        ctx.fillStyle = hdr;
        ctx.fillRect(21, 21, cw - 42, 118);

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = '900 42px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('SƠ ĐỒ MẶT BẰNG TẦNG 1', 54, 64);
        ctx.fillStyle = '#fde047';
        ctx.font = '700 22px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('AEON MALL · GROUND FLOOR DIRECTORY & SHOP MAP', 54, 108);

        // Compass badge on top-right of header
        ctx.save();
        ctx.translate(cw - 88, 80);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.arc(0, 0, 38, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(0, -24);
        ctx.lineTo(9, 2);
        ctx.lineTo(0, -4);
        ctx.lineTo(-9, 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.font = '800 15px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('BẮC', 0, 19);
        ctx.restore();

        // Map canvas area: x ∈ [48, 976] (928px), y ∈ [162, 872] (710px)
        const mapX = 48;
        const mapY = 162;
        const mapW = 928;
        const mapH = 710;

        // Bright marble concourse background
        ctx.fillStyle = '#f1efe9';
        ctx.fillRect(mapX, mapY, mapW, mapH);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 3;
        ctx.strokeRect(mapX, mapY, mapW, mapH);

        // Subtle concourse floor tile grid
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 1;
        for (let gx = mapX + 40; gx < mapX + mapW; gx += 40) {
          ctx.beginPath();
          ctx.moveTo(gx, mapY);
          ctx.lineTo(gx, mapY + mapH);
          ctx.stroke();
        }
        for (let gy = mapY + 40; gy < mapY + mapH; gy += 40) {
          ctx.beginPath();
          ctx.moveTo(mapX, gy);
          ctx.lineTo(mapX + mapW, gy);
          ctx.stroke();
        }

        // Main concourse walkways highlight (cross corridors)
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(mapX + 24, mapY + 318, mapW - 48, 96); // East-West grand boulevard
        ctx.fillRect(mapX + 392, mapY + 24, 144, mapH - 48); // North-South central axis

        const drawShopBox = (
          x: number,
          y: number,
          w: number,
          h: number,
          fill: string,
          border: string,
          code: string,
          title: string,
          sub?: string
        ) => {
          ctx.save();
          ctx.fillStyle = fill;
          ctx.strokeStyle = border;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.roundRect(x, y, w, h, 10);
          ctx.fill();
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const cx = x + w * 0.5;
          const cy = y + h * 0.5;
          if (code) {
            ctx.fillStyle = border;
            ctx.font = '800 16px "Inter", "Segoe UI", Arial, sans-serif';
            ctx.fillText(code, cx, cy - (sub ? 22 : 13));
          }
          ctx.fillStyle = '#0f172a';
          ctx.font = '800 20px "Inter", "Segoe UI", Arial, sans-serif';
          ctx.fillText(title, cx, cy + (code ? (sub ? 0 : 10) : sub ? -9 : 0));
          if (sub) {
            ctx.fillStyle = '#475569';
            ctx.font = '600 15px "Inter", "Segoe UI", Arial, sans-serif';
            ctx.fillText(sub, cx, cy + 22);
          }
          ctx.restore();
        };

        // ── NORTH WING (Top of map) ──
        drawShopBox(mapX + 18, mapY + 22, 232, 128, '#ffedd5', '#ea580c', 'Ô 1 - 2', 'GOLDEN GATE BBQ', 'Nướng & Lẩu');
        drawShopBox(mapX + 266, mapY + 34, 114, 116, '#e0f2fe', '#0284c7', 'WC', 'VỆ SINH', 'Nam · Nữ');

        // Circular "Sport - Thể thao" Pavilion in North Center Hall
        const sportCx = mapX + 464;
        const sportCy = mapY + 94;
        ctx.save();
        ctx.fillStyle = '#d1fae5';
        ctx.strokeStyle = '#059669';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(sportCx, sportCy, 66, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#047857';
        ctx.font = '800 15px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('SẢNH BẮC', sportCx, sportCy - 24);
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 19px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('SPORT', sportCx, sportCy - 2);
        ctx.fillStyle = '#065f46';
        ctx.font = '700 15px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('Thể thao · Patin', sportCx, sportCy + 20);
        ctx.restore();

        drawShopBox(mapX + 558, mapY + 22, 352, 128, '#fae8ff', '#a21caf', 'Ô 5 - 6', 'GAME CENTER', 'Arcade · Gắp thú · Đổi Xèng/Xu');

        // ── UPPER-MIDDLE SHOPS ──
        drawShopBox(mapX + 18, mapY + 178, 174, 122, '#f5e8dc', '#92400e', 'Ô 3', 'HIGHLANDS', 'Cà phê & Trà');
        drawShopBox(mapX + 206, mapY + 178, 174, 122, '#fce7f3', '#db2777', 'Ô 4', 'KEM & BÁNH MỲ', 'Gelato · Bakery');
        drawShopBox(mapX + 548, mapY + 178, 174, 122, '#e2e8f0', '#475569', 'Ô 7', 'ĐỒNG HỒ', '& Kính mắt');
        drawShopBox(mapX + 736, mapY + 178, 174, 122, '#fef9c3', '#ca8a04', 'Ô 8', 'KIM DUNG', 'Vàng & Kim cương');

        // ── CENTRAL GRAND ATRIUM LANDMARKS ──
        // Hyundai Tucson Display
        drawShopBox(mapX + 94, mapY + 334, 152, 64, '#e0e7ff', '#4f46e5', '', 'HYUNDAI', 'Tucson Trưng bày');
        // Glass Panoramic Elevator
        drawShopBox(mapX + 276, mapY + 334, 108, 64, '#cffafe', '#0891b2', '', 'THANG MÁY', 'Kính 2 cửa');

        // Central Water Fountain
        const fCx = mapX + 464;
        const fCy = mapY + 366;
        ctx.save();
        ctx.fillStyle = '#bae6fd';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(fCx, fCy, 44, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(fCx, fCy, 28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#0c4a6e';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 13px "Inter", "Segoe UI", Arial, sans-serif';
        ctx.fillText('ĐÀI PHUN', fCx, fCy - 7);
        ctx.fillText('NƯỚC', fCx, fCy + 9);
        ctx.restore();

        // Central Escalator + "BẠN ĐANG Ở ĐÂY" highlight pin
        drawShopBox(mapX + 556, mapY + 330, 146, 72, '#fef08a', '#b91c1c', '★ BẠN Ở ĐÂY', 'THANG CUỐN', 'Lên Tầng 2');
        // VinFast Showroom
        drawShopBox(mapX + 730, mapY + 334, 160, 64, '#dbeafe', '#1d4ed8', '', 'VINFAST', 'Xe máy điện');

        // ── SOUTH WING: FASHION & BEAUTY (WEST) + WINMART SUPERMARKET (EAST) ──
        drawShopBox(mapX + 18, mapY + 434, 174, 118, '#ffe4e6', '#e11d48', 'Ô 9', 'UNIQLO', 'Thời trang');
        drawShopBox(mapX + 206, mapY + 434, 174, 118, '#ffedd5', '#f97316', 'Ô 10', 'CANIFA', 'Thời trang gia đình');
        drawShopBox(mapX + 18, mapY + 568, 174, 118, '#fae8ff', '#c026d3', 'Ô 11', 'JR BEAUTY', 'Mỹ phẩm & Spa');
        drawShopBox(mapX + 206, mapY + 568, 174, 118, '#ede9fe', '#7c3aed', 'Ô 12', 'GIÀY · TÚI · MŨ', 'Phụ kiện thời trang');

        // WinMart Supermarket (Ô 13-14)
        drawShopBox(
          mapX + 548,
          mapY + 434,
          362,
          252,
          '#dcfce7',
          '#15803d',
          'Ô 13 - 14 · ĐẠI SIÊU THỊ',
          'SIÊU THỊ WINMART',
          'Thực phẩm tươi sống · Rau củ · Đồ uống · Gia dụng'
        );

        // Entrance Labels (North / South / West / East)
        const drawGateBadge = (gx: number, gy: number, label: string) => {
          ctx.save();
          ctx.fillStyle = '#9b0f6c';
          ctx.beginPath();
          ctx.roundRect(gx - 56, gy - 14, 112, 28, 6);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = '800 14px "Inter", "Segoe UI", Arial, sans-serif';
          ctx.fillText(label, gx, gy);
          ctx.restore();
        };
        drawGateBadge(mapX + 464, mapY + 2, 'CỬA BẮC ▲');
        drawGateBadge(mapX + 464, mapY + mapH - 2, 'CỬA NAM ▼');

        // Bottom Legend Bar
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(48, 892, cw - 96, 86);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.strokeRect(48, 892, cw - 96, 86);

        const legendItems = [
          { c: '#ea580c', label: 'Ẩm thực & Cafe' },
          { c: '#db2777', label: 'Thời trang & Làm đẹp' },
          { c: '#059669', label: 'Thể thao & Siêu thị' },
          { c: '#ca8a04', label: 'Trang sức & Đồng hồ' },
          { c: '#b91c1c', label: '★ Vị trí của bạn' }
        ];
        legendItems.forEach((item, idx) => {
          const lx = 74 + idx * 178;
          const ly = 935;
          ctx.fillStyle = item.c;
          ctx.beginPath();
          ctx.roundRect(lx, ly - 10, 20, 20, 5);
          ctx.fill();
          ctx.fillStyle = '#1e293b';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.font = '700 16px "Inter", "Segoe UI", Arial, sans-serif';
          ctx.fillText(item.label, lx + 28, ly);
        });
      }

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
      return tex;
    };

    return {
      triSideGeo: geoSouth,
      triSideNorthGeo: geoNorth,
      southPosterTex: makeSupermarketPoster('aeon_sale'),
      northPosterTex: makeSupermarketPoster('winmart_fresh'),
      rearPosterTex: makeSupermarketPoster('mall_directory')
    };
  }, []);

  useEffect(() => {
    return () => {
      triSideGeo.dispose();
      triSideNorthGeo.dispose();
      southPosterTex.dispose();
      northPosterTex.dispose();
      rearPosterTex.dispose();
    };
  }, [triSideGeo, triSideNorthGeo, southPosterTex, northPosterTex, rearPosterTex]);

  return (
    <LayeredZoneGroup
      name="dual-moving-escalators"
      centerX={24.5}
      centerZ={0}
      nearDist={34}
      midDist={66}
      shell={
        <group position={[24.5, 0, 0]}>
          {/* Static fixed escalator landings, columns, solid zero-gap sub-deck & brushed stainless cladding */}
          <StaticBakedModelGroup cacheKey="landmark-escalator-static-truss-v3">
            {/* Ground entry & upper exit bright metallic-grey & brushed stainless landing decks */}
            <mesh position={[-5.75, 0.075, 0]} receiveShadow>
              <boxGeometry args={[1.68, 0.15, 4.86]} />
              <meshStandardMaterial color="#cfd7e2" roughness={0.26} metalness={0.84} />
            </mesh>
            <mesh position={[6.05, FLOOR2_DECK_Y - 0.20, 0]} castShadow receiveShadow>
              <boxGeometry args={[2.35, 0.30, 5.22]} />
              <meshStandardMaterial color="#d2dae4" roughness={0.24} metalness={0.82} />
            </mesh>
            {/* Brushed stainless-steel structural support columns beneath upper Floor 2 landing */}
            <mesh position={[6.6, (FLOOR2_DECK_Y - 0.22) * 0.5, -2.15]} castShadow>
              <cylinderGeometry args={[0.22, 0.24, FLOOR2_DECK_Y - 0.22, 18]} />
              <meshStandardMaterial color="#c4ceda" roughness={0.22} metalness={0.86} />
            </mesh>
            <mesh position={[6.6, (FLOOR2_DECK_Y - 0.22) * 0.5, 2.15]} castShadow>
              <cylinderGeometry args={[0.22, 0.24, FLOOR2_DECK_Y - 0.22, 18]} />
              <meshStandardMaterial color="#c4ceda" roughness={0.22} metalness={0.86} />
            </mesh>

            {/* SOLID CONTINUOUS UNDER-STEP SUB-DECK & TRUSS BELLY PAN -> 100% IMPOSSIBLE TO SEE THROUGH BELOW! */}
            <mesh position={[0, escRiseY * 0.465 - 0.04, 0]} rotation={[0, 0, slopeAngle]} castShadow receiveShadow>
              <boxGeometry args={[slopeLen + 0.92, 0.84, 4.70]} />
              <meshStandardMaterial color="#20252e" roughness={0.62} metalness={0.45} />
            </mesh>
            {/* Satin brushed stainless-steel outer side truss plates (matching real mall escalators in photos) */}
            {([-2.36, 2.36] as const).map((sz) => (
              <mesh key={`silver-clad-${sz}`} position={[0, escRiseY * 0.46, sz]} rotation={[0, 0, slopeAngle]}>
                <boxGeometry args={[slopeLen + 0.96, 0.78, 0.06]} />
                <meshStandardMaterial color="#d8dfe8" roughness={0.22} metalness={0.88} />
              </mesh>
            ))}
            {/* Brushed stainless-steel inner skirt panels along both sides of each step lane */}
            {([-2.12, -0.18, 0.18, 2.12] as const).map((skz) => (
              <mesh key={`inner-skirt-${skz}`} position={[0, escRiseY * 0.48 + 0.24, skz]} rotation={[0, 0, slopeAngle]}>
                <boxGeometry args={[slopeLen + 0.72, 0.34, 0.06]} />
                <meshStandardMaterial color="#bac4d2" roughness={0.26} metalness={0.84} />
              </mesh>
            ))}
          </StaticBakedModelGroup>

          {/* Tempered Glass Balustrades with Reference-Style Vietnamese Mall Promo Wraps + Black Rubber Handrails */}
          {([-2.22, -0.14, 0.14, 2.22] as const).map((bz, idx) => {
            const isUpLane = bz < 0;
            const decalTex = isUpLane ? upBalustradeTex : downBalustradeTex;
            return (
              <group key={`esc-bal-${idx}`} position={[0, escRiseY * 0.455 + 0.78, bz]} rotation={[0, 0, slopeAngle]}>
                <mesh position={[0, -0.49, 0]}>
                  <boxGeometry args={[slopeLen + 0.68, 0.14, 0.15]} />
                  <meshStandardMaterial color="#cfd7e2" roughness={0.24} metalness={0.86} />
                </mesh>
                {/* Clear tempered glass core */}
                <mesh>
                  <boxGeometry args={[slopeLen + 0.52, 0.96, 0.072]} />
                  <meshPhysicalMaterial
                    color="#d6edf2"
                    roughness={0.07}
                    metalness={0.08}
                    clearcoat={1.0}
                    clearcoatRoughness={0.05}
                    transparent
                    opacity={0.34}
                    depthWrite={false}
                  />
                </mesh>
                {/* Reference-style decorative Vietnamese mall decal laminated onto BOTH sides of glass balustrade */}
                {tier >= 1 && (
                  <>
                    <mesh position={[0.15, -0.02, 0.040]}>
                      <planeGeometry args={[slopeLen - 0.85, 0.84]} />
                      <meshStandardMaterial
                        map={decalTex}
                        roughness={0.24}
                        metalness={0.05}
                        emissive="#ffffff"
                        emissiveMap={decalTex}
                        emissiveIntensity={0.26}
                      />
                    </mesh>
                    <mesh position={[0.15, -0.02, -0.040]} rotation={[0, Math.PI, 0]}>
                      <planeGeometry args={[slopeLen - 0.85, 0.84]} />
                      <meshStandardMaterial
                        map={decalTex}
                        roughness={0.24}
                        metalness={0.05}
                        emissive="#ffffff"
                        emissiveMap={decalTex}
                        emissiveIntensity={0.26}
                      />
                    </mesh>
                  </>
                )}
                {/* Bottom entry clear-glass safety warning sticker ("CẢNH BÁO / WARNING") matching Photo 1 */}
                {(idx === 0 || idx === 3) && tier >= 1 && (
                  <mesh position={[-(slopeLen * 0.5) + 0.05, -0.10, idx === 3 ? 0.044 : -0.044]} rotation={[0, idx === 3 ? 0 : Math.PI, 0]}>
                    <planeGeometry args={[0.92, 0.46]} />
                    <meshBasicMaterial map={safetyWarnTex} transparent />
                  </mesh>
                )}
                <mesh position={[0, 0.47, 0]}>
                  <boxGeometry args={[slopeLen + 0.62, 0.04, 0.095]} />
                  <meshStandardMaterial color="#d4dce6" roughness={0.22} metalness={0.88} />
                </mesh>
                <mesh position={[0, 0.53, 0]}>
                  <boxGeometry args={[slopeLen + 0.96, 0.095, 0.125]} />
                  <meshStandardMaterial color="#1d2026" roughness={0.82} metalness={0.04} />
                </mesh>
                <mesh position={[-(slopeLen * 0.5 + 0.46), 0.10, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.45, 0.45, 0.115, 16, 1, false, Math.PI * 0.5, Math.PI]} />
                  <meshStandardMaterial color="#1d2026" roughness={0.82} metalness={0.04} />
                </mesh>
                <mesh position={[slopeLen * 0.5 + 0.46, 0.10, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.45, 0.45, 0.115, 16, 1, false, -Math.PI * 0.5, Math.PI]} />
                  <meshStandardMaterial color="#1d2026" roughness={0.82} metalness={0.04} />
                </mesh>
              </group>
            );
          })}

          <mesh position={[-5.9, 3.65, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[3.9, 0.72]} />
            <meshStandardMaterial map={signTex} color="#f0f0f0" roughness={0.36} />
          </mesh>

          {/* ── ARCHITECTURAL TRIANGULAR UNDERSIDE & REAR ENCLOSURE WALLS COVERED WITH SUPERMARKET POSTERS ── */}
          <group name="escalator-triangular-enclosure">
            {/* South side enclosed right-trapezoid wall facing +Z (crisp stylized graphic <=20m, basic matte >20m) */}
            <mesh geometry={triSideGeo} position={[0, 0, 2.34]} castShadow receiveShadow>
              {tier >= 1 ? (
                <meshStandardMaterial
                  map={southPosterTex}
                  roughness={0.30}
                  metalness={0.08}
                  emissive="#ffffff"
                  emissiveMap={southPosterTex}
                  emissiveIntensity={0.42}
                />
              ) : (
                <meshBasicMaterial color="#be123c" />
              )}
            </mesh>
            {/* North side enclosed right-trapezoid wall facing -Z with properly left-to-right mirrored UVs */}
            <mesh geometry={triSideNorthGeo} position={[0, 0, -2.34]} castShadow receiveShadow>
              {tier >= 1 ? (
                <meshStandardMaterial
                  map={northPosterTex}
                  roughness={0.30}
                  metalness={0.08}
                  emissive="#ffffff"
                  emissiveMap={northPosterTex}
                  emissiveIntensity={0.42}
                />
              ) : (
                <meshBasicMaterial color="#0369a1" />
              )}
            </mesh>
            {/* Solid East rear wall sealing the back of the escalator beneath upper landing (X = +7.15, outward +X only) */}
            <mesh position={[7.15, (FLOOR2_DECK_Y - 0.31) * 0.5, 0]} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow>
              <planeGeometry args={[4.68, FLOOR2_DECK_Y - 0.31]} />
              {tier >= 1 ? (
                <meshStandardMaterial
                  map={rearPosterTex}
                  roughness={0.34}
                  metalness={0.05}
                  emissive="#ffffff"
                  emissiveMap={rearPosterTex}
                  emissiveIntensity={0.18}
                />
              ) : (
                <meshBasicMaterial color="#e8ebf0" />
              )}
            </mesh>
            {/* Brushed-silver architectural base skirting & rear corner vertical trim posts */}
            <mesh position={[1.05, 0.08, 2.36]}>
              <boxGeometry args={[12.24, 0.16, 0.06]} />
              <meshStandardMaterial color="#cfd7e2" roughness={0.26} metalness={0.82} />
            </mesh>
            <mesh position={[1.05, 0.08, -2.36]}>
              <boxGeometry args={[12.24, 0.16, 0.06]} />
              <meshStandardMaterial color="#cfd7e2" roughness={0.26} metalness={0.82} />
            </mesh>
            <mesh position={[7.16, 0.08, 0]}>
              <boxGeometry args={[0.06, 0.16, 4.78]} />
              <meshStandardMaterial color="#cfd7e2" roughness={0.26} metalness={0.82} />
            </mesh>
            <mesh position={[7.16, (FLOOR2_DECK_Y - 0.30) * 0.5, -2.36]}>
              <boxGeometry args={[0.10, FLOOR2_DECK_Y - 0.30, 0.10]} />
              <meshStandardMaterial color="#cfd7e2" roughness={0.26} metalness={0.82} />
            </mesh>
            <mesh position={[7.16, (FLOOR2_DECK_Y - 0.30) * 0.5, 2.36]}>
              <boxGeometry args={[0.10, FLOOR2_DECK_Y - 0.30, 0.10]} />
              <meshStandardMaterial color="#cfd7e2" roughness={0.26} metalness={0.82} />
            </mesh>
          </group>
        </group>
      }
      midDetail={
        <group position={[24.5, 0, 0]}>
          {/* 22 Interlocking Zero-Gap Escalator Steps: Bright Grooved Horizontal Treads + Dark Vertical Risers */}
          <instancedMesh ref={upTreadRef} args={[undefined, undefined, STEP_COUNT]} castShadow receiveShadow>
            <boxGeometry args={[0.56, 0.06, 1.88]} />
            <meshStandardMaterial map={treadTex} color="#edf2f7" roughness={0.34} metalness={0.72} />
          </instancedMesh>
          <instancedMesh ref={downTreadRef} args={[undefined, undefined, STEP_COUNT]} castShadow receiveShadow>
            <boxGeometry args={[0.56, 0.06, 1.88]} />
            <meshStandardMaterial map={treadTex} color="#edf2f7" roughness={0.34} metalness={0.72} />
          </instancedMesh>
          <instancedMesh ref={upRiserRef} args={[undefined, undefined, STEP_COUNT]}>
            <boxGeometry args={[0.08, 0.32, 1.86]} />
            <meshStandardMaterial map={riserTex} color="#28303b" roughness={0.55} metalness={0.55} />
          </instancedMesh>
          <instancedMesh ref={downRiserRef} args={[undefined, undefined, STEP_COUNT]}>
            <boxGeometry args={[0.08, 0.32, 1.86]} />
            <meshStandardMaterial map={riserTex} color="#28303b" roughness={0.55} metalness={0.55} />
          </instancedMesh>
        </group>
      }
      nearDetail={
        <group position={[24.5, 0, 0]}>
          {([-1.14, 1.14] as const).map((lz, li) => (
            <group key={`esc-comb-${li}`}>
              <mesh position={[-5.12, 0.13, lz]}>
                <boxGeometry args={[0.20, 0.03, 1.90]} />
                <meshStandardMaterial color="#facc15" roughness={0.35} />
              </mesh>
              <mesh position={[5.15, FLOOR2_DECK_Y - 0.06, lz]}>
                <boxGeometry args={[0.20, 0.03, 1.90]} />
                <meshStandardMaterial color="#facc15" roughness={0.35} />
              </mesh>
              <mesh position={[-6.35, 0.72, lz > 0 ? 2.22 : -2.22]}>
                <sphereGeometry args={[0.075, 10, 10]} />
                <meshStandardMaterial
                  color={li === 0 ? '#22c55e' : '#f59e0b'}
                  emissive={li === 0 ? '#22c55e' : '#f59e0b'}
                  emissiveIntensity={1.6}
                />
              </mesh>
            </group>
          ))}
          {/* Periodic Animated Shopper NPCs riding smoothly UP & DOWN the moving escalators */}
          <EscalatorShopperRider direction="up" seed={9401} gender="female" phaseOffset={0.12} />
          <EscalatorShopperRider direction="up" seed={9402} gender="male" phaseOffset={0.62} />
          <EscalatorShopperRider direction="down" seed={9403} gender="female" phaseOffset={0.28} />
          <EscalatorShopperRider direction="down" seed={9404} gender="male" phaseOffset={0.78} />
        </group>
      }
    />
  );
}

/**
 * Animated shopper NPC who periodically steps onto the escalator, glides smoothly up/down,
 * pauses briefly off-track between cycles, and loops naturally.
 */
function EscalatorShopperRider({
  direction,
  seed,
  gender,
  phaseOffset
}: {
  direction: 'up' | 'down';
  seed: number;
  gender: 'male' | 'female';
  phaseOffset: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const palette = useMemo(
    () =>
      resolveChibiPalette({
        seed,
        role: 'customer',
        gender,
        hairStyle: gender === 'male' ? 'short_male' : 'shoulder_layered',
        propKind: 'bag'
      }),
    [seed, gender]
  );
  const tex = useChibiExpressionTextures(palette);

  useFrame(({ clock }) => {
    const g = groupRef.current;
    if (!g) return;
    // Sync NPC riders onto exact bright horizontal moving treads (same ESCALATOR_SPEED = 0.14 as steps!)
    const belt = clock.getElapsedTime() * ESCALATOR_SPEED;
    const stepSlot = Math.floor(phaseOffset * ESCALATOR_STEP_COUNT);
    const cyclePos = (belt + stepSlot / ESCALATOR_STEP_COUNT) % 2.0;
    if (cyclePos > 1.0) {
      g.visible = false;
      return;
    }
    g.visible = true;
    const p = direction === 'up' ? cyclePos : 1 - cyclePos;
    const x = -5.2 + p * 10.4 + 0.04; // Centered directly on bright horizontal tread!
    const y = ESCALATOR_TREAD_TOP_BASE_Y + p * ESCALATOR_RISE_Y;
    const z = direction === 'up' ? -1.14 : 1.14;
    g.position.set(x, y, z);
    g.rotation.y = direction === 'up' ? Math.PI * 0.5 : -Math.PI * 0.5;
  });

  return (
    <group ref={groupRef} visible={false}>
      <ChibiAvatar palette={palette} pose="standing" initialTexture={tex.smile} />
    </group>
  );
}

/**
 * Combines all 3 Central Atrium Blueprint Landmarks:
 * 1. Central Fountain matching reference image + translucent jets/droplets + rippling water + 6 Backless Benches + 6 Young Women
 * 2. Twin-Shaft Panoramic Observation Glass Elevator (2 bays, 2 cabins, rounded metallic-grey steel frame)
 * 3. Dual Moving Escalators (Matte metallic grey + silver, thick glass walls, matte black rubber handrails)
 */
export function CentralAtriumFeatures() {
  return (
    <group name="central-atrium-blueprint-landmarks">
      <CentralFountainAndBenches />
      <PanoramicGlassElevator />
      <DualMovingEscalators />
    </group>
  );
}
