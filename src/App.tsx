import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AeonMallWorld } from './scene/AeonMallWorld';
import { NpcCharacters } from './scene/NpcCharacters';
import { ShopStaffNpc } from './scene/ShopStaffNpc';
import { PlayerCharacter } from './scene/PlayerCharacter';
import { MobileControls } from './components/MobileControls';
import { ShopHUD } from './components/ShopHUD';
import { NpcStylistModal } from './components/NpcStylistModal';
import { useGameStore } from './store/useGameStore';
import { soundManager } from './audio/soundManager';

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(
      ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    );
    return /SwiftShader|Software|llvmpipe/i.test(renderer);
  } catch {
    return false;
  }
}

/**
 * Targets native iPhone 16 Super Retina XDR resolution (up to 3x DPR, 1179x2556)
 * while gently adapting DPR only if sustained GPU frame times dip, preventing
 * stutter or lag during rapid zoom/pan without sacrificing visual crispness.
 */
function AdaptiveRetinaController({ isSoftwareGl }: { isSoftwareGl: boolean }) {
  const setDpr = useThree((s) => s.setDpr);
  const currentDprRef = useRef<number>(
    isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 3)
  );
  const ewmaDtRef = useRef<number>(1 / 60);
  const cooldownRef = useRef<number>(1.2);

  useFrame((_, rawDelta) => {
    if (isSoftwareGl) return;
    const dt = Math.min(rawDelta, 0.1);
    ewmaDtRef.current = ewmaDtRef.current * 0.92 + dt * 0.08;
    cooldownRef.current -= dt;
    if (cooldownRef.current > 0) return;

    const nativeMax = Math.min(window.devicePixelRatio || 1, 3);
    const minRetina = nativeMax >= 2.5 ? 2.0 : Math.min(nativeMax, 1.5);
    const cur = currentDprRef.current;

    if (ewmaDtRef.current > 1 / 34 && cur > minRetina + 0.05) {
      const next = Math.max(minRetina, +(cur - 0.35).toFixed(2));
      currentDprRef.current = next;
      setDpr(next);
      cooldownRef.current = 1.1;
    } else if (ewmaDtRef.current < 1 / 52 && cur < nativeMax - 0.05) {
      const next = Math.min(nativeMax, +(cur + 0.25).toFixed(2));
      currentDprRef.current = next;
      setDpr(next);
      cooldownRef.current = 1.6;
    }
  });

  return null;
}

export default function App() {
  const loadCatalog = useGameStore((s) => s.loadCatalog);
  const loadNpcs = useGameStore((s) => s.loadNpcs);
  const isSoftwareGl = useMemo(detectSoftwareWebGL, []);
  const targetDpr = useMemo<[number, number] | number>(
    () => (isSoftwareGl ? 1 : [1.5, 3]),
    [isSoftwareGl]
  );

  useEffect(() => {
    soundManager.initAutoUnlock();
    void loadCatalog();
    void loadNpcs();
  }, [loadCatalog, loadNpcs]);

  return (
    <div className="canvas-wrapper">
      <Canvas
        shadows={isSoftwareGl ? false : 'percentage'}
        dpr={targetDpr}
        camera={{ position: [0, 2.2, 9.0], fov: 50, near: 0.1, far: 170 }}
        gl={{
          powerPreference: 'high-performance',
          antialias: !isSoftwareGl,
          stencil: false,
          depth: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05
        }}
      >
        <color attach="background" args={['#f4f1f5']} />
        <fog attach="fog" args={['#eef3f8', 58, 132]} />
        <AdaptiveRetinaController isSoftwareGl={isSoftwareGl} />
        <Suspense fallback={null}>
          <AeonMallWorld />
          <ShopStaffNpc />
          <NpcCharacters />
          <PlayerCharacter />
        </Suspense>
      </Canvas>

      <MobileControls />
      <ShopHUD />
      <NpcStylistModal />
    </div>
  );
}
