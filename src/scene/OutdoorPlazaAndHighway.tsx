import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Sunlit granite & terracotta outdoor plaza paver texture right outside the main entrance doors.
 */
function createCourtyardTileTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#cbb9a4';
    ctx.fillRect(0, 0, 512, 512);
    const tile = 64;
    const palette = ['#dac9b5', '#cebaa4', '#e1d2bf', '#c9b49e', '#d6c1aa'];
    for (let gy = 0; gy < 8; gy++) {
      for (let gx = 0; gx < 8; gx++) {
        ctx.fillStyle = palette[(gx * 3 + gy * 5) % palette.length];
        ctx.fillRect(gx * tile + 2, gy * tile + 2, tile - 4, tile - 4);
      }
    }
    ctx.fillStyle = 'rgba(130, 108, 92, 0.25)';
    ctx.fillRect(0, 248, 512, 14);
    for (let i = 0; i < 1200; i++) {
      const px = (i * 89.3) % 512;
      const py = (i * 53.7) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,238,0.16)' : 'rgba(110,92,76,0.13)';
      ctx.fillRect(px, py, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 3);
  return tex;
}

/**
 * High-resolution static panoramic backdrop painting of a sunlit distant city skyline
 * rising cleanly from ground level (y = 0) under a tall expansive blue sky (NO vertical road!).
 */
function createStaticCityStreetAndHighSkyTexture(): THREE.CanvasTexture {
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 1. Tall, clear, expansive high azure sky filling top 72% down to bright horizon
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.88);
  skyGrad.addColorStop(0.0, '#1c6bc6');
  skyGrad.addColorStop(0.28, '#4495df');
  skyGrad.addColorStop(0.58, '#82c2f1');
  skyGrad.addColorStop(0.82, '#c8e4f9');
  skyGrad.addColorStop(1.0, '#ebf5fc');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Warm radiant sun halo high in the upper right sky
  const sunGlow = ctx.createRadialGradient(1540, 185, 14, 1540, 185, 290);
  sunGlow.addColorStop(0, 'rgba(255, 252, 232, 0.94)');
  sunGlow.addColorStop(0.28, 'rgba(255, 245, 206, 0.46)');
  sunGlow.addColorStop(1, 'rgba(255, 244, 212, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(1180, 0, 720, 520);

  // Soft painterly cumulus clouds floating high across the blue sky
  const drawCloud = (cx: number, cy: number, scale: number, alpha: number) => {
    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    const puffs = [
      [0, 0, 58],
      [-52, 12, 44],
      [54, 10, 48],
      [-92, 24, 34],
      [96, 22, 36],
      [-20, -18, 42],
      [26, -14, 40]
    ];
    for (const [dx, dy, r] of puffs) {
      ctx.beginPath();
      ctx.ellipse(cx + dx * scale, cy + dy * scale, r * scale * 1.25, r * scale * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
  drawCloud(260, 200, 1.38, 0.86);
  drawCloud(760, 155, 1.18, 0.84);
  drawCloud(1190, 240, 1.48, 0.80);
  drawCloud(1760, 195, 1.28, 0.84);
  drawCloud(510, 355, 0.92, 0.64);
  drawCloud(1460, 365, 0.96, 0.60);

  // 2. Distant city skyline towers rising directly from ground level (bottom of canvas h = 1024)
  const groundY = h;
  const farBuildings = [
    [40, 320, 118, '#8daac6'],
    [172, 410, 102, '#9eb7cf'],
    [288, 285, 124, '#83a2be'],
    [426, 465, 116, '#8caac7'],
    [556, 360, 110, '#9bb5ce'],
    [682, 515, 130, '#7f9eb9'],
    [828, 345, 122, '#94afc9'],
    [968, 445, 136, '#85a4c1'],
    [1122, 385, 114, '#97b2cb'],
    [1254, 535, 142, '#7b99b7'],
    [1414, 365, 122, '#93aec7'],
    [1554, 468, 128, '#85a3bf'],
    [1700, 348, 120, '#97b1c9'],
    [1836, 428, 138, '#83a1bd'],
    [1980, 330, 88, '#95b0ca']
  ] as const;

  for (const [bx, bh, bw, col] of farBuildings) {
    const by = groundY - bh;
    ctx.fillStyle = col;
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = 'rgba(255, 252, 245, 0.22)';
    ctx.fillRect(bx + bw - 18, by, 18, bh);
    ctx.fillStyle = 'rgba(220, 239, 254, 0.34)';
    for (let wy = by + 18; wy < groundY - 120; wy += 24) {
      ctx.fillRect(bx + 10, wy, bw - 24, 10);
    }
  }

  // 3. Mid-ground sunlit commercial buildings standing cleanly at street ground level (y = 0)
  const midBuildings = [
    [0, 210, 246, '#dad5cd', '#6d8299'],
    [258, 252, 224, '#e5dfd4', '#5b7289'],
    [496, 196, 216, '#d2d7dd', '#617a92'],
    [734, 238, 264, '#e1dad0', '#587188'],
    [1018, 218, 248, '#d7dbe1', '#607890'],
    [1288, 262, 234, '#e7e1d6', '#587088'],
    [1544, 204, 228, '#d4d9df', '#627a91'],
    [1790, 232, 260, '#e1dbd0', '#5a738b']
  ] as const;

  for (const [mx, mh, mw, facadeCol, glassCol] of midBuildings) {
    const my = groundY - mh;
    ctx.fillStyle = facadeCol;
    ctx.fillRect(mx, my, mw, mh);
    ctx.fillStyle = glassCol;
    for (let fy = my + 18; fy < groundY - 46; fy += 30) {
      for (let fx = mx + 14; fx < mx + mw - 22; fx += 34) {
        ctx.fillRect(fx, fy, 22, 18);
      }
    }
    // Warm sunlit ground-floor commercial shopfront band
    ctx.fillStyle = 'rgba(255, 248, 236, 0.62)';
    ctx.fillRect(mx + 8, groundY - 38, mw - 16, 28);
  }

  // Lush sunlit green park treeline running horizontally right along the base of the skyline
  for (let tx = 36; tx < w; tx += 92) {
    const treeR = 34 + ((tx * 13) % 16);
    const canopyGrad = ctx.createRadialGradient(tx - 8, groundY - treeR * 1.15, 6, tx, groundY - treeR * 0.9, treeR * 1.25);
    canopyGrad.addColorStop(0, '#6db058');
    canopyGrad.addColorStop(0.58, '#43843e');
    canopyGrad.addColorStop(1, '#2b5e2c');
    ctx.fillStyle = canopyGrad;
    ctx.beginPath();
    ctx.arc(tx, groundY - treeR * 0.92, treeR, 0, Math.PI * 2);
    ctx.arc(tx - 24, groundY - treeR * 0.65, treeR * 0.72, 0, Math.PI * 2);
    ctx.arc(tx + 24, groundY - treeR * 0.68, treeR * 0.74, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft sunlit atmospheric haze along skyline horizon
  const horizonMist = ctx.createLinearGradient(0, groundY - 260, 0, groundY - 40);
  horizonMist.addColorStop(0, 'rgba(220, 236, 248, 0)');
  horizonMist.addColorStop(0.55, 'rgba(232, 243, 252, 0.22)');
  horizonMist.addColorStop(1, 'rgba(232, 243, 252, 0)');
  ctx.fillStyle = horizonMist;
  ctx.fillRect(0, groundY - 260, w, 220);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Crisp wide horizontal 4-lane asphalt city boulevard texture laid flat on the ground (y = 0) */
function createCleanCurbStreetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Smooth sunlit urban asphalt base with subtle micro-aggregate grain
  const roadGrad = ctx.createLinearGradient(0, 0, 0, 512);
  roadGrad.addColorStop(0.0, '#5a616c');
  roadGrad.addColorStop(0.5, '#505761');
  roadGrad.addColorStop(1.0, '#5a616c');
  ctx.fillStyle = roadGrad;
  ctx.fillRect(0, 0, 1024, 512);

  for (let i = 0; i < 3600; i++) {
    const px = (i * 113.7) % 1024;
    const py = (i * 71.3) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(20,24,30,0.08)';
    ctx.fillRect(px, py, 2, 2);
  }

  // Crisp solid white edge shoulder lines
  ctx.fillStyle = 'rgba(246, 246, 242, 0.84)';
  ctx.fillRect(0, 16, 1024, 8);
  ctx.fillRect(0, 488, 1024, 8);

  // Double solid golden-yellow center median divider
  ctx.fillStyle = 'rgba(248, 208, 76, 0.92)';
  ctx.fillRect(0, 245, 1024, 8);
  ctx.fillRect(0, 260, 1024, 8);

  // Crisp dashed white lane dividers for both carriageways
  ctx.fillStyle = 'rgba(246, 248, 250, 0.86)';
  for (let x = 24; x < 1024; x += 128) {
    ctx.fillRect(x, 128, 66, 8);
    ctx.fillRect(x + 32, 376, 66, 8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(5, 1);
  tex.anisotropy = 4;
  return tex;
}

/** Crisp "TAXI PICK-UP" street sign texture */
function createTaxiSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c4f3b';
  ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = '#ffd54a';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 176);
  ctx.fillStyle = '#ffd54a';
  ctx.fillRect(22, 26, 212, 64);
  ctx.fillStyle = '#0b1e16';
  ctx.font = '900 46px "Inter", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TAXI', 128, 60);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px "Inter", Arial, sans-serif';
  ctx.fillText('ĐIỂM ĐÓN XE', 128, 134);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface OutdoorGuestProps {
  position: [number, number, number];
  rotationY: number;
  coatColor: string;
  bottomColor: string;
  hairColor: string;
  skinColor?: string;
  isFemale?: boolean;
  scarfColor?: string;
  bagColors?: [string, string?];
  poseMode: 'taxi_hail' | 'taxi_wait' | 'tree_pose' | 'tree_photographer' | 'tree_selfie';
  animPhase?: number;
}

/**
 * Stylish animated outdoor shopper figure (waiting for Taxi with bright shopping bags,
 * posing for photos beside the giant Christmas tree, or taking photos with a smartphone).
 */
function OutdoorPlazaGuest({
  position,
  rotationY,
  coatColor,
  bottomColor,
  hairColor,
  skinColor = '#f4d3be',
  isFemale = false,
  scarfColor,
  bagColors,
  poseMode,
  animPhase = 0
}: OutdoorGuestProps) {
  const headRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const flashMatRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime + animPhase;

    if (headRef.current) {
      if (poseMode === 'taxi_hail' || poseMode === 'taxi_wait') {
        // Naturally glances left & right down the boulevard watching for an approaching Taxi
        headRef.current.rotation.y = Math.sin(t * 0.9) * 0.48;
        headRef.current.rotation.x = Math.sin(t * 0.5) * 0.06;
      } else if (poseMode === 'tree_pose') {
        headRef.current.rotation.z = Math.sin(t * 1.1) * 0.08 + 0.05;
        headRef.current.rotation.y = Math.sin(t * 0.7) * 0.12;
      } else if (poseMode === 'tree_selfie') {
        headRef.current.rotation.z = -0.10 + Math.sin(t * 1.4) * 0.05;
        headRef.current.rotation.x = -0.08;
      }
    }

    if (rightArmRef.current) {
      if (poseMode === 'taxi_hail') {
        // Raises right arm periodically to hail a passing taxi
        const hailCycle = Math.sin(t * 0.85);
        const hailRaise = hailCycle > 0.15 ? THREE.MathUtils.smoothstep(hailCycle, 0.15, 0.85) : 0;
        rightArmRef.current.rotation.x = -0.22 - hailRaise * 1.85;
        rightArmRef.current.rotation.z = -0.10 - hailRaise * 0.25 + Math.sin(t * 6) * 0.08 * hailRaise;
      } else if (poseMode === 'tree_pose') {
        // Cheerful raised peace/wave pose beside Christmas tree
        rightArmRef.current.rotation.x = -1.65 + Math.sin(t * 2.2) * 0.08;
        rightArmRef.current.rotation.z = -0.35;
      } else if (poseMode === 'tree_photographer') {
        // Holds smartphone steady at eye level taking photos
        rightArmRef.current.rotation.x = -1.38 + Math.sin(t * 0.9) * 0.04;
        rightArmRef.current.rotation.z = 0.22;
      } else if (poseMode === 'tree_selfie') {
        // Holds smartphone high for a selfie with the giant Christmas tree
        rightArmRef.current.rotation.x = -1.78 + Math.sin(t * 1.2) * 0.05;
        rightArmRef.current.rotation.z = -0.22;
      } else {
        rightArmRef.current.rotation.x = -0.12 + Math.sin(t * 1.2) * 0.04;
      }
    }

    if (leftArmRef.current) {
      if (poseMode === 'tree_photographer') {
        leftArmRef.current.rotation.x = -1.36 + Math.sin(t * 0.9) * 0.04;
        leftArmRef.current.rotation.z = -0.22;
      } else if (poseMode === 'tree_selfie') {
        leftArmRef.current.rotation.x = -0.58;
        leftArmRef.current.rotation.z = 0.28;
      } else {
        leftArmRef.current.rotation.x = -0.10 + Math.cos(t * 1.1) * 0.03;
      }
    }

    // Periodic gentle smartphone camera flash sparkle for the photographer!
    if (flashMatRef.current) {
      const cycle = (t * 0.28) % 1.0;
      const flash = cycle < 0.045 ? Math.sin((cycle / 0.045) * Math.PI) : 0;
      flashMatRef.current.opacity = flash * 0.92;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Ground contact shadow disc */}
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.28, 16]} />
        <meshBasicMaterial color="#6e5e50" transparent opacity={0.28} depthWrite={false} fog={false} />
      </mesh>

      {/* Legs & Shoes */}
      {([-0.088, 0.088] as const).map((lx, li) => (
        <group key={`leg-${li}`} position={[lx, 0.44, 0]}>
          <mesh position={[0, 0, 0]} castShadow>
            <capsuleGeometry args={[0.054, 0.64, 6, 10]} />
            <meshStandardMaterial color={isFemale ? skinColor : bottomColor} roughness={0.62} fog={false} />
          </mesh>
          <mesh position={[0, -0.39, 0.03]}>
            <boxGeometry args={[0.092, 0.075, 0.19]} />
            <meshStandardMaterial color={isFemale ? '#1c1e26' : '#262932'} roughness={0.44} fog={false} />
          </mesh>
        </group>
      ))}

      {/* Skirt / Lower Coat */}
      {isFemale ? (
        <mesh position={[0, 0.78, 0]} castShadow>
          <cylinderGeometry args={[0.135, 0.22, 0.42, 16]} />
          <meshStandardMaterial color={bottomColor} roughness={0.62} fog={false} />
        </mesh>
      ) : (
        <mesh position={[0, 0.80, 0]} castShadow>
          <boxGeometry args={[0.31, 0.22, 0.21]} />
          <meshStandardMaterial color={bottomColor} roughness={0.65} fog={false} />
        </mesh>
      )}

      {/* Upper Jacket / Coat Torso */}
      <mesh position={[0, 1.12, 0]} castShadow>
        <capsuleGeometry args={[0.148, 0.34, 8, 12]} />
        <meshStandardMaterial color={coatColor} roughness={0.58} fog={false} />
      </mesh>

      {/* Optional Festive Scarf */}
      {scarfColor && (
        <group position={[0, 1.34, 0.01]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.095, 0.032, 8, 18]} />
            <meshStandardMaterial color={scarfColor} roughness={0.72} fog={false} />
          </mesh>
          <mesh position={[0.055, -0.12, 0.115]} rotation={[0.14, 0, -0.10]}>
            <boxGeometry args={[0.068, 0.24, 0.024]} />
            <meshStandardMaterial color={scarfColor} roughness={0.72} fog={false} />
          </mesh>
        </group>
      )}

      {/* Left Arm + Optional Bright Shopping Bag */}
      <group ref={leftArmRef} position={[-0.195, 1.26, 0]}>
        <mesh position={[0, -0.22, 0]} castShadow>
          <capsuleGeometry args={[0.044, 0.36, 6, 10]} />
          <meshStandardMaterial color={coatColor} roughness={0.58} fog={false} />
        </mesh>
        <mesh position={[0, -0.44, 0]}>
          <sphereGeometry args={[0.038, 10, 8]} />
          <meshStandardMaterial color={skinColor} roughness={0.58} fog={false} />
        </mesh>
        {bagColors?.[0] && (
          <group position={[-0.04, -0.64, 0.02]}>
            <mesh position={[0, 0.16, 0]}>
              <torusGeometry args={[0.065, 0.008, 6, 14, Math.PI]} />
              <meshStandardMaterial color="#f5e6cc" roughness={0.5} fog={false} />
            </mesh>
            <mesh castShadow>
              <boxGeometry args={[0.14, 0.32, 0.28]} />
              <meshStandardMaterial color={bagColors[0]} roughness={0.44} fog={false} />
            </mesh>
            {/* Bright brand stripe accent */}
            <mesh position={[0, 0.02, 0]}>
              <boxGeometry args={[0.146, 0.065, 0.286]} />
              <meshStandardMaterial color="#ffffff" roughness={0.42} fog={false} />
            </mesh>
          </group>
        )}
      </group>

      {/* Right Arm + Smartphone (for photo/selfie) OR 2nd Bright Shopping Bag (for Taxi waiting) */}
      <group ref={rightArmRef} position={[0.195, 1.26, 0]}>
        <mesh position={[0, -0.22, 0]} castShadow>
          <capsuleGeometry args={[0.044, 0.36, 6, 10]} />
          <meshStandardMaterial color={coatColor} roughness={0.58} fog={false} />
        </mesh>
        <mesh position={[0, -0.44, 0]}>
          <sphereGeometry args={[0.038, 10, 8]} />
          <meshStandardMaterial color={skinColor} roughness={0.58} fog={false} />
        </mesh>

        {/* Smartphone held up for taking Christmas Tree photos or selfies */}
        {(poseMode === 'tree_photographer' || poseMode === 'tree_selfie') && (
          <group position={[-0.03, -0.47, 0.06]} rotation={[0.45, 0, 0]}>
            <mesh>
              <boxGeometry args={[0.072, 0.135, 0.014]} />
              <meshStandardMaterial color="#181c24" roughness={0.22} metalness={0.75} fog={false} />
            </mesh>
            <mesh position={[0, 0, 0.008]}>
              <planeGeometry args={[0.062, 0.122]} />
              <meshBasicMaterial color="#9cd8ff" fog={false} />
            </mesh>
            {poseMode === 'tree_photographer' && (
              <mesh position={[0, 0.03, -0.025]}>
                <sphereGeometry args={[0.14, 10, 8]} />
                <meshBasicMaterial
                  ref={flashMatRef}
                  color="#fffef0"
                  transparent
                  opacity={0}
                  depthWrite={false}
                  fog={false}
                />
              </mesh>
            )}
          </group>
        )}

        {bagColors?.[1] && (
          <group position={[0.04, -0.62, 0.01]}>
            <mesh position={[0, 0.14, 0]}>
              <torusGeometry args={[0.056, 0.007, 6, 14, Math.PI]} />
              <meshStandardMaterial color="#fff3dc" roughness={0.5} fog={false} />
            </mesh>
            <mesh castShadow>
              <boxGeometry args={[0.12, 0.26, 0.22]} />
              <meshStandardMaterial color={bagColors[1]} roughness={0.44} fog={false} />
            </mesh>
          </group>
        )}
      </group>

      {/* Head & Hair */}
      <group ref={headRef} position={[0, 1.50, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.126, 14, 12]} />
          <meshStandardMaterial color={skinColor} roughness={0.56} fog={false} />
        </mesh>
        <mesh position={[0, 0.032, -0.016]} scale={[1.06, 0.96, 1.06]}>
          <sphereGeometry args={[0.128, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.64]} />
          <meshStandardMaterial color={hairColor} roughness={0.68} fog={false} />
        </mesh>
        {isFemale && (
          <mesh position={[0, -0.075, -0.082]}>
            <capsuleGeometry args={[0.095, 0.14, 6, 10]} />
            <meshStandardMaterial color={hairColor} roughness={0.68} fog={false} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/**
 * Grand Festive Giant Outdoor Christmas Tree ("cây thông Nô En to giữa sân")
 * towering ~6.5m in the center of the entrance plaza with glowing star, ornaments,
 * twinkling warm-gold & crimson fairy lights, golden garlands, and wrapped holiday gift boxes!
 */
function GiantPlazaChristmasTree({ position }: { position: [number, number, number] }) {
  const starMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const warmLightsMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const rubyLightsMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const ornamentSpecs = useMemo(() => {
    const items: Array<{
      x: number;
      y: number;
      z: number;
      color: string;
      r: number;
      isLight?: 'warm' | 'ruby';
    }> = [];
    const tiers = [
      { y: 1.15, rad: 1.72, count: 14 },
      { y: 2.05, rad: 1.44, count: 13 },
      { y: 2.95, rad: 1.16, count: 11 },
      { y: 3.82, rad: 0.88, count: 9 },
      { y: 4.65, rad: 0.60, count: 7 },
      { y: 5.38, rad: 0.34, count: 5 }
    ];
    const ballColors = ['#d91b2b', '#f5c84c', '#e6ecf5', '#e84358', '#f6d66b'];

    tiers.forEach((tier, ti) => {
      for (let i = 0; i < tier.count; i++) {
        const ang = (i / tier.count) * Math.PI * 2 + ti * 0.45;
        const r = tier.rad * 0.96;
        const x = Math.cos(ang) * r;
        const z = Math.sin(ang) * r;
        const y = tier.y + ((i % 3) - 1) * 0.14;
        items.push({
          x,
          y,
          z,
          color: ballColors[(ti * 3 + i) % ballColors.length],
          r: i % 2 === 0 ? 0.095 : 0.075
        });
        // Add twinkling fairy-light bulb slightly offset between baubles
        const lAng = ang + Math.PI / tier.count;
        items.push({
          x: Math.cos(lAng) * (r + 0.04),
          y: tier.y + 0.24,
          z: Math.sin(lAng) * (r + 0.04),
          color: i % 2 === 0 ? '#ffe58a' : '#ff4d66',
          r: 0.042,
          isLight: i % 2 === 0 ? 'warm' : 'ruby'
        });
      }
    });
    return items;
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (starMatRef.current) {
      starMatRef.current.emissiveIntensity = 1.85 + Math.sin(t * 2.8) * 0.45;
    }
    if (warmLightsMatRef.current) {
      warmLightsMatRef.current.emissiveIntensity = 1.65 + Math.sin(t * 3.6) * 0.55;
    }
    if (rubyLightsMatRef.current) {
      rubyLightsMatRef.current.emissiveIntensity = 1.55 + Math.cos(t * 3.2) * 0.55;
    }
  });

  const giftBoxes = [
    { pos: [-1.18, 0.26, 0.85] as [number, number, number], size: [0.56, 0.52, 0.52] as [number, number, number], col: '#d91e36', rib: '#ffd86b', ry: 0.25 },
    { pos: [1.14, 0.22, 0.92] as [number, number, number], size: [0.48, 0.44, 0.48] as [number, number, number], col: '#1f7a52', rib: '#ffd86b', ry: -0.32 },
    { pos: [0.18, 0.20, 1.38] as [number, number, number], size: [0.44, 0.40, 0.44] as [number, number, number], col: '#f2c144', rib: '#d91e36', ry: 0.14 },
    { pos: [-0.55, 0.18, 1.28] as [number, number, number], size: [0.38, 0.36, 0.38] as [number, number, number], col: '#2d68b8', rib: '#ffffff', ry: -0.42 },
    { pos: [0.95, 0.18, -1.05] as [number, number, number], size: [0.46, 0.36, 0.42] as [number, number, number], col: '#e24662', rib: '#ffe38c', ry: 0.50 },
    { pos: [-1.05, 0.20, -0.96] as [number, number, number], size: [0.42, 0.40, 0.42] as [number, number, number], col: '#f5f2ea', rib: '#d91e36', ry: -0.18 }
  ];

  return (
    <group position={position} name="giantOutdoorChristmasTree">
      {/* Luxury Crimson & Gold Circular Holiday Tree Pedestal Base */}
      <mesh position={[0, 0.24, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.55, 1.68, 0.48, 32]} />
        <meshStandardMaterial color="#8f1122" roughness={0.38} fog={false} />
      </mesh>
      <mesh position={[0, 0.47, 0]}>
        <cylinderGeometry args={[1.60, 1.60, 0.06, 32]} />
        <meshStandardMaterial color="#ecc666" roughness={0.24} metalness={0.82} fog={false} />
      </mesh>
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[1.72, 1.76, 0.08, 32]} />
        <meshStandardMaterial color="#ecc666" roughness={0.24} metalness={0.82} fog={false} />
      </mesh>

      {/* Sturdy Pine Trunk */}
      <mesh position={[0, 0.86, 0]}>
        <cylinderGeometry args={[0.26, 0.34, 0.92, 14]} />
        <meshStandardMaterial color="#583a24" roughness={0.88} fog={false} />
      </mesh>

      {/* 6 Lush Layered Deep-Evergreen Pine Foliage Cones */}
      {[
        { y: 1.55, r: 2.02, h: 1.65, col: '#135432' },
        { y: 2.48, r: 1.70, h: 1.50, col: '#17613a' },
        { y: 3.35, r: 1.38, h: 1.36, col: '#155a35' },
        { y: 4.18, r: 1.06, h: 1.24, col: '#1a683f' },
        { y: 4.95, r: 0.74, h: 1.10, col: '#175e38' },
        { y: 5.65, r: 0.44, h: 0.92, col: '#1d6f43' }
      ].map((tier, idx) => (
        <group key={`pine-tier-${idx}`}>
          <mesh position={[0, tier.y, 0]} castShadow receiveShadow>
            <coneGeometry args={[tier.r, tier.h, 18]} />
            <meshStandardMaterial color={tier.col} roughness={0.78} fog={false} />
          </mesh>
          {/* Shimmering Golden Tinsel Garland Ring around each bough tier */}
          <mesh position={[0, tier.y - tier.h * 0.36, 0]} rotation={[Math.PI / 2, 0, idx * 0.4]}>
            <torusGeometry args={[tier.r * 0.86, 0.036, 8, 28]} />
            <meshStandardMaterial
              color="#f6d574"
              emissive="#c98e1e"
              emissiveIntensity={0.35}
              roughness={0.26}
              metalness={0.85}
              fog={false}
            />
          </mesh>
        </group>
      ))}

      {/* Glossy Christmas Baubles & Twinkling Fairy-Light Bulbs */}
      {ornamentSpecs.map((item, idx) =>
        item.isLight ? (
          <mesh key={`xlight-${idx}`} position={[item.x, item.y, item.z]}>
            <sphereGeometry args={[item.r, 8, 8]} />
            <meshStandardMaterial
              ref={item.isLight === 'warm' && idx < 4 ? warmLightsMatRef : item.isLight === 'ruby' && idx < 4 ? rubyLightsMatRef : undefined}
              color={item.color}
              emissive={item.color}
              emissiveIntensity={1.8}
              toneMapped={false}
              fog={false}
            />
          </mesh>
        ) : (
          <mesh key={`xball-${idx}`} position={[item.x, item.y, item.z]} castShadow>
            <sphereGeometry args={[item.r, 12, 10]} />
            <meshStandardMaterial
              color={item.color}
              roughness={0.18}
              metalness={0.76}
              fog={false}
            />
          </mesh>
        )
      )}

      {/* Radiant Giant Golden Star Topper at the Apex (~6.35m high!) */}
      <group position={[0, 6.26, 0]}>
        <mesh>
          <octahedronGeometry args={[0.34, 0]} />
          <meshStandardMaterial
            ref={starMatRef}
            color="#fff0a6"
            emissive="#ffca38"
            emissiveIntensity={2.0}
            roughness={0.16}
            metalness={0.72}
            toneMapped={false}
            fog={false}
          />
        </mesh>
        <mesh rotation={[0, Math.PI / 4, Math.PI / 4]}>
          <octahedronGeometry args={[0.28, 0]} />
          <meshStandardMaterial
            color="#ffe57c"
            emissive="#ffbb24"
            emissiveIntensity={1.6}
            roughness={0.18}
            metalness={0.78}
            toneMapped={false}
            fog={false}
          />
        </mesh>
      </group>

      {/* Colorful Wrapped Holiday Gift Boxes Arranged Around the Base */}
      {giftBoxes.map((g, gi) => (
        <group key={`gift-${gi}`} position={g.pos} rotation={[0, g.ry, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={g.size} />
            <meshStandardMaterial color={g.col} roughness={0.42} fog={false} />
          </mesh>
          <mesh>
            <boxGeometry args={[g.size[0] + 0.015, g.size[1] + 0.015, 0.075]} />
            <meshStandardMaterial color={g.rib} roughness={0.28} metalness={0.45} fog={false} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.075, g.size[1] + 0.015, g.size[2] + 0.015]} />
            <meshStandardMaterial color={g.rib} roughness={0.28} metalness={0.45} fog={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Festive Sunlit Outdoor Main-Entrance Plaza:
 *  - NO kids playing ball
 *  - Giant decorated Christmas tree ("cây thông Nô En to giữa sân") centered outside the glass entrance
 *  - Guests posing & taking photos/selfies with the Christmas tree
 *  - Guests standing along the front curb waiting for a Taxi while holding bright shopping bags
 *  - Expansive static panoramic image of the sunlit city street & high blue sky beyond ("Phía xa là ảnh cố định về đường phố và bầu trời cao")
 */
export function OutdoorPlazaHighwayAndSquare(_props: { env?: THREE.Texture } = {}) {
  const courtyardTex = useMemo(createCourtyardTileTexture, []);
  const curbStreetTex = useMemo(createCleanCurbStreetTexture, []);
  const staticCitySkyTex = useMemo(createStaticCityStreetAndHighSkyTexture, []);
  const taxiSignTex = useMemo(createTaxiSignTexture, []);

  useEffect(() => {
    return () => {
      courtyardTex.dispose();
      curbStreetTex.dispose();
      staticCitySkyTex.dispose();
      taxiSignTex.dispose();
    };
  }, [courtyardTex, curbStreetTex, staticCitySkyTex, taxiSignTex]);

  return (
    <group name="outdoorFestivePlazaChristmasTreeTaxiAndSkyBackdrop">
      {/* =====================================================================
          1. CLEAR SUNLIT PAVED ENTRANCE COURTYARD & TAXI PICK-UP CURB
         ===================================================================== */}
      <mesh position={[0, -0.008, -14.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[42, 8.2]} />
        <meshStandardMaterial map={courtyardTex} roughness={0.86} fog={false} />
      </mesh>
      {/* Clean granite sidewalk curb separating courtyard from horizontal multi-lane boulevard */}
      <mesh position={[0, 0.06, -18.25]}>
        <boxGeometry args={[76, 0.14, 0.42]} />
        <meshStandardMaterial color="#c4bcb0" roughness={0.84} fog={false} />
      </mesh>
      {/* Flat horizontal 4-lane sunlit asphalt boulevard stretching realistically along ground plane (y = 0) */}
      <mesh position={[0, -0.014, -28.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[84, 20.0]} />
        <meshBasicMaterial map={curbStreetTex} fog={false} />
      </mesh>
      {/* Far pedestrian sidewalk promenade & boulevard grass verge beyond the 4-lane road */}
      <mesh position={[0, 0.05, -40.6]}>
        <boxGeometry args={[86, 0.14, 4.6]} />
        <meshStandardMaterial color="#d2c9bc" roughness={0.86} fog={false} />
      </mesh>
      <mesh position={[0, -0.01, -44.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[96, 6.0]} />
        <meshBasicMaterial color="#7da06a" fog={false} />
      </mesh>
      {/* Real 3D boulevard trees & modern double-arm street lamps standing upright along far sidewalk */}
      {([-20, -13, -6, 6, 13, 20] as const).map((tx) => (
        <group key={`blvd-tree-${tx}`} position={[tx, 0.12, -40.2]}>
          {/* Dark black organic tree-pit soil bed under trunk */}
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.52, 0.56, 0.04, 12]} />
            <meshStandardMaterial color="#17110c" roughness={0.96} fog={false} />
          </mesh>
          <mesh position={[0, 1.35, 0]}>
            <cylinderGeometry args={[0.14, 0.20, 2.7, 8]} />
            <meshStandardMaterial color="#5b4534" roughness={0.92} fog={false} />
          </mesh>
          <mesh position={[0, 3.25, 0]}>
            <sphereGeometry args={[1.45, 12, 10]} />
            <meshStandardMaterial color="#4a8d42" roughness={0.82} fog={false} />
          </mesh>
          <mesh position={[0.75, 2.85, 0.35]}>
            <sphereGeometry args={[0.98, 10, 8]} />
            <meshStandardMaterial color="#5aa04e" roughness={0.82} fog={false} />
          </mesh>
          <mesh position={[-0.72, 2.90, -0.25]}>
            <sphereGeometry args={[1.02, 10, 8]} />
            <meshStandardMaterial color="#3c7a38" roughness={0.84} fog={false} />
          </mesh>
        </group>
      ))}
      {([-16.5, -9.5, -2.5, 2.5, 9.5, 16.5] as const).map((lx) => (
        <group key={`blvd-lamp-${lx}`} position={[lx, 0.12, -38.8]}>
          <mesh position={[0, 2.9, 0]}>
            <cylinderGeometry args={[0.06, 0.09, 5.8, 8]} />
            <meshStandardMaterial color="#4d5562" roughness={0.45} metalness={0.68} fog={false} />
          </mesh>
          <mesh position={[0, 5.75, 0.45]}>
            <boxGeometry args={[0.10, 0.08, 1.1]} />
            <meshStandardMaterial color="#4d5562" roughness={0.45} metalness={0.68} fog={false} />
          </mesh>
          <mesh position={[0, 5.68, 0.85]}>
            <boxGeometry args={[0.26, 0.06, 0.34]} />
            <meshBasicMaterial color="#fff8e0" fog={false} />
          </mesh>
        </group>
      ))}

      {/* Low sunlit planter beds flanking outer courtyard edges with rich dark black organic soil */}
      {([-7.2, 7.2] as const).map((px) => (
        <group key={`cy-planter-${px}`} position={[px, 0, -13.8]}>
          <mesh position={[0, 0.22, 0]}>
            <boxGeometry args={[1.5, 0.44, 2.2]} />
            <meshStandardMaterial color="#b4aa9d" roughness={0.82} fog={false} />
          </mesh>
          <mesh position={[0, 0.442, 0]}>
            <boxGeometry args={[1.36, 0.036, 2.06]} />
            <meshStandardMaterial color="#17110c" roughness={0.96} fog={false} />
          </mesh>
          {([-0.55, 0, 0.55] as const).map((sz, si) => (
            <mesh key={si} position={[0, 0.50, sz]}>
              <cylinderGeometry args={[0.035, 0.055, 0.14, 6]} />
              <meshStandardMaterial color="#4a3525" roughness={0.9} fog={false} />
            </mesh>
          ))}
          <mesh position={[0, 0.66, 0]} scale={[0.74, 0.42, 1.05]}>
            <sphereGeometry args={[0.76, 10, 8]} />
            <meshStandardMaterial color="#467c42" roughness={0.78} fog={false} />
          </mesh>
        </group>
      ))}

      {/* =====================================================================
          2. GIANT DECORATED CHRISTMAS TREE IN CENTER OF COURTYARD
             ("cây thông Nô En to giữa sân")
         ===================================================================== */}
      <GiantPlazaChristmasTree position={[0, 0, -14.85]} />

      {/* =====================================================================
          3. GUESTS POSING & TAKING PHOTOS WITH THE CHRISTMAS TREE
         ===================================================================== */}
      {/* Smiling lady & friend posing right beside the Christmas tree */}
      <OutdoorPlazaGuest
        position={[2.05, 0, -14.15]}
        rotationY={0.28}
        coatColor="#e83b54"
        bottomColor="#f7f3eb"
        hairColor="#2b1e19"
        scarfColor="#fff8e8"
        isFemale
        bagColors={['#ffe066']}
        poseMode="tree_pose"
        animPhase={0.3}
      />
      <OutdoorPlazaGuest
        position={[2.75, 0, -14.05]}
        rotationY={-0.12}
        coatColor="#3568a8"
        bottomColor="#2b313e"
        hairColor="#1c1918"
        scarfColor="#d62839"
        poseMode="tree_pose"
        animPhase={1.4}
      />
      {/* Photographer standing in front holding up smartphone with gentle camera flash */}
      <OutdoorPlazaGuest
        position={[2.38, 0, -12.15]}
        rotationY={Math.PI}
        coatColor="#404a5c"
        bottomColor="#252a34"
        hairColor="#221c18"
        poseMode="tree_photographer"
        animPhase={0.8}
      />
      {/* Stylish guest on the left side of the Christmas tree taking a festive selfie */}
      <OutdoorPlazaGuest
        position={[-2.15, 0, -13.90]}
        rotationY={-0.42}
        coatColor="#f6b6c2"
        bottomColor="#ffffff"
        hairColor="#4a3122"
        scarfColor="#d92438"
        isFemale
        bagColors={['#7be0c3']}
        poseMode="tree_selfie"
        animPhase={2.1}
      />

      {/* =====================================================================
          4. GUESTS STANDING NEAR CURB WAITING FOR TAXI (CARRYING BRIGHT SHOPPING BAGS)
         ===================================================================== */}
      {/* Crisp Green & Gold "TAXI - ĐIỂM ĐÓN XE" Curbside Signpost */}
      <group position={[-4.85, 0, -17.75]}>
        <mesh position={[0, 1.35, 0]}>
          <cylinderGeometry args={[0.045, 0.055, 2.7, 10]} />
          <meshStandardMaterial color="#3c4452" roughness={0.42} metalness={0.72} fog={false} />
        </mesh>
        <mesh position={[0, 2.52, 0]}>
          <boxGeometry args={[0.88, 0.66, 0.06]} />
          <meshStandardMaterial color="#0c4f3b" roughness={0.38} fog={false} />
        </mesh>
        <mesh position={[0, 2.52, 0.035]}>
          <planeGeometry args={[0.82, 0.60]} />
          <meshBasicMaterial map={taxiSignTex} fog={false} />
        </mesh>
        <mesh position={[0, 2.52, -0.035]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.82, 0.60]} />
          <meshBasicMaterial map={taxiSignTex} fog={false} />
        </mesh>
      </group>

      {/* Taxi-waiting Guest 1: Gentleman hailing a cab with 2 bright shopping bags */}
      <OutdoorPlazaGuest
        position={[-4.15, 0, -17.15]}
        rotationY={Math.PI + 0.12}
        coatColor="#2c4a76"
        bottomColor="#262b36"
        hairColor="#1c1a18"
        bagColors={['#ff7a59', '#6ed4f5']}
        poseMode="taxi_hail"
        animPhase={0.2}
      />
      {/* Taxi-waiting Guest 2: Lady standing right beside him carrying bright pastel boutique bags */}
      <OutdoorPlazaGuest
        position={[-3.25, 0, -17.25]}
        rotationY={Math.PI - 0.18}
        coatColor="#f7e38d"
        bottomColor="#ffffff"
        hairColor="#3c281c"
        isFemale
        bagColors={['#ff8fb1', '#8ce3b4']}
        poseMode="taxi_wait"
        animPhase={1.5}
      />
      {/* Taxi-waiting Guest 3: Shopper on right side of curb waving for a Taxi with shopping bags */}
      <OutdoorPlazaGuest
        position={[4.65, 0, -17.18]}
        rotationY={Math.PI - 0.14}
        coatColor="#57b894"
        bottomColor="#2a3140"
        hairColor="#241c18"
        isFemale
        bagColors={['#ffd166', '#f25f76']}
        poseMode="taxi_hail"
        animPhase={2.8}
      />

      {/* =====================================================================
          5. DISTANT CITY SKYLINE & TALL HIGH BLUE SKY PANORAMA (ground-aligned at y = 0 behind flat horizontal boulevard)
         ===================================================================== */}
      <mesh position={[0, 17.8, -46.8]}>
        <planeGeometry args={[96, 36]} />
        <meshBasicMaterial map={staticCitySkyTex} toneMapped={false} fog={false} />
      </mesh>
      {/* Matching high blue sky ceiling cap over the outdoor plaza & boulevard */}
      <mesh position={[0, 35.6, -28.0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[96, 38]} />
        <meshBasicMaterial color="#2576cc" toneMapped={false} fog={false} />
      </mesh>
    </group>
  );
}
