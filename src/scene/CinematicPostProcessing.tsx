import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { useGameStore } from '../store/useGameStore';
import { liveShopLightingAtmosphere } from './MallCinematicShopLighting';

/**
 * Single Fused Mobile-60FPS Final Post-Processing Shader:
 *  1. ACES Filmic Tone Mapping (exposure: 1.05) directly on the linear HDR + Bloom buffer
 *     (eliminates the need for a separate Three.js `OutputPass` full-screen blit!).
 *  2. Teal-and-Amber Cinematic Color Grading (cool cyan-teal shadows + warm golden-amber
 *     highlights with skin-tone saturation preservation).
 *  3. Subtle Anamorphic Optical Vignette.
 *  4. Fast exact Linear -> sRGB output encoding.
 */
const FusedTealAmberVignetteShader = {
  name: 'FusedTealAmberVignetteShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uExposure: { value: 1.05 },
    uTealShadowStrength: { value: 0.14 },
    uAmberHighlightStrength: { value: 0.13 },
    uVignette: { value: 0.16 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uExposure;
    uniform float uTealShadowStrength;
    uniform float uAmberHighlightStrength;
    uniform float uVignette;
    varying vec2 vUv;

    // Academy RRT + ODT fitted ACES Filmic curve (Stephen Hill fit matching THREE.ACESFilmicToneMapping)
    vec3 RRTAndODTFit(vec3 v) {
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return a / b;
    }

    vec3 acesFilmicToneMap(vec3 color) {
      const mat3 ACESInputMat = mat3(
        0.59719, 0.07600, 0.02840,
        0.35458, 0.90834, 0.13383,
        0.04823, 0.01566, 0.83777
      );
      const mat3 ACESOutputMat = mat3(
         1.60475, -0.10208, -0.00327,
        -0.53108,  1.10813, -0.07276,
        -0.07367, -0.00605,  1.07602
      );
      color = ACESInputMat * color;
      color = RRTAndODTFit(color);
      color = ACESOutputMat * color;
      return clamp(color, 0.0, 1.0);
    }

    vec3 linearToSrgb(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);

      // 1. ACES Filmic Tone Mapping @ exposure 1.05 + Linear-to-sRGB
      vec3 linearCol = max(texel.rgb, vec3(0.0)) * (uExposure / 0.6);
      vec3 col = linearToSrgb(acesFilmicToneMap(linearCol));

      // 2. Teal-and-Amber Cinematic Split-Toning (skin-safe luma pivot)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 tealShadow = vec3(0.89, 0.99, 1.07);
      vec3 amberHighlight = vec3(1.06, 1.00, 0.92);
      float shadowMask = (1.0 - smoothstep(0.06, 0.54, luma)) * uTealShadowStrength;
      float highlightMask = smoothstep(0.42, 0.94, luma) * uAmberHighlightStrength;
      col = mix(col, col * tealShadow, shadowMask);
      col = mix(col, col * amberHighlight, highlightMask);

      // Mild cinema S-curve contrast pop
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.07);

      // 3. Subtle Anamorphic Optical Vignette
      vec2 centered = (vUv - 0.5) * vec2(1.08, 0.96);
      float r2 = dot(centered, centered);
      float vig = 1.0 - uVignette * smoothstep(0.14, 0.78, r2);
      col *= vig;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `
};

export function CinematicPostProcessing() {
  const { gl, scene, camera, size } = useThree();
  const lastDimsRef = useRef({ w: 0, h: 0, dpr: 0 });

  const pipeline = useMemo(() => {
    const dpr = Math.min(gl.getPixelRatio(), 1.5); // Cap post-FX buffer DPR at 1.5 for locked 60 FPS mobile fill-rate
    const w = Math.max(1, size.width);
    const h = Math.max(1, size.height);
    const halfW = Math.max(1, Math.floor(w * 0.5));
    const halfH = Math.max(1, Math.floor(h * 0.5));

    // Zero-MSAA HalfFloat offscreen buffer avoids expensive mobile tile-resolve stalls
    const renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(w * dpr)),
      Math.max(1, Math.floor(h * dpr)),
      {
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        depthBuffer: true,
        stencilBuffer: false,
        samples: 0
      }
    );

    const composer = new EffectComposer(gl, renderTarget);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    // Half-Resolution Selective Bloom (threshold: 0.9, strength: 0.3) -> 75% lower fill-rate cost!
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(halfW, halfH), 0.3, 0.45, 0.9);
    composer.addPass(bloomPass);

    // Single Fused ACES (1.05) + Teal-and-Amber + Subtle Vignette final screen pass
    const fusedGradePass = new ShaderPass(FusedTealAmberVignetteShader);
    fusedGradePass.renderToScreen = true;
    composer.addPass(fusedGradePass);

    return { composer, renderTarget, renderPass, bloomPass, fusedGradePass };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl]);

  useEffect(() => {
    const dpr = Math.min(gl.getPixelRatio(), 1.5);
    const w = Math.max(1, size.width);
    const h = Math.max(1, size.height);
    pipeline.composer.setPixelRatio(dpr);
    pipeline.composer.setSize(w, h);
    pipeline.bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    lastDimsRef.current = { w, h, dpr };
  }, [gl, pipeline, size.width, size.height]);

  useEffect(() => {
    return () => {
      pipeline.bloomPass.dispose();
      pipeline.fusedGradePass.dispose();
      pipeline.composer.dispose();
      pipeline.renderTarget.dispose();
    };
  }, [pipeline]);

  useFrame((state, rawDelta) => {
    const dpr = Math.min(state.gl.getPixelRatio(), 1.5);
    const w = Math.max(1, state.size.width);
    const h = Math.max(1, state.size.height);
    const last = lastDimsRef.current;
    if (w !== last.w || h !== last.h || dpr !== last.dpr) {
      pipeline.composer.setPixelRatio(dpr);
      pipeline.composer.setSize(w, h);
      pipeline.bloomPass.resolution.set(
        Math.max(1, Math.floor(w * 0.5)),
        Math.max(1, Math.floor(h * 0.5))
      );
      last.w = w;
      last.h = h;
      last.dpr = dpr;
    }

    // Subtly elevate artistic lamp Glow & Vignette when stepping inside a Shop vs soft daytime corridors!
    const shopBlend = liveShopLightingAtmosphere.shopInteriorBlend;
    pipeline.bloomPass.strength = THREE.MathUtils.lerp(0.26, 0.45, shopBlend);
    pipeline.bloomPass.radius = THREE.MathUtils.lerp(0.42, 0.62, shopBlend);
    pipeline.fusedGradePass.uniforms.uVignette.value = THREE.MathUtils.lerp(0.13, 0.21, shopBlend);

    pipeline.renderPass.scene = state.scene;
    pipeline.renderPass.camera = state.camera;
    pipeline.composer.render(Math.min(rawDelta, 0.1));
  }, 1);

  return null;
}

/**
 * Mounts the lightweight Mobile Cinematic Post-Processing pipeline (Teal-and-Amber + Vignette + Half-Res Bloom)
 * across the 3D Mall, suspending cleanly during Claw multi-viewport scissor pass or full-screen arcade modals.
 */
export function CinematicComposerGate({ isSoftwareGl }: { isSoftwareGl: boolean }) {
  const activeClawZoneId = useGameStore((s) => s.activeClawZoneId);
  const isFishShooterOpen = useGameStore((s) => s.isFishShooterOpen);
  const isBilliardsOpen = useGameStore((s) => s.isBilliardsOpen);
  const activeGunCabinetId = useGameStore((s) => s.activeGunCabinetId);
  const hasConfirmedCharacterSelect = useGameStore((s) => s.hasConfirmedCharacterSelect);

  if (
    isSoftwareGl ||
    !hasConfirmedCharacterSelect ||
    activeClawZoneId !== null ||
    isFishShooterOpen ||
    isBilliardsOpen ||
    activeGunCabinetId !== null
  ) {
    return null;
  }

  return <CinematicPostProcessing />;
}
