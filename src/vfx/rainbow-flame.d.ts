import type * as THREE from 'three';

export interface RainbowFlameOptions {
  size?: number;
  speed?: number;
  duration?: number;
  glowIntensity?: number;
  intensity?: number;
  turbulence?: number;
  wingSpread?: number;
  starIntensity?: number;
  saturation?: number;
  density?: number;
  quality?: 'high' | 'medium' | 'low';
}

export interface RainbowFlameEffect {
  group: THREE.Group;
  elapsed: number;
  finished: boolean;
  phase: string;
  update(deltaSeconds: number): void;
  seek(seconds: number): void;
  reset(): void;
  dispose(opts?: { releaseCache?: boolean }): void;
}

export default function createVFX(options?: RainbowFlameOptions): RainbowFlameEffect;
