import type * as THREE from 'three';

export interface VerdantRestorationOptions {
  size?: number;
  speed?: number;
}

export interface VerdantRestorationEffect {
  group: THREE.Group;
  settings: {
    color: string;
    size: number;
    speed: number;
    density: number;
    detail: number;
  };
  readonly phase: string;
  readonly finished: boolean;
  readonly elapsed: number;
  readonly count: number;
  update(deltaSeconds: number): void;
  prepareRender(viewCamera: THREE.Camera): void;
  setOptions(next?: VerdantRestorationOptions): void;
  setLayer(index?: number): void;
  reset(): void;
  stop(): void;
  dispose(): void;
}

export declare const defaultOptions: { size: number; speed: number };
export default function createVFX(options?: VerdantRestorationOptions): VerdantRestorationEffect;
