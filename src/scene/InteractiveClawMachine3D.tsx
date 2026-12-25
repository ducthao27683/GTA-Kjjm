import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { getSharedRoundedBoxGeo } from './roundedCushionGeo';
import {
  CHUTE_LOCAL_X,
  CHUTE_LOCAL_Z,
  getClawRuntime,
  stepClawSimulation,
  type LiveCabinetPlushie
} from './clawLiveState';

const CLAW_GLB_URL = '/models/shops/game/claw_arcade_assets.glb';
const CLAW_PLUSH_PHOTO_BACKDROPS = [
  '/textures/gameshop/Claw/claw_plush_bg_01.jpg',
  '/textures/gameshop/Claw/claw_plush_bg_06.jpg',
  '/textures/gameshop/Claw/claw_plush_bg_07.jpg',
  '/textures/gameshop/Claw/claw_plush_bg_08.jpg',
  '/textures/gameshop/Claw/claw_plush_bg_09.jpg'
] as const;

interface ExtractedClawAssets {
  solenoid: THREE.Object3D | null;
  prong: THREE.Object3D | null;
  plushByName: Record<string, THREE.Object3D>;
}

function useClawArcadeAssets(): ExtractedClawAssets {
  const gltf = useGLTF(CLAW_GLB_URL);
  return useMemo(() => {
    let solenoid: THREE.Object3D | null = null;
    let prong: THREE.Object3D | null = null;
    const plushByName: Record<string, THREE.Object3D> = {};

    gltf.scene.traverse((obj) => {
      if (obj.name === 'Claw_Solenoid_Head') {
        solenoid = obj;
      } else if (obj.name === 'Claw_Prong_Unit') {
        prong = obj;
      } else if (obj.name.startsWith('Plush_')) {
        plushByName[obj.name] = obj;
      }
    });
    return { solenoid, prong, plushByName };
  }, [gltf.scene]);
}

function createMarqueeTexture(theme: 'ahoo_pink' | 'doll_park_cyan'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  if (theme === 'ahoo_pink') {
    const grad = ctx.createLinearGradient(0, 0, 512, 192);
    grad.addColorStop(0, '#f472b6');
    grad.addColorStop(0.5, '#ec4899');
    grad.addColorStop(1, '#db2777');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 192);

    // Subtle polka glow
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      ctx.arc((i * 73) % 512, (i * 47) % 192, 10 + (i % 3) * 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Left & right cute pink-white paw prints (matching Image 3!)
    const drawPaw = (px: number, py: number) => {
      ctx.fillStyle = '#fbcfe8';
      ctx.beginPath();
      ctx.ellipse(px, py + 12, 22, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      for (const [ox, oy] of [[-22, -10], [-8, -22], [8, -22], [22, -10]]) {
        ctx.beginPath();
        ctx.arc(px + ox, py + oy, 8.5, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    drawPaw(68, 96);
    drawPaw(444, 96);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 36px "Segoe UI", sans-serif';
    ctx.fillText('GIFT SHOP', 256, 78);
    ctx.font = '800 30px "Segoe UI", sans-serif';
    ctx.fillStyle = '#fef08a';
    ctx.fillText('THE CUTE BEARS', 256, 128);
    ctx.font = '700 18px "Segoe UI", sans-serif';
    ctx.fillStyle = '#fdf2f8';
    ctx.fillText('✦ 1 XÈNG / LƯỢT · GẮP THÚ BÔNG 3D ✦', 256, 166);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 512, 192);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#1e1b4b');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 192);

    // Neon cyan-gold border (matching Image 4!)
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 492, 172);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, 472, 152);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px "Segoe UI", sans-serif';
    ctx.fillText('✦ COLORFUL SKY ✦', 256, 86);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 24px "Segoe UI", sans-serif';
    ctx.fillText('DOLL PARK · NEON CLAW 3D', 256, 130);
    ctx.fillStyle = '#f472b6';
    ctx.font = '700 18px "Segoe UI", sans-serif';
    ctx.fillText('1 XÈNG / LƯỢT · NHẶT THÚ RƠI NGAY', 256, 164);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createIridescentPanelTexture(theme: 'ahoo_pink' | 'doll_park_cyan'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 512);
  if (theme === 'ahoo_pink') {
    grad.addColorStop(0, '#fdf2f8');
    grad.addColorStop(0.45, '#fce7f3');
    grad.addColorStop(0.8, '#fbcfe8');
    grad.addColorStop(1, '#f9a8d4');
  } else {
    // Dichroic rainbow gradient inspired by Image 4!
    grad.addColorStop(0, '#f472b6');
    grad.addColorStop(0.28, '#c084fc');
    grad.addColorStop(0.55, '#38bdf8');
    grad.addColorStop(0.82, '#fde047');
    grad.addColorStop(1, '#fb7185');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPrizeOutBadgeTexture(theme: 'ahoo_pink' | 'doll_park_cyan'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 14;
  ctx.strokeStyle = theme === 'ahoo_pink' ? '#f472b6' : '#22d3ee';
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '900 40px "Segoe UI", sans-serif';
  ctx.fillText('PRIZE', 128, 118);
  ctx.fillStyle = theme === 'ahoo_pink' ? '#fef08a' : '#38bdf8';
  ctx.font = '900 44px "Segoe UI", sans-serif';
  ctx.fillText('OUT', 128, 166);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural helical spiral power cord geometry (Image 1 & Image 8!) */
function createSpiralCordGeometry(): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const turns = 11;
  const steps = 96;
  const radius = 0.018;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(ang) * radius, -t, Math.sin(ang) * radius));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 88, 0.0038, 6, false);
}

/** Single 3D Blender plushie instance driven smoothly by live cabinet physics */
function LivePlushieMesh({
  template,
  plushieRef
}: {
  template: THREE.Object3D | undefined;
  plushieRef: LiveCabinetPlushie;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const cloned = useMemo(() => {
    if (!template) return null;
    const c = template.clone(true);
    c.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    return c;
  }, [template]);

  useFrame((state) => {
    const g = groupRef.current;
    if (!g) return;
    if (plushieRef.state === 'picked') {
      g.visible = false;
      return;
    }
    g.visible = true;
    const bob =
      plushieRef.state === 'in_tray'
        ? Math.sin(state.clock.elapsedTime * 3.2) * 0.016
        : 0;
    g.position.set(plushieRef.x, plushieRef.y + bob, plushieRef.z);
    g.rotation.set(
      plushieRef.tiltX,
      plushieRef.state === 'in_tray' ? state.clock.elapsedTime * 1.1 : plushieRef.rotY,
      plushieRef.tiltZ
    );
  });

  if (!cloned) return null;
  return (
    <group ref={groupRef} scale={plushieRef.scale}>
      <primitive object={cloned} />
    </group>
  );
}

export interface InteractiveClawMachine3DProps {
  zoneId: string;
  position: [number, number, number];
  theme: 'ahoo_pink' | 'doll_park_cyan';
  rotationY?: number;
}

/**
 * Hero 3D Interactive Glass Claw Machine Cabinet:
 * - Faithfully recreates the pastel-pink "GIFT SHOP · THE CUTE BEARS" and iridescent "COLORFUL SKY" cabinets
 * - Clear 3-sided tempered glass + LED perimeter lighting + acrylic drop chute + illuminated circular Prize Out bay
 * - Real Blender 3D chrome/gold 3-prong claw + dynamic coiled spiral cord + 16 fluffy 3D plushies
 * - Driven live at 60 FPS so player can walk 360° around the cabinet to aim, grab, carry to chute, and pick up!
 */
export function InteractiveClawMachine3D({
  zoneId,
  position,
  theme,
  rotationY = 0
}: InteractiveClawMachine3DProps) {
  const assets = useClawArcadeAssets();
  const runtime = getClawRuntime(zoneId);

  const marqueeTex = useMemo(() => createMarqueeTexture(theme), [theme]);
  const innerPanelTex = useMemo(() => createIridescentPanelTexture(theme), [theme]);
  const prizeOutTex = useMemo(() => createPrizeOutBadgeTexture(theme), [theme]);
  const spiralCordGeo = useMemo(() => createSpiralCordGeometry(), []);

  // Random real plushie reference photo for the cabinet interior rear backdrop!
  const [backPhotoTex, setBackPhotoTex] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    let cancelled = false;
    const pickedUrl =
      CLAW_PLUSH_PHOTO_BACKDROPS[Math.floor(Math.random() * CLAW_PLUSH_PHOTO_BACKDROPS.length)];
    const loader = new THREE.TextureLoader();
    let loadedTex: THREE.Texture | null = null;
    loader.load(pickedUrl, (tex) => {
      if (cancelled) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      // Zoom sharply onto 1 adorable plushie close-up for crisp, charming cabinet backdrop!
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.repeat.set(0.46, 0.46);
      tex.offset.set(0.27, 0.27);
      tex.needsUpdate = true;
      loadedTex = tex;
      setBackPhotoTex(tex);
    });
    return () => {
      cancelled = true;
      if (loadedTex) loadedTex.dispose();
    };
  }, [zoneId]);

  // Clone Blender claw head & 3 articulated prongs for this machine
  const clawHeadObj = useMemo(() => (assets.solenoid ? assets.solenoid.clone(true) : null), [assets.solenoid]);
  const prongObjs = useMemo(
    () => [0, 1, 2].map(() => (assets.prong ? assets.prong.clone(true) : null)),
    [assets.prong]
  );

  // Refs for 60 FPS animation
  const zRailGroupRef = useRef<THREE.Group>(null);
  const carriageRef = useRef<THREE.Group>(null);
  const cableRef = useRef<THREE.Mesh>(null);
  const spiralCordRef = useRef<THREE.Mesh>(null);
  const clawRigRef = useRef<THREE.Group>(null);
  const prongPivotRefs = [
    useRef<THREE.Group>(null),
    useRef<THREE.Group>(null),
    useRef<THREE.Group>(null)
  ];
  const joystickStickRef = useRef<THREE.Group>(null);
  const chuteRimMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const trayGlowRef = useRef<THREE.Mesh>(null);

  const primaryNeon = theme === 'ahoo_pink' ? '#f472b6' : '#22d3ee';
  const secondaryNeon = theme === 'ahoo_pink' ? '#ffffff' : '#ec4899';
  const chassisColor = theme === 'ahoo_pink' ? '#f9a8d4' : '#f8fafc';
  const consoleColor = theme === 'ahoo_pink' ? '#f472b6' : '#111827';

  // Cabinet dimensions: 1.56m wide x 1.32m deep x 2.52m tall (generous walk-around visibility!)
  const cabW = 1.56;
  const cabD = 1.32;
  const bedY = 0.94;
  const gantryY = 2.08;

  useFrame((state, dt) => {
    stepClawSimulation(zoneId, dt);
    const st = getClawRuntime(zoneId);

    // 1. Move overhead X-Z gantry rails & motorized carriage
    if (zRailGroupRef.current) {
      zRailGroupRef.current.position.z = st.clawZ;
    }
    if (carriageRef.current) {
      carriageRef.current.position.x = st.clawX;
    }

    // 2. Extend braided cable & spiral power cord smoothly
    const dropDist = 0.14 + st.clawDropT * 0.60;
    if (cableRef.current) {
      cableRef.current.scale.set(1, dropDist, 1);
      cableRef.current.position.y = -dropDist * 0.5;
    }
    if (spiralCordRef.current) {
      spiralCordRef.current.scale.set(1, Math.max(0.12, dropDist * 0.96), 1);
    }

    // 3. Position & swing the 3D chrome claw head with live 2D coupled pendulum physics!
    if (clawRigRef.current) {
      clawRigRef.current.position.y = -dropDist;
      clawRigRef.current.rotation.z = -st.pendulumX;
      clawRigRef.current.rotation.x = st.pendulumZ;
    }

    // 4. Open / close all 3 articulated chrome prongs
    // open = 0 -> tight pinch (-0.12 rad inward); open = 1 -> wide open (+0.48 rad outward)
    const prongAngle = THREE.MathUtils.lerp(-0.10, 0.48, st.prongOpen);
    for (let k = 0; k < 3; k++) {
      const pRef = prongPivotRefs[k].current;
      if (pRef) {
        pRef.rotation.z = prongAngle;
      }
    }

    // 5. Tilt the physical 3D arcade joystick on the front console!
    if (joystickStickRef.current) {
      joystickStickRef.current.rotation.z = THREE.MathUtils.lerp(
        joystickStickRef.current.rotation.z,
        -st.joyX * 0.42,
        Math.min(1, dt * 14)
      );
      joystickStickRef.current.rotation.x = THREE.MathUtils.lerp(
        joystickStickRef.current.rotation.x,
        st.joyZ * 0.42,
        Math.min(1, dt * 14)
      );
    }

    // 6. Highlight acrylic drop chute rim bright emerald green when carrying & aligned!
    if (chuteRimMatRef.current) {
      const pulse = 0.75 + Math.sin(state.clock.elapsedTime * 6) * 0.25;
      if (st.phase === 'carrying' && st.overChute) {
        chuteRimMatRef.current.color.set('#22c55e');
        chuteRimMatRef.current.emissive.set('#22c55e');
        chuteRimMatRef.current.emissiveIntensity = 2.4 * pulse;
      } else if (st.phase === 'carrying') {
        chuteRimMatRef.current.color.set('#facc15');
        chuteRimMatRef.current.emissive.set('#facc15');
        chuteRimMatRef.current.emissiveIntensity = 1.4 * pulse;
      } else {
        chuteRimMatRef.current.color.set(primaryNeon);
        chuteRimMatRef.current.emissive.set(primaryNeon);
        chuteRimMatRef.current.emissiveIntensity = 0.85;
      }
    }

    // 7. Golden sparkle ring in Prize Out tray whenever a plushie dropped out!
    if (trayGlowRef.current) {
      const hasPrize = Boolean(st.trayPlushie);
      trayGlowRef.current.visible = hasPrize;
      if (hasPrize) {
        const s = 1 + Math.sin(state.clock.elapsedTime * 5) * 0.08;
        trayGlowRef.current.scale.set(s, s, 1);
      }
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]} name={`claw-cabinet-${zoneId}`}>
      {/* 4 Swivel Caster Wheels at base */}
      {([-0.64, 0.64] as const).map((wx) =>
        ([-0.52, 0.52] as const).map((wz) => (
          <mesh key={`w-${wx}-${wz}`} position={[wx, 0.045, wz]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.045, 0.045, 0.036, 12]} />
            <meshStandardMaterial color="#1f2937" roughness={0.6} metalness={0.4} />
          </mesh>
        ))
      )}

      {/* Lower Base Pedestal Frame (open front bay for illuminated Prize Out chute!) */}
      {/* Bottom floor slab */}
      <mesh position={[0, 0.12, 0]} castShadow receiveShadow>
        <boxGeometry args={[cabW, 0.09, cabD]} />
        <meshStandardMaterial color={chassisColor} roughness={0.28} metalness={0.14} />
      </mesh>
      {/* Left, Right & Back lower panels */}
      <mesh position={[-cabW / 2 + 0.04, 0.52, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.08, 0.78, cabD]} />
        <meshPhysicalMaterial
          map={innerPanelTex}
          roughness={0.18}
          metalness={0.1}
          clearcoat={0.9}
        />
      </mesh>
      <mesh position={[cabW / 2 - 0.04, 0.52, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.08, 0.78, cabD]} />
        <meshPhysicalMaterial
          map={innerPanelTex}
          roughness={0.18}
          metalness={0.1}
          clearcoat={0.9}
        />
      </mesh>
      <mesh position={[0, 0.52, -cabD / 2 + 0.04]} castShadow receiveShadow>
        <boxGeometry args={[cabW - 0.12, 0.78, 0.08]} />
        <meshStandardMaterial color={chassisColor} roughness={0.3} metalness={0.12} />
      </mesh>

      {/* Prize Out Tray Floor & Illuminated Circular LED Ring Door (Front Bottom!) */}
      <mesh position={[0, 0.25, 0.14]} receiveShadow>
        <boxGeometry args={[cabW - 0.18, 0.06, cabD - 0.24]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.22} metalness={0.08} />
      </mesh>
      {/* Glowing circular PRIZE OUT LED ring (Image 3 & 4!) */}
      <group position={[0, 0.46, cabD / 2 + 0.015]}>
        <mesh>
          <torusGeometry args={[0.25, 0.022, 12, 36]} />
          <meshStandardMaterial
            color={secondaryNeon}
            emissive={primaryNeon}
            emissiveIntensity={2.0}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, 0, -0.008]}>
          <circleGeometry args={[0.235, 32]} />
          <meshBasicMaterial map={prizeOutTex} transparent opacity={0.72} depthWrite={false} />
        </mesh>
      </group>
      {/* Golden sparkle indicator ring inside Prize Out bay when a plushie drops out! */}
      <mesh ref={trayGlowRef} position={[0, 0.295, 0.62]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.14, 0.22, 28]} />
        <meshBasicMaterial color="#fde047" transparent opacity={0.9} side={THREE.DoubleSide} />
      </mesh>

      {/* Coin Acceptor & Bill Validator Panel (Right of Prize Out door) */}
      <group position={[0.50, 0.54, cabD / 2 + 0.015]}>
        <mesh>
          <boxGeometry args={[0.24, 0.30, 0.04]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.78} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0.05, 0.022]}>
          <boxGeometry args={[0.04, 0.09, 0.012]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <mesh position={[0, -0.07, 0.022]}>
          <boxGeometry args={[0.14, 0.05, 0.012]} />
          <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={1.2} />
        </mesh>
      </group>

      {/* Upper Display Floor Bed: Deep matte-black floor so colorful 3D plushies pop with zero sinking! */}
      <mesh position={[0.14, bedY - 0.04, 0]} receiveShadow geometry={getSharedRoundedBoxGeo(cabW - 0.36, 0.08, cabD - 0.14, 0.018, 0.008)}>
        <meshStandardMaterial color="#090b10" roughness={0.78} metalness={0.08} />
      </mesh>
      <mesh position={[-0.48, bedY - 0.04, -0.26]} receiveShadow geometry={getSharedRoundedBoxGeo(0.46, 0.08, 0.66, 0.018, 0.008)}>
        <meshStandardMaterial color="#090b10" roughness={0.78} metalness={0.08} />
      </mesh>

      {/* Front-Left Clear Acrylic Drop Chute Guard Box ("lỗ ống thả thú" — Image 4!) */}
      <group position={[CHUTE_LOCAL_X, bedY, CHUTE_LOCAL_Z]}>
        {/* Dark chute opening */}
        <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.38, 0.38]} />
          <meshStandardMaterial color="#0f172a" roughness={0.85} />
        </mesh>
        {/* Clear acrylic raised guard walls */}
        <mesh position={[0.19, 0.12, 0]}>
          <boxGeometry args={[0.014, 0.24, 0.38]} />
          <meshPhysicalMaterial color="#ffffff" transparent opacity={0.34} roughness={0.08} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.12, -0.19]}>
          <boxGeometry args={[0.38, 0.24, 0.014]} />
          <meshPhysicalMaterial color="#ffffff" transparent opacity={0.34} roughness={0.08} depthWrite={false} />
        </mesh>
        {/* Glowing neon target rim around top of chute */}
        <mesh position={[0, 0.245, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.16, 0.21, 24]} />
          <meshStandardMaterial
            ref={chuteRimMatRef}
            color={primaryNeon}
            emissive={primaryNeon}
            emissiveIntensity={1.2}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* Front Cantilevered Arcade Control Deck (Beveled Rounded Edges!) + Live Tilting 3D Joystick + Glowing Drop Button */}
      <group position={[-0.14, 0.88, cabD / 2 + 0.16]}>
        <mesh castShadow receiveShadow geometry={getSharedRoundedBoxGeo(0.92, 0.11, 0.30, 0.026, 0.012)}>
          <meshStandardMaterial color={consoleColor} roughness={0.25} metalness={0.22} />
        </mesh>
        {/* Neon edge strip on console front */}
        <mesh position={[0, 0, 0.155]}>
          <boxGeometry args={[0.88, 0.022, 0.012]} />
          <meshStandardMaterial color={primaryNeon} emissive={primaryNeon} emissiveIntensity={2.0} toneMapped={false} />
        </mesh>
        {/* Live Tilting 3D Arcade Joystick */}
        <group position={[-0.22, 0.06, 0.02]}>
          <mesh>
            <cylinderGeometry args={[0.055, 0.065, 0.016, 20]} />
            <meshStandardMaterial color="#1f2937" metalness={0.6} roughness={0.3} />
          </mesh>
          <group ref={joystickStickRef} position={[0, 0.01, 0]}>
            <mesh position={[0, 0.055, 0]}>
              <cylinderGeometry args={[0.009, 0.009, 0.11, 12]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.12} />
            </mesh>
            <mesh position={[0, 0.115, 0]}>
              <sphereGeometry args={[0.032, 18, 14]} />
              <meshPhysicalMaterial
                color={theme === 'ahoo_pink' ? '#f472b6' : '#38bdf8'}
                emissive={primaryNeon}
                emissiveIntensity={0.45}
                roughness={0.1}
                clearcoat={1}
              />
            </mesh>
          </group>
        </group>
        {/* Big Glowing Arcade Drop Button */}
        <mesh position={[0.20, 0.068, 0.02]}>
          <cylinderGeometry args={[0.054, 0.060, 0.032, 24]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#facc15"
            emissiveIntensity={1.6}
            roughness={0.18}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* 4 Vertical Rounded Corner Posts + Full-Height Glowing LED Light Tubes */}
      {([-cabW / 2 + 0.035, cabW / 2 - 0.035] as const).map((px) =>
        ([-cabD / 2 + 0.035, cabD / 2 - 0.035] as const).map((pz) => (
          <group key={`post-${px}-${pz}`} position={[px, 1.56, pz]}>
            <mesh castShadow geometry={getSharedRoundedBoxGeo(0.07, 1.32, 0.07, 0.016, 0.008)}>
              <meshStandardMaterial color={chassisColor} roughness={0.24} metalness={0.25} />
            </mesh>
            {/* Luminous LED tube inset on front corners */}
            {pz > 0 && (
              <mesh position={[px > 0 ? 0.018 : -0.018, 0, 0.036]}>
                <boxGeometry args={[0.024, 2.24, 0.016]} />
                <meshStandardMaterial
                  color={secondaryNeon}
                  emissive={primaryNeon}
                  emissiveIntensity={2.2}
                  toneMapped={false}
                />
              </mesh>
            )}
          </group>
        ))
      )}

      {/* Real Plushie Reference Photo Inner Back Wall (randomly picked per cabinet!) */}
      <mesh position={[0, 1.58, -cabD / 2 + 0.045]}>
        <planeGeometry args={[cabW - 0.14, 1.28]} />
        <meshStandardMaterial
          map={backPhotoTex ?? innerPanelTex}
          color={backPhotoTex ? '#ffffff' : '#f8fafc'}
          emissive={backPhotoTex ? '#ffffff' : '#000000'}
          emissiveMap={backPhotoTex ?? undefined}
          emissiveIntensity={backPhotoTex ? 0.22 : 0}
          roughness={0.34}
          metalness={0.04}
        />
      </mesh>

      {/* Dedicated Dark-Blue Depth-View Backdrop (toggled visible ONLY during Pass 2 Side-Depth Mini-Screen render!) */}
      <mesh
        name={`claw-side-depth-black-bg-${zoneId}`}
        position={[-cabW / 2 - 0.04, 1.56, 0]}
        rotation={[0, Math.PI / 2, 0]}
        visible={false}
      >
        <planeGeometry args={[cabD + 0.6, 1.65]} />
        <meshBasicMaterial color="#0b1d3a" side={THREE.DoubleSide} />
      </mesh>

      {/* 3-Sided Clear Tempered Glass Display Walls (Front, Left, Right) */}
      <mesh position={[0, 1.58, cabD / 2 - 0.02]}>
        <planeGeometry args={[cabW - 0.14, 1.26]} />
        <meshPhysicalMaterial
          color="#ffffff"
          transparent
          opacity={0.14}
          roughness={0.05}
          metalness={0.08}
          reflectivity={0.9}
          clearcoat={1}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[-cabW / 2 + 0.02, 1.58, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[cabD - 0.14, 1.26]} />
        <meshPhysicalMaterial
          color={theme === 'doll_park_cyan' ? '#e0f2fe' : '#fdf2f8'}
          transparent
          opacity={0.18}
          roughness={0.06}
          clearcoat={1}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[cabW / 2 - 0.02, 1.58, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[cabD - 0.14, 1.26]} />
        <meshPhysicalMaterial
          color={theme === 'doll_park_cyan' ? '#fae8ff' : '#fdf2f8'}
          transparent
          opacity={0.18}
          roughness={0.06}
          clearcoat={1}
          depthWrite={false}
        />
      </mesh>

      {/* Top Roof Canopy + Glowing LED Ceiling Panel (temporarily hidden during Top-Down PiP render!) */}
      <group name={`claw-top-roof-${zoneId}`}>
        <mesh position={[0, 2.26, 0]} castShadow>
          <boxGeometry args={[cabW, 0.14, cabD]} />
          <meshStandardMaterial color={chassisColor} roughness={0.28} metalness={0.14} />
        </mesh>
        {/* Overhead warm-white LED ceiling panel lighting up the plushies without washing out rich colors */}
        <mesh position={[0, 2.185, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[cabW - 0.22, cabD - 0.22]} />
          <meshStandardMaterial
            color="#fffbeb"
            emissive="#fef3c7"
            emissiveIntensity={1.15}
            toneMapped={false}
          />
        </mesh>
      </group>
      {/* Balanced interior cabinet fill light so deep vivid plushie colors & chrome claw pop */}
      <pointLight
        position={[0, 2.02, 0.08]}
        intensity={1.05}
        distance={3.0}
        decay={2}
        color={theme === 'ahoo_pink' ? '#fff1f2' : '#f0f9ff'}
      />

      {/* Sculpted Top Marquee Signboard (Bear-ears silhouette for Pink / Neon Sign for Rainbow!) */}
      <group position={[0, 2.48, cabD / 2 - 0.05]}>
        <mesh castShadow>
          <boxGeometry args={[cabW - 0.04, 0.34, 0.08]} />
          <meshStandardMaterial
            map={marqueeTex}
            emissiveMap={marqueeTex}
            emissive="#ffffff"
            emissiveIntensity={0.75}
            roughness={0.22}
          />
        </mesh>
        {theme === 'ahoo_pink' && (
          <>
            <mesh position={[-cabW * 0.38, 0.16, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.13, 0.13, 0.08, 20]} />
              <meshStandardMaterial color="#f472b6" emissive="#ec4899" emissiveIntensity={0.4} />
            </mesh>
            <mesh position={[cabW * 0.38, 0.16, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.13, 0.13, 0.08, 20]} />
              <meshStandardMaterial color="#f472b6" emissive="#ec4899" emissiveIntensity={0.4} />
            </mesh>
          </>
        )}
      </group>

      {/* ====================================================================
          LIVE 3D OVERHEAD X-Z GANTRY + COILED CORD + BLENDER 3-PRONG CLAW
         ==================================================================== */}
      {/* Fixed side Z-rails */}
      {([-cabW / 2 + 0.10, cabW / 2 - 0.10] as const).map((rx) => (
        <mesh key={`zrail-${rx}`} position={[rx, gantryY + 0.05, 0]}>
          <boxGeometry args={[0.032, 0.036, cabD - 0.18]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.2} />
        </mesh>
      ))}

      {/* Sliding X-bridge rail (moves along Z) */}
      <group ref={zRailGroupRef} position={[0, gantryY, 0]}>
        <mesh position={[0, 0.03, -0.025]}>
          <boxGeometry args={[cabW - 0.22, 0.028, 0.022]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.18} />
        </mesh>
        <mesh position={[0, 0.03, 0.025]}>
          <boxGeometry args={[cabW - 0.22, 0.028, 0.022]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.18} />
        </mesh>

        {/* Motorized Carriage Box (moves along X) */}
        <group ref={carriageRef} position={[0, 0, 0]}>
          <mesh position={[0, 0.02, 0]} castShadow>
            <boxGeometry args={[0.16, 0.09, 0.15]} />
            <meshStandardMaterial color="#f8fafc" metalness={0.25} roughness={0.3} />
          </mesh>
          {/* Red/blue braided suspension cable */}
          <mesh ref={cableRef} position={[0, -0.1, 0]}>
            <cylinderGeometry args={[0.0032, 0.0032, 1.0, 8]} />
            <meshStandardMaterial color={theme === 'ahoo_pink' ? '#ef4444' : '#3b82f6'} roughness={0.55} />
          </mesh>
          {/* Dynamic Black Coiled Spiral Power Cord (Image 1 & 8!) */}
          <mesh ref={spiralCordRef} geometry={spiralCordGeo} position={[0.048, -0.01, 0.012]}>
            <meshStandardMaterial color="#111827" roughness={0.42} metalness={0.18} />
          </mesh>

          {/* 3D Blender Chrome/Gold Solenoid Head + 3 Articulated Prongs */}
          <group ref={clawRigRef} position={[0, -0.14, 0]}>
            {clawHeadObj && <primitive object={clawHeadObj} />}
            {[0, 1, 2].map((k) => (
              <group key={`prong-arm-${k}`} position={[0, -0.155, 0]} rotation={[0, (k * Math.PI * 2) / 3, 0]}>
                <group ref={prongPivotRefs[k]}>
                  {prongObjs[k] && <primitive object={prongObjs[k]!} />}
                </group>
              </group>
            ))}
          </group>
        </group>
      </group>

      {/* ====================================================================
          16 LIVE 3D BLENDER PLUSHIES (IN BED, GRABBED, FALLING, OR IN TRAY!)
         ==================================================================== */}
      {runtime.plushies.map((p) => (
        <LivePlushieMesh
          key={p.uid}
          template={assets.plushByName[p.meshName]}
          plushieRef={p}
        />
      ))}
    </group>
  );
}

useGLTF.preload(CLAW_GLB_URL);
