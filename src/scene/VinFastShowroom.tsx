import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  liveScooterState,
  SCOOTER_DIMS,
  spawnDroppedVinFastKeyBundle,
  testScooterHardObstacles,
  VINFAST_SALESMAN_POS,
  VINFAST_SCOOTER_SPECS,
  VINFAST_SHOWROOM_CENTER,
  type VinFastScooterSpec
} from './vinfastState';
import {
  isSolidHeavyFixtureId,
  liveCarState,
  liveScooterHazard,
  recordHardImpact
} from './carState';
import { isNpcSuppressedAt, LIVE_NPC_COLLIDERS, resolveObstacleCollision } from './mallLayout';
import {
  liveCombatBus,
  pickRandomGroundPose,
  computeNpcGroundPose,
  type NpcGroundPose
} from './combatState';
import { useGameStore } from '../store/useGameStore';
import { soundManager } from '../audio/soundManager';
import { getSharedPhotoTexture, PHOTO_ASSETS } from './mallTextures';
import {
  buildKneeHighBootShaftGeometry,
  buildPgHourglassTorsoGeometry,
  buildPgRealisticBeautyHeadGeometry,
  buildPgSculptedThighGeometry,
  buildPgWavyCurlTubeGeometry,
  createPgBeautyExpressionTextures,
  type PgFaceExpression
} from './TucsonShowroomNpcs';
import { getSharedCottonWeaveBump } from './npcGeometryAndTextures';
import {
  getSharedBrushedMetalWearMap,
  getSharedCarbonWearMap,
  getSharedRoundedBoxGeo
} from './roundedCushionGeo';
import { markSharedGpuAsset } from './staticModelLocalCache';
import { SoftTranslucentGearHalo } from './SportTryOnProps';
import {
  buildSculptedBareCalfGeometry,
  buildSculptedBikiniCupGeometry,
  buildSculptedBikiniSarongGeometry,
  buildSculptedBunnyEarGeometry,
  buildSculptedFemaleArmGeometries,
  buildSculptedPencilSkirtGeometry,
  buildSculptedStilettoFootGeometry,
  createSalesLadyBlouseTexture,
  createSalesLadyFaceTextures,
  createScooterGeometryKit,
  createScooterRearBodyTexture,
  createScooterSaddleTexture,
  createVinFastNametagTexture,
  type SalesLadyExpression,
  type ScooterGeometryKit
} from './vinfastGeometry';

function makeCanvasTex(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) paint(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Draws the signature VinFast top marquee sign: crisp white panel, blue-silver chrome V emblem + VINFAST lettering.
 */
function createVinFastMarqueeTexture(): THREE.CanvasTexture {
  return makeCanvasTex(1024, 224, (ctx) => {
    const bg = ctx.createLinearGradient(0, 0, 0, 224);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(0.55, '#f6f9ff');
    bg.addColorStop(1, '#e8eef8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 224);

    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(0, 0, 1024, 38);

    const vx = 165;
    const vy = 112;
    const gradV = ctx.createLinearGradient(vx - 62, vy - 56, vx + 62, vy + 56);
    gradV.addColorStop(0, '#4f89d8');
    gradV.addColorStop(0.35, '#19458f');
    gradV.addColorStop(0.65, '#86b5f5');
    gradV.addColorStop(1, '#0e2d66');

    ctx.fillStyle = gradV;
    ctx.beginPath();
    ctx.moveTo(vx - 68, vy - 50);
    ctx.lineTo(vx - 30, vy - 50);
    ctx.lineTo(vx, vy + 24);
    ctx.lineTo(vx + 30, vy - 50);
    ctx.lineTo(vx + 68, vy - 50);
    ctx.lineTo(vx + 11, vy + 54);
    ctx.lineTo(vx - 11, vy + 54);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#d9e9ff';
    ctx.beginPath();
    ctx.moveTo(vx - 46, vy - 46);
    ctx.lineTo(vx - 32, vy - 46);
    ctx.lineTo(vx, vy + 18);
    ctx.lineTo(vx - 10, vy + 36);
    ctx.closePath();
    ctx.fill();

    const textGrad = ctx.createLinearGradient(250, 56, 250, 170);
    textGrad.addColorStop(0, '#1e4a96');
    textGrad.addColorStop(0.5, '#102b63');
    textGrad.addColorStop(1, '#2d5fb3');
    ctx.fillStyle = textGrad;
    ctx.font = '900 112px "Arial Black", "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('VINFAST', 268, 118);
  });
}

function createVinFastCenterSkylineTexture(): THREE.CanvasTexture {
  return makeCanvasTex(1024, 512, (ctx) => {
    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#ffde3b');
    bg.addColorStop(0.45, '#ffd01e');
    bg.addColorStop(0.82, '#ffbc14');
    bg.addColorStop(1, '#f3a408');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 512);

    const rad = ctx.createRadialGradient(512, 260, 30, 512, 260, 420);
    rad.addColorStop(0, 'rgba(255,254,230,0.72)');
    rad.addColorStop(0.5, 'rgba(255,235,120,0.28)');
    rad.addColorStop(1, 'rgba(255,205,25,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, 1024, 512);

    ctx.fillStyle = 'rgba(255, 246, 185, 0.55)';
    const towers = [
      [40, 260, 74], [122, 220, 62], [194, 290, 82], [290, 190, 68],
      [372, 250, 58], [452, 118, 62], [526, 200, 64], [608, 248, 76],
      [698, 180, 66], [780, 255, 72], [866, 210, 68], [946, 270, 58]
    ];
    for (const [x, y, w] of towers) {
      ctx.fillRect(x, y, w, 512 - y);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      for (let wy = y + 14; wy < 470; wy += 24) {
        for (let wx = x + 10; wx < x + w - 12; wx += 16) {
          ctx.fillRect(wx, wy, 8, 12);
        }
      }
      ctx.fillStyle = 'rgba(255, 246, 185, 0.55)';
    }
    ctx.fillStyle = 'rgba(255, 251, 215, 0.72)';
    ctx.fillRect(468, 74, 30, 44);
    ctx.fillRect(479, 32, 8, 44);

    ctx.fillStyle = 'rgba(18, 52, 116, 0.85)';
    ctx.font = '800 32px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('XE MÁY ĐIỆN VINFAST · EVO GRAND', 512, 54);
  });
}

function createVinFastSideBannerTexture(side: 'left' | 'right'): THREE.CanvasTexture {
  return makeCanvasTex(384, 768, (ctx) => {
    const bg = ctx.createLinearGradient(0, 0, 384, 768);
    bg.addColorStop(0, '#1676d2');
    bg.addColorStop(0.55, '#0f5fb0');
    bg.addColorStop(1, '#09407f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 384, 768);

    ctx.fillStyle = '#ffd11a';
    ctx.beginPath();
    if (side === 'left') {
      ctx.moveTo(0, 490);
      ctx.lineTo(384, 355);
      ctx.lineTo(384, 465);
      ctx.lineTo(0, 600);
    } else {
      ctx.moveTo(0, 355);
      ctx.lineTo(384, 490);
      ctx.lineTo(384, 600);
      ctx.lineTo(0, 465);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(110, 215, 255, 0.25)';
    ctx.fillRect(22, 22, 340, 724);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 5;
    ctx.strokeRect(18, 18, 348, 732);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    if (side === 'left') {
      ctx.font = '900 34px "Segoe UI", Arial, sans-serif';
      ctx.fillText('MÃNH LIỆT', 192, 130);
      ctx.fillText('TINH THẦN', 192, 178);
      ctx.fillStyle = '#ffdf3b';
      ctx.font = '900 42px "Segoe UI", Arial, sans-serif';
      ctx.fillText('VIỆT NAM', 192, 238);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 24px "Segoe UI", Arial, sans-serif';
      ctx.fillText('CHỈ TỪ 20.000.000Đ', 192, 650);
      ctx.font = '600 20px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = '#d8efff';
      ctx.fillText('ĐĂNG KÝ LÁI THỬ NGAY', 192, 695);
    } else {
      ctx.font = '900 30px "Segoe UI", Arial, sans-serif';
      ctx.fillText('ĐỔI XĂNG LẤY ĐIỆN', 192, 130);
      ctx.fillStyle = '#ffdf3b';
      ctx.font = '900 34px "Segoe UI", Arial, sans-serif';
      ctx.fillText('CÙNG VINFAST', 192, 182);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 24px "Segoe UI", Arial, sans-serif';
      ctx.fillText('KIẾN TẠO TƯƠNG LAI', 192, 240);
      ctx.fillStyle = '#79ff9a';
      ctx.font = '900 38px "Segoe UI", Arial, sans-serif';
      ctx.fillText('XANH', 192, 294);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 24px "Segoe UI", Arial, sans-serif';
      ctx.fillText('BIỂN SỐ 29A · GIAO NGAY', 192, 668);
    }
  });
}

function createDiagonalStripeTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTex(512, 128, (ctx) => {
    ctx.fillStyle = '#156cc8';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#ffd11a';
    for (let x = -128; x < 640; x += 72) {
      ctx.beginPath();
      ctx.moveTo(x, 128);
      ctx.lineTo(x + 34, 128);
      ctx.lineTo(x + 92, 0);
      ctx.lineTo(x + 58, 0);
      ctx.closePath();
      ctx.fill();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function createVietnamesePlateTexture(plateCode: string): THREE.CanvasTexture {
  return makeCanvasTex(256, 192, (ctx) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 176);

    const digits = plateCode.replace(/[^0-9]/g, '').slice(-5) || '88888';
    const bottomText = `${digits.slice(0, 3)}.${digits.slice(3, 5)}`;

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 62px "Arial Black", "Segoe UI", sans-serif';
    ctx.fillText('29A', 128, 60);

    ctx.fillStyle = '#334155';
    ctx.fillRect(46, 98, 164, 4);

    ctx.fillStyle = '#0f172a';
    ctx.font = '900 58px "Arial Black", "Segoe UI", sans-serif';
    ctx.fillText(bottomText, 128, 144);
  });
}

/**
 * Natural glowing sun-kissed fair skin + bikini briefs & halter straps mapped seamlessly onto
 * buildPgHourglassTorsoGeometry() (paired with real 3D sculpted bikini cups & sheer sarong!).
 */
function createBikiniTorsoTexture(colorHex: string, trimHex: string): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, (ctx) => {
    const skin = ctx.createLinearGradient(0, 0, 0, 512);
    skin.addColorStop(0, '#fad7c2');
    skin.addColorStop(0.45, '#f6ccb3');
    skin.addColorStop(0.75, '#f1c0a4');
    skin.addColorStop(1, '#eab99c');
    ctx.fillStyle = skin;
    ctx.fillRect(0, 0, 512, 512);

    // Delicate collarbone, sternum & toned abdominal line shading (Photo 4 athletic runway physique)
    for (const s of [-1, 1] as const) {
      ctx.strokeStyle = 'rgba(255, 245, 238, 0.45)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(256 + s * 14, 72);
      ctx.quadraticCurveTo(256 + s * 44, 66, 256 + s * 78, 78);
      ctx.stroke();

      // Subtle sculpted oblique waist lines
      ctx.strokeStyle = 'rgba(182, 118, 92, 0.16)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(256 + s * 44, 248);
      ctx.quadraticCurveTo(256 + s * 36, 315, 256 + s * 40, 385);
      ctx.stroke();
    }

    // Subtle natural navel & center linea alba
    ctx.strokeStyle = 'rgba(182, 118, 92, 0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(256, 210);
    ctx.lineTo(256, 344);
    ctx.stroke();
    ctx.fillStyle = 'rgba(168, 102, 78, 0.42)';
    ctx.beginPath();
    ctx.ellipse(256, 360, 4.5, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Thin back bikini strap wrapping cleanly around mid-back (behind the 3D front cups)
    ctx.fillStyle = colorHex;
    ctx.fillRect(0, 198, 512, 14);
    ctx.strokeStyle = trimHex;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(0, 198, 512, 14);

    // Sleek V-cut bikini bottom briefs with crisp white/gold trim (Photo 4 runway cut!)
    ctx.fillStyle = colorHex;
    ctx.beginPath();
    ctx.moveTo(0, 426);
    ctx.quadraticCurveTo(128, 404, 256, 440);
    ctx.quadraticCurveTo(384, 404, 512, 426);
    ctx.lineTo(512, 512);
    ctx.lineTo(0, 512);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = trimHex;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(0, 428);
    ctx.quadraticCurveTo(128, 406, 256, 442);
    ctx.quadraticCurveTo(384, 406, 512, 428);
    ctx.stroke();
  });
}

// ---------------------------------------------------------------------------
// 1. BLENDER-SCULPTED 3D VINFAST EVO GRAND ELECTRIC SCOOTER (PHOTOS 1 & 2)
// ---------------------------------------------------------------------------

/** Gloss-black 5-twin-spoke VinFast alloy wheel hub + sculpted tread tire */
function ScooterWheelAssembly({
  kit,
  env,
  withFrontDisc = false
}: {
  kit: ScooterGeometryKit;
  env: THREE.Texture;
  withFrontDisc?: boolean;
}) {
  return (
    <group>
      {/* Thick rounded rubber road tire with subtle tread bump */}
      <mesh geometry={kit.tire} castShadow receiveShadow>
        <meshStandardMaterial
          color="#15171c"
          roughness={0.86}
          metalness={0.05}
          bumpMap={kit.tireTreadBump}
          bumpScale={0.008}
        />
      </mesh>
      {/* Gloss-black machined outer rim lip */}
      <mesh geometry={kit.rimOuter}>
        <meshPhysicalMaterial
          color="#101218"
          roughness={0.18}
          metalness={0.55}
          clearcoat={0.9}
          envMap={env}
        />
      </mesh>
      {/* Center alloy hub barrel */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.046, 0.046, 0.095, 16]} />
        <meshStandardMaterial color="#181c24" roughness={0.28} metalness={0.72} envMap={env} />
      </mesh>
      {/* 5 twin-Y gloss-black alloy spokes */}
      {[0, 1, 2, 3, 4].map((idx) => {
        const a = (idx / 5) * Math.PI * 2;
        return (
          <group key={idx} rotation={[a, 0, 0]}>
            <mesh position={[0, 0.068, 0.012]} rotation={[0.14, 0, 0]}>
              <boxGeometry args={[0.018, 0.118, 0.014]} />
              <meshStandardMaterial color="#13161e" roughness={0.22} metalness={0.76} envMap={env} />
            </mesh>
            <mesh position={[0, 0.068, -0.012]} rotation={[-0.14, 0, 0]}>
              <boxGeometry args={[0.018, 0.118, 0.014]} />
              <meshStandardMaterial color="#13161e" roughness={0.22} metalness={0.76} envMap={env} />
            </mesh>
          </group>
        );
      })}
      {/* Perforated stainless-steel front disc brake rotor (Photos 1 & 2!) */}
      {withFrontDisc && (
        <mesh position={[0.048, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.105, 28]} />
          <meshStandardMaterial
            map={kit.brakeDiscTex}
            roughness={0.22}
            metalness={0.88}
            side={THREE.DoubleSide}
            envMap={env}
          />
        </mesh>
      )}
    </group>
  );
}

interface VinFastScooterProps {
  spec: VinFastScooterSpec;
  kit: ScooterGeometryKit;
  env: THREE.Texture;
  isOwned: boolean;
  plateNumber: string | null;
  isUnlocked: boolean;
  isRiding: boolean;
}

function VinFastScooterMesh({
  spec,
  kit,
  env,
  isOwned,
  plateNumber,
  isUnlocked,
  isRiding
}: VinFastScooterProps) {
  const rootRef = useRef<THREE.Group>(null);
  const leanGroupRef = useRef<THREE.Group>(null);
  const forkSteerRef = useRef<THREE.Group>(null);
  const frontWheelRef = useRef<THREE.Group>(null);
  const rearWheelRef = useRef<THREE.Group>(null);
  const headlightRingMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const headlightCoreMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const blinkFrontLMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const blinkFrontRMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const taillightMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const headlightLensGlareRef = useRef<THREE.MeshBasicMaterial>(null);
  const leftGripRef = useRef<THREE.Mesh>(null);
  const rightGripRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    if (!isOwned) return;
    liveScooterState.rootObj = rootRef.current;
    liveScooterState.leanObj = leanGroupRef.current;
    liveScooterState.forkObj = forkSteerRef.current;
    liveScooterState.leftGripObj = leftGripRef.current;
    liveScooterState.rightGripObj = rightGripRef.current;
    return () => {
      if (liveScooterState.rootObj === rootRef.current) {
        liveScooterState.rootObj = null;
        liveScooterState.leanObj = null;
        liveScooterState.forkObj = null;
        liveScooterState.leftGripObj = null;
        liveScooterState.rightGripObj = null;
      }
    };
  }, [isOwned]);

  const headlightGlareTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255, 255, 252, 1.0)');
    grad.addColorStop(0.32, 'rgba(255, 250, 232, 0.92)');
    grad.addColorStop(0.66, 'rgba(255, 240, 200, 0.42)');
    grad.addColorStop(1, 'rgba(255, 235, 180, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  const keysRef = useRef({ w: false, s: false, a: false, d: false, horn: false });

  useEffect(() => {
    if (!isOwned) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!liveScooterState.isRiding) return;
      if (e.code === 'KeyW' || e.code === 'ArrowUp') keysRef.current.w = true;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') keysRef.current.s = true;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') keysRef.current.a = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') keysRef.current.d = true;
      if (e.code === 'KeyH' || e.code === 'Space') {
        keysRef.current.horn = true;
        soundManager.setScooterHornActive(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') keysRef.current.w = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') keysRef.current.s = false;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') keysRef.current.a = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') keysRef.current.d = false;
      if (e.code === 'KeyH' || e.code === 'Space') {
        keysRef.current.horn = false;
        if (!liveScooterState.hornActive) {
          soundManager.setScooterHornActive(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      soundManager.setScooterHornActive(false);
      soundManager.updateScooterMotorSound(false, 0);
    };
  }, [isOwned]);

  const plateTex = useMemo(() => {
    if (!isOwned || !plateNumber) return null;
    return createVietnamesePlateTexture(plateNumber);
  }, [isOwned, plateNumber]);

  const rearBodyTex = useMemo(
    () => createScooterRearBodyTexture(spec.bodyHex, spec.accentHex, spec.id === 'black' || spec.id === 'green'),
    [spec.bodyHex, spec.accentHex, spec.id]
  );

  const saddleTex = useMemo(() => createScooterSaddleTexture(spec.seatHex), [spec.seatHex]);

  useEffect(() => {
    return () => {
      plateTex?.dispose();
      rearBodyTex.dispose();
      saddleTex.dispose();
      headlightGlareTex.dispose();
    };
  }, [plateTex, rearBodyTex, saddleTex, headlightGlareTex]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (!rootRef.current) return;

    if (!isOwned) {
      const parked = liveScooterState.parkedScooters[spec.id];
      if (parked) {
        rootRef.current.position.set(parked.x, parked.y, parked.z);
        rootRef.current.rotation.set(0, parked.yaw, 0);
      } else {
        rootRef.current.position.set(spec.homeX, spec.homeY, spec.homeZ);
        rootRef.current.rotation.set(0, spec.homeYaw, 0);
      }
      return;
    }

    const nowMs = performance.now();
    const isFlashing = nowMs < liveScooterState.unlockFlashUntilMs;
    const flashPulse = isFlashing ? (Math.sin(nowMs * 0.022) > -0.15 ? 1 : 0.08) : 0;

    const ridingNow = isRiding && liveScooterState.isRiding;
    const keys = keysRef.current;

    if (ridingNow) {
      const store = useGameStore.getState();
      const joyX = store.moveInput.x;
      const joyY = store.moveInput.y;
      const joyFwd = joyY > 0.10;
      const joyRev = joyY < -0.10;
      const joySideCreep = !joyFwd && !joyRev && Math.abs(joyX) > 0.24;

      const inCrashStop = nowMs < liveScooterState.crashStopUntilMs;
      const wantGas = !inCrashStop && (liveScooterState.throttleActive || keys.w || joyFwd || joySideCreep);
      const wantBrake = !wantGas && (liveScooterState.brakeActive || keys.s || joyRev);
      const wantHorn = liveScooterState.hornActive || keys.horn;
      soundManager.setScooterHornActive(wantHorn);

      // Keep wrist-throttle animation synced with joystick gas
      const gasIntensity = keys.w || liveScooterState.throttleActive
        ? 1.0
        : joyFwd
          ? Math.min(1, Math.max(0.45, Math.hypot(joyX, joyY)))
          : joySideCreep
            ? 0.52
            : 0;
      const revIntensity = keys.s || liveScooterState.brakeActive
        ? 1.0
        : joyRev
          ? Math.min(1, Math.max(0.45, Math.abs(joyY)))
          : 0;

      let targetSteer = -(Math.abs(joyX) > 0.05 ? joyX : liveScooterState.steerInput);
      if (keys.a) targetSteer += 1;
      if (keys.d) targetSteer -= 1;
      targetSteer = THREE.MathUtils.clamp(targetSteer, -1, 1);
      liveScooterState.steerAngle = THREE.MathUtils.damp(
        liveScooterState.steerAngle,
        targetSteer * SCOOTER_DIMS.maxSteerRad,
        9.5,
        dt
      );

      const spd = liveScooterState.speed;
      if (inCrashStop) {
        liveScooterState.speed = 0;
        liveScooterState.brakingLightOn = true;
      } else if (wantGas && !wantBrake) {
        const maxFwdSpd = joySideCreep
          ? SCOOTER_DIMS.maxForwardSpeed * 0.45
          : SCOOTER_DIMS.maxForwardSpeed * Math.max(0.55, gasIntensity);
        liveScooterState.speed = Math.min(maxFwdSpd, spd + 6.4 * gasIntensity * dt);
        liveScooterState.brakingLightOn = false;
      } else if (wantBrake) {
        liveScooterState.brakingLightOn = true;
        if (spd > 0.15) {
          liveScooterState.speed = Math.max(0, spd - 11.5 * dt);
        } else {
          liveScooterState.speed = Math.max(
            -SCOOTER_DIMS.maxReverseSpeed * Math.max(0.55, revIntensity),
            spd - 3.6 * revIntensity * dt
          );
        }
      } else {
        liveScooterState.brakingLightOn = false;
        const drag = Math.exp(-3.4 * dt);
        liveScooterState.speed = Math.abs(spd) < 0.04 ? 0 : spd * drag;
      }

      const moveDist = liveScooterState.speed * dt;
      let candYaw = liveScooterState.yaw;
      if (Math.abs(moveDist) > 1e-5) {
        const turnRate = (liveScooterState.speed / SCOOTER_DIMS.wheelbase) * Math.tan(liveScooterState.steerAngle);
        candYaw += turnRate * dt;
      }
      const candX = liveScooterState.x + Math.sin(candYaw) * moveDist;
      const candZ = liveScooterState.z + Math.cos(candYaw) * moveDist;

      const hit = testScooterHardObstacles(candX, candZ, candYaw);
      if (hit && hit.hit) {
        const impactSpd = Math.abs(liveScooterState.speed);
        liveScooterState.x = candX + hit.pushX;
        liveScooterState.z = candZ + hit.pushZ;
        liveScooterState.yaw = candYaw;
        liveScooterState.speed = 0;

        const nowSec = state.clock.elapsedTime;
        if (impactSpd > 0.25 && nowSec - liveScooterState.lastImpactAt > 0.30) {
          liveScooterState.lastImpactAt = nowSec;
          liveScooterState.crashStopUntilMs = nowMs + 680;
          liveScooterState.crashJoltAtMs = nowMs;
          liveScooterState.crashImpactX = liveScooterState.x + Math.sin(candYaw) * 0.78;
          liveScooterState.crashImpactZ = liveScooterState.z + Math.cos(candYaw) * 0.78;
          liveScooterState.crashImpactKind = hit.kind === 'glass_door' ? 'glass' : 'fixture';
          liveScooterState.crashEventSeq += 1;
          if (hit.kind === 'glass_door') {
            recordHardImpact(hit, Math.max(impactSpd, 2.4), nowSec);
            soundManager.playGlassShatter();
            soundManager.playCarCrash(0.76);
            liveCarState.lastCrowdPanicAt = nowSec;
          } else {
            soundManager.playPropSmash();
            soundManager.playCarCrash(THREE.MathUtils.clamp(impactSpd * 0.24, 0.62, 1.0));
            if (impactSpd > 2.0) {
              liveCarState.lastCrowdPanicAt = nowSec;
            }
          }
        }
      } else {
        liveScooterState.x = candX;
        liveScooterState.z = candZ;
        liveScooterState.yaw = candYaw;
      }

      const absSpd = Math.abs(liveScooterState.speed);
      if (absSpd > 0.25) {
        const nowSec = state.clock.elapsedTime;
        let hitPropAndStop = false;
        liveCarState.dynamicProps.forEach((prop) => {
          if (isSolidHeavyFixtureId(prop.id)) return;
          const pdx = prop.x - liveScooterState.x;
          const pdz = prop.z - liveScooterState.z;
          const pDist = Math.hypot(pdx, pdz);
          if (pDist < prop.radius + 0.56) {
            const inv = pDist > 1e-4 ? 1 / pDist : 1;
            const pushDirX = pdx * inv;
            const pushDirZ = pdz * inv;
            if (!prop.knocked) {
              prop.knocked = true;
              prop.tiltYaw = Math.atan2(pushDirX, pushDirZ);
              if (prop.kind === 'mirror') {
                soundManager.playGlassShatter();
                liveScooterState.crashImpactKind = 'glass';
              } else {
                soundManager.playPropSmash();
                liveScooterState.crashImpactKind = 'prop';
              }
              soundManager.playCarCrash(THREE.MathUtils.clamp(absSpd * 0.20, 0.52, 0.92));
              liveScooterState.crashImpactX = prop.x;
              liveScooterState.crashImpactZ = prop.z;
              liveScooterState.crashEventSeq += 1;
              hitPropAndStop = true;
              if (absSpd > 1.8) {
                liveCarState.lastCrowdPanicAt = nowSec;
              }
            }
            const impulse = Math.max(2.6, absSpd * 1.18);
            prop.vx = pushDirX * impulse;
            prop.vz = pushDirZ * impulse;
          }
        });
        if (hitPropAndStop) {
          liveScooterState.speed = 0;
          liveScooterState.crashStopUntilMs = nowMs + 720;
          liveScooterState.crashJoltAtMs = nowMs;
          liveScooterState.brakingLightOn = true;
        }
      }

      const onCenterPedestal =
        spec.isCenterHero &&
        Math.abs(liveScooterState.x - VINFAST_SHOWROOM_CENTER.x) < 1.35 &&
        Math.abs(liveScooterState.z - 18.42) < 0.72;
      const onStageDeck =
        liveScooterState.x > 6.2 &&
        liveScooterState.x < 17.8 &&
        liveScooterState.z > 16.05 &&
        liveScooterState.z < 20.1;
      const targetY = onCenterPedestal ? 0.44 : onStageDeck ? 0.14 : 0.0;
      if (!onStageDeck) {
        liveScooterState.hasDrivenOffStage = true;
      }
      liveScooterState.y = THREE.MathUtils.damp(liveScooterState.y, targetY, 10, dt);

      const postImpactAbsSpd = Math.abs(liveScooterState.speed);
      const wantFootDown = postImpactAbsSpd < 0.28 || nowMs < liveScooterState.crashStopUntilMs ? 1 : 0;
      liveScooterState.footDownBlend = THREE.MathUtils.damp(
        liveScooterState.footDownBlend,
        wantFootDown,
        10.5,
        dt
      );

      const targetLean =
        -liveScooterState.steerAngle * THREE.MathUtils.clamp(liveScooterState.speed / 5.2, -0.45, 0.85) * 0.42 -
        liveScooterState.footDownBlend * 0.085;
      liveScooterState.leanAngle = THREE.MathUtils.damp(liveScooterState.leanAngle, targetLean, 9, dt);

      liveScooterState.wheelSpin += (liveScooterState.speed * dt) / 0.235;
      liveScooterState.headlightOn = true;
      soundManager.updateScooterMotorSound(true, postImpactAbsSpd);
    } else {
      liveScooterState.speed *= Math.exp(-6.5 * dt);
      if (Math.abs(liveScooterState.speed) < 0.03) liveScooterState.speed = 0;
      liveScooterState.footDownBlend = THREE.MathUtils.damp(liveScooterState.footDownBlend, 0, 8, dt);
      liveScooterState.leanAngle = THREE.MathUtils.damp(liveScooterState.leanAngle, 0.075, 6, dt);
      liveScooterState.brakingLightOn = false;
      liveScooterState.headlightOn = isUnlocked;
      soundManager.updateScooterMotorSound(false, 0);
    }

    liveScooterHazard.active = isRiding || Math.abs(liveScooterState.speed) > 0.12;
    liveScooterHazard.x = liveScooterState.x;
    liveScooterHazard.z = liveScooterState.z;
    liveScooterHazard.yaw = liveScooterState.yaw;
    liveScooterHazard.speed = liveScooterState.speed;

    rootRef.current.position.set(liveScooterState.x, liveScooterState.y, liveScooterState.z);
    rootRef.current.rotation.set(0, liveScooterState.yaw, 0);

    if (leanGroupRef.current) leanGroupRef.current.rotation.z = liveScooterState.leanAngle;
    if (forkSteerRef.current) forkSteerRef.current.rotation.y = liveScooterState.steerAngle * 0.85;
    if (frontWheelRef.current) frontWheelRef.current.rotation.x = liveScooterState.wheelSpin;
    if (rearWheelRef.current) rearWheelRef.current.rotation.x = liveScooterState.wheelSpin;

    liveScooterState.rootObj = rootRef.current;
    liveScooterState.leanObj = leanGroupRef.current;
    liveScooterState.forkObj = forkSteerRef.current;
    liveScooterState.leftGripObj = leftGripRef.current;
    liveScooterState.rightGripObj = rightGripRef.current;

    const hlIntensity = isFlashing ? 1.8 + flashPulse * 5.8 : ridingNow ? 4.4 : isUnlocked ? 2.2 : 0.45;
    if (headlightRingMatRef.current) headlightRingMatRef.current.emissiveIntensity = hlIntensity;
    if (headlightCoreMatRef.current) headlightCoreMatRef.current.emissiveIntensity = hlIntensity * 1.25;
    if (headlightLensGlareRef.current) {
      headlightLensGlareRef.current.opacity = isFlashing
        ? 0.35 + flashPulse * 0.62
        : ridingNow
          ? 0.92
          : isUnlocked
            ? 0.48
            : 0.0;
    }
    const blinkVal = isFlashing ? flashPulse * 5.2 : ridingNow ? 0.55 : 0.18;
    if (blinkFrontLMatRef.current) blinkFrontLMatRef.current.emissiveIntensity = blinkVal;
    if (blinkFrontRMatRef.current) blinkFrontRMatRef.current.emissiveIntensity = blinkVal;
    if (taillightMatRef.current) {
      taillightMatRef.current.emissiveIntensity = isFlashing
        ? 0.9 + flashPulse * 5.0
        : liveScooterState.brakingLightOn
          ? 4.6
          : ridingNow
            ? 2.2
            : isUnlocked
              ? 1.0
              : 0.25;
    }
  });

  // Bright, vibrant glossy paint finishes (lower metalness prevents dark ambient reflections)
  const bodyMat = useMemo(
    () => ({
      color: spec.bodyHex,
      roughness: spec.id === 'black' ? 0.24 : 0.13,
      metalness: 0.16,
      clearcoat: spec.id === 'black' ? 0.65 : 1.0,
      clearcoatRoughness: spec.id === 'black' ? 0.18 : 0.06,
      envMap: env,
      envMapIntensity: 1.22
    }),
    [spec.bodyHex, spec.id, env]
  );

  const darkTrimMat = useMemo(
    () => ({
      color: '#1b1e25',
      roughness: 0.78,
      metalness: 0.12
    }),
    []
  );

  return (
    <group
      ref={rootRef}
      position={[spec.homeX, spec.homeY, spec.homeZ]}
      rotation={[0, spec.homeYaw, 0]}
      name={`vinfast-scooter-${spec.id}`}
    >
      <group ref={leanGroupRef}>
        {/* === 1. WATERTIGHT CLOSED FRONT COWL, NECK COLLAR, INNER LEG SHIELD, FLOORBOARD, BELLY PAN, UNDER-SEAT TUB & ROCKERS === */}
        <mesh geometry={kit.frontApron} castShadow receiveShadow>
          <meshPhysicalMaterial {...bodyMat} />
        </mesh>
        <mesh geometry={kit.steeringNeckCollar} castShadow receiveShadow>
          <meshPhysicalMaterial {...bodyMat} />
        </mesh>
        <mesh geometry={kit.innerLegShield} receiveShadow>
          <meshStandardMaterial {...darkTrimMat} />
        </mesh>
        <mesh geometry={kit.floorboardDeck} receiveShadow>
          <meshStandardMaterial color="#181b21" roughness={0.86} metalness={0.05} />
        </mesh>
        <mesh geometry={kit.bellyPan} castShadow>
          <meshStandardMaterial {...darkTrimMat} />
        </mesh>
        <mesh geometry={kit.underSeatBulkhead} castShadow receiveShadow>
          <meshStandardMaterial {...darkTrimMat} />
        </mesh>
        <mesh geometry={kit.lowerSideSkirtL} castShadow receiveShadow>
          <meshPhysicalMaterial {...bodyMat} />
        </mesh>
        <mesh geometry={kit.lowerSideSkirtR} castShadow receiveShadow>
          <meshPhysicalMaterial {...bodyMat} />
        </mesh>

        {/* Upper Nose Charcoal Trim Plate ("VINFAST" + 3 Curved Horn Louvers — Exact Photo 2!) */}
        <mesh position={[0, 0.805, 0.456]} rotation={[-0.38, 0, 0]}>
          <planeGeometry args={[0.105, 0.148]} />
          <meshStandardMaterial map={kit.frontApronGrilleTex} roughness={0.42} metalness={0.28} envMap={env} />
        </mesh>

        {/* Signature 3D Sculpted Chrome VinFast 'V' Front Emblem (Photo 2!) */}
        <group position={[0, 0.605, 0.562]} rotation={[-0.32, 0, 0]}>
          <mesh position={[-0.022, 0.008, 0]} rotation={[0, 0, 0.38]}>
            <boxGeometry args={[0.012, 0.076, 0.010]} />
            <meshStandardMaterial color="#eef5ff" metalness={0.96} roughness={0.10} envMap={env} />
          </mesh>
          <mesh position={[0.022, 0.008, 0]} rotation={[0, 0, -0.38]}>
            <boxGeometry args={[0.012, 0.076, 0.010]} />
            <meshStandardMaterial color="#eef5ff" metalness={0.96} roughness={0.10} envMap={env} />
          </mesh>
          {/* Dark subtle V backing shadow */}
          <mesh position={[0, 0.004, -0.004]}>
            <boxGeometry args={[0.068, 0.070, 0.004]} />
            <meshStandardMaterial color="#141820" roughness={0.5} transparent opacity={0.45} />
          </mesh>
        </group>

        {/* Flush Crystal-Clear Vertical Side DRL / Turn Signal Strips (Beveled Rounded Housing!) */}
        {([-1, 1] as const).map((side) => (
          <mesh
            key={`front-drl-${side}`}
            position={[side * 0.148, 0.675, 0.468]}
            rotation={[-0.36, side * 0.56, side * -0.10]}
            castShadow
            geometry={getSharedRoundedBoxGeo(0.024, 0.148, 0.014, 0.008, 0.004)}
          >
            <meshStandardMaterial
              ref={side === -1 ? blinkFrontLMatRef : blinkFrontRMatRef}
              color="#fff4d6"
              emissive="#ffae00"
              emissiveIntensity={0.20}
              roughness={0.12}
              metalness={0.22}
              envMap={env}
            />
          </mesh>
        ))}

        {/* Front bag hook tucked cleanly on inner leg shield (Photo 1) */}
        <mesh position={[0, 0.68, 0.305]} rotation={[0.4, 0, 0]}>
          <torusGeometry args={[0.018, 0.005, 6, 12, Math.PI * 1.3]} />
          <meshStandardMaterial color="#161920" roughness={0.55} />
        </mesh>

        {/* === 2. WATERTIGHT BULBOUS REAR BODY SHELL WITH EVO GRAND DECAL + LOWER SWOOSH === */}
        <mesh geometry={kit.rearBodyShell} castShadow receiveShadow>
          <meshPhysicalMaterial
            map={rearBodyTex}
            roughness={spec.id === 'black' ? 0.24 : 0.13}
            metalness={0.16}
            clearcoat={spec.id === 'black' ? 0.65 : 1.0}
            clearcoatRoughness={0.07}
            envMap={env}
            envMapIntensity={1.22}
          />
        </mesh>

        {/* Silver Recessed Folding Passenger Footpegs (Beveled CNC Aluminum + Subtle Scuff Texture) */}
        {([-1, 1] as const).map((side) => (
          <mesh
            key={`footpeg-${side}`}
            position={[side * 0.196, 0.372, -0.245]}
            rotation={[0.26, side * 0.12, 0]}
            castShadow
            receiveShadow
            geometry={getSharedRoundedBoxGeo(0.024, 0.026, 0.105, 0.008, 0.004)}
          >
            <meshStandardMaterial
              color="#d8e0eb"
              metalness={0.88}
              roughness={0.24}
              bumpMap={getSharedBrushedMetalWearMap()}
              bumpScale={0.004}
              envMap={env}
            />
          </mesh>
        ))}

        {/* === 3. CONTOURED TWO-LEVEL STITCHED LEATHER SADDLE & SWEPT ALUMINUM GRAB RAIL === */}
        <mesh geometry={kit.saddle} castShadow receiveShadow>
          <meshStandardMaterial map={saddleTex} roughness={0.76} metalness={0.04} />
        </mesh>
        <mesh geometry={kit.grabRail} castShadow>
          <meshStandardMaterial color="#dce3ec" roughness={0.22} metalness={0.88} envMap={env} />
        </mesh>

        {/* === 4. FLUSH TAIL INDICATORS, RUBY LED TAILLIGHT, BEVELED REAR FENDER & LIVE 29A PLATE === */}
        {([-1, 1] as const).map((side) => (
          <mesh
            key={`rear-blink-${side}`}
            position={[side * 0.132, 0.652, -0.742]}
            rotation={[0.32, side * 0.42, 0]}
            castShadow
            geometry={getSharedRoundedBoxGeo(0.020, 0.032, 0.095, 0.008, 0.004)}
          >
            <meshStandardMaterial
              color="#f8fafc"
              emissive="#ff9500"
              emissiveIntensity={isOwned ? 0.45 : 0.12}
              roughness={0.14}
            />
          </mesh>
        ))}
        {/* Sleek recessed beveled ruby LED tail bar */}
        <mesh position={[0, 0.642, -0.848]} castShadow geometry={getSharedRoundedBoxGeo(0.165, 0.052, 0.026, 0.012, 0.006)}>
          <meshStandardMaterial
            ref={taillightMatRef}
            color="#ff1a2c"
            emissive="#ff1022"
            emissiveIntensity={0.28}
            roughness={0.16}
          />
        </mesh>
        {/* Angled beveled rear splash fender + carbon-weave textured mudguard */}
        <mesh
          position={[0, 0.455, -0.865]}
          rotation={[0.32, 0, 0]}
          castShadow
          receiveShadow
          geometry={getSharedRoundedBoxGeo(0.135, 0.255, 0.026, 0.016, 0.007)}
        >
          <meshStandardMaterial {...darkTrimMat} bumpMap={getSharedCarbonWearMap()} bumpScale={0.006} />
        </mesh>
        {/* Live 3D Vietnamese License Plate ("29A - XXX.XX") with beveled frame */}
        {plateTex ? (
          <group position={[0, 0.465, -0.895]} rotation={[0.28, Math.PI, 0]}>
            <mesh castShadow receiveShadow geometry={getSharedRoundedBoxGeo(0.21, 0.155, 0.014, 0.012, 0.004)}>
              <meshStandardMaterial color="#cbd5e1" roughness={0.32} metalness={0.55} />
            </mesh>
            <mesh position={[0, 0, 0.009]}>
              <planeGeometry args={[0.195, 0.142]} />
              <meshStandardMaterial map={plateTex} roughness={0.35} />
            </mesh>
          </group>
        ) : (
          <mesh
            position={[0, 0.475, -0.888]}
            rotation={[0.28, 0, 0]}
            castShadow
            geometry={getSharedRoundedBoxGeo(0.15, 0.10, 0.01, 0.010, 0.003)}
          >
            <meshStandardMaterial color="#103978" roughness={0.42} />
          </mesh>
        )}

        {/* === 5. REAR HUB-MOTOR WHEEL, ENCLOSED SWINGARM CASING, COILOVER SHOCK & KICKSTAND === */}
        <mesh geometry={kit.rearUnderFender} position={[0, 0.24, -0.58]}>
          <meshStandardMaterial {...darkTrimMat} side={THREE.DoubleSide} />
        </mesh>
        <mesh geometry={kit.swingarmCaseL} castShadow>
          <meshStandardMaterial color="#21252d" roughness={0.62} metalness={0.28} />
        </mesh>
        <mesh geometry={kit.swingarmCaseR} castShadow>
          <meshStandardMaterial color="#21252d" roughness={0.62} metalness={0.28} />
        </mesh>
        {/* Visible dual chrome coilover rear shock absorbers (Photo 1!) */}
        {([-1, 1] as const).map((side) => (
          <group key={`shock-${side}`} position={[side * 0.105, 0.39, -0.57]} rotation={[0.22, 0, 0]}>
            <mesh>
              <cylinderGeometry args={[0.012, 0.012, 0.24, 10]} />
              <meshStandardMaterial color="#b4beca" roughness={0.24} metalness={0.84} envMap={env} />
            </mesh>
            {[-0.08, -0.05, -0.02, 0.01, 0.04, 0.07].map((sy, si) => (
              <mesh key={si} position={[0, sy, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.020, 0.0042, 6, 14]} />
                <meshStandardMaterial color="#d4dce6" metalness={0.88} roughness={0.18} envMap={env} />
              </mesh>
            ))}
          </group>
        ))}
        {/* Sleek bright metallic-grey steel side kickstand tucked underneath */}
        <mesh position={[-0.145, 0.145, -0.34]} rotation={[0.55, 0, 0.22]}>
          <cylinderGeometry args={[0.008, 0.007, 0.26, 8]} />
          <meshStandardMaterial color="#b8c2ce" roughness={0.24} metalness={0.84} envMap={env} />
        </mesh>
        {/* Rear Wheel */}
        <group ref={rearWheelRef} position={[0, 0.235, -0.58]}>
          <ScooterWheelAssembly kit={kit} env={env} />
        </group>

        {/* === 6. STEERABLE FRONT FORK, SCULPTED FENDER, DISC BRAKE, TEARDROP HEADLAMP & MIRRORS === */}
        <group ref={forkSteerRef} position={[0, 0, 0.52]}>
          {/* Bright metallic-grey steel steering column stem */}
          <mesh position={[0, 0.72, -0.06]} rotation={[-0.28, 0, 0]}>
            <cylinderGeometry args={[0.026, 0.030, 0.66, 12]} />
            <meshStandardMaterial color="#b4beca" roughness={0.24} metalness={0.84} envMap={env} />
          </mesh>

          {/* Polished Silver Telescopic Hydraulic Front Fork Legs + Dust Boots (Photos 1 & 2!) */}
          {([-1, 1] as const).map((side) => (
            <group key={`fork-${side}`} position={[side * 0.082, 0.365, 0.085]} rotation={[-0.26, 0, 0]}>
              <mesh castShadow>
                <cylinderGeometry args={[0.019, 0.021, 0.32, 12]} />
                <meshStandardMaterial color="#dde5ef" roughness={0.14} metalness={0.94} envMap={env} />
              </mesh>
              <mesh position={[0, 0.14, 0]}>
                <cylinderGeometry args={[0.023, 0.022, 0.065, 12]} />
                <meshStandardMaterial color="#181a20" roughness={0.8} />
              </mesh>
            </group>
          ))}
          {/* Front hydraulic brake caliper in bright metallic grey clamped onto right disc rotor */}
          <mesh position={[0.062, 0.215, 0.072]} rotation={[-0.25, 0, 0]}>
            <boxGeometry args={[0.034, 0.064, 0.048]} />
            <meshStandardMaterial color="#b4beca" roughness={0.26} metalness={0.82} envMap={env} />
          </mesh>

          {/* Smooth Domed Painted Front Mudguard Hugging Front Tire */}
          <mesh geometry={kit.frontFender} castShadow receiveShadow>
            <meshPhysicalMaterial {...bodyMat} side={THREE.DoubleSide} />
          </mesh>

          {/* Front Wheel with Perforated Disc Brake Rotor */}
          <group ref={frontWheelRef} position={[0, 0.235, 0.14]}>
            <ScooterWheelAssembly kit={kit} env={env} withFrontDisc />
          </group>

          {/* Sculpted Teardrop Handlebar Cowl + Iconic Evo Grand Round LED Halo Headlight (Photo 2!) */}
          <group position={[0, 1.03, -0.115]}>
            <mesh geometry={kit.handlebarCowl} castShadow receiveShadow>
              <meshPhysicalMaterial {...bodyMat} />
            </mesh>
            {/* Dark charcoal rear handlebar trim */}
            <mesh position={[0, -0.01, -0.048]} scale={[1.38, 0.66, 0.56]}>
              <sphereGeometry args={[0.112, 20, 14]} />
              <meshStandardMaterial {...darkTrimMat} />
            </mesh>
            {/* Digital LCD instrument cluster */}
            <mesh position={[0, 0.074, -0.024]} rotation={[-0.52, 0, 0]}>
              <boxGeometry args={[0.135, 0.018, 0.082]} />
              <meshStandardMaterial
                color="#091528"
                emissive="#22b8ff"
                emissiveIntensity={isRiding ? 1.55 : 0.35}
                roughness={0.12}
              />
            </mesh>

            {/* Iconic Circular Chrome-Bezel LED Halo Ring + Inner Horizontal Bar Projector (Photo 2!) */}
            <group position={[0, 0.008, 0.095]}>
              {/* Brushed silver circular outer headlight housing bezel */}
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.084, 0.080, 0.034, 28]} />
                <meshStandardMaterial color="#dce4ee" metalness={0.90} roughness={0.16} envMap={env} />
              </mesh>
              {/* Deep dark optical reflector bowl */}
              <mesh position={[0, 0, 0.013]}>
                <circleGeometry args={[0.072, 28]} />
                <meshStandardMaterial color="#141820" roughness={0.18} metalness={0.75} envMap={env} />
              </mesh>
              {/* Luminous white circular LED Halo DRL Ring */}
              <mesh position={[0, 0, 0.016]}>
                <torusGeometry args={[0.061, 0.010, 10, 32]} />
                <meshStandardMaterial
                  ref={headlightRingMatRef}
                  color="#ffffff"
                  emissive="#fffaf0"
                  emissiveIntensity={0.65}
                  roughness={0.10}
                />
              </mesh>
              {/* Central horizontal projector LED bar */}
              <mesh position={[0, 0.002, 0.017]}>
                <boxGeometry args={[0.068, 0.022, 0.008]} />
                <meshStandardMaterial
                  ref={headlightCoreMatRef}
                  color="#ffffff"
                  emissive="#fff6d6"
                  emissiveIntensity={0.65}
                  roughness={0.10}
                />
              </mesh>
              {/* Lens-face-only bright optical glare disc (no forward projection cone!) */}
              <mesh position={[0, 0, 0.022]}>
                <circleGeometry args={[0.088, 24]} />
                <meshBasicMaterial
                  ref={headlightLensGlareRef}
                  map={headlightGlareTex}
                  color="#fffdf4"
                  transparent
                  opacity={0}
                  depthWrite={false}
                  blending={THREE.AdditiveBlending}
                />
              </mesh>
            </group>

            {/* Handlebar Grips, Silver Brake Levers & Angled Round Rearview Mirrors (Photo 2!) */}
            {([-1, 1] as const).map((side) => (
              <group key={side}>
                {/* Ribbed matte-black handlebar grip */}
                <mesh
                  ref={side === 1 ? leftGripRef : rightGripRef}
                  position={[side * 0.235, 0.006, -0.026]}
                  rotation={[0, 0, Math.PI / 2]}
                >
                  <cylinderGeometry args={[0.018, 0.019, 0.175, 14]} />
                  <meshStandardMaterial color="#181b21" roughness={0.86} />
                </mesh>
                {/* Brushed silver aluminum brake lever curving forward */}
                <mesh
                  position={[side * 0.23, -0.004, 0.022]}
                  rotation={[0, side * -0.18, Math.PI / 2]}
                >
                  <cylinderGeometry args={[0.005, 0.006, 0.145, 8]} />
                  <meshStandardMaterial color="#d8e0eb" metalness={0.90} roughness={0.20} envMap={env} />
                </mesh>
                {/* Curved bright metallic-grey steel mirror stalk */}
                <mesh geometry={side === -1 ? kit.mirrorStalkL : kit.mirrorStalkR}>
                  <meshStandardMaterial color="#bcc6d2" metalness={0.84} roughness={0.22} envMap={env} />
                </mesh>
                {/* Iconic Round Matte-Black Rearview Mirror Head + Reflective Mirror Glass (Photo 2!) */}
                <group
                  position={[side * 0.278, 0.228, -0.028]}
                  rotation={[0.06, side * -0.22, 0]}
                >
                  <mesh scale={[1, 1, 0.42]} castShadow>
                    <sphereGeometry args={[0.056, 20, 16]} />
                    <meshStandardMaterial color="#191c22" roughness={0.42} metalness={0.22} />
                  </mesh>
                  <mesh position={[0, 0, -0.024]} rotation={[0, Math.PI, 0]}>
                    <circleGeometry args={[0.049, 20]} />
                    <meshStandardMaterial color="#dce8f5" metalness={0.96} roughness={0.05} envMap={env} />
                  </mesh>
                </group>
              </group>
            ))}
          </group>
        </group>

        {/* Soft translucent glowing floor halo surrounding owned scooter when parked/dismounted */}
        {isOwned && !isRiding && (
          <SoftTranslucentGearHalo
            radius={0.92}
            colorHex={isUnlocked ? '#34d399' : '#fde047'}
          />
        )}
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 2. THREE BLENDER-SCULPTED BIKINI PG DANCERS (PHOTO 4 RUNWAY ANATOMY + BUNNY EARS, HIGH BOOTS, POM-POMS)
// ---------------------------------------------------------------------------

interface BikiniPgConfig {
  id: string;
  position: [number, number, number];
  bikiniHex: string;
  trimHex: string;
  sarongHex: string;
  bootHex: string;
  earInnerHex: string;
  pomHexA: string;
  pomHexB: string;
  hairHex: string;
  hairStyle: 'wavy_glamour' | 'sleek_long' | 'honey_curls';
  phase: number;
}

const VINFAST_BIKINI_PGS: BikiniPgConfig[] = [
  {
    id: 'vf-pg-green',
    position: [45.05, 0.14, -3.15],
    bikiniHex: '#18b856',
    trimHex: '#eafff0',
    sarongHex: '#34d374',
    bootHex: '#f8fafc',
    earInnerHex: '#86efac',
    pomHexA: '#4ade80',
    pomHexB: '#facc15',
    hairHex: '#241812',
    hairStyle: 'wavy_glamour',
    phase: 0.0
  },
  {
    id: 'vf-pg-pink',
    position: [44.95, 0.14, 0.0],
    bikiniHex: '#ec3888',
    trimHex: '#ffe4f2',
    sarongHex: '#fb71b2',
    bootHex: '#14161c',
    earInnerHex: '#f9a8d4',
    pomHexA: '#ff66b5',
    pomHexB: '#ffffff',
    hairHex: '#141112',
    hairStyle: 'sleek_long',
    phase: 1.05
  },
  {
    id: 'vf-pg-orange',
    position: [45.05, 0.14, 3.15],
    bikiniHex: '#f46a16',
    trimHex: '#fff3d6',
    sarongHex: '#fb923c',
    bootHex: '#f8fafc',
    earInnerHex: '#fdba74',
    pomHexA: '#fb923c',
    pomHexB: '#fde047',
    hairHex: '#5a3a22',
    hairStyle: 'honey_curls',
    phase: 2.1
  }
];

/** Sculpted delicate feminine hand (palm + slender tapered fingers + thumb) */
function SculptedFemaleHand({ skinColor, ringColor }: { skinColor: string; ringColor?: string }) {
  return (
    <group>
      {/* Slender sculpted palm */}
      <mesh position={[0, -0.022, 0.004]} scale={[0.78, 1.15, 0.44]} castShadow>
        <sphereGeometry args={[0.021, 12, 10]} />
        <meshStandardMaterial color={skinColor} roughness={0.46} />
      </mesh>
      {/* 4 delicate tapered fingers */}
      {[-0.011, -0.004, 0.003, 0.010].map((fx, fi) => (
        <mesh
          key={fi}
          position={[fx, -0.052 - (fi === 1 || fi === 2 ? 0.005 : 0), 0.008]}
          rotation={[0.18, 0, 0]}
          castShadow
        >
          <capsuleGeometry args={[0.0036, 0.026 + (fi === 1 ? 0.005 : 0), 4, 8]} />
          <meshStandardMaterial color={skinColor} roughness={0.46} />
        </mesh>
      ))}
      {/* Thumb */}
      <mesh position={[0.015, -0.032, 0.012]} rotation={[0.25, 0, -0.45]}>
        <capsuleGeometry args={[0.0042, 0.020, 4, 8]} />
        <meshStandardMaterial color={skinColor} roughness={0.46} />
      </mesh>
      {ringColor && (
        <mesh position={[0, 0.006, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.019, 0.0038, 8, 18]} />
          <meshStandardMaterial color={ringColor} roughness={0.28} metalness={0.25} />
        </mesh>
      )}
    </group>
  );
}

function PaperPomPom({ colorA, colorB }: { colorA: string; colorB: string }) {
  const strips = useMemo(() => {
    const arr: Array<{ rot: [number, number, number]; len: number; isA: boolean }> = [];
    for (let i = 0; i < 22; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 22);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      arr.push({
        rot: [phi, theta, (i % 3) * 0.45],
        len: 0.118 + (i % 3) * 0.018,
        isA: i % 2 === 0
      });
    }
    return arr;
  }, []);

  return (
    <group name="paperCheerPomPom">
      <mesh>
        <icosahedronGeometry args={[0.056, 1]} />
        <meshStandardMaterial color={colorA} roughness={0.5} emissive={colorA} emissiveIntensity={0.24} />
      </mesh>
      {strips.map((s, idx) => (
        <group key={idx} rotation={s.rot}>
          <mesh position={[0, s.len * 0.5, 0]}>
            <boxGeometry args={[0.023, s.len, 0.004]} />
            <meshStandardMaterial
              color={s.isA ? colorA : colorB}
              emissive={s.isA ? colorA : colorB}
              emissiveIntensity={0.24}
              roughness={0.44}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

interface SharedFemaleSculptKit {
  headGeo: THREE.BufferGeometry;
  pgFaceTextures: Record<PgFaceExpression, THREE.CanvasTexture>;
  torsoGeo: THREE.BufferGeometry;
  thighGeo: THREE.BufferGeometry;
  bootShaftGeo: THREE.BufferGeometry;
  bareCalfGeo: THREE.BufferGeometry;
  stilettoFootGeo: THREE.BufferGeometry;
  armGeos: ReturnType<typeof buildSculptedFemaleArmGeometries>;
  bikiniCupL: THREE.BufferGeometry;
  bikiniCupR: THREE.BufferGeometry;
  bikiniSarong: THREE.BufferGeometry;
  bunnyEarGeo: THREE.BufferGeometry;
  pencilSkirtGeo: THREE.BufferGeometry;
  hairCurls: Array<{ geo: THREE.BufferGeometry; pos: [number, number, number] }>;
}

function VinFastBikiniPgGirl({
  cfg,
  kit,
  env
}: {
  cfg: BikiniPgConfig;
  kit: SharedFemaleSculptKit;
  env: THREE.Texture;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const hipRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const earLRef = useRef<THREE.Group>(null);
  const earRRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftForearmRef = useRef<THREE.Group>(null);
  const rightForearmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Group>(null);
  const rightKneeRef = useRef<THREE.Group>(null);
  const faceMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const bikiniTex = useMemo(
    () => createBikiniTorsoTexture(cfg.bikiniHex, cfg.trimHex),
    [cfg.bikiniHex, cfg.trimHex]
  );

  const pgSimRef = useRef({
    reactMode: 'none' as 'none' | 'slap' | 'shove',
    reactStart: 0,
    reactEnd: 0,
    offsetX: 0,
    offsetZ: 0,
    velX: 0,
    velZ: 0,
    staggerDir: 1
  });

  useEffect(() => {
    LIVE_NPC_COLLIDERS.set(cfg.id, { x: cfg.position[0], z: cfg.position[2], radius: 0.34, isStaff: true });
    return () => {
      LIVE_NPC_COLLIDERS.delete(cfg.id);
      if (liveCombatBus.nearbyPgNpcId === cfg.id) {
        liveCombatBus.nearbyPgNpcId = null;
        useGameStore.getState().setNearbyPgNpc(null);
      }
      bikiniTex.dispose();
    };
  }, [cfg.id, cfg.position, bikiniTex]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const nowMs = performance.now();
    const pgSim = pgSimRef.current;
    const store = useGameStore.getState();
    const [px, , pz] = store.playerPosition;
    const curX = cfg.position[0] + pgSim.offsetX;
    const curZ = cfg.position[2] + pgSim.offsetZ;
    if (isNpcSuppressedAt(curX, curZ)) {
      if (rootRef.current && rootRef.current.visible) rootRef.current.visible = false;
      LIVE_NPC_COLLIDERS.delete(cfg.id);
      if (liveCombatBus.nearbyPgNpcId === cfg.id) {
        liveCombatBus.nearbyPgNpcId = null;
        store.setNearbyPgNpc(null);
      }
      return;
    }
    if (rootRef.current && !rootRef.current.visible) rootRef.current.visible = true;
    LIVE_NPC_COLLIDERS.set(cfg.id, { x: curX, z: curZ, radius: 0.34, isStaff: true });
    const dxP = px - curX;
    const dzP = pz - curZ;
    const distP = Math.hypot(dxP, dzP);

    const canOfferPg =
      store.carBoardingState === 'outside' &&
      !store.isRidingScooter &&
      !store.isMirrorMode &&
      !store.isCharacterView &&
      store.shopliftPhase === 'none' &&
      pgSim.reactMode === 'none' &&
      distP < 1.15;

    if (canOfferPg) {
      if (liveCombatBus.nearbyPgNpcId === null || liveCombatBus.nearbyPgNpcId === cfg.id) {
        liveCombatBus.nearbyPgNpcId = cfg.id;
        liveCombatBus.nearbyPgX = curX;
        liveCombatBus.nearbyPgZ = curZ;
        if (store.nearbyPgNpc?.id !== cfg.id) {
          store.setNearbyPgNpc({ id: cfg.id });
        }
      }
    } else if (liveCombatBus.nearbyPgNpcId === cfg.id) {
      liveCombatBus.nearbyPgNpcId = null;
      store.setNearbyPgNpc(null);
    }

    if (
      liveCombatBus.attackSeq > liveCombatBus.consumedImpactSeq &&
      (liveCombatBus.attackMove === 'slap' || liveCombatBus.attackMove === 'shove') &&
      nowMs - liveCombatBus.attackStartedAtMs >= 135 &&
      nowMs - liveCombatBus.attackStartedAtMs <= 460 &&
      (liveCombatBus.attackTargetNpcId === cfg.id || liveCombatBus.nearbyPgNpcId === cfg.id) &&
      distP < 2.25
    ) {
      liveCombatBus.consumedImpactSeq = liveCombatBus.attackSeq;
      const move = liveCombatBus.attackMove;
      const awayX = distP > 0.001 ? -dxP / distP : 0;
      const awayZ = distP > 0.001 ? -dzP / distP : 1;
      pgSim.staggerDir = Math.floor(t) % 2 === 0 ? 1 : -1;
      if (move === 'slap') {
        soundManager.playSlapHit();
        soundManager.playStaffSmallScream(1);
        pgSim.reactMode = 'slap';
        pgSim.reactStart = t;
        pgSim.reactEnd = t + 1.45;
        pgSim.velX = awayX * 1.1;
        pgSim.velZ = awayZ * 1.1;
      } else {
        soundManager.playShoveImpact();
        soundManager.playStaffSmallScream(2);
        pgSim.reactMode = 'shove';
        pgSim.reactStart = t;
        pgSim.reactEnd = t + 1.65;
        pgSim.velX = awayX * 3.1;
        pgSim.velZ = awayZ * 3.1;
      }
    }

    if (pgSim.reactMode !== 'none' && t >= pgSim.reactEnd) {
      pgSim.reactMode = 'none';
    }

    if (Math.abs(pgSim.velX) > 0.02 || Math.abs(pgSim.velZ) > 0.02) {
      pgSim.offsetX = THREE.MathUtils.clamp(pgSim.offsetX + pgSim.velX * dt, -0.75, 0.75);
      pgSim.offsetZ = THREE.MathUtils.clamp(pgSim.offsetZ + pgSim.velZ * dt, -0.75, 0.75);
      const damp = Math.exp(-5.0 * dt);
      pgSim.velX *= damp;
      pgSim.velZ *= damp;
    } else if (pgSim.reactMode === 'none') {
      pgSim.offsetX = THREE.MathUtils.damp(pgSim.offsetX, 0, 4.5, dt);
      pgSim.offsetZ = THREE.MathUtils.damp(pgSim.offsetZ, 0, 4.5, dt);
    }

    if (rootRef.current) {
      rootRef.current.position.set(
        cfg.position[0] + pgSim.offsetX,
        cfg.position[1],
        cfg.position[2] + pgSim.offsetZ
      );
    }

    const beat = t * 6.70 + cfg.phase;
    const bounce = Math.abs(Math.sin(beat));
    const sway = Math.sin(beat * 0.5);

    if (pgSim.reactMode === 'slap') {
      const el = t - pgSim.reactStart;
      const whip = Math.exp(-el * 2.2);
      if (hipRef.current) {
        hipRef.current.position.set(0, 0.90, 0);
        hipRef.current.rotation.set(0, -pgSim.staggerDir * 0.25 * whip, pgSim.staggerDir * 0.10 * whip);
      }
      if (torsoRef.current) {
        torsoRef.current.rotation.set(-0.18 * whip, -pgSim.staggerDir * 0.30 * whip, pgSim.staggerDir * 0.16 * whip);
      }
      if (headRef.current) {
        headRef.current.rotation.set(-0.08, -pgSim.staggerDir * 0.65 * whip, pgSim.staggerDir * 0.24 * whip);
      }
      if (leftArmRef.current && rightArmRef.current && leftForearmRef.current && rightForearmRef.current) {
        rightArmRef.current.rotation.set(-1.68, -0.14, 0.18);
        rightForearmRef.current.rotation.set(-1.72, 0, 0);
        leftArmRef.current.rotation.set(-0.42, 0, -0.42);
        leftForearmRef.current.rotation.set(-0.55, 0, 0);
      }
      if (faceMatRef.current) {
        faceMatRef.current.map = kit.pgFaceTextures.surprised;
        faceMatRef.current.needsUpdate = true;
      }
      return;
    }

    if (pgSim.reactMode === 'shove') {
      const el = t - pgSim.reactStart;
      const shSway = Math.sin(el * 11) * Math.exp(-el * 1.1);
      if (hipRef.current) {
        hipRef.current.position.set(0, 0.88, 0);
        hipRef.current.rotation.set(-0.14 * Math.exp(-el * 1.4), 0, shSway * 0.24);
      }
      if (torsoRef.current) {
        torsoRef.current.rotation.set(-0.32 * Math.exp(-el * 1.2), 0, shSway * 0.32);
      }
      if (headRef.current) {
        headRef.current.rotation.set(-0.18, 0, -shSway * 0.22);
      }
      if (leftArmRef.current && rightArmRef.current && leftForearmRef.current && rightForearmRef.current) {
        leftArmRef.current.rotation.set(-1.25, 0, -0.68);
        rightArmRef.current.rotation.set(-1.25, 0, 0.68);
        leftForearmRef.current.rotation.set(-0.35, 0, 0);
        rightForearmRef.current.rotation.set(-0.35, 0, 0);
      }
      if (faceMatRef.current) {
        faceMatRef.current.map = kit.pgFaceTextures.surprised;
        faceMatRef.current.needsUpdate = true;
      }
      return;
    }

    if (hipRef.current) {
      hipRef.current.position.y = 0.90 - bounce * 0.044;
      hipRef.current.position.x = sway * 0.068;
      hipRef.current.rotation.x = 0;
      hipRef.current.rotation.z = sway * 0.14;
      hipRef.current.rotation.y = Math.sin(beat * 0.5 + 0.6) * 0.24;
    }
    if (torsoRef.current) {
      torsoRef.current.rotation.y = 0;
      torsoRef.current.rotation.z = -sway * 0.09;
      torsoRef.current.rotation.x = 0.03 + bounce * 0.04;
    }
    if (headRef.current) {
      headRef.current.rotation.y = -sway * 0.22;
      headRef.current.rotation.z = sway * 0.10;
      headRef.current.rotation.x = Math.sin(beat) * 0.05;
    }
    if (earLRef.current && earRRef.current) {
      const earBob = Math.sin(beat * 2) * 0.14;
      earLRef.current.rotation.z = 0.18 + earBob;
      earRRef.current.rotation.z = -0.18 - earBob;
      earLRef.current.rotation.x = -0.05 + bounce * 0.12;
      earRRef.current.rotation.x = -0.05 + bounce * 0.12;
    }

    const waveCycle = Math.floor((t * 0.42 + cfg.phase) % 3);
    if (leftArmRef.current && rightArmRef.current && leftForearmRef.current && rightForearmRef.current) {
      if (waveCycle === 0) {
        leftArmRef.current.rotation.set(-2.22 + Math.sin(beat * 2) * 0.24, 0, -0.50 - Math.cos(beat) * 0.18);
        rightArmRef.current.rotation.set(-2.22 - Math.sin(beat * 2) * 0.24, 0, 0.50 + Math.cos(beat) * 0.18);
        leftForearmRef.current.rotation.set(-0.35 + Math.sin(beat * 3) * 0.28, 0, 0);
        rightForearmRef.current.rotation.set(-0.35 - Math.sin(beat * 3) * 0.28, 0, 0);
      } else if (waveCycle === 1) {
        leftArmRef.current.rotation.set(-1.32 + Math.sin(beat) * 0.90, 0, -0.40);
        rightArmRef.current.rotation.set(-1.32 - Math.sin(beat) * 0.90, 0, 0.40);
        leftForearmRef.current.rotation.set(-0.60 + Math.sin(beat * 2) * 0.3, 0, 0);
        rightForearmRef.current.rotation.set(-0.60 - Math.sin(beat * 2) * 0.3, 0, 0);
      } else {
        leftArmRef.current.rotation.set(-0.92 + Math.sin(beat) * 0.32, 0, -0.76 + sway * 0.48);
        rightArmRef.current.rotation.set(-0.92 - Math.sin(beat) * 0.32, 0, 0.76 + sway * 0.48);
        leftForearmRef.current.rotation.set(-0.82, 0, Math.sin(beat * 2) * 0.34);
        rightForearmRef.current.rotation.set(-0.82, 0, -Math.sin(beat * 2) * 0.34);
      }
    }

    if (leftLegRef.current && rightLegRef.current && leftKneeRef.current && rightKneeRef.current) {
      const stepL = Math.max(0, Math.sin(beat));
      const stepR = Math.max(0, -Math.sin(beat));
      leftLegRef.current.rotation.set(-0.12 - stepL * 0.22, 0, -0.045);
      rightLegRef.current.rotation.set(-0.12 - stepR * 0.22, 0, 0.045);
      leftKneeRef.current.rotation.set(0.20 + stepL * 0.36, 0, 0);
      rightKneeRef.current.rotation.set(0.20 + stepR * 0.36, 0, 0);
    }

    if (faceMatRef.current) {
      const cyc = (t + cfg.phase * 1.7) % 5.4;
      let expr: PgFaceExpression = 'radiant_smile';
      if (cyc > 4.95) expr = 'soft_blink';
      else if (cyc > 3.55 && cyc < 4.15) expr = 'wink_flirt';
      else if (cyc > 1.8 && cyc < 2.4) expr = 'talk_small';
      const tex = kit.pgFaceTextures[expr];
      if (faceMatRef.current.map !== tex) {
        faceMatRef.current.map = tex;
        faceMatRef.current.needsUpdate = true;
      }
    }
  });

  const skinColor = '#f6ceb6';

  return (
    <group
      ref={rootRef}
      position={cfg.position}
      rotation={[0, -Math.PI / 2, 0]}
      scale={0.98}
      name={cfg.id}
    >
      {/* Root Pelvis / Hip Pivot */}
      <group ref={hipRef} position={[0, 0.90, 0]}>
        <group ref={torsoRef} position={[0, 0.0, 0]}>
          {/* Blender-Sculpted Hourglass Torso */}
          <mesh geometry={kit.torsoGeo} position={[0, 0.0, 0]} castShadow receiveShadow>
            <meshStandardMaterial map={bikiniTex} roughness={0.44} metalness={0.03} />
          </mesh>

          {/* 3D Sculpted Triangle Halter Bikini Cups + Center Gold Ring + Halter Neck Straps (Photo 4!) */}
          <mesh geometry={kit.bikiniCupL} position={[-0.056, 0.285, 0.095]} castShadow>
            <meshPhysicalMaterial color={cfg.bikiniHex} roughness={0.34} sheen={0.45} sheenColor={cfg.trimHex} />
          </mesh>
          <mesh geometry={kit.bikiniCupR} position={[0.056, 0.285, 0.095]} castShadow>
            <meshPhysicalMaterial color={cfg.bikiniHex} roughness={0.34} sheen={0.45} sheenColor={cfg.trimHex} />
          </mesh>
          {/* Metallic gold bikini center clasp ring */}
          <mesh position={[0, 0.278, 0.118]}>
            <torusGeometry args={[0.009, 0.0028, 8, 16]} />
            <meshStandardMaterial color="#f6d365" metalness={0.92} roughness={0.18} envMap={env} />
          </mesh>
          {/* 3D slender halter neck straps climbing from cup peaks around neck */}
          {([-1, 1] as const).map((s) => (
            <mesh
              key={`strap-${s}`}
              position={[s * 0.048, 0.398, 0.070]}
              rotation={[-0.38, 0, s * 0.14]}
            >
              <cylinderGeometry args={[0.0045, 0.0045, 0.165, 8]} />
              <meshStandardMaterial color={cfg.bikiniHex} roughness={0.40} />
            </mesh>
          ))}

          {/* 3D Sheer Asymmetric Knotted Runway Hip-Wrap Sarong & Side Hip Knot (Photo 4!) */}
          <mesh geometry={kit.bikiniSarong} position={[0, -0.025, -0.004]} castShadow>
            <meshPhysicalMaterial
              color={cfg.sarongHex}
              roughness={0.42}
              transparent
              opacity={0.78}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Cute knotted side hip bow + fluttering ribbon tails */}
          <group position={[0.148, 0.042, 0.025]} rotation={[0, 0.25, -0.18]}>
            <mesh>
              <sphereGeometry args={[0.019, 12, 10]} />
              <meshStandardMaterial color={cfg.trimHex} roughness={0.38} />
            </mesh>
            <mesh position={[0.008, -0.068, 0.008]} rotation={[0.15, 0, -0.20]}>
              <boxGeometry args={[0.014, 0.125, 0.004]} />
              <meshStandardMaterial color={cfg.trimHex} roughness={0.40} />
            </mesh>
            <mesh position={[-0.006, -0.075, -0.006]} rotation={[-0.12, 0, 0.16]}>
              <boxGeometry args={[0.014, 0.135, 0.004]} />
              <meshStandardMaterial color={cfg.bikiniHex} roughness={0.40} />
            </mesh>
          </group>

          {/* Slender Sculpted Neck */}
          <mesh position={[0, 0.485, 0.004]} castShadow>
            <cylinderGeometry args={[0.036, 0.044, 0.105, 18]} />
            <meshStandardMaterial color={skinColor} roughness={0.46} />
          </mesh>

          {/* Realistic Sculpted Beauty Head + Distinct Runway Hairstyle + Plush Curved Bunny Ears */}
          <group ref={headRef} position={[0, 0.618, 0.010]}>
            <mesh geometry={kit.headGeo} castShadow>
              <meshStandardMaterial
                ref={faceMatRef}
                map={kit.pgFaceTextures.radiant_smile}
                roughness={0.42}
                metalness={0.02}
              />
            </mesh>
            {/* Delicate sculpted ears */}
            {([-1, 1] as const).map((s) => (
              <mesh key={`pg-ear-${s}`} position={[s * 0.082, -0.008, -0.006]} scale={[0.42, 0.85, 0.56]}>
                <sphereGeometry args={[0.018, 10, 8]} />
                <meshStandardMaterial color={skinColor} roughness={0.46} />
              </mesh>
            ))}

            {/* Hair Crown Cap + Parted Side Framing Strands + Flowing Runway Curls */}
            <mesh position={[0, 0.024, -0.016]} scale={[1.06, 1.04, 1.07]} castShadow>
              <sphereGeometry args={[0.094, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
              <meshStandardMaterial color={cfg.hairHex} roughness={0.30} metalness={0.16} envMap={env} />
            </mesh>
            {/* Soft face-framing bangs sweeping around temples */}
            {([-1, 1] as const).map((s) => (
              <mesh
                key={`bang-${s}`}
                position={[s * 0.068, 0.026, 0.056]}
                rotation={[0.14, s * 0.35, s * -0.22]}
                scale={[0.55, 1.35, 0.45]}
              >
                <sphereGeometry args={[0.036, 12, 10]} />
                <meshStandardMaterial color={cfg.hairHex} roughness={0.32} metalness={0.14} />
              </mesh>
            ))}
            {kit.hairCurls.map((curl, idx) => (
              <mesh
                key={idx}
                geometry={curl.geo}
                position={curl.pos}
                scale={
                  cfg.hairStyle === 'honey_curls'
                    ? [1.18, 1.06, 1.18]
                    : cfg.hairStyle === 'sleek_long'
                      ? [0.90, 1.12, 0.90]
                      : [1.0, 1.0, 1.0]
                }
                castShadow
              >
                <meshStandardMaterial color={cfg.hairHex} roughness={0.30} metalness={0.18} envMap={env} />
              </mesh>
            ))}

            {/* Bunny Ears Satin Headband + Curved Plush Sculpted Bunny Ears ("đeo tai thỏ") */}
            <mesh position={[0, 0.048, 0.002]} rotation={[0.14, 0, 0]}>
              <torusGeometry args={[0.096, 0.011, 10, 26, Math.PI]} />
              <meshStandardMaterial color={cfg.bikiniHex} roughness={0.32} />
            </mesh>
            <group ref={earLRef} position={[-0.048, 0.122, -0.004]} rotation={[0, 0, 0.18]}>
              <mesh geometry={kit.bunnyEarGeo} castShadow>
                <meshStandardMaterial color="#ffffff" roughness={0.56} />
              </mesh>
              <mesh geometry={kit.bunnyEarGeo} position={[0, 0.018, 0.006]} scale={[0.58, 0.76, 0.50]}>
                <meshStandardMaterial color={cfg.earInnerHex} roughness={0.48} />
              </mesh>
            </group>
            <group ref={earRRef} position={[0.048, 0.122, -0.004]} rotation={[0, 0, -0.18]}>
              <mesh geometry={kit.bunnyEarGeo} castShadow>
                <meshStandardMaterial color="#ffffff" roughness={0.56} />
              </mesh>
              <mesh geometry={kit.bunnyEarGeo} position={[0, 0.018, 0.006]} scale={[0.58, 0.76, 0.50]}>
                <meshStandardMaterial color={cfg.earInnerHex} roughness={0.48} />
              </mesh>
            </group>
          </group>

          {/* Anatomically Tapered Bare Arms + Delicate Hands + Cheerleader Paper Pom-Poms */}
          <group ref={leftArmRef} position={[-0.148, 0.398, 0.002]}>
            <mesh geometry={kit.armGeos.upperArm} castShadow>
              <meshStandardMaterial color={skinColor} roughness={0.46} />
            </mesh>
            <group ref={leftForearmRef} position={[0, -0.245, 0]}>
              <mesh geometry={kit.armGeos.forearm} castShadow>
                <meshStandardMaterial color={skinColor} roughness={0.46} />
              </mesh>
              <group position={[0, -0.228, 0]}>
                <SculptedFemaleHand skinColor={skinColor} />
                <group position={[0, -0.045, 0.02]}>
                  <PaperPomPom colorA={cfg.pomHexA} colorB={cfg.pomHexB} />
                </group>
              </group>
            </group>
          </group>

          <group ref={rightArmRef} position={[0.148, 0.398, 0.002]}>
            <mesh geometry={kit.armGeos.upperArm} castShadow>
              <meshStandardMaterial color={skinColor} roughness={0.46} />
            </mesh>
            <group ref={rightForearmRef} position={[0, -0.245, 0]}>
              <mesh geometry={kit.armGeos.forearm} castShadow>
                <meshStandardMaterial color={skinColor} roughness={0.46} />
              </mesh>
              <group position={[0, -0.228, 0]}>
                <SculptedFemaleHand skinColor={skinColor} />
                <group position={[0, -0.045, 0.02]}>
                  <PaperPomPom colorA={cfg.pomHexA} colorB={cfg.pomHexB} />
                </group>
              </group>
            </group>
          </group>
        </group>

        {/* Long Slender Bare Thighs + Blender-Sculpted Patent Knee-High Stiletto Boots ("đi bốt cao") */}
        {([-1, 1] as const).map((side) => {
          const isLeft = side === -1;
          return (
            <group
              key={`pg-leg-${side}`}
              ref={isLeft ? leftLegRef : rightLegRef}
              position={[side * 0.082, -0.018, 0]}
            >
              <mesh geometry={kit.thighGeo} position={[0, 0, 0]} castShadow>
                <meshStandardMaterial color={skinColor} roughness={0.44} />
              </mesh>
              {/* Subtle rounded knee joint cap */}
              <mesh position={[0, -0.425, 0.006]}>
                <sphereGeometry args={[0.044, 14, 12]} />
                <meshStandardMaterial color={skinColor} roughness={0.44} />
              </mesh>
              <group ref={isLeft ? leftKneeRef : rightKneeRef} position={[0, -0.43, 0]}>
                {/* Glossy patent knee-high boot shaft */}
                <mesh geometry={kit.bootShaftGeo} position={[0, 0, 0]} castShadow>
                  <meshPhysicalMaterial
                    color={cfg.bootHex}
                    roughness={0.14}
                    metalness={0.16}
                    clearcoat={0.95}
                    envMap={env}
                  />
                </mesh>
                {/* Matching bikini-color top boot collar trim */}
                <mesh position={[0, 0.012, 0]}>
                  <cylinderGeometry args={[0.056, 0.054, 0.026, 20]} />
                  <meshStandardMaterial color={cfg.bikiniHex} roughness={0.34} />
                </mesh>
                {/* Sculpted arched pointed-toe stiletto boot foot + stiletto heel */}
                <group position={[0, -0.402, 0.008]}>
                  <mesh geometry={kit.stilettoFootGeo} castShadow>
                    <meshPhysicalMaterial
                      color={cfg.bootHex}
                      roughness={0.14}
                      metalness={0.16}
                      clearcoat={0.95}
                      envMap={env}
                    />
                  </mesh>
                  <mesh position={[0, -0.036, -0.032]}>
                    <cylinderGeometry args={[0.009, 0.0055, 0.068, 10]} />
                    <meshStandardMaterial color="#181b22" roughness={0.22} metalness={0.75} envMap={env} />
                  </mesh>
                </group>
              </group>
            </group>
          );
        })}
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 3. CLICKABLE VINFAST FEMALE SALES CONSULTANT NPC — EXACT MATCH TO PHOTO 3!
//    (Fitted white button-down blouse, VinFast nametag, high-waisted navy-black pencil skirt,
//     sleek low chignon bun, pearl stud earrings, red wrist bracelet, pointed-toe black pumps w/ gold clasp)
// ---------------------------------------------------------------------------

function VinFastSalesLadyNpc({
  kit,
  env
}: {
  kit: SharedFemaleSculptKit;
  env: THREE.Texture;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const rightForearmRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const leftForearmRef = useRef<THREE.Group>(null);
  const faceMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const [hovered, setHovered] = useState(false);

  const cottonBump = useMemo(getSharedCottonWeaveBump, []);
  const blouseTex = useMemo(createSalesLadyBlouseTexture, []);
  const nametagTex = useMemo(createVinFastNametagTexture, []);
  const faceTextures = useMemo(createSalesLadyFaceTextures, []);

  const salesId = 'vinfast_sales_lady';
  const simRef = useRef({
    x: VINFAST_SALESMAN_POS.x as number,
    z: VINFAST_SALESMAN_POS.z as number,
    rotY: VINFAST_SALESMAN_POS.rotY as number,
    phase: 'idle' as 'idle' | 'stagger_sway' | 'kneel_collapse' | 'stagger_fall_still' | 'getting_up',
    phaseStart: 0,
    phaseEnd: 0,
    knockVx: 0,
    knockVz: 0,
    hitCount: 0,
    staggerDir: 1,
    fallSoundPlayed: false,
    groundPose: 'curl_up' as NpcGroundPose
  });

  useEffect(() => {
    LIVE_NPC_COLLIDERS.set('vinfast-salesman', {
      x: VINFAST_SALESMAN_POS.x,
      z: VINFAST_SALESMAN_POS.z,
      radius: 0.36,
      isStaff: true
    });
    return () => {
      LIVE_NPC_COLLIDERS.delete('vinfast-salesman');
      if (liveCombatBus.activeNpcId === salesId) {
        liveCombatBus.activeNpcId = null;
        useGameStore.getState().setActiveAngryNpcId(null);
      }
      if (useGameStore.getState().nearbyFightableNpcId === salesId) {
        useGameStore.getState().setNearbyFightableNpcId(null);
      }
      blouseTex.dispose();
      nametagTex.dispose();
      Object.values(faceTextures).forEach((tx) => tx.dispose());
    };
  }, [blouseTex, nametagTex, faceTextures]);

  useEffect(() => {
    if (hovered) {
      document.body.style.cursor = 'pointer';
    }
    return () => {
      if (hovered) document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const nowMs = performance.now();
    const sim = simRef.current;
    const store = useGameStore.getState();
    if (isNpcSuppressedAt(sim.x, sim.z)) {
      if (rootRef.current && rootRef.current.visible) rootRef.current.visible = false;
      LIVE_NPC_COLLIDERS.delete('vinfast-salesman');
      if (store.nearbyFightableNpcId === salesId) {
        store.setNearbyFightableNpcId(null);
      }
      if (liveCombatBus.activeNpcId === salesId) {
        liveCombatBus.activeNpcId = null;
        store.setActiveAngryNpcId(null);
      }
      return;
    }
    if (rootRef.current && !rootRef.current.visible) rootRef.current.visible = true;
    const [px, , pz] = store.playerPosition;
    const dxP = px - sim.x;
    const dzP = pz - sim.z;
    const distP = Math.hypot(dxP, dzP);
    const isDowned =
      sim.phase === 'kneel_collapse' || sim.phase === 'stagger_fall_still' || sim.phase === 'getting_up';
    const isFallenOnFloor =
      sim.phase === 'getting_up' ||
      (sim.phase === 'kneel_collapse' && t - sim.phaseStart >= 3.05) ||
      (sim.phase === 'stagger_fall_still' && t - sim.phaseStart >= 1.15);

    // Publish fightable status when player approaches VinFast saleswoman:
    // Keep combat buttons visible through staggers/knockback until the NPC actually falls down onto the floor!
    const isFightingMe = store.activeAngryNpcId === salesId;
    const hasAnyScooterKey =
      store.hasVinFastKey || store.hasAllVinFastKeys || Boolean(store.vinFastPurchasedColor);
    const canOfferFight =
      !hasAnyScooterKey &&
      store.carBoardingState === 'outside' &&
      !store.isRidingScooter &&
      !store.isMirrorMode &&
      !store.isCharacterView &&
      !store.isVinFastModalOpen &&
      store.shopliftPhase === 'none' &&
      !isFallenOnFloor &&
      distP < (isFightingMe ? 2.15 : 1.32);

    if (canOfferFight) {
      if (!isDowned && store.nearbyFightableNpcId !== salesId) {
        store.setNearbyFightableNpcId(salesId);
      }
      if (isFightingMe) {
        liveCombatBus.activeNpcId = salesId;
        liveCombatBus.targetX = sim.x;
        liveCombatBus.targetZ = sim.z;
      } else if (liveCombatBus.activeNpcId === salesId) {
        liveCombatBus.activeNpcId = null;
      }
    } else {
      if (store.nearbyFightableNpcId === salesId) {
        store.setNearbyFightableNpcId(null);
      }
      if (liveCombatBus.activeNpcId === salesId || store.activeAngryNpcId === salesId) {
        if (liveCombatBus.activeNpcId === salesId) liveCombatBus.activeNpcId = null;
        if (store.activeAngryNpcId === salesId) store.setActiveAngryNpcId(null);
      }
    }

    // Receive incoming combat strike (Đấm / Đá / Tát / Lên gối)
    if (
      !isDowned &&
      liveCombatBus.attackSeq > liveCombatBus.consumedImpactSeq &&
      liveCombatBus.attackMove !== null &&
      nowMs - liveCombatBus.attackStartedAtMs >= 135 &&
      nowMs - liveCombatBus.attackStartedAtMs <= 460 &&
      (liveCombatBus.attackTargetNpcId === salesId || liveCombatBus.activeNpcId === salesId) &&
      distP < 3.4
    ) {
      liveCombatBus.consumedImpactSeq = liveCombatBus.attackSeq;
      const move = liveCombatBus.attackMove;
      sim.hitCount += 1;
      sim.staggerDir = sim.hitCount % 2 === 0 ? 1 : -1;
      const awayX = distP > 0.001 ? -dxP / distP : 0;
      const awayZ = distP > 0.001 ? -dzP / distP : 1;

      if (move === 'kick') soundManager.playKickHit();
      else if (move === 'slap') soundManager.playSlapHit();
      else if (move === 'knee') soundManager.playKneeStrike();
      else soundManager.playPunchHit();

      if (sim.hitCount >= 2 || move === 'knee') {
        // Knockdown! Drops the Master VinFast Key Bundle onto the showroom floor; combat buttons remain until floor fall!
        if (!liveScooterState.keyBundleDropped && !liveScooterState.keyBundleCollected && !store.hasAllVinFastKeys) {
          spawnDroppedVinFastKeyBundle(sim.x, sim.z, awayX, awayZ);
          soundManager.playKeyDrop();
          store.setVinFastKeyBundleDropped(true);
          store.setToast('Chùm chìa khóa xe máy VinFast đã rơi xuống sàn! Tiến lại gần để cúi nhặt.');
        }
        sim.hitCount = 0;
        sim.fallSoundPlayed = false;
        sim.groundPose = pickRandomGroundPose(sim.groundPose);
        if (move === 'knee') {
          sim.knockVx = awayX * 1.4;
          sim.knockVz = awayZ * 1.4;
          sim.phase = 'kneel_collapse';
          sim.phaseStart = t;
          sim.phaseEnd = t + 11.5;
        } else {
          sim.knockVx = awayX * 3.4;
          sim.knockVz = awayZ * 3.4;
          sim.phase = 'stagger_fall_still';
          sim.phaseStart = t;
          sim.phaseEnd = t + 10.5;
        }
        soundManager.playStaffSmallScream(3);
      } else {
        sim.knockVx = awayX * 2.8;
        sim.knockVz = awayZ * 2.8;
        sim.phase = 'stagger_sway';
        sim.phaseStart = t;
        sim.phaseEnd = t + 1.25;
        soundManager.playStaffSmallScream(1);
        if (!store.hasAllVinFastKeys && !liveScooterState.keyBundleDropped) {
          store.setToast('Đánh ngã nhân viên bán xe máy để làm rơi chùm chìa khóa VinFast!');
        }
      }
    }

    if (sim.phase === 'kneel_collapse' && !sim.fallSoundPlayed && t - sim.phaseStart >= 3.05) {
      sim.fallSoundPlayed = true;
      soundManager.playFloorFall();
      if (liveCombatBus.activeNpcId === salesId) liveCombatBus.activeNpcId = null;
      if (store.activeAngryNpcId === salesId) store.setActiveAngryNpcId(null);
      if (store.nearbyFightableNpcId === salesId) store.setNearbyFightableNpcId(null);
    } else if (sim.phase === 'stagger_fall_still' && !sim.fallSoundPlayed && t - sim.phaseStart >= 1.15) {
      sim.fallSoundPlayed = true;
      soundManager.playFloorFall();
      if (liveCombatBus.activeNpcId === salesId) liveCombatBus.activeNpcId = null;
      if (store.activeAngryNpcId === salesId) store.setActiveAngryNpcId(null);
      if (store.nearbyFightableNpcId === salesId) store.setNearbyFightableNpcId(null);
    }

    // Transitions
    if (sim.phase === 'stagger_sway' && t >= sim.phaseEnd) {
      sim.phase = 'idle';
    } else if ((sim.phase === 'kneel_collapse' || sim.phase === 'stagger_fall_still') && t >= sim.phaseEnd) {
      sim.phase = 'getting_up';
      sim.phaseStart = t;
      sim.phaseEnd = t + 1.2;
    } else if (sim.phase === 'getting_up' && t >= sim.phaseEnd) {
      sim.phase = 'idle';
    }

    if (Math.abs(sim.knockVx) > 0.02 || Math.abs(sim.knockVz) > 0.02) {
      const [nx, nz] = resolveObstacleCollision(sim.x + sim.knockVx * dt, sim.z + sim.knockVz * dt, 0.34);
      sim.x = nx;
      sim.z = nz;
      const damp = Math.exp(-5.0 * dt);
      sim.knockVx *= damp;
      sim.knockVz *= damp;
    } else if (sim.phase === 'idle') {
      sim.x = THREE.MathUtils.damp(sim.x, VINFAST_SALESMAN_POS.x, 3.0, dt);
      sim.z = THREE.MathUtils.damp(sim.z, VINFAST_SALESMAN_POS.z, 3.0, dt);
    }

    if (isDowned) {
      LIVE_NPC_COLLIDERS.delete('vinfast-salesman');
    } else {
      LIVE_NPC_COLLIDERS.set('vinfast-salesman', { x: sim.x, z: sim.z, radius: 0.36, isStaff: true });
    }

    let rootY = 0.01;
    let rootPitch = 0;
    let rootRoll = 0;

    if (sim.phase === 'kneel_collapse') {
      const el = t - sim.phaseStart;
      if (el < 3.0) {
        const dropEase = 1 - Math.pow(1 - THREE.MathUtils.clamp(el / 0.36, 0, 1), 3);
        rootY = THREE.MathUtils.lerp(0.01, -0.34, dropEase);
        if (torsoRef.current) torsoRef.current.rotation.set(0.58 * dropEase, 0, Math.sin(el * 15) * 0.04);
        if (headRef.current) headRef.current.rotation.set(0.42 * dropEase, 0, 0);
        if (rightArmRef.current && leftArmRef.current) {
          rightArmRef.current.rotation.set(-0.78 * dropEase, 0, 0.25);
          leftArmRef.current.rotation.set(-0.78 * dropEase, 0, -0.25);
        }
      } else {
        const fallEase = THREE.MathUtils.clamp((el - 3.0) / 0.44, 0, 1);
        const gp = computeNpcGroundPose(sim.groundPose, Math.max(0, el - 3.0), sim.staggerDir, 0.01);
        rootY = THREE.MathUtils.lerp(-0.34, gp.rootY, fallEase);
        rootPitch = THREE.MathUtils.lerp(0.06, gp.rootPitch, fallEase);
        rootRoll = THREE.MathUtils.lerp(0, gp.rootRoll, fallEase);
        if (torsoRef.current) torsoRef.current.rotation.set(gp.torsoPitch * fallEase, gp.torsoYaw * fallEase, gp.torsoRoll * fallEase);
        if (headRef.current) headRef.current.rotation.set(gp.headPitch * fallEase, gp.headYaw * fallEase, gp.headRoll * fallEase);
        if (leftArmRef.current && rightArmRef.current) {
          leftArmRef.current.rotation.set(gp.armPitchL * fallEase, 0, gp.armRollL * fallEase);
          rightArmRef.current.rotation.set(gp.armPitchR * fallEase, 0, gp.armRollR * fallEase);
        }
        if (leftForearmRef.current && rightForearmRef.current) {
          leftForearmRef.current.rotation.set(gp.elbowPitchL * fallEase, 0, 0);
          rightForearmRef.current.rotation.set(gp.elbowPitchR * fallEase, 0, 0);
        }
      }
    } else if (sim.phase === 'stagger_fall_still') {
      const el = t - sim.phaseStart;
      if (el < 1.15) {
        const wobble = Math.sin(el * 11) * 0.32;
        rootPitch = -0.18 - (el / 1.15) * 0.24;
        rootRoll = wobble * 0.4;
        if (torsoRef.current) torsoRef.current.rotation.set(-0.26, 0, wobble);
      } else {
        const fallEase = THREE.MathUtils.clamp((el - 1.15) / 0.38, 0, 1);
        const gp = computeNpcGroundPose(sim.groundPose, Math.max(0, el - 1.15), sim.staggerDir, 0.01);
        rootY = THREE.MathUtils.lerp(0.01, gp.rootY, fallEase);
        rootPitch = THREE.MathUtils.lerp(-0.42, gp.rootPitch, fallEase);
        rootRoll = THREE.MathUtils.lerp(sim.staggerDir * 0.12, gp.rootRoll, fallEase);
        if (torsoRef.current) torsoRef.current.rotation.set(gp.torsoPitch * fallEase, gp.torsoYaw * fallEase, gp.torsoRoll * fallEase);
        if (headRef.current) headRef.current.rotation.set(gp.headPitch * fallEase, gp.headYaw * fallEase, gp.headRoll * fallEase);
        if (leftArmRef.current && rightArmRef.current) {
          leftArmRef.current.rotation.set(gp.armPitchL * fallEase, 0, gp.armRollL * fallEase);
          rightArmRef.current.rotation.set(gp.armPitchR * fallEase, 0, gp.armRollR * fallEase);
        }
        if (leftForearmRef.current && rightForearmRef.current) {
          leftForearmRef.current.rotation.set(gp.elbowPitchL * fallEase, 0, 0);
          rightForearmRef.current.rotation.set(gp.elbowPitchR * fallEase, 0, 0);
        }
      }
    } else if (sim.phase === 'stagger_sway') {
      const u = THREE.MathUtils.clamp((t - sim.phaseStart) / 1.25, 0, 1);
      const rec = Math.sin(u * Math.PI);
      if (torsoRef.current) torsoRef.current.rotation.set(-0.24 * rec, -sim.staggerDir * 0.32 * rec, sim.staggerDir * 0.18 * rec);
      if (headRef.current) headRef.current.rotation.set(-0.15 * rec, -sim.staggerDir * 0.55 * rec, 0);
      if (rightArmRef.current && rightForearmRef.current) {
        rightArmRef.current.rotation.set(-1.62, 0, 0.18);
        rightForearmRef.current.rotation.set(-1.65, 0, 0);
      }
    } else if (sim.phase === 'getting_up') {
      const u = THREE.MathUtils.clamp((t - sim.phaseStart) / 1.2, 0, 1);
      rootY = THREE.MathUtils.lerp(0.22, 0.01, u);
      rootPitch = THREE.MathUtils.lerp(-Math.PI / 2 + 0.06, 0, u);
    } else {
      // Poised, graceful showroom hostess breathing & welcoming presentation gesture
      if (torsoRef.current) {
        torsoRef.current.rotation.set(0, Math.sin(t * 0.65) * 0.05, Math.sin(t * 0.65) * 0.018);
      }
      if (headRef.current) {
        headRef.current.rotation.set(Math.sin(t * 1.1) * 0.03, Math.sin(t * 0.8) * 0.14, 0);
      }
      if (rightArmRef.current && rightForearmRef.current) {
        rightArmRef.current.rotation.set(-0.24 + Math.sin(t * 1.25) * 0.06, 0, -0.22);
        rightForearmRef.current.rotation.set(-0.62 + Math.sin(t * 1.25) * 0.08, 0, -0.14);
      }
      if (leftArmRef.current && leftForearmRef.current) {
        leftArmRef.current.rotation.set(-0.08, 0, 0.14);
        leftForearmRef.current.rotation.set(-0.26, 0, -0.06);
      }
    }

    if (rootRef.current) {
      rootRef.current.position.set(sim.x, rootY, sim.z);
      rootRef.current.rotation.set(rootPitch, sim.rotY, rootRoll);
    }

    if (faceMatRef.current) {
      const cyc = t % 5.8;
      let expr: SalesLadyExpression = 'warm_smile';
      if (cyc > 5.45) expr = 'soft_blink';
      else if (cyc > 2.2 && cyc < 3.0) expr = 'gentle_talk';
      const tex = faceTextures[expr];
      if (faceMatRef.current.map !== tex) {
        faceMatRef.current.map = tex;
        faceMatRef.current.needsUpdate = true;
      }
    }
  });

  const handleOpenModal = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    useGameStore.getState().openVinFastModal();
  };

  const skinColor = '#f8d5c2';
  const blouseWhite = '#f9fbfe';
  const skirtNavy = '#111624';

  return (
    <group
      ref={rootRef}
      position={[VINFAST_SALESMAN_POS.x, 0.01, VINFAST_SALESMAN_POS.z]}
      rotation={[0, VINFAST_SALESMAN_POS.rotY, 0]}
      scale={[1.02, 1.02, 1.02]}
      name="vinfastSalesConsultantNpc"
      onClick={handleOpenModal}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
    >
      {/* Subtle floor interaction halo ring */}
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.36, 0.46, 28]} />
        <meshBasicMaterial
          color={hovered ? '#38bdf8' : '#facc15'}
          transparent
          opacity={hovered ? 0.92 : 0.64}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* === 1. SLENDER BARE LEGS & BLACK PATENT POINTED-TOE STILETTOS WITH GOLD DOUBLE-B CLASP (PHOTO 3!) === */}
      {([-1, 1] as const).map((side) => (
        <group
          key={`sales-leg-${side}`}
          position={[side * 0.068, 0.885, side === 1 ? 0.025 : -0.012]}
          rotation={[side === 1 ? -0.04 : 0.03, side * -0.04, 0]}
        >
          {/* Sculpted upper thigh tucked seamlessly inside the fitted pencil skirt */}
          <mesh geometry={kit.thighGeo} castShadow>
            <meshStandardMaterial color={skinColor} roughness={0.44} />
          </mesh>
          {/* Knee joint & long slender bare calf tapering cleanly to ankle */}
          <group position={[0, -0.415, 0]}>
            <mesh geometry={kit.bareCalfGeo} castShadow receiveShadow>
              <meshStandardMaterial color={skinColor} roughness={0.44} />
            </mesh>
            {/* Pointed-toe Black Patent Stiletto Pump + Metallic Gold Double-B Buckle (Exact Photo 3!) */}
            <group position={[0, -0.398, 0.008]}>
              <mesh geometry={kit.stilettoFootGeo} castShadow>
                <meshPhysicalMaterial
                  color="#0f1117"
                  roughness={0.10}
                  metalness={0.20}
                  clearcoat={1.0}
                  envMap={env}
                />
              </mesh>
              {/* Low-cut skin instep glimpse inside pump */}
              <mesh position={[0, -0.008, 0.022]} scale={[0.72, 0.55, 1.15]}>
                <sphereGeometry args={[0.026, 12, 10]} />
                <meshStandardMaterial color={skinColor} roughness={0.44} />
              </mesh>
              {/* Metallic Gold Double-B Decorative Buckle Ornament on Pointed Vamp */}
              <group position={[0, -0.025, 0.088]} rotation={[0.45, 0, 0]}>
                <mesh position={[-0.008, 0, 0]}>
                  <torusGeometry args={[0.008, 0.0024, 8, 16]} />
                  <meshStandardMaterial color="#f2c95d" metalness={0.96} roughness={0.14} envMap={env} />
                </mesh>
                <mesh position={[0.008, 0, 0]}>
                  <torusGeometry args={[0.008, 0.0024, 8, 16]} />
                  <meshStandardMaterial color="#f2c95d" metalness={0.96} roughness={0.14} envMap={env} />
                </mesh>
              </group>
              {/* Slender black stiletto heel */}
              <mesh position={[0, -0.036, -0.032]}>
                <cylinderGeometry args={[0.0085, 0.0052, 0.068, 10]} />
                <meshStandardMaterial color="#12141a" roughness={0.22} metalness={0.65} />
              </mesh>
            </group>
          </group>
        </group>
      ))}

      {/* === 2. HIGH-WAISTED NAVY-BLACK KNEE-LENGTH PENCIL SKIRT + FITTED WHITE OFFICE BLOUSE (PHOTO 3!) === */}
      <group ref={torsoRef} position={[0, 0.885, 0]}>
        {/* Sculpted Curve-Hugging Knee-Length Navy-Black Pencil Skirt */}
        <mesh geometry={kit.pencilSkirtGeo} position={[0, -0.068, -0.004]} castShadow receiveShadow>
          <meshStandardMaterial
            color={skirtNavy}
            bumpMap={cottonBump}
            bumpScale={0.004}
            roughness={0.66}
            metalness={0.04}
          />
        </mesh>

        {/* Fitted Crisp White Button-Down Blouse over Sculpted Female Hourglass Torso */}
        <mesh geometry={kit.torsoGeo} position={[0, 0.0, 0]} castShadow receiveShadow>
          <meshStandardMaterial
            map={blouseTex}
            bumpMap={cottonBump}
            bumpScale={0.003}
            roughness={0.48}
          />
        </mesh>

        {/* 3D Folded White Blouse Collar Framing Her Slender Neck */}
        <mesh position={[0, 0.436, -0.004]} rotation={[0.12, 0, 0]}>
          <cylinderGeometry args={[0.048, 0.056, 0.038, 20, 1, true, Math.PI * 0.28, Math.PI * 1.44]} />
          <meshStandardMaterial color="#ffffff" roughness={0.42} side={THREE.DoubleSide} />
        </mesh>

        {/* Brushed Silver-Gold VinFast Staff Nametag Pinned on Upper-Left Chest (Photo 3!) */}
        <mesh position={[0.062, 0.348, 0.118]} rotation={[-0.14, 0.24, 0]}>
          <boxGeometry args={[0.054, 0.020, 0.005]} />
          <meshStandardMaterial
            map={nametagTex}
            metalness={0.62}
            roughness={0.24}
            envMap={env}
          />
        </mesh>

        {/* Fitted White Long-Sleeve Arms + Buttoned Cuffs + Delicate Hands + Red Beaded Bracelet (Photo 3!) */}
        {([-1, 1] as const).map((side) => {
          const isLeft = side === 1;
          return (
            <group
              key={`sales-arm-${side}`}
              ref={isLeft ? leftArmRef : rightArmRef}
              position={[side * 0.148, 0.398, 0.002]}
              rotation={[-0.12, 0, side * 0.14]}
            >
              <mesh geometry={kit.armGeos.sleeveUpper} castShadow>
                <meshStandardMaterial
                  color={blouseWhite}
                  bumpMap={cottonBump}
                  bumpScale={0.003}
                  roughness={0.48}
                />
              </mesh>
              <group ref={isLeft ? leftForearmRef : rightForearmRef} position={[0, -0.245, 0]}>
                <mesh geometry={kit.armGeos.sleeveForearm} castShadow>
                  <meshStandardMaterial
                    color={blouseWhite}
                    bumpMap={cottonBump}
                    bumpScale={0.003}
                    roughness={0.48}
                  />
                </mesh>
                {/* Crisp white tailored cuff + tiny cuff button */}
                <mesh position={[0, -0.208, 0]}>
                  <cylinderGeometry args={[0.025, 0.026, 0.026, 16]} />
                  <meshStandardMaterial color="#ffffff" roughness={0.40} />
                </mesh>
                {/* Delicate feminine hand (+ crimson beaded bracelet on right wrist like Photo 3!) */}
                <group position={[0, -0.228, 0]}>
                  <SculptedFemaleHand
                    skinColor={skinColor}
                    ringColor={side === -1 ? '#b91c1c' : undefined}
                  />
                </group>
              </group>
            </group>
          );
        })}

        {/* === 3. SLENDER NECK, PORCELAIN BEAUTY HEAD, PEARL EARRINGS & SLEEK LOW CHIGNON BUN (PHOTO 3!) === */}
        <mesh position={[0, 0.486, 0.004]} castShadow>
          <cylinderGeometry args={[0.036, 0.044, 0.102, 18]} />
          <meshStandardMaterial color={skinColor} roughness={0.46} />
        </mesh>

        <group ref={headRef} position={[0, 0.618, 0.010]}>
          <mesh geometry={kit.headGeo} castShadow receiveShadow>
            <meshStandardMaterial
              ref={faceMatRef}
              map={faceTextures.warm_smile}
              roughness={0.42}
              metalness={0.02}
            />
          </mesh>

          {/* Sculpted Ears + Tiny Luminous Pearl Stud Earrings (Photo 3!) */}
          {([-1, 1] as const).map((s) => (
            <group key={`sales-ear-${s}`} position={[s * 0.083, -0.010, -0.006]}>
              <mesh scale={[0.42, 0.85, 0.56]}>
                <sphereGeometry args={[0.018, 10, 8]} />
                <meshStandardMaterial color={skinColor} roughness={0.46} />
              </mesh>
              <mesh position={[s * 0.006, -0.014, 0.006]}>
                <sphereGeometry args={[0.0052, 10, 8]} />
                <meshPhysicalMaterial color="#fffdf8" roughness={0.12} metalness={0.1} clearcoat={1.0} envMap={env} />
              </mesh>
            </group>
          ))}

          {/* Sleek Parted Jet-Black Hair Swept Smoothly into a Neat Low Chignon Bun (Exact Photo 3!) */}
          <mesh position={[0, 0.022, -0.015]} scale={[1.05, 1.03, 1.06]} castShadow>
            <sphereGeometry args={[0.094, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.64]} />
            <meshStandardMaterial color="#141316" roughness={0.28} metalness={0.18} envMap={env} />
          </mesh>
          {/* Smooth back hairline wrap sweeping toward nape */}
          <mesh position={[0, -0.016, -0.056]} scale={[0.96, 0.82, 0.65]} castShadow>
            <sphereGeometry args={[0.078, 18, 14]} />
            <meshStandardMaterial color="#141316" roughness={0.28} metalness={0.18} />
          </mesh>
          {/* Neat Low Sculpted Chignon Hair Bun at Back-Lower Nape (Photo 3!) */}
          <mesh position={[0, -0.030, -0.108]} scale={[1.06, 0.88, 0.86]} castShadow>
            <sphereGeometry args={[0.044, 18, 14]} />
            <meshStandardMaterial color="#121114" roughness={0.26} metalness={0.20} envMap={env} />
          </mesh>
          {/* Soft side-parted temple hair sweeps framing her cheeks */}
          <mesh position={[-0.062, 0.042, 0.056]} rotation={[0.12, -0.35, 0.34]} scale={[0.55, 1.25, 0.42]}>
            <sphereGeometry args={[0.036, 12, 10]} />
            <meshStandardMaterial color="#161519" roughness={0.28} metalness={0.16} />
          </mesh>
          <mesh position={[0.062, 0.042, 0.056]} rotation={[0.12, 0.35, -0.34]} scale={[0.55, 1.25, 0.42]}>
            <sphereGeometry args={[0.036, 12, 10]} />
            <meshStandardMaterial color="#161519" roughness={0.28} metalness={0.16} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 4. COMPLETE VINFAST ELECTRIC MOTORBIKE SHOWROOM PAVILION
// ---------------------------------------------------------------------------

let _sharedVinFastFemaleKit: SharedFemaleSculptKit | null = null;

export function VinFastShowroom({
  env,
  isActiveZone = true
}: {
  env: THREE.Texture;
  isActiveZone?: boolean;
}) {
  const purchasedColor = useGameStore((s) => s.vinFastPurchasedColor);
  const plateNumber = useGameStore((s) => s.vinFastPlateNumber);
  const vinFastUnlocked = useGameStore((s) => s.vinFastUnlocked);
  const isRidingScooter = useGameStore((s) => s.isRidingScooter);
  const isInCar = useGameStore((s) => s.carBoardingState !== 'outside');

  const marqueeTex = useMemo(createVinFastMarqueeTexture, []);
  const skylineTex = useMemo(createVinFastCenterSkylineTexture, []);
  const leftBannerTex = useMemo(() => createVinFastSideBannerTexture('left'), []);
  const rightBannerTex = useMemo(() => createVinFastSideBannerTexture('right'), []);
  const stripeTex = useMemo(createDiagonalStripeTexture, []);

  // Shared Blender-sculpted VinFast Evo Grand geometry kit (shared across all 5 scooters!)
  const scooterKit = useMemo(createScooterGeometryKit, []);

  // Shared high-detail sculpted female anatomy & wardrobe kit (reused across Hyundai & VinFast PGs!)
  const femaleKit = useMemo<SharedFemaleSculptKit>(() => {
    if (_sharedVinFastFemaleKit) return _sharedVinFastFemaleKit;
    const armGeos = buildSculptedFemaleArmGeometries();
    markSharedGpuAsset(armGeos.upperArm);
    markSharedGpuAsset(armGeos.forearm);
    markSharedGpuAsset(armGeos.sleeveUpper);
    markSharedGpuAsset(armGeos.sleeveForearm);

    _sharedVinFastFemaleKit = {
      headGeo: buildPgRealisticBeautyHeadGeometry(),
      pgFaceTextures: createPgBeautyExpressionTextures(),
      torsoGeo: buildPgHourglassTorsoGeometry(),
      thighGeo: buildPgSculptedThighGeometry(),
      bootShaftGeo: buildKneeHighBootShaftGeometry(),
      bareCalfGeo: markSharedGpuAsset(buildSculptedBareCalfGeometry()),
      stilettoFootGeo: markSharedGpuAsset(buildSculptedStilettoFootGeometry()),
      armGeos,
      bikiniCupL: markSharedGpuAsset(buildSculptedBikiniCupGeometry(-1)),
      bikiniCupR: markSharedGpuAsset(buildSculptedBikiniCupGeometry(1)),
      bikiniSarong: markSharedGpuAsset(buildSculptedBikiniSarongGeometry()),
      bunnyEarGeo: markSharedGpuAsset(buildSculptedBunnyEarGeometry()),
      pencilSkirtGeo: markSharedGpuAsset(buildSculptedPencilSkirtGeometry()),
      hairCurls: [
        {
          geo: buildPgWavyCurlTubeGeometry(0.36, 0.022, 0.018, 0.014, 1.8, 0.5, -0.028, -0.018),
          pos: [-0.082, 0.035, -0.018] as [number, number, number]
        },
        {
          geo: buildPgWavyCurlTubeGeometry(0.36, 0.022, 0.018, 0.014, 1.8, 1.4, 0.028, -0.018),
          pos: [0.082, 0.035, -0.018] as [number, number, number]
        },
        {
          geo: buildPgWavyCurlTubeGeometry(0.40, 0.026, 0.020, 0.016, 2.0, 2.2, -0.022, -0.028),
          pos: [-0.052, 0.032, -0.072] as [number, number, number]
        },
        {
          geo: buildPgWavyCurlTubeGeometry(0.42, 0.028, 0.022, 0.016, 2.1, 3.1, 0.0, -0.032),
          pos: [0.0, 0.034, -0.082] as [number, number, number]
        },
        {
          geo: buildPgWavyCurlTubeGeometry(0.40, 0.026, 0.020, 0.016, 2.0, 4.0, 0.022, -0.028),
          pos: [0.052, 0.032, -0.072] as [number, number, number]
        }
      ]
    };
    return _sharedVinFastFemaleKit;
  }, []);

  const stagePhotoTex = useMemo(() => getSharedPhotoTexture(PHOTO_ASSETS.vinfastStage), []);

  useEffect(() => {
    return () => {
      marqueeTex.dispose();
      skylineTex.dispose();
      leftBannerTex.dispose();
      rightBannerTex.dispose();
      stripeTex.dispose();
      scooterKit.dispose();
      // femaleKit is a shared singleton reused across showrooms (never disposed on zone switch)
    };
  }, [marqueeTex, skylineTex, leftBannerTex, rightBannerTex, stripeTex, scooterKit]);

  const cx = VINFAST_SHOWROOM_CENTER.x;

  return (
    <group name="vinFastMotorbikeShowroom">
      {/* === ARCHITECTURAL STAGE & PAVILION BACKDROP (East Grand Avenue at X=46.6, Z=0, facing West -X) === */}
      <group position={[cx, 0, VINFAST_SHOWROOM_CENTER.z]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 0.07, 0]} receiveShadow>
          <boxGeometry args={[11.6, 0.14, 4.0]} />
          <meshStandardMaterial color="#3c424c" roughness={0.48} metalness={0.18} />
        </mesh>
        <mesh position={[0, 0.07, -2.01]}>
          <boxGeometry args={[11.62, 0.05, 0.04]} />
          <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.6} />
        </mesh>

        {/* Full-Width Real VinFast Dual-Scooter Stage Photo Backdrop framed in bright metallic grey */}
        <mesh position={[0, 1.98, 1.72]} castShadow receiveShadow>
          <boxGeometry args={[11.2, 3.74, 0.38]} />
          <meshStandardMaterial color="#b4beca" roughness={0.24} metalness={0.82} />
        </mesh>
        <mesh position={[0, 1.98, 1.51]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[10.76, 3.50]} />
          <meshStandardMaterial
            map={stagePhotoTex}
            color="#ebebeb"
            emissive="#ffffff"
            emissiveMap={stagePhotoTex}
            emissiveIntensity={0.20}
            roughness={0.34}
            metalness={0.04}
          />
        </mesh>
        {/* Sleek illuminated vertical blue LED accent bars framing left & right edges */}
        {([-5.46, 5.46] as const).map((ex) => (
          <mesh key={`vf-edge-led-${ex}`} position={[ex, 1.98, 1.50]}>
            <boxGeometry args={[0.08, 3.56, 0.06]} />
            <meshStandardMaterial color="#60a5fa" emissive="#2563eb" emissiveIntensity={1.6} />
          </mesh>
        ))}

        <mesh position={[0, 0.29, 0.37]} castShadow receiveShadow>
          <boxGeometry args={[2.55, 0.30, 1.32]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.25} metalness={0.1} />
        </mesh>
        <mesh position={[0, 0.445, 0.37]}>
          <boxGeometry args={[2.58, 0.025, 1.35]} />
          <meshStandardMaterial color="#38bdf8" emissive="#2563eb" emissiveIntensity={0.95} />
        </mesh>

        <mesh position={[0, 4.22, 1.38]} castShadow>
          <boxGeometry args={[11.6, 0.88, 1.15]} />
          <meshStandardMaterial color="#aeb8c4" roughness={0.24} metalness={0.82} />
        </mesh>

        <group position={[0, 4.22, 0.78]}>
          <mesh>
            <boxGeometry args={[5.72, 0.84, 0.10]} />
            <meshStandardMaterial color="#ffffff" emissive="#e0f2fe" emissiveIntensity={2.1} />
          </mesh>
          <mesh position={[0, 0, -0.056]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[5.48, 0.72]} />
            <meshStandardMaterial
              map={marqueeTex}
              emissive="#ffffff"
              emissiveMap={marqueeTex}
              emissiveIntensity={0.42}
              roughness={0.2}
            />
          </mesh>
        </group>

        {([-4.1, -2.0, 0, 2.0, 4.1] as const).map((lx) => (
          <mesh key={`vf-lamp-${lx}`} position={[lx, 3.74, 0.92]}>
            <cylinderGeometry args={[0.09, 0.12, 0.14, 12]} />
            <meshStandardMaterial color="#fffbeb" emissive="#fff3c4" emissiveIntensity={2.8} />
          </mesh>
        ))}

        {([-5.35, -2.82, 2.82, 5.35] as const).map((px, idx) => (
          <group key={`vf-planter-${idx}`} position={[px, 0.14, 1.15]}>
            <mesh position={[0, 0.26, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.62, 0.52, 0.56]} />
              <meshStandardMaterial color="#f1f5f9" roughness={0.55} />
            </mesh>
            {/* Dark black organic potting soil bed directly under plant stems */}
            <mesh position={[0, 0.518, 0]} receiveShadow>
              <boxGeometry args={[0.54, 0.036, 0.48]} />
              <meshStandardMaterial color="#17110c" roughness={0.96} />
            </mesh>
            {[0, 1, 2, 3, 4].map((bi) => {
              const bx = Math.sin(bi * 1.4) * 0.14;
              const bz = Math.cos(bi * 1.4) * 0.12;
              return (
                <group key={bi}>
                  <mesh position={[bx * 0.7, 0.58, bz * 0.7]}>
                    <cylinderGeometry args={[0.014, 0.022, 0.14, 6]} />
                    <meshStandardMaterial color="#4a3525" roughness={0.86} />
                  </mesh>
                  <mesh
                    position={[bx, 0.72 + (bi % 2) * 0.13, bz]}
                    scale={[0.23, 0.34, 0.23]}
                  >
                    <dodecahedronGeometry args={[1, 0]} />
                    <meshStandardMaterial color={bi % 2 === 0 ? '#1f7a3e' : '#2e9e52'} roughness={0.72} />
                  </mesh>
                </group>
              );
            })}
          </group>
        ))}
      </group>

      {/* Scooter display plinths aligned directly beneath each world-space VinFast scooter */}
      {VINFAST_SCOOTER_SPECS.filter((s) => !s.isCenterHero).map((s) => (
        <mesh key={`plinth-${s.id}`} position={[s.homeX, 0.15, s.homeZ]} receiveShadow>
          <cylinderGeometry args={[0.88, 0.94, 0.04, 24]} />
          <meshStandardMaterial color={s.plinthHex} roughness={0.34} metalness={0.08} />
        </mesh>
      ))}

      {/* === 5 BLENDER-SCULPTED VINFAST EVO GRAND ELECTRIC SCOOTERS === */}
      {VINFAST_SCOOTER_SPECS.map((spec) => {
        const isOwned = purchasedColor === spec.id;
        return (
          <VinFastScooterMesh
            key={spec.id}
            spec={spec}
            kit={scooterKit}
            env={env}
            isOwned={isOwned}
            plateNumber={isOwned ? plateNumber : null}
            isUnlocked={isOwned && vinFastUnlocked}
            isRiding={isOwned && isRidingScooter}
          />
        );
      })}

      {/* === 3D TUMBLING DEBRIS & DUST PUFF WHEN SCOOTER HITS PROPS OR OBSTACLES === */}
      <ScooterCrashDebrisEffect />

      {/* === 3D DROPPED VINFAST MASTER KEY BUNDLE ON SHOWROOM FLOOR === */}
      <DroppedVinFastKeyBundle />

      {/* === 3 BLENDER-SCULPTED BIKINI PG DANCERS & FEMALE SALES CONSULTANT (KEEP MOUNTED FOR ZERO STUTTER) === */}
      <group visible={isActiveZone && !isInCar}>
        {VINFAST_BIKINI_PGS.map((cfg) => (
          <VinFastBikiniPgGirl key={cfg.id} cfg={cfg} kit={femaleKit} env={env} />
        ))}
        <VinFastSalesLadyNpc kit={femaleKit} env={env} />
      </group>
    </group>
  );
}

function DroppedVinFastKeyBundle() {
  const groupRef = useRef<THREE.Group>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const keyDropped = useGameStore((s) => s.vinFastKeyBundleDropped);
  const hasAll = useGameStore((s) => s.hasAllVinFastKeys);

  useFrame((state, rawDelta) => {
    const grp = groupRef.current;
    if (!grp) return;
    if (!liveScooterState.keyBundleDropped || liveScooterState.keyBundleCollected) {
      grp.visible = false;
      return;
    }
    grp.visible = true;
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;

    if (
      liveScooterState.keyBundleY > 0.042 ||
      Math.abs(liveScooterState.keyBundleVx) > 0.03 ||
      Math.abs(liveScooterState.keyBundleVz) > 0.03
    ) {
      liveScooterState.keyBundleVy -= 15.5 * dt;
      liveScooterState.keyBundleX += liveScooterState.keyBundleVx * dt;
      liveScooterState.keyBundleZ += liveScooterState.keyBundleVz * dt;
      liveScooterState.keyBundleY += liveScooterState.keyBundleVy * dt;
      liveScooterState.keyBundleSpin += dt * 11.0;

      if (liveScooterState.keyBundleY <= 0.042) {
        liveScooterState.keyBundleY = 0.042;
        if (Math.abs(liveScooterState.keyBundleVy) > 0.65) {
          liveScooterState.keyBundleVy = -liveScooterState.keyBundleVy * 0.34;
          liveScooterState.keyBundleVx *= 0.55;
          liveScooterState.keyBundleVz *= 0.55;
        } else {
          liveScooterState.keyBundleVy = 0;
          liveScooterState.keyBundleVx *= Math.exp(-9.0 * dt);
          liveScooterState.keyBundleVz *= Math.exp(-9.0 * dt);
        }
      }
    }

    grp.position.set(
      liveScooterState.keyBundleX,
      liveScooterState.keyBundleY,
      liveScooterState.keyBundleZ
    );
    grp.rotation.set(0, liveScooterState.keyBundleSpin, 0);

    if (ringMatRef.current) {
      ringMatRef.current.opacity = 0.45 + 0.35 * Math.sin(t * 5.2);
    }
  });

  if (!keyDropped || hasAll) return null;

  const fobColors = ['#d92b3a', '#3b82f6', '#22c55e', '#facc15', '#f8fafc'];

  return (
    <group ref={groupRef} name="droppedVinFastKeyBundle" userData={{ occlusionExempt: true }}>
      {/* Glowing floor pickup ring */}
      <mesh position={[0, -0.028, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.20, 0.28, 28]} />
        <meshBasicMaterial
          ref={ringMatRef}
          color="#facc15"
          transparent
          opacity={0.75}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Metallic split keyring */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.042, 0.008, 10, 22]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.94} roughness={0.14} />
      </mesh>
      {/* 5 fanned colorful VinFast smart key fobs */}
      {fobColors.map((hex, i) => {
        const ang = (i / fobColors.length) * Math.PI * 2;
        return (
          <group key={hex} rotation={[0, ang, 0]}>
            <mesh position={[0.09, 0.005, 0]} castShadow>
              <boxGeometry args={[0.095, 0.020, 0.048]} />
              <meshStandardMaterial color={hex} roughness={0.28} metalness={0.35} />
            </mesh>
            <mesh position={[0.145, 0.004, 0]}>
              <boxGeometry args={[0.042, 0.008, 0.016]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.92} roughness={0.18} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

const DEBRIS_COUNT = 24;

function ScooterCrashDebrisEffect() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const lastSeqRef = useRef(0);
  const activeTimeRef = useRef(99);
  const originRef = useRef({ x: 0, z: 0 });
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const particles = useMemo(
    () =>
      Array.from({ length: DEBRIS_COUNT }, (_, i) => {
        const ang = (i / DEBRIS_COUNT) * Math.PI * 2 + (i % 3) * 0.28;
        const spd = 1.4 + ((i * 37) % 10) * 0.26;
        return {
          vx: Math.cos(ang) * spd,
          vy: 1.9 + ((i * 23) % 7) * 0.34,
          vz: Math.sin(ang) * spd,
          rx: ((i * 19) % 9) - 4,
          ry: ((i * 31) % 9) - 4,
          rz: ((i * 13) % 9) - 4,
          sx: 0.045 + ((i * 11) % 5) * 0.014,
          sy: 0.032 + ((i * 17) % 4) * 0.012,
          sz: 0.055 + ((i * 7) % 5) * 0.015,
        };
      }),
    []
  );

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (liveScooterState.crashEventSeq !== lastSeqRef.current) {
      lastSeqRef.current = liveScooterState.crashEventSeq;
      activeTimeRef.current = 0;
      originRef.current.x = liveScooterState.crashImpactX;
      originRef.current.z = liveScooterState.crashImpactZ;
    }

    const mesh = meshRef.current;
    const ring = ringRef.current;
    const ringMat = ringMatRef.current;
    if (!mesh) return;

    const t = activeTimeRef.current;
    if (t >= 1.35) {
      if (mesh.visible) mesh.visible = false;
      if (ring && ring.visible) ring.visible = false;
      return;
    }

    activeTimeRef.current = t + dt;
    mesh.visible = true;
    const ox = originRef.current.x;
    const oz = originRef.current.z;
    const fade = Math.max(0, 1 - t / 1.35);

    for (let i = 0; i < DEBRIS_COUNT; i++) {
      const p = particles[i];
      const px = ox + p.vx * t * 0.82;
      const py = Math.max(0.03, 0.46 + p.vy * t - 4.9 * t * t);
      const pz = oz + p.vz * t * 0.82;
      dummy.position.set(px, py, pz);
      dummy.rotation.set(p.rx * t, p.ry * t, p.rz * t);
      const s = Math.max(0.001, fade);
      dummy.scale.set(p.sx * s, p.sy * s, p.sz * s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;

    if (ring && ringMat) {
      const ringProgress = Math.min(1, t / 0.52);
      ring.visible = ringProgress < 1;
      ring.position.set(ox, 0.06, oz);
      const rScale = 0.25 + ringProgress * 1.45;
      ring.scale.set(rScale, rScale, 1);
      ringMat.opacity = (1 - ringProgress) * 0.58;
    }
  });

  return (
    <group name="scooter-crash-debris">
      <instancedMesh ref={meshRef} args={[undefined, undefined, DEBRIS_COUNT]} visible={false} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#e6dfd3" roughness={0.62} metalness={0.18} />
      </instancedMesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.38, 0.62, 24]} />
        <meshBasicMaterial ref={ringMatRef} color="#f5ede0" transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}
