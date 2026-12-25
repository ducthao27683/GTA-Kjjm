import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AeonMallWorld } from './scene/AeonMallWorld';
import { NPCStreamManagerHost } from './scene/NPCStreamManager';
import { ShopStaffNpc } from './scene/ShopStaffNpc';
import { useFloorIsolationState } from './scene/MallLodEngine';
import { PlayerCharacter } from './scene/PlayerCharacter';
import { ProtagonistControllerHost } from './scene/ProtagonistController';
import { CameraOcclusionController } from './scene/CameraOcclusionController';
import { CinematicComposerGate } from './scene/CinematicPostProcessing';
import { GpuStreamingSchedulerHost } from './scene/gpuStreamingScheduler';
import {
  GpuMemoryMonitorHost,
  MAX_MOBILE_PIXEL_RATIO
} from './scene/GpuMemoryMonitor';
import {
  PcPerformanceOptimizerHost,
  getGraphicsQualityProfile
} from './scene/pcPerformanceOptimizer';
import { MobileControls } from './components/MobileControls';
import { ShopHUD } from './components/ShopHUD';
import { NpcStylistModal } from './components/NpcStylistModal';
import { VinFastDealershipModal } from './components/VinFastDealershipModal';
import { GtaLoadingScreen } from './components/GtaLoadingScreen';
import { RoyalCharacterSelectOverlay } from './components/RoyalCharacterSelectOverlay';
import { RoyalCharacterSelectStage } from './scene/RoyalCharacterSelectStage';
import {
  registerLogoutCleanup,
  subscribeToAuthChanges,
  syncSessionAndResolveCharacterRoute
} from './auth/authService';
import { preloadAllGameAssetsToLocalCache } from './scene/gameAssetPreloader';
import { bindKtx2RendererSupport, getSharedDracoLoader } from './scene/gltfCompressionRuntime';
import { setGlobalMaxTextureAnisotropy } from './scene/staticModelLocalCache';
import { useGameStore } from './store/useGameStore';
import { soundManager } from './audio/soundManager';

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(
      ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.width = 1;
    canvas.height = 1;
    return /SwiftShader|Software|llvmpipe|softpipe|Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

/**
 * Fires once WebGL has committed its initial rendered frames so the 0%–100%
 * splash screen only fades out after the live 3D mall world is genuinely ready.
 */
function SceneFirstFrameSignal({ onReady }: { onReady: () => void }) {
  const framesRef = useRef(0);
  const doneRef = useRef(false);

  useFrame(() => {
    if (doneRef.current) return;
    framesRef.current += 1;
    if (framesRef.current >= 2) {
      doneRef.current = true;
      onReady();
    }
  });

  return null;
}

/**
 * Staggers secondary 3D scene layers across frames so Frame 0 commits immediately
 * and player controls become responsive with zero startup freeze.
 */
function DeferredMount({ delayMs, children }: { delayMs: number; children: ReactNode }) {
  const [ready, setReady] = useState(delayMs <= 0);
  useEffect(() => {
    if (ready) return;
    const id = window.setTimeout(() => setReady(true), delayMs);
    return () => window.clearTimeout(id);
  }, [delayMs, ready]);
  return ready ? <>{children}</> : null;
}

/**
 * Restores standard gameplay perspective FOV (50°) when transitioning from the Royal Gallery into AEON Mall.
 */
function GameplayCameraFovReset() {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    if (persp.isPerspectiveCamera && persp.fov !== 50) {
      persp.fov = 50;
      persp.updateProjectionMatrix();
    }
  }, [camera]);
  return null;
}

/**
 * Targets crisp HD/Retina rendering (capped at 1.5x DPR to prevent GPU fill-rate
 * stalls on high-density displays) and adapts smoothly down to 1.0x when frame times rise.
 */
function AdaptiveRetinaController({ isSoftwareGl }: { isSoftwareGl: boolean }) {
  const setDpr = useThree((s) => s.setDpr);
  const currentDprRef = useRef<number>(
    isSoftwareGl
      ? 1
      : Math.min(
          window.devicePixelRatio || 1,
          MAX_MOBILE_PIXEL_RATIO,
          getGraphicsQualityProfile().maxDpr
        )
  );
  const ewmaDtRef = useRef<number>(1 / 60);
  const cooldownRef = useRef<number>(1.2);

  useFrame((_, rawDelta) => {
    if (isSoftwareGl) return;
    const dt = Math.min(rawDelta, 0.1);
    ewmaDtRef.current = ewmaDtRef.current * 0.88 + dt * 0.12;
    cooldownRef.current -= dt;
    if (cooldownRef.current > 0) return;

    const prof = getGraphicsQualityProfile();
    const nativeMax = Math.min(
      window.devicePixelRatio || 1,
      MAX_MOBILE_PIXEL_RATIO,
      prof.maxDpr
    );
    const minRetina = prof.minDpr;
    let cur = currentDprRef.current;

    if (cur > nativeMax + 0.02) {
      cur = nativeMax;
      currentDprRef.current = cur;
      setDpr(cur);
      cooldownRef.current = 0.8;
      return;
    }

    if (ewmaDtRef.current > 1 / 46 && cur > minRetina + 0.04) {
      const next = Math.max(minRetina, +(cur - 0.12).toFixed(2));
      currentDprRef.current = next;
      setDpr(next);
      cooldownRef.current = 0.9;
    } else if (ewmaDtRef.current < 1 / 56 && cur < nativeMax - 0.04) {
      const next = Math.min(nativeMax, +(cur + 0.08).toFixed(2));
      currentDprRef.current = next;
      setDpr(next);
      cooldownRef.current = 2.2;
    }
  });

  return null;
}

function Floor1And2MallNpcLayer() {
  const floorIso = useFloorIsolationState();
  // Unmount Floor 1/2 Shop Staff & Shoppers completely when stepped onto Floor 4 or inside an Apartment!
  if (!floorIso.mountLowerMall || !floorIso.mountFloor1Details) return null;
  return (
    <>
      <DeferredMount delayMs={0}>
        <Suspense fallback={null}>
          <ShopStaffNpc />
        </Suspense>
      </DeferredMount>
      <DeferredMount delayMs={0}>
        <Suspense fallback={null}>
          <NPCStreamManagerHost />
        </Suspense>
      </DeferredMount>
    </>
  );
}

export default function App() {
  const loadCatalog = useGameStore((s) => s.loadCatalog);
  const loadNpcs = useGameStore((s) => s.loadNpcs);
  const authUser = useGameStore((s) => s.authUser);
  const isGuestTrialMode = useGameStore((s) => s.isGuestTrialMode);
  const setAuthSessionState = useGameStore((s) => s.setAuthSessionState);
  const resetSessionForLogout = useGameStore((s) => s.resetSessionForLogout);
  const hasConfirmedCharacterSelect = useGameStore((s) => s.hasConfirmedCharacterSelect);
  const isBilliardsOpen = useGameStore((s) => s.isBilliardsOpen);
  const isSoftwareGl = useMemo(detectSoftwareWebGL, []);
  const targetDpr = useMemo<[number, number] | number>(
    () =>
      isSoftwareGl
        ? 1
        : [0.75, Math.min(MAX_MOBILE_PIXEL_RATIO, getGraphicsQualityProfile().maxDpr)],
    [isSoftwareGl]
  );

  const [loadPercent, setLoadPercent] = useState(0);
  const [loadStage, setLoadStage] = useState('Đang mở bộ nhớ tạm & nạp Poster game...');
  const [preloadDone, setPreloadDone] = useState(false);
  const [splashFading, setSplashFading] = useState(false);
  const [gameReady, setGameReady] = useState(false);

  const mountTimeRef = useRef<number>(performance.now());
  const realPercentRef = useRef<number>(4);
  const realStageRef = useRef<string>('Đang mở bộ nhớ tạm thiết bị (Local Cache)...');
  const displayPercentRef = useRef<number>(0);
  const posterReadyRef = useRef<boolean>(false);
  const sceneReadyRef = useRef<boolean>(false);
  const finishTriggeredRef = useRef<boolean>(false);
  const finishTimersRef = useRef<number[]>([]);

  const handlePosterReady = useCallback(() => {
    posterReadyRef.current = true;
  }, []);

  const triggerFadeOutToGame = useCallback(() => {
    if (finishTriggeredRef.current) return;
    finishTriggeredRef.current = true;
    setLoadPercent(100);
    setLoadStage('Sẵn sàng vào AEON MALL!');

    const t1 = window.setTimeout(() => {
      setSplashFading(true);
      const t2 = window.setTimeout(() => {
        setGameReady(true);
        soundManager.ensureBgmStarted();
      }, 240);
      finishTimersRef.current.push(t2);
    }, 120);
    finishTimersRef.current.push(t1);
  }, []);

  const handleSceneFirstFrame = useCallback(() => {
    sceneReadyRef.current = true;
    realPercentRef.current = 100;
  }, []);

  // Lắng nghe onAuthStateChanged để tự động giữ phiên khi tải lại trang + đồng bộ users/{uid} & characters
  useEffect(() => {
    let cancelled = false;
    const unregisterCleanup = registerLogoutCleanup(() => {
      resetSessionForLogout();
    });

    const unsubscribeAuth = subscribeToAuthChanges(async (nextUser) => {
      if (cancelled) return;
      if (!nextUser) {
        setAuthSessionState({
          authUser: null,
          authHydrated: true,
          authBusy: false,
          authScreen: 'login',
          userCharacters: [],
          activeCharacterProfile: null
        });
        return;
      }

      setAuthSessionState({
        authUser: nextUser,
        authHydrated: true,
        authBusy: true,
        isGuestTrialMode: false
      });

      try {
        const { characters, nextScreen } = await syncSessionAndResolveCharacterRoute(nextUser);
        if (cancelled) return;
        setAuthSessionState({
          authUser: nextUser,
          authHydrated: true,
          authBusy: false,
          isGuestTrialMode: false,
          userCharacters: characters,
          authScreen: nextScreen
        });
      } catch {
        if (cancelled) return;
        setAuthSessionState({
          authUser: nextUser,
          authHydrated: true,
          authBusy: false,
          isGuestTrialMode: false,
          userCharacters: [],
          authScreen: 'create_character'
        });
      }
    });

    return () => {
      cancelled = true;
      unregisterCleanup();
      unsubscribeAuth();
    };
  }, [setAuthSessionState, resetSessionForLogout]);

  useEffect(() => {
    soundManager.initAutoUnlock();

    let cancelled = false;

    const runPreload = async () => {
      try {
        await preloadAllGameAssetsToLocalCache(({ percent, stageLabel }) => {
          if (cancelled) return;
          realPercentRef.current = Math.max(realPercentRef.current, percent);
          realStageRef.current = stageLabel;
        });
      } catch {
        // Proceed gracefully even if a single asset timed out
      }

      if (cancelled) return;

      await Promise.allSettled([loadCatalog(), loadNpcs()]);
      if (cancelled) return;

      realPercentRef.current = Math.max(realPercentRef.current, 92);
      realStageRef.current = 'Đang dựng khung hình 3D, NPC & chi tiết các Shop...';
      setPreloadDone(true);
    };

    void runPreload();

    return () => {
      cancelled = true;
      for (const id of finishTimersRef.current) {
        window.clearTimeout(id);
      }
      finishTimersRef.current = [];
    };
  }, [loadCatalog, loadNpcs]);

  // Smooth 0% -> 100% progress presentation guaranteeing the Sim City 3 + Elsa Poster
  // loading screen is always clearly visible (even on fast local IndexedDB cache reloads)
  // while WebGL compiles shaders & mounts shop/NPC layers seamlessly behind the splash.
  useEffect(() => {
    if (gameReady) return;
    const MIN_SPLASH_MS = 1150;
    let rafId = 0;

    const stageLabelForPct = (pct: number): string => {
      if (pct < 24) return 'Đang tải mô hình 3D nhân vật & bộ trang phục...';
      if (pct < 54) return 'Đang tải 100% chi tiết các Shop, tủ kệ & sản phẩm...';
      if (pct < 82) return 'Đang đồng bộ NPC nhân viên, tranh treo tường & decal...';
      if (pct < 98) return 'Đang dựng ánh sáng, đổ bóng & âm thanh AEON MALL...';
      return 'Sẵn sàng vào AEON MALL!';
    };

    const tick = () => {
      const elapsed = performance.now() - mountTimeRef.current;
      // Allow up to 500ms for poster image decode before racing the visual bar
      const posterGate = posterReadyRef.current || elapsed > 500;
      const timeProgress = posterGate ? Math.min(100, (elapsed / MIN_SPLASH_MS) * 100) : Math.min(18, (elapsed / 500) * 18);

      // Visual bar tracks the slower of real loading and smooth minimum showcase pacing
      const cappedTarget = Math.min(realPercentRef.current, timeProgress);
      const nextDisplay = Math.max(
        displayPercentRef.current,
        displayPercentRef.current + (cappedTarget - displayPercentRef.current) * 0.22 + 0.35
      );
      const clampedDisplay = Math.min(cappedTarget, nextDisplay);
      displayPercentRef.current = clampedDisplay;

      const rounded = Math.round(clampedDisplay);
      setLoadPercent(rounded);
      setLoadStage(
        realPercentRef.current < 90 && elapsed > 900
          ? realStageRef.current
          : stageLabelForPct(rounded)
      );

      if (
        sceneReadyRef.current &&
        realPercentRef.current >= 100 &&
        elapsed >= MIN_SPLASH_MS &&
        rounded >= 99
      ) {
        triggerFadeOutToGame();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [gameReady, triggerFadeOutToGame]);

  // Safety fallback if WebGL tab is throttled/backgrounded during initial frame commit
  useEffect(() => {
    if (!preloadDone || gameReady) return;
    const tFallback = window.setTimeout(() => {
      sceneReadyRef.current = true;
      realPercentRef.current = 100;
    }, 2800);
    return () => {
      window.clearTimeout(tFallback);
    };
  }, [preloadDone, gameReady]);

  return (
    <div className="canvas-wrapper">
      {preloadDone && (
        <Canvas
          frameloop={isBilliardsOpen ? 'never' : 'always'}
          shadows={!isSoftwareGl ? 'soft' : false}
          dpr={targetDpr}
          camera={{ position: [0, 2.2, 9.0], fov: 50, near: 0.16, far: 165 }}
          gl={{
            powerPreference: 'high-performance',
            antialias: !isSoftwareGl,
            stencil: false,
            depth: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05
          }}
          onCreated={({ gl }) => {
            gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_MOBILE_PIXEL_RATIO));
            gl.outputColorSpace = THREE.SRGBColorSpace;
            gl.shadowMap.enabled = !isSoftwareGl;
            gl.shadowMap.type = THREE.PCFSoftShadowMap;
            gl.shadowMap.autoUpdate = false;
            gl.shadowMap.needsUpdate = !isSoftwareGl;
            setGlobalMaxTextureAnisotropy(Math.min(4, gl.capabilities.getMaxAnisotropy() || 1));
            getSharedDracoLoader();
            bindKtx2RendererSupport(gl);
            const dom = gl.domElement;
            dom.addEventListener(
              'webglcontextlost',
              (ev) => {
                ev.preventDefault();
              },
              false
            );
          }}
        >
          <color
            attach="background"
            args={[hasConfirmedCharacterSelect ? '#ebe6df' : '#e9eef3']}
          />
          {!hasConfirmedCharacterSelect && (
            <fog attach="fog" args={['#e9eef3', 34.0, 72.0]} />
          )}
          <SceneFirstFrameSignal onReady={handleSceneFirstFrame} />
          <AdaptiveRetinaController isSoftwareGl={isSoftwareGl} />
          <GpuMemoryMonitorHost />
          <GpuStreamingSchedulerHost />
          <PcPerformanceOptimizerHost isSoftwareGl={isSoftwareGl} />
          <CinematicComposerGate isSoftwareGl={isSoftwareGl} />
          {/* Pre-warm AEON MALL 3D ngay khi vào màn chọn nhân vật */}
          <group visible={hasConfirmedCharacterSelect}>
            <Suspense fallback={null}>
              <AeonMallWorld />
            </Suspense>
          </group>
          {!hasConfirmedCharacterSelect ? (
            <Suspense fallback={null}>
              <RoyalCharacterSelectStage />
            </Suspense>
          ) : (
            <>
              <GameplayCameraFovReset />
              <CameraOcclusionController />
              <Suspense fallback={null}>
                <PlayerCharacter />
              </Suspense>
              <ProtagonistControllerHost />
              <Floor1And2MallNpcLayer />
            </>
          )}
        </Canvas>
      )}

      {gameReady && !hasConfirmedCharacterSelect && <RoyalCharacterSelectOverlay />}

      {gameReady && hasConfirmedCharacterSelect && (
        <>
          <MobileControls />
          <ShopHUD />
          <NpcStylistModal />
          <VinFastDealershipModal />
        </>
      )}

      {!gameReady && (
        <GtaLoadingScreen
          percent={loadPercent}
          stageLabel={loadStage}
          fadingOut={splashFading}
          onPosterReady={handlePosterReady}
        />
      )}
    </div>
  );
}
