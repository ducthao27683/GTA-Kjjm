import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshReflectorMaterial, Text } from '@react-three/drei';
import * as THREE from 'three';
import { LayeredZoneGroup } from './MallLodEngine';
import { getSharedPhotoTexture, getSubtleCabinetPatternTexture, PHOTO_ASSETS } from './mallTextures';
import { ChibiAvatar, ChibiRigRefs, resolveChibiPalette, useChibiExpressionTextures } from './ChibiAvatar';
import { LIVE_NPC_COLLIDERS } from './mallLayout';
import { livePlayerTransform } from './characterRefinement';
import { KnockableShopFixture } from './KnockableShopFixture';
import { useGameStore } from '../store/useGameStore';
import { ShopSignboardBackPanel, ShopZoneInfoPlaque } from './ShopSignboardBackPanel';
import { getSharedPaddedDiskGeo } from './roundedCushionGeo';

/**
 * Creates a vertical hollow C-shaped circular ring extrusion (standing from y=0 to y=height)
 * with an open rear passageway gap centered at North (-Z) so staff stand inside comfortably & exit freely.
 */
function createWatchHollowCRing(
  innerR: number,
  outerR: number,
  height: number,
  gapHalfAngle = 0.48,
  segments = 44
): THREE.ExtrudeGeometry {
  const startAngle = Math.PI / 2 + gapHalfAngle;
  const endAngle = Math.PI / 2 + Math.PI * 2 - gapHalfAngle;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, startAngle, endAngle, false);
  shape.absarc(0, 0, innerR, endAngle, startAngle, true);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: segments
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Generates a bright, luminous white-veined marble floor texture matching modern watch & eyewear boutiques.
 */
function createBrightWatchMarbleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f6f5f2';
  ctx.fillRect(0, 0, 512, 512);

  // Crisp subtle 2x2 large-format marble tile grout lines
  ctx.strokeStyle = 'rgba(182, 188, 196, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);
  ctx.strokeRect(257, 1, 254, 254);
  ctx.strokeRect(1, 257, 254, 254);
  ctx.strokeRect(257, 257, 254, 254);

  // Soft natural Carrara silver-grey mineral veins
  ctx.strokeStyle = 'rgba(176, 184, 194, 0.28)';
  ctx.lineWidth = 2.2;
  const veins = [
    [20, 40, 140, 110, 240, 195],
    [275, 18, 360, 130, 495, 225],
    [15, 290, 125, 370, 248, 490],
    [280, 315, 390, 395, 498, 468]
  ];
  veins.forEach(([x0, y0, cx, cy, x1, y1]) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates crisp illuminated watch brand promotional panel textures for the 4 low watch showcase counters
 * and the sleek reception/sales bar counter (matching the uploaded reference photos!).
 */
function createWatchPromoPanelTexture(brand: string, tagline: string, accent: string, darkBg = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 192);
  if (darkBg) {
    grad.addColorStop(0, '#5a6370');
    grad.addColorStop(0.55, '#737d8c');
    grad.addColorStop(1, '#4c5460');
  } else {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.7, '#f1f4f8');
    grad.addColorStop(1, '#e4e9f0');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 192);

  // Subtle decorative stylized watch dial ring on right
  ctx.strokeStyle = darkBg ? 'rgba(255,255,255,0.22)' : 'rgba(130,142,158,0.22)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(424, 96, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(424, 96, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(424, 96);
  ctx.lineTo(424, 64);
  ctx.moveTo(424, 96);
  ctx.lineTo(450, 108);
  ctx.stroke();

  // Accent bar
  ctx.fillStyle = accent;
  ctx.fillRect(26, 36, 10, 120);

  ctx.fillStyle = darkBg ? '#ffffff' : '#1e293b';
  ctx.font = '900 54px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(brand, 54, 78);

  ctx.fillStyle = darkBg ? '#e2e8f0' : '#475569';
  ctx.font = '700 21px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText(tagline, 56, 130);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates an illuminated macro watch-dial hero backdrop for the crimson watch cabinet shelves.
 */
function createWatchDialHeroTexture(title: string, dialTint: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 512, 256);
  bg.addColorStop(0, '#f8fafc');
  bg.addColorStop(0.55, '#eef2f6');
  bg.addColorStop(1, '#dce3ec');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Stylized gleaming watch case silhouette
  ctx.fillStyle = '#c8d1dc';
  ctx.beginPath();
  ctx.arc(365, 128, 84, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = dialTint;
  ctx.beginPath();
  ctx.arc(365, 128, 72, 0, Math.PI * 2);
  ctx.fill();

  // Metallic hour markers & hands
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(365 + Math.cos(a) * 56, 128 + Math.sin(a) * 56);
    ctx.lineTo(365 + Math.cos(a) * 66, 128 + Math.sin(a) * 66);
    ctx.stroke();
  }
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(365, 128);
  ctx.lineTo(365, 76);
  ctx.moveTo(365, 128);
  ctx.lineTo(405, 148);
  ctx.stroke();

  // Brand typography on left
  ctx.fillStyle = '#b91c1c';
  ctx.font = '800 22px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SWISS & JAPAN TIMEPIECES', 28, 86);
  ctx.fillStyle = '#1e293b';
  ctx.font = '900 44px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText(title, 28, 142);
  ctx.fillStyle = '#64748b';
  ctx.font = '600 18px "Inter", "Segoe UI", Arial, sans-serif';
  ctx.fillText('AUTOMATIC · CHRONOGRAPH · SAPPHIRE', 28, 184);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Miniature 3D Eyeglasses / Sunglasses resting on a display riser.
 */
function MiniEyewearDisplay({
  position,
  frameColor,
  lensColor,
  rotY = 0
}: {
  position: [number, number, number];
  frameColor: string;
  lensColor: string;
  rotY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* White acrylic riser stand */}
      <mesh position={[0, 0.025, -0.02]}>
        <boxGeometry args={[0.16, 0.05, 0.09]} />
        <meshStandardMaterial color="#ffffff" roughness={0.22} />
      </mesh>
      {/* Left & right lenses + bridge + temples */}
      <group position={[0, 0.068, 0.015]} rotation={[-0.18, 0, 0]}>
        {([-0.036, 0.036] as const).map((lx, idx) => (
          <group key={idx} position={[lx, 0, 0]}>
            <mesh>
              <boxGeometry args={[0.058, 0.036, 0.008]} />
              <meshStandardMaterial color={frameColor} roughness={0.28} metalness={0.55} />
            </mesh>
            <mesh position={[0, 0, 0.004]}>
              <planeGeometry args={[0.048, 0.028]} />
              <meshPhysicalMaterial color={lensColor} roughness={0.08} metalness={0.25} clearcoat={1} />
            </mesh>
          </group>
        ))}
        {/* Bridge */}
        <mesh position={[0, 0.005, 0]}>
          <boxGeometry args={[0.02, 0.007, 0.008]} />
          <meshStandardMaterial color={frameColor} roughness={0.28} metalness={0.55} />
        </mesh>
        {/* Temples */}
        {([-0.064, 0.064] as const).map((tx, ti) => (
          <mesh key={ti} position={[tx, 0.004, -0.048]}>
            <boxGeometry args={[0.006, 0.008, 0.095]} />
            <meshStandardMaterial color={frameColor} roughness={0.3} metalness={0.5} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/**
 * Miniature 3D Wristwatch on an angled luxury cushion stand.
 */
function MiniWatchDisplay({
  position,
  caseColor,
  dialColor,
  strapColor
}: {
  position: [number, number, number];
  caseColor: string;
  dialColor: string;
  strapColor: string;
}) {
  return (
    <group position={position}>
      {/* Cream velvet cushion pedestal */}
      <mesh position={[0, 0.04, 0]}>
        <boxGeometry args={[0.09, 0.08, 0.085]} />
        <meshStandardMaterial color="#f5efe6" roughness={0.78} />
      </mesh>
      {/* Strap ring */}
      <mesh position={[0, 0.06, 0]} rotation={[0.45, 0, 0]}>
        <torusGeometry args={[0.038, 0.011, 8, 16]} />
        <meshStandardMaterial color={strapColor} roughness={0.36} metalness={strapColor === '#cbd5e1' || strapColor === '#e2b95b' ? 0.84 : 0.12} />
      </mesh>
      {/* Watch bezel & crystal dial */}
      <group position={[0, 0.082, 0.022]} rotation={[-0.65, 0, 0]}>
        <mesh>
          <cylinderGeometry args={[0.032, 0.032, 0.012, 16]} />
          <meshStandardMaterial color={caseColor} metalness={0.9} roughness={0.16} />
        </mesh>
        <mesh position={[0, 0.007, 0]}>
          <cylinderGeometry args={[0.026, 0.026, 0.002, 16]} />
          <meshStandardMaterial color={dialColor} roughness={0.18} metalness={0.35} />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Upper-Body Half-Length Boutique Try-On Mirror ("Gương soi nửa người trên")
 * placed in the Watch & Eyewear Boutique so shoppers can try on glasses & watches up close.
 * Features blush-white backing, sparkling gold frame, silver-grey default & live reflection within 1m!
 */
function WatchUpperBodyTryOnMirror({
  position,
  rotationY,
  onClickMirror
}: {
  position: [number, number, number];
  rotationY: number;
  onClickMirror: (e: { stopPropagation: () => void }) => void;
}) {
  const [isNear, setIsNear] = useState(false);
  const nearRef = useRef(false);
  const lastCheckRef = useRef(0);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (t - lastCheckRef.current < 0.14) return;
    lastCheckRef.current = t;
    const dx = livePlayerTransform.x - position[0];
    const dz = livePlayerTransform.z - position[2];
    const distSq = dx * dx + dz * dz;
    const nextNear = nearRef.current ? distSq <= 2.4 : distSq <= 1.56;
    if (nextNear !== nearRef.current) {
      nearRef.current = nextNear;
      setIsNear(nextNear);
    }
  });

  return (
    <group onClick={onClickMirror}>
      <KnockableShopFixture
        id="shop-mirror-watch-boutique"
        kind="mirror"
        localPos={position}
        rotationY={rotationY}
        radius={0.72}
        bumpHeight={0.22}
        fallLift={0.22}
        mirrorCrackOverlay={{ position: [0, 1.46, 0.024], width: 1.05, height: 1.14 }}
      >
        {/* White-wood vanity console base (Y = 0..0.82) */}
      <mesh position={[0, 0.40, -0.02]} castShadow receiveShadow>
        <boxGeometry args={[1.18, 0.80, 0.44]} />
        <meshStandardMaterial color="#f8f6f2" roughness={0.30} />
      </mesh>
      <mesh position={[0, 0.82, -0.01]} receiveShadow>
        <boxGeometry args={[1.24, 0.045, 0.48]} />
        <meshStandardMaterial color="#ffffff" roughness={0.24} />
      </mesh>
      <mesh position={[0, 0.05, 0.21]}>
        <boxGeometry args={[1.18, 0.08, 0.024]} />
        <meshStandardMaterial color="#e6c46a" metalness={0.92} roughness={0.16} />
      </mesh>
      {/* Velvet watch & eyewear try-on pad on vanity ledge */}
      <mesh position={[0, 0.852, 0.08]}>
        <boxGeometry args={[0.56, 0.02, 0.24]} />
        <meshStandardMaterial color="#9f1d27" roughness={0.76} />
      </mesh>

      {/* Upper-Body Half-Length Portrait Mirror (Y = 0.86..2.06) */}
      {/* Blush-white rear backing panel */}
      <mesh position={[0, 1.46, -0.075]} castShadow>
        <boxGeometry args={[1.12, 1.20, 0.048]} />
        <meshStandardMaterial color="#faf0f2" roughness={0.30} />
      </mesh>
      {/* Sparkling gold-plated perimeter frame */}
      <mesh position={[-0.56, 1.46, -0.025]} castShadow>
        <boxGeometry args={[0.055, 1.24, 0.065]} />
        <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} />
      </mesh>
      <mesh position={[0.56, 1.46, -0.025]} castShadow>
        <boxGeometry args={[0.055, 1.24, 0.065]} />
        <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} />
      </mesh>
      <mesh position={[0, 2.065, -0.025]}>
        <boxGeometry args={[1.18, 0.055, 0.065]} />
        <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} />
      </mesh>
      <mesh position={[0, 0.86, -0.025]}>
        <boxGeometry args={[1.18, 0.045, 0.065]} />
        <meshStandardMaterial color="#f0d478" metalness={0.94} roughness={0.14} />
      </mesh>
      {/* Warm LED top halo bar */}
      <mesh position={[0, 2.02, 0.012]}>
        <boxGeometry args={[1.04, 0.022, 0.022]} />
        <meshStandardMaterial color="#fff9eb" emissive="#ffe5a3" emissiveIntensity={1.8} toneMapped={false} />
      </mesh>

      {/* Mirror Glass Plane: metallic silver-grey default, live reflection when player stands within 1m */}
      <mesh position={[0, 1.46, 0.014]} name="watch-upper-mirror-glass" userData={{ occlusionExempt: true }}>
        <planeGeometry args={[1.05, 1.14]} />
        {isNear ? (
          <MeshReflectorMaterial
            mirror={0.97}
            resolution={384}
            mixBlur={0}
            mixStrength={1.0}
            roughness={0.01}
            metalness={0.03}
            color="#ffffff"
          />
        ) : (
          <meshPhysicalMaterial
            color="#c4ccd6"
            roughness={0.08}
            metalness={0.94}
            clearcoat={1.0}
            clearcoatRoughness={0.05}
          />
        )}
      </mesh>
      </KnockableShopFixture>

      {/* Subtle floor indicator mat in front of upper-body mirror */}
      <group position={position} rotation={[0, rotationY, 0]}>
        <group position={[0, 0.016, 1.12]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <circleGeometry args={[0.52, 24]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.46, 0.52, 24]} />
            <meshBasicMaterial color="#d4af37" />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/**
 * Animated Sales Staff & Customer NPCs inside the bright Watch & Eyewear Boutique.
 */
function WatchBoutiqueNpcs() {
  const staffBarRef = useRef<THREE.Group | null>(null);
  const staffFloorRef = useRef<THREE.Group | null>(null);
  const cust1Ref = useRef<THREE.Group | null>(null);
  const cust2Ref = useRef<THREE.Group | null>(null);
  const cust3Ref = useRef<THREE.Group | null>(null);

  const makeRig = (): ChibiRigRefs => ({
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

  const staffBarRig = useRef<ChibiRigRefs>(makeRig());
  const staffIslandRig = useRef<ChibiRigRefs>(makeRig());
  const staffFloorRig = useRef<ChibiRigRefs>(makeRig());
  const cust1Rig = useRef<ChibiRigRefs>(makeRig());
  const cust2Rig = useRef<ChibiRigRefs>(makeRig());
  const cust3Rig = useRef<ChibiRigRefs>(makeRig());
  const staffIslandRef = useRef<THREE.Group>(null);

  const staffBarPalette = useMemo(
    () =>
      resolveChibiPalette({
        seed: 7101,
        role: 'staff',
        shopId: 'watch_boutique',
        gender: 'female',
        topColorOverride: '#f8fafc',
        bottomColorOverride: '#475569',
        shoeColorOverride: '#334155',
        hairStyle: 'low_bun',
        outfitKindOverride: 'skirt_blouse'
      }),
    []
  );
  const staffFloorPalette = useMemo(
    () =>
      resolveChibiPalette({
        seed: 7102,
        role: 'staff',
        shopId: 'watch_boutique',
        gender: 'male',
        topColorOverride: '#f8fafc',
        bottomColorOverride: '#64748b',
        shoeColorOverride: '#334155',
        hairStyle: 'short_male',
        outfitKindOverride: 'male_casual_shirt',
        wearNecktie: true,
        formalLeatherShoes: true
      }),
    []
  );
  const cust1Palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: 7103,
        role: 'customer',
        gender: 'male',
        topColorOverride: '#3b82f6',
        bottomColorOverride: '#334155',
        shoeColorOverride: '#e2e8f0',
        hairStyle: 'short_male',
        outfitKindOverride: 'male_casual_shirt'
      }),
    []
  );
  const cust2Palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: 7104,
        role: 'customer',
        gender: 'female',
        topColorOverride: '#f472b6',
        bottomColorOverride: '#f8fafc',
        shoeColorOverride: '#e5d4c0',
        hairStyle: 'long_straight',
        outfitKindOverride: 'wrap_dress'
      }),
    []
  );
  const cust3Palette = useMemo(
    () =>
      resolveChibiPalette({
        seed: 7105,
        role: 'customer',
        gender: 'female',
        topColorOverride: '#10b981',
        bottomColorOverride: '#f1f5f9',
        shoeColorOverride: '#ffffff',
        hairStyle: 'ponytail_neat',
        outfitKindOverride: 'skirt_blouse'
      }),
    []
  );

  const staffBarExpr = useChibiExpressionTextures(staffBarPalette);
  const staffFloorExpr = useChibiExpressionTextures(staffFloorPalette);
  const cust1Expr = useChibiExpressionTextures(cust1Palette);
  const cust2Expr = useChibiExpressionTextures(cust2Palette);
  const cust3Expr = useChibiExpressionTextures(cust3Palette);

  useEffect(() => {
    return () => {
      LIVE_NPC_COLLIDERS.delete('watch_staff_bar');
      LIVE_NPC_COLLIDERS.delete('watch_staff_island');
      LIVE_NPC_COLLIDERS.delete('watch_staff_floor');
      LIVE_NPC_COLLIDERS.delete('watch_cust_1');
      LIVE_NPC_COLLIDERS.delete('watch_cust_2');
      LIVE_NPC_COLLIDERS.delete('watch_cust_3');
    };
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;

    // 1. Sales Bar Receptionist greeting & using POS monitor
    if (staffBarRef.current) {
      const barZ = -18.2 + Math.sin(t * 0.42) * 0.45;
      const stride = Math.sin(t * 4.4) * Math.abs(Math.cos(t * 0.42));
      staffBarRef.current.position.set(14.55, Math.abs(stride) * 0.01, barZ);
      staffBarRef.current.rotation.set(0, Math.PI / 2 + Math.sin(t * 0.7) * 0.22, 0);
      LIVE_NPC_COLLIDERS.set('watch_staff_bar', { x: 14.55, z: barZ, radius: 0.4, isStaff: true });
      const r = staffBarRig.current;
      if (r.rightArm && r.leftArm && r.head) {
        r.head.rotation.y = Math.sin(t * 0.9) * 0.18;
        r.rightArm.rotation.set(-0.52 + Math.sin(t * 2.2) * 0.14, 0, 0.08);
        r.leftArm.rotation.set(-0.42 + Math.cos(t * 1.9) * 0.10, 0, -0.08);
      }
      if (r.leftLeg && r.rightLeg) {
        r.leftLeg.rotation.set(stride * 0.18, 0, 0);
        r.rightLeg.rotation.set(-stride * 0.18, 0, 0);
      }
    }

    // 1b. Hollow Circular Island Consultant — naturally shifts inside hollow center & uses rear North exit passage
    if (staffIslandRef.current) {
      const cycle = Math.sin(t * 0.34);
      const ix = 21.75 + Math.sin(t * 0.26) * 0.22;
      const iz = -18.35 + cycle * 0.42;
      const stepPhase = Math.sin(t * 4.6) * Math.abs(Math.cos(t * 0.34));
      staffIslandRef.current.position.set(ix, Math.abs(stepPhase) * 0.012, iz);
      staffIslandRef.current.rotation.set(0, Math.sin(t * 0.55) * 0.52, 0);
      LIVE_NPC_COLLIDERS.set('watch_staff_island', { x: ix, z: iz, radius: 0.36, isStaff: true });
      const r = staffIslandRig.current;
      if (r.head && r.leftArm && r.rightArm && r.leftLeg && r.rightLeg) {
        r.head.rotation.y = Math.sin(t * 0.85) * 0.24;
        r.leftArm.rotation.set(-0.28 + Math.sin(t * 1.6) * 0.14, 0, -0.08);
        r.rightArm.rotation.set(-0.34 + Math.cos(t * 1.8) * 0.16, 0, 0.08);
        r.leftLeg.rotation.set(stepPhase * 0.22, 0, 0);
        r.rightLeg.rotation.set(-stepPhase * 0.22, 0, 0);
      }
    }

    // 2. Sales Consultant strolling smoothly behind the 4 glass watch vitrines
    if (staffFloorRef.current) {
      const sx = 20.5 + Math.sin(t * 0.28) * 3.2;
      const walkDir = Math.cos(t * 0.28) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      const swing = Math.sin(t * 5.2);
      staffFloorRef.current.position.set(sx, Math.abs(swing) * 0.014, -25.45);
      staffFloorRef.current.rotation.set(0, walkDir, 0);
      LIVE_NPC_COLLIDERS.set('watch_staff_floor', { x: sx, z: -25.45, radius: 0.4, isStaff: true });
      const r = staffFloorRig.current;
      if (r.leftLeg && r.rightLeg && r.leftArm && r.rightArm) {
        r.leftLeg.rotation.set(swing * 0.28, 0, 0);
        r.rightLeg.rotation.set(-swing * 0.28, 0, 0);
        r.leftArm.rotation.set(-swing * 0.22, 0, -0.06);
        r.rightArm.rotation.set(swing * 0.22, 0, 0.06);
      }
    }

    // 3. Customer 1 examining watches at Tissot / Seiko showcase
    if (cust1Ref.current) {
      const cx = 19.1 + Math.sin(t * 0.35) * 0.55;
      cust1Ref.current.position.set(cx, 0, -23.02);
      cust1Ref.current.rotation.set(0, Math.PI + Math.sin(t * 0.5) * 0.22, 0);
      LIVE_NPC_COLLIDERS.set('watch_cust_1', { x: cx, z: -23.02, radius: 0.38, isStaff: false });
      const r = cust1Rig.current;
      if (r.head && r.rightArm) {
        r.head.rotation.x = 0.22 + Math.sin(t * 1.1) * 0.06;
        r.rightArm.rotation.set(-0.62 + Math.sin(t * 1.5) * 0.14, 0, 0.1);
      }
    }

    // 4. Customer 2 admiring crimson watch tower cabinet on East side
    if (cust2Ref.current) {
      const cz = -20.6 + Math.sin(t * 0.3 + 1.5) * 0.85;
      cust2Ref.current.position.set(25.95, 0, cz);
      cust2Ref.current.rotation.set(0, Math.PI / 2 + Math.sin(t * 0.6) * 0.18, 0);
      LIVE_NPC_COLLIDERS.set('watch_cust_2', { x: 25.95, z: cz, radius: 0.38, isStaff: false });
      const r = cust2Rig.current;
      if (r.head && r.leftArm) {
        r.head.rotation.y = Math.sin(t * 0.85) * 0.18;
        r.leftArm.rotation.set(-0.52 + Math.sin(t * 1.8) * 0.12, 0, -0.1);
      }
    }

    // 5. Customer 3 trying sunglasses at South curved front of the hollow circular optical island
    if (cust3Ref.current) {
      cust3Ref.current.position.set(21.75, 0, -16.12);
      cust3Ref.current.rotation.set(0, Math.PI + Math.sin(t * 0.75) * 0.24, 0);
      LIVE_NPC_COLLIDERS.set('watch_cust_3', { x: 21.75, z: -16.12, radius: 0.38, isStaff: false });
      const r = cust3Rig.current;
      if (r.head && r.rightArm) {
        r.head.rotation.y = Math.sin(t * 1.4) * 0.25;
        r.rightArm.rotation.set(-1.15 + Math.sin(t * 1.8) * 0.12, 0, 0.2);
      }
    }
  });

  return (
    <group name="watch-boutique-npcs">
      <group ref={staffBarRef} position={[14.55, 0, -18.2]} rotation={[0, Math.PI / 2, 0]}>
        <ChibiAvatar palette={staffBarPalette} initialTexture={staffBarExpr.smile} rigRefs={staffBarRig} isStaff />
      </group>
      {/* Consultant standing & patrolling comfortably inside the hollow C-shaped circular center island with rear exit passage! */}
      <group ref={staffIslandRef} position={[21.75, 0, -18.35]} rotation={[0, 0, 0]}>
        <ChibiAvatar palette={staffFloorPalette} initialTexture={staffFloorExpr.smile} rigRefs={staffIslandRig} isStaff />
      </group>
      <group ref={staffFloorRef} position={[20.5, 0, -25.45]}>
        <ChibiAvatar palette={staffFloorPalette} initialTexture={staffFloorExpr.smile} rigRefs={staffFloorRig} isStaff />
      </group>
      <group ref={cust1Ref} position={[19.1, 0, -23.02]} rotation={[0, Math.PI, 0]}>
        <ChibiAvatar palette={cust1Palette} initialTexture={cust1Expr.smile} rigRefs={cust1Rig} />
      </group>
      <group ref={cust2Ref} position={[25.95, 0, -20.6]} rotation={[0, Math.PI / 2, 0]}>
        <ChibiAvatar palette={cust2Palette} initialTexture={cust2Expr.smile} rigRefs={cust2Rig} />
      </group>
      <group ref={cust3Ref} position={[21.75, 0, -16.12]} rotation={[0, Math.PI, 0]}>
        <ChibiAvatar palette={cust3Palette} initialTexture={cust3Expr.smile} rigRefs={cust3Rig} />
      </group>
    </group>
  );
}

/**
 * Redesigned Ô 7 — ĐỒNG HỒ & KÍNH MẮT (Bright Modern Watch & Eyewear Boutique)
 * X ∈ [+13.0, +28.0], Z ∈ [-28.0, -13.0] — OPEN TOP & ZERO CONTINUOUS PARTITION WALLS!
 * Inspired by the uploaded showroom photos:
 * - Luminous white marble floor + bright white & metallic-grey + crimson accent cabinets
 * - 5-bay backlit tall eyewear wall display (Rayban · Gucci · D&G · Guess · Boss) with exact-fit back poster
 * - 4 low illuminated glass watch showcases (ORIENT · TISSOT · SEIKO · CARITAS)
 * - Tall glossy crimson watch tower cabinet on East side with exact-fit back poster
 * - Sleek white reception & sales bar counter (A|X Armani Exchange front panel) with POS monitor
 * - Center optical island try-on table + rotating eyewear pedestal + 2 sales staff + 3 shoppers!
 */
export function WatchEyewearBoutiqueInterior() {
  const marbleTex = useMemo(() => createBrightWatchMarbleTexture(), []);
  const backPosterNorthTex = useMemo(() => getSharedPhotoTexture(PHOTO_ASSETS.watchRefShowcase), []);
  const backPosterEastTex = useMemo(() => getSharedPhotoTexture(PHOTO_ASSETS.watchRefRedCabinet), []);

  const promoPanels = useMemo(
    () => [
      createWatchPromoPanelTexture('ORIENT', 'JAPAN MECHANICAL · CLASSIC', '#c81e2b', false),
      createWatchPromoPanelTexture('TISSOT', 'SWISS WATCHES SINCE 1853', '#dc2626', true),
      createWatchPromoPanelTexture('SEIKO', 'PRESAGE & PROSPEX COLLECTION', '#0f4c81', false),
      createWatchPromoPanelTexture('CARITAS', 'LUXURY EYEWEAR & WATCHES', '#b91c1c', true)
    ],
    []
  );
  const barFrontTex = useMemo(
    () => createWatchPromoPanelTexture('A|X ARMANI', 'EXCHANGE · TIMEPIECES & OPTICAL', '#c81e2b', true),
    []
  );
  const dialHeroA = useMemo(() => createWatchDialHeroTexture('TISSOT 1853', '#1e3a5f'), []);
  const dialHeroB = useMemo(() => createWatchDialHeroTexture('SEIKO LUXE', '#7f1d1d'), []);

  useEffect(() => {
    return () => {
      marbleTex.dispose();
      promoPanels.forEach((p) => p.dispose());
      barFrontTex.dispose();
      dialHeroA.dispose();
      dialHeroB.dispose();
    };
  }, [marbleTex, promoPanels, barFrontTex, dialHeroA, dialHeroB]);

  const handleOpenGroup =
    (groupFilter: { groupId: string; groupLabel: string } | null) => (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      const s = useGameStore.getState();
      if (s.isMirrorMode || s.carBoardingState !== 'outside') return;
      s.openShopCatalog('sports', groupFilter);
    };
  const handleOpenWatchCatalog = handleOpenGroup({ groupId: 'dong-ho', groupLabel: 'ĐỒNG HỒ CAO CẤP' });
  const handleOpenEyewearCatalog = handleOpenGroup({ groupId: 'kinh-mat', groupLabel: 'KÍNH MẮT THỜI TRANG' });

  const eyewearBrands = ['Rayban', 'Gucci', 'D&G', 'Guess', 'Boss'] as const;
  const framePalette = ['#8f99a6', '#c89e48', '#b91c1c', '#64748b', '#94a3b8'];
  const lensPalette = ['#38bdf8', '#475569', '#a16207', '#0f766e', '#6366f1'];

  const hollowWatchGeos = useMemo(() => {
    const gap = 0.48;
    return {
      plinth: createWatchHollowCRing(0.96, 1.56, 0.12, gap, 44),
      body: createWatchHollowCRing(0.98, 1.52, 0.70, gap, 44),
      deck: createWatchHollowCRing(0.94, 1.58, 0.055, gap, 44),
      glass: createWatchHollowCRing(1.00, 1.53, 0.28, gap, 44),
      rim: createWatchHollowCRing(1.48, 1.54, 0.025, gap, 44)
    };
  }, []);

  useEffect(() => {
    return () => {
      hollowWatchGeos.plinth.dispose();
      hollowWatchGeos.body.dispose();
      hollowWatchGeos.deck.dispose();
      hollowWatchGeos.glass.dispose();
      hollowWatchGeos.rim.dispose();
    };
  }, [hollowWatchGeos]);

  return (
    <LayeredZoneGroup
      name="shop-o7-dong-ho-kinh-mat"
      centerX={20.5}
      centerZ={-20.5}
      nearDist={30}
      midDist={62}
      shell={
        <group>
          {/* 1. BRIGHT POLISHED WHITE MARBLE FLOOR (NO dark carpet, ZERO continuous perimeter walls!) */}
          <mesh position={[20.5, 0.015, -20.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[15.0, 15.0]} />
            <meshStandardMaterial map={marbleTex} color="#ffffff" roughness={0.22} metalness={0.08} />
          </mesh>
          {/* Subtle light-champagne marble perimeter inlay border */}
          <mesh position={[20.5, 0.017, -13.15]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[14.8, 0.16]} />
            <meshStandardMaterial color="#d8dee6" roughness={0.28} metalness={0.35} />
          </mesh>
          <mesh position={[13.15, 0.017, -20.5]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.16, 14.8]} />
            <meshStandardMaterial color="#d8dee6" roughness={0.28} metalness={0.35} />
          </mesh>

          {/* 2. BRIGHT MODERN FLOATING OVERHEAD SIGNBOARD — FRONT CLEAN MARQUEE + BACK BLENDED ILLUSTRATION */}
          <group position={[20.5, 3.74, -13.06]}>
            <mesh castShadow>
              <boxGeometry args={[9.4, 0.84, 0.18]} />
              <meshStandardMaterial color="#9aa4b2" roughness={0.24} metalness={0.82} />
            </mesh>
            {/* Front face (+Z) */}
            <group position={[0, 0, 0.098]}>
              <mesh>
                <planeGeometry args={[9.18, 0.72]} />
                <meshStandardMaterial color="#ffffff" emissive="#fffdf9" emissiveIntensity={0.36} roughness={0.24} />
              </mesh>
              <mesh position={[-4.2, 0, 0.004]}>
                <planeGeometry args={[0.26, 0.56]} />
                <meshBasicMaterial color="#c81e2b" />
              </mesh>
              <mesh position={[4.2, 0, 0.004]}>
                <planeGeometry args={[0.26, 0.56]} />
                <meshBasicMaterial color="#c81e2b" />
              </mesh>
              <Text position={[0, 0.11, 0.006]} fontSize={0.34} fontWeight={800} color="#c81e2b" anchorX="center" anchorY="middle">
                ĐỒNG HỒ & KÍNH MẮT
              </Text>
              <Text position={[0, -0.18, 0.006]} fontSize={0.125} fontWeight={700} color="#475569" anchorX="center" anchorY="middle">
                RAY-BAN · GUCCI · TISSOT · SEIKO · ORIENT · ARMANI EXCHANGE
              </Text>
            </group>
            {/* Back face (-Z) — Blended photo illustration + shop name */}
            <ShopSignboardBackPanel
              photoUrl={PHOTO_ASSETS.watchEyewear}
              shopName="ĐỒNG HỒ & KÍNH MẮT"
              subtitle="RAY-BAN · GUCCI · TISSOT · SEIKO · ORIENT"
              width={9.18}
              height={0.72}
              position={[0, 0, -0.098]}
              accentColor="#f87171"
              tintColor="#111827"
            />
          </group>

          {/* 3. NORTH 5-BAY TALL BACKLIT EYEWEAR WALL SHOWCASE (Exact-fit backing + Real Photo Poster on North Rear!) */}
          <group position={[20.5, 0, -27.45]} onClick={handleOpenEyewearCatalog}>
            {/* Exact-fit architectural backing panel matching cabinet width=11.6m, height=2.66m */}
            <mesh position={[0, 1.33, -0.34]} castShadow receiveShadow>
              <boxGeometry args={[11.6, 2.66, 0.12]} />
              <meshStandardMaterial color="#f5f6f8" roughness={0.38} />
            </mesh>
            {/* Real Photo Poster mounted flush on the exterior North rear face (facing -Z corridor!) */}
            <mesh position={[0, 1.33, -0.408]} rotation={[0, Math.PI, 0]} receiveShadow>
              <planeGeometry args={[11.48, 2.58]} />
              <meshStandardMaterial map={backPosterNorthTex} color="#ffffff" roughness={0.44} metalness={0.04} />
            </mesh>

            {/* Lower crisp white storage cabinet plinth (Y = 0..0.72m) */}
            <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
              <boxGeometry args={[11.6, 0.72, 0.58]} />
              <meshStandardMaterial map={getSubtleCabinetPatternTexture(6, 1)} color="#ffffff" roughness={0.28} />
            </mesh>
            <mesh position={[0, 0.05, 0.30]}>
              <boxGeometry args={[11.6, 0.10, 0.03]} />
              <meshStandardMaterial color="#9aa4b2" metalness={0.78} roughness={0.26} />
            </mesh>

            {/* Upper metallic-grey brand fascia header across all 5 bays (Y = 2.30..2.66m) */}
            <mesh position={[0, 2.48, 0.06]} castShadow>
              <boxGeometry args={[11.6, 0.36, 0.62]} />
              <meshStandardMaterial color="#8f98a6" metalness={0.74} roughness={0.28} />
            </mesh>

            {/* 5 Backlit White Eyewear Display Bays (Rayban · Gucci · D&G · Guess · Boss) */}
            {eyewearBrands.map((brand, bi) => {
              const bx = -4.64 + bi * 2.32;
              return (
                <group key={brand} position={[bx, 0, 0]}>
                  {/* Crisp metallic-grey framed white bay header lettering */}
                  <Text
                    position={[0, 2.48, 0.382]}
                    fontSize={0.17}
                    fontWeight={800}
                    color="#ef4444"
                    anchorX="center"
                    anchorY="middle"
                  >
                    {brand}
                  </Text>
                  {/* Vertical white bay divider */}
                  <mesh position={[-1.14, 1.50, 0.02]} castShadow>
                    <boxGeometry args={[0.07, 1.58, 0.54]} />
                    <meshStandardMaterial color="#ffffff" roughness={0.28} />
                  </mesh>
                  {bi === 4 && (
                    <mesh position={[1.14, 1.50, 0.02]} castShadow>
                      <boxGeometry args={[0.07, 1.58, 0.54]} />
                      <meshStandardMaterial color="#ffffff" roughness={0.28} />
                    </mesh>
                  )}
                  {/* Luminous warm-white backlit interior back panel */}
                  <mesh position={[0, 1.50, -0.26]}>
                    <planeGeometry args={[2.16, 1.54]} />
                    <meshStandardMaterial color="#ffffff" emissive="#fffaf0" emissiveIntensity={0.48} roughness={0.25} />
                  </mesh>
                  {/* 2 Warm LED spotlight pucks per bay */}
                  {([-0.52, 0.52] as const).map((sx, si) => (
                    <mesh key={si} position={[sx, 2.28, 0.14]}>
                      <cylinderGeometry args={[0.055, 0.055, 0.02, 12]} />
                      <meshStandardMaterial color="#fffbeb" emissive="#ffe49e" emissiveIntensity={2.4} toneMapped={false} />
                    </mesh>
                  ))}
                  {/* 4 Crisp white optical display shelves inside bay */}
                  {[0.96, 1.30, 1.64, 1.98].map((sy, si) => (
                    <mesh key={si} position={[0, sy, 0.02]} receiveShadow>
                      <boxGeometry args={[2.18, 0.028, 0.42]} />
                      <meshStandardMaterial color="#f8fafc" roughness={0.22} />
                    </mesh>
                  ))}
                  {/* Lower drawer horizontal seam & silver handle */}
                  <mesh position={[0, 0.42, 0.30]}>
                    <boxGeometry args={[0.38, 0.022, 0.024]} />
                    <meshStandardMaterial color="#b4becb" metalness={0.86} roughness={0.2} />
                  </mesh>
                </group>
              );
            })}
          </group>

          {/* 4. EAST TALL DEEP-CRIMSON WATCH TOWER CABINET (Photo 2 Inspiration + Exact-Fit Rear Photo Poster!) */}
          <group position={[27.36, 0, -20.6]} rotation={[0, -Math.PI / 2, 0]} onClick={handleOpenWatchCatalog}>
            {/* Exact-fit backing wall matching cabinet width=7.8m, height=2.56m */}
            <mesh position={[0, 1.28, -0.34]} castShadow receiveShadow>
              <boxGeometry args={[7.8, 2.56, 0.12]} />
              <meshStandardMaterial color="#9f1d27" roughness={0.32} />
            </mesh>
            {/* Real Photo Poster flush on East exterior back face (facing +X corridor!) */}
            <mesh position={[0, 1.28, -0.408]} rotation={[0, Math.PI, 0]} receiveShadow>
              <planeGeometry args={[7.68, 2.48]} />
              <meshStandardMaterial map={backPosterEastTex} color="#ffffff" roughness={0.44} metalness={0.04} />
            </mesh>

            {/* Glossy Crimson Outer Architectural Cabinet Frame */}
            <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
              <boxGeometry args={[7.8, 0.72, 0.58]} />
              <meshStandardMaterial map={getSubtleCabinetPatternTexture(4, 1)} color="#a61b26" roughness={0.26} metalness={0.1} />
            </mesh>
            <mesh position={[0, 2.40, 0.04]} castShadow>
              <boxGeometry args={[7.8, 0.32, 0.62]} />
              <meshStandardMaterial color="#a61b26" roughness={0.26} metalness={0.1} />
            </mesh>
            <Text position={[0, 2.40, 0.36]} fontSize={0.16} fontWeight={800} color="#ffffff" anchorX="center" anchorY="middle">
              SWISS & JAPANESE WATCH GALLERY · AUTOMATIC COLLECTION
            </Text>

            {/* 3 Illuminated White Watch Display Bays inside Crimson Tower */}
            {([-2.54, 0, 2.54] as const).map((bx, bi) => (
              <group key={bi} position={[bx, 0, 0]}>
                {/* Crimson side pilasters */}
                <mesh position={[-1.24, 1.48, 0.02]}>
                  <boxGeometry args={[0.14, 1.54, 0.56]} />
                  <meshStandardMaterial color="#a61b26" roughness={0.28} />
                </mesh>
                {bi === 2 && (
                  <mesh position={[1.24, 1.48, 0.02]}>
                    <boxGeometry args={[0.14, 1.54, 0.56]} />
                    <meshStandardMaterial color="#a61b26" roughness={0.28} />
                  </mesh>
                )}
                {/* Backlit interior back panel + macro watch-dial hero graphic in upper half */}
                <mesh position={[0, 1.48, -0.25]}>
                  <planeGeometry args={[2.32, 1.50]} />
                  <meshStandardMaterial color="#ffffff" emissive="#fff9ec" emissiveIntensity={0.45} roughness={0.24} />
                </mesh>
                <mesh position={[0, 1.92, -0.235]}>
                  <planeGeometry args={[2.16, 0.56]} />
                  <meshStandardMaterial
                    map={bi % 2 === 0 ? dialHeroA : dialHeroB}
                    emissive="#ffffff"
                    emissiveMap={bi % 2 === 0 ? dialHeroA : dialHeroB}
                    emissiveIntensity={0.28}
                    roughness={0.28}
                  />
                </mesh>
                {/* 3 Glass watch shelves + warm LED strip */}
                {[0.96, 1.28, 1.58].map((sy, si) => (
                  <mesh key={si} position={[0, sy, 0.04]}>
                    <boxGeometry args={[2.28, 0.024, 0.42]} />
                    <meshPhysicalMaterial color="#f0f9ff" transparent opacity={0.62} roughness={0.08} />
                  </mesh>
                ))}
                <mesh position={[0, 2.22, 0.14]}>
                  <boxGeometry args={[2.16, 0.022, 0.03]} />
                  <meshStandardMaterial color="#fffbeb" emissive="#ffe5a0" emissiveIntensity={2.2} toneMapped={false} />
                </mesh>
                {/* Crisp white lower cabinet door accent */}
                <mesh position={[0, 0.36, 0.30]}>
                  <planeGeometry args={[2.18, 0.54]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.3} />
                </mesh>
              </group>
            ))}
          </group>
        </group>
      }
      midDetail={
        <group>
          {/* 5. FOUR LOW ILLUMINATED GLASS-TOP WATCH SHOWCASE COUNTERS (ORIENT · TISSOT · SEIKO · CARITAS) */}
          {([16.1, 19.0, 22.0, 24.9] as const).map((vx, vi) => (
            <group key={`watch-vitrine-${vi}`} position={[vx, 0, -24.15]} onClick={handleOpenWatchCatalog}>
              {/* Bright white base body */}
              <mesh position={[0, 0.39, 0]} castShadow receiveShadow>
                <boxGeometry args={[2.52, 0.78, 0.74]} />
                <meshStandardMaterial color="#ffffff" roughness={0.26} />
              </mesh>
              {/* Metallic-grey toe-kick trim */}
              <mesh position={[0, 0.05, 0]}>
                <boxGeometry args={[2.46, 0.10, 0.70]} />
                <meshStandardMaterial color="#949eab" metalness={0.8} roughness={0.26} />
              </mesh>
              {/* Brand Promo Lightbox Panel on South front face */}
              <mesh position={[0, 0.42, 0.376]}>
                <planeGeometry args={[2.28, 0.56]} />
                <meshStandardMaterial
                  map={promoPanels[vi]}
                  emissive="#ffffff"
                  emissiveMap={promoPanels[vi]}
                  emissiveIntensity={0.26}
                  roughness={0.26}
                />
              </mesh>
              {/* Illuminated white velvet interior deck */}
              <mesh position={[0, 0.80, 0]} receiveShadow>
                <boxGeometry args={[2.42, 0.03, 0.66]} />
                <meshStandardMaterial color="#fbfaf7" roughness={0.48} />
              </mesh>
              {/* Crystal-clear glass vitrine hood + metallic-grey corner trim + glowing LED rim */}
              <mesh position={[0, 0.98, 0]}>
                <boxGeometry args={[2.48, 0.34, 0.70]} />
                <meshPhysicalMaterial color="#eaf6ff" transparent opacity={0.28} roughness={0.06} metalness={0.05} depthWrite={false} />
              </mesh>
              <mesh position={[0, 1.14, 0.34]}>
                <boxGeometry args={[2.46, 0.018, 0.022]} />
                <meshStandardMaterial color="#fffbeb" emissive="#ffe59e" emissiveIntensity={2.1} toneMapped={false} />
              </mesh>
              <mesh position={[0, 1.14, -0.34]}>
                <boxGeometry args={[2.46, 0.018, 0.022]} />
                <meshStandardMaterial color="#fffbeb" emissive="#ffe59e" emissiveIntensity={2.1} toneMapped={false} />
              </mesh>
              {/* Brushed-gold tabletop detail vanity mirror on counters 1 & 2 */}
              {(vi === 1 || vi === 2) && (
                <group position={[vi === 1 ? -0.82 : 0.82, 1.15, 0.12]} rotation={[0, vi === 1 ? 0.24 : -0.24, 0]}>
                  <mesh position={[0, 0.012, 0]}>
                    <cylinderGeometry args={[0.075, 0.085, 0.022, 14]} />
                    <meshStandardMaterial color="#b4becb" metalness={0.86} roughness={0.2} />
                  </mesh>
                  <mesh position={[0, 0.13, 0]}>
                    <cylinderGeometry args={[0.011, 0.012, 0.22, 8]} />
                    <meshStandardMaterial color="#b4becb" metalness={0.86} roughness={0.2} />
                  </mesh>
                  <group position={[0, 0.26, 0]} rotation={[-0.2, 0, 0]}>
                    <mesh castShadow>
                      <boxGeometry args={[0.24, 0.30, 0.02]} />
                      <meshStandardMaterial color="#b4becb" metalness={0.84} roughness={0.22} />
                    </mesh>
                    <mesh position={[0, 0, 0.013]}>
                      <planeGeometry args={[0.20, 0.26]} />
                      <meshStandardMaterial color="#eef6ff" metalness={0.95} roughness={0.05} />
                    </mesh>
                  </group>
                </group>
              )}
            </group>
          ))}

          {/* 6. MODERN WHITE RECEPTION & SALES BAR COUNTER (A|X ARMANI EXCHANGE Front + POS Monitor + Stools!) */}
          <group position={[15.55, 0, -18.2]} rotation={[0, Math.PI / 2, 0]} onClick={handleOpenWatchCatalog}>
            {/* Crisp white architectural counter body */}
            <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
              <boxGeometry args={[3.4, 1.04, 0.82]} />
              <meshStandardMaterial color="#ffffff" roughness={0.26} />
            </mesh>
            {/* Metallic-grey top trim & toe-kick */}
            <mesh position={[0, 1.055, 0]}>
              <boxGeometry args={[3.46, 0.045, 0.88]} />
              <meshStandardMaterial color="#f1f5f9" roughness={0.2} metalness={0.18} />
            </mesh>
            <mesh position={[0, 0.06, 0.42]}>
              <boxGeometry args={[3.4, 0.12, 0.03]} />
              <meshStandardMaterial color="#949eab" metalness={0.8} roughness={0.26} />
            </mesh>
            {/* Front Watch Graphic Panel ("A|X ARMANI EXCHANGE") */}
            <mesh position={[0, 0.56, 0.418]}>
              <planeGeometry args={[2.95, 0.72]} />
              <meshStandardMaterial
                map={barFrontTex}
                emissive="#ffffff"
                emissiveMap={barFrontTex}
                emissiveIntensity={0.24}
                roughness={0.28}
              />
            </mesh>
            {/* Slim Silver/Grey POS Computer Monitor + Keyboard + Luxury Watch Presentation Tray */}
            <group position={[-0.75, 1.08, -0.08]}>
              <mesh position={[0, 0.02, 0]}>
                <boxGeometry args={[0.16, 0.03, 0.14]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.78} roughness={0.24} />
              </mesh>
              <mesh position={[0, 0.14, -0.02]}>
                <boxGeometry args={[0.04, 0.22, 0.03]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.78} roughness={0.24} />
              </mesh>
              <mesh position={[0, 0.26, 0.01]} castShadow>
                <boxGeometry args={[0.46, 0.30, 0.028]} />
                <meshStandardMaterial color="#8f98a6" metalness={0.72} roughness={0.26} />
              </mesh>
              <mesh position={[0, 0.26, -0.008]} rotation={[0, Math.PI, 0]}>
                <planeGeometry args={[0.42, 0.26]} />
                <meshStandardMaterial color="#e0f2fe" emissive="#7dd3fc" emissiveIntensity={0.55} />
              </mesh>
            </group>
            {/* Luxury velvet watch consultation tray on sales bar */}
            <mesh position={[0.45, 1.09, 0.04]} castShadow>
              <boxGeometry args={[0.56, 0.035, 0.38]} />
              <meshStandardMaterial color="#9f1d27" roughness={0.62} />
            </mesh>
            {/* Branded white & crimson gift bags on counter */}
            <mesh position={[1.18, 1.24, 0]} castShadow>
              <boxGeometry args={[0.26, 0.32, 0.12]} />
              <meshStandardMaterial color="#c81e2b" roughness={0.44} />
            </mesh>
            {/* 2 Sleek Customer Consultation Stools with Rounded Pearl-Grey Leather Cushions */}
            {([-0.72, 0.72] as const).map((sx, si) => (
              <group key={si} position={[sx, 0, 0.88]}>
                <mesh position={[0, 0.015, 0]}>
                  <cylinderGeometry args={[0.20, 0.22, 0.03, 18]} />
                  <meshStandardMaterial color="#b4becb" metalness={0.86} roughness={0.2} />
                </mesh>
                <mesh position={[0, 0.335, 0]}>
                  <cylinderGeometry args={[0.028, 0.028, 0.64, 12]} />
                  <meshStandardMaterial color="#b4becb" metalness={0.86} roughness={0.2} />
                </mesh>
                <mesh
                  position={[0, 0.68, 0]}
                  geometry={getSharedPaddedDiskGeo(0.21, 0.09, 0.024, 22)}
                  castShadow
                  receiveShadow
                >
                  <meshStandardMaterial color="#e2e8f0" roughness={0.40} metalness={0.03} />
                </mesh>
              </group>
            ))}
          </group>

          {/* 7. HOLLOW C-SHAPED CIRCULAR WATCH & OPTICAL CENTER COUNTER WITH OPEN REAR STAFF PASSAGEWAY */}
          <group position={[21.75, 0, -18.2]} onClick={handleOpenWatchCatalog}>
            <mesh geometry={hollowWatchGeos.plinth} position={[0, 0.01, 0]} castShadow receiveShadow>
              <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.24} />
            </mesh>
            <mesh geometry={hollowWatchGeos.body} position={[0, 0.13, 0]} castShadow receiveShadow>
              <meshStandardMaterial color="#ffffff" roughness={0.24} />
            </mesh>
            <mesh geometry={hollowWatchGeos.deck} position={[0, 0.83, 0]} receiveShadow>
              <meshStandardMaterial color="#f8fafc" roughness={0.2} />
            </mesh>
            <mesh geometry={hollowWatchGeos.glass} position={[0, 0.885, 0]} renderOrder={5}>
              <meshPhysicalMaterial
                color="#eaf6ff"
                transparent
                opacity={0.26}
                roughness={0.05}
                metalness={0.08}
                depthWrite={false}
              />
            </mesh>
            <mesh geometry={hollowWatchGeos.rim} position={[0, 1.155, 0]}>
              <meshStandardMaterial color="#c81e2b" metalness={0.55} roughness={0.26} />
            </mesh>
            {/* Clickable Info Plaques on the Circular Counter (Watch & Eyewear) */}
            <ShopZoneInfoPlaque
              position={[-0.65, 1.17, 1.24]}
              rotation={[0, -0.35, 0]}
              title="ĐỒNG HỒ CAO CẤP"
              subtitle="Tissot · Seiko · Orient"
              accentColor="#c81e2b"
              onClick={() =>
                useGameStore.getState().openShopCatalog('sports', {
                  groupId: 'dong-ho',
                  groupLabel: 'ĐỒNG HỒ CAO CẤP'
                })
              }
            />
            <ShopZoneInfoPlaque
              position={[0.65, 1.17, 1.24]}
              rotation={[0, 0.35, 0]}
              title="KÍNH MẮT THỜI TRANG"
              subtitle="Ray-Ban · Gucci · Boss"
              accentColor="#0284c7"
              onClick={() =>
                useGameStore.getState().openShopCatalog('sports', {
                  groupId: 'kinh-mat',
                  groupLabel: 'KÍNH MẮT THỜI TRANG'
                })
              }
            />
          </group>

          {/* Freestanding Cylindrical Rotating Eyewear Display Tower near South Entry */}
          <group position={[19.2, 0, -15.2]} onClick={handleOpenEyewearCatalog}>
            <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.46, 0.48, 0.68, 22]} />
              <meshStandardMaterial color="#ffffff" roughness={0.26} />
            </mesh>
            <mesh position={[0, 0.69, 0]}>
              <cylinderGeometry args={[0.48, 0.48, 0.03, 22]} />
              <meshStandardMaterial color="#9aa4b2" metalness={0.82} roughness={0.22} />
            </mesh>
            <mesh position={[0, 1.38, 0]} castShadow>
              <cylinderGeometry args={[0.22, 0.22, 1.36, 18]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.28} />
            </mesh>
            <mesh position={[0, 2.08, 0]}>
              <cylinderGeometry args={[0.30, 0.30, 0.08, 18]} />
              <meshStandardMaterial color="#c81e2b" roughness={0.3} />
            </mesh>
            {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((ang, ai) => (
              <group key={ai} rotation={[0, ang, 0]}>
                {[0.92, 1.24, 1.56, 1.84].map((ry, ri) => (
                  <MiniEyewearDisplay
                    key={ri}
                    position={[0, ry, 0.25]}
                    frameColor={framePalette[(ai + ri) % framePalette.length]}
                    lensColor={lensPalette[(ai + ri) % lensPalette.length]}
                  />
                ))}
              </group>
            ))}
          </group>

          {/* Upper-Body Half-Length Try-On Mirror ("Gương soi nửa người trên") in SE Boutique Lounge */}
          <WatchUpperBodyTryOnMirror
            position={[26.55, 0, -14.95]}
            rotationY={-Math.PI / 2}
            onClickMirror={handleOpenWatchCatalog}
          />

          {/* Animated Sales Staff & Customer NPCs */}
          <WatchBoutiqueNpcs />
        </group>
      }
      nearDetail={
        <group>
          {/* 3D Eyeglasses populated across all 5 North Backlit Bays */}
          {eyewearBrands.map((_, bi) => {
            const bx = 20.5 - 4.64 + bi * 2.32;
            return [0.98, 1.32, 1.66, 2.00].map((sy, si) =>
              ([-0.72, -0.24, 0.24, 0.72] as const).map((ox, oi) => (
                <MiniEyewearDisplay
                  key={`ew-${bi}-${si}-${oi}`}
                  position={[bx + ox, sy, -27.40]}
                  frameColor={framePalette[(bi + si + oi) % framePalette.length]}
                  lensColor={lensPalette[(bi * 2 + oi) % lensPalette.length]}
                />
              ))
            );
          })}

          {/* 3D Wristwatches displayed inside all 4 Low Glass Vitrines */}
          {([16.1, 19.0, 22.0, 24.9] as const).map((vx, vi) =>
            ([-0.82, -0.41, 0, 0.41, 0.82] as const).map((ox, oi) => (
              <MiniWatchDisplay
                key={`vw-${vi}-${oi}`}
                position={[vx + ox, 0.82, -24.15 + (oi % 2 === 0 ? -0.10 : 0.10)]}
                caseColor={(vi + oi) % 2 === 0 ? '#dbe4ee' : '#e4be62'}
                dialColor={['#1e3a5f', '#f8fafc', '#0f766e', '#7f1d1d', '#334155'][(vi + oi) % 5]}
                strapColor={['#cbd5e1', '#7c4a26', '#e2b95b', '#475569'][(vi + oi) % 4]}
              />
            ))
          )}

          {/* 3D Wristwatches displayed on the East Crimson Watch Tower Shelves */}
          {([-2.54, 0, 2.54] as const).map((bz, bi) =>
            [0.98, 1.30, 1.60].map((sy, si) =>
              ([-0.76, -0.26, 0.26, 0.76] as const).map((oz, oi) => (
                <MiniWatchDisplay
                  key={`cw-${bi}-${si}-${oi}`}
                  position={[27.28, sy, -20.6 + bz + oz]}
                  caseColor={(bi + oi) % 2 === 0 ? '#e4be62' : '#dbe4ee'}
                  dialColor={si === 0 ? '#f8fafc' : si === 1 ? '#1e3a5f' : '#7f1d1d'}
                  strapColor={oi % 2 === 0 ? '#cbd5e1' : '#7c4a26'}
                />
              ))
            )
          )}

          {/* Optical eyewear & watches arranged around the curved hollow circular island deck (South, West & East arcs) */}
          {([-0.68, 0, 0.68] as const).map((ox, oi) => (
            <MiniEyewearDisplay
              key={`isl-ew-${oi}`}
              position={[21.75 + ox, 0.90, -16.92]}
              frameColor={framePalette[oi % framePalette.length]}
              lensColor={lensPalette[oi % lensPalette.length]}
            />
          ))}
          {([-0.42, 0.42] as const).map((oz, oi) => (
            <group key={`isl-wt-${oi}`}>
              <MiniWatchDisplay
                position={[20.48, 0.90, -18.2 + oz]}
                caseColor={oi === 0 ? '#e4be62' : '#dbe4ee'}
                dialColor="#1e3a5f"
                strapColor="#7c4a26"
              />
              <MiniWatchDisplay
                position={[23.02, 0.90, -18.2 + oz]}
                caseColor={oi === 0 ? '#dbe4ee' : '#e4be62'}
                dialColor="#0f766e"
                strapColor="#cbd5e1"
              />
            </group>
          ))}
        </group>
      }
    />
  );
}
