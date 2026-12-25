import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * ============================================================================
 * MOBILE GPU PIXEL-RATIO GUARDRAIL & VRAM MEMORY MONITOR (GpuMemoryMonitor.ts)
 * ============================================================================
 * - Enforces `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))`
 *   so 3x/4x mobile Retina displays never blow fill-rate or framebuffer VRAM.
 * - Tracks `renderer.info.memory` (`geometries`, `textures`), shader `programs`,
 *   and `renderer.info.render` (`calls`, `triangles`) across character switches,
 *   2-slot Protagonist LRU evictions, 10-NPC stream recycles, and 14-slot NPC
 *   template LRU evictions to verify zero memory leaks.
 * - Publishes `window.__AEON_GPU_MEMORY__` for instant DevTools inspection and
 *   supports an optional zero-React DOM HUD (`?mem=1` or `toggleOverlay()`).
 */

export const MAX_MOBILE_PIXEL_RATIO = 2;

export function clampMobilePixelRatio(requestedDpr?: number): number {
  const raw =
    requestedDpr ??
    (typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  return Math.max(0.7, Math.min(raw, MAX_MOBILE_PIXEL_RATIO));
}

export function enforceRendererPixelRatioCap(renderer: THREE.WebGLRenderer): number {
  const capped = clampMobilePixelRatio(renderer.getPixelRatio());
  if (renderer.getPixelRatio() > MAX_MOBILE_PIXEL_RATIO) {
    renderer.setPixelRatio(capped);
  }
  return capped;
}

export type GpuMemoryEventKind =
  | 'init'
  | 'heartbeat'
  | 'protagonist_switch'
  | 'protagonist_lru_evict'
  | 'npc_spawn'
  | 'npc_recycle'
  | 'npc_lru_evict'
  | 'manual';

export interface GpuMemorySnapshot {
  timestampMs: number;
  kind: GpuMemoryEventKind;
  detail: string;
  geometries: number;
  textures: number;
  programs: number;
  drawCalls: number;
  triangles: number;
  pixelRatio: number;
}

export type LeakAuditStatus = 'warming_lru' | 'stable_zero_leak' | 'warning_growth';

export interface GpuMemoryAuditReport {
  status: LeakAuditStatus;
  current: GpuMemorySnapshot;
  steadyBaseline: GpuMemorySnapshot | null;
  peakGeometries: number;
  peakTextures: number;
  protagonistSwitches: number;
  protagonistEvictions: number;
  npcRecycles: number;
  npcTemplateEvictions: number;
  geometryDeltaFromSteady: number;
  textureDeltaFromSteady: number;
  recentEvents: ReadonlyArray<GpuMemorySnapshot>;
}

const MAX_RING_HISTORY = 48;

export class GpuMemoryMonitor {
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly history: GpuMemorySnapshot[] = [];
  private steadyBaseline: GpuMemorySnapshot | null = null;

  private peakGeometries = 0;
  private peakTextures = 0;
  private protagonistSwitches = 0;
  private protagonistEvictions = 0;
  private npcRecycles = 0;
  private npcTemplateEvictions = 0;

  private overlayEl: HTMLDivElement | null = null;

  public bindRenderer(renderer: THREE.WebGLRenderer): void {
    this.renderer = renderer;
    const maxCap = clampMobilePixelRatio(
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
    );
    if (renderer.getPixelRatio() > maxCap) {
      renderer.setPixelRatio(maxCap);
    }
    this.recordEvent('init', `pixelRatio<=${MAX_MOBILE_PIXEL_RATIO}`);

    if (typeof window !== 'undefined') {
      const w = window as Window & {
        __AEON_GPU_MEMORY__?: {
          getReport: () => GpuMemoryAuditReport;
          sampleNow: (detail?: string) => GpuMemorySnapshot;
          resetBaseline: () => void;
          toggleOverlay: (force?: boolean) => boolean;
        };
      };
      w.__AEON_GPU_MEMORY__ = {
        getReport: () => this.getReport(),
        sampleNow: (detail = 'manual_probe') => this.recordEvent('manual', detail),
        resetBaseline: () => this.resetSteadyBaseline(),
        toggleOverlay: (force?: boolean) => this.toggleOverlay(force)
      };

      if (window.location.search.includes('mem=1')) {
        this.toggleOverlay(true);
      }
    }
  }

  public recordEvent(kind: GpuMemoryEventKind, detail: string = ''): GpuMemorySnapshot {
    if (kind === 'protagonist_switch') this.protagonistSwitches += 1;
    else if (kind === 'protagonist_lru_evict') this.protagonistEvictions += 1;
    else if (kind === 'npc_recycle') this.npcRecycles += 1;
    else if (kind === 'npc_lru_evict') this.npcTemplateEvictions += 1;

    const gl = this.renderer;
    if (gl) {
      enforceRendererPixelRatioCap(gl);
    }

    const geometries = gl ? gl.info.memory.geometries : 0;
    const textures = gl ? gl.info.memory.textures : 0;
    const programs = gl && gl.info.programs ? gl.info.programs.length : 0;
    const drawCalls = gl ? gl.info.render.calls : 0;
    const triangles = gl ? gl.info.render.triangles : 0;
    const pixelRatio = gl ? gl.getPixelRatio() : 1;

    if (geometries > this.peakGeometries) this.peakGeometries = geometries;
    if (textures > this.peakTextures) this.peakTextures = textures;

    const snap: GpuMemorySnapshot = {
      timestampMs: Math.round(performance.now()),
      kind,
      detail,
      geometries,
      textures,
      programs,
      drawCalls,
      triangles,
      pixelRatio
    };

    this.history.push(snap);
    if (this.history.length > MAX_RING_HISTORY) {
      this.history.shift();
    }

    // Lock in steady-state LRU baseline once caches have warmed (e.g. >= 10 NPC recycles or >= 1 LRU eviction)
    if (
      !this.steadyBaseline &&
      (this.npcTemplateEvictions >= 1 ||
        this.npcRecycles >= 10 ||
        this.protagonistEvictions >= 1 ||
        this.protagonistSwitches >= 3)
    ) {
      this.steadyBaseline = snap;
    }

    if (this.overlayEl) {
      this.renderOverlayText(snap);
    }

    return snap;
  }

  public resetSteadyBaseline(): void {
    this.steadyBaseline = this.recordEvent('manual', 'reset_baseline');
  }

  public getReport(): GpuMemoryAuditReport {
    const current =
      this.history.length > 0
        ? this.history[this.history.length - 1]
        : this.recordEvent('manual', 'report_query');

    const base = this.steadyBaseline;
    const geoDelta = base ? current.geometries - base.geometries : 0;
    const texDelta = base ? current.textures - base.textures : 0;

    // Allow bounded headroom for transient streamed shop/floor LOD chunks while flagging runaway leaks
    let status: LeakAuditStatus = 'warming_lru';
    if (base) {
      status =
        geoDelta <= 48 && texDelta <= 36 ? 'stable_zero_leak' : 'warning_growth';
    }

    return {
      status,
      current,
      steadyBaseline: base,
      peakGeometries: this.peakGeometries,
      peakTextures: this.peakTextures,
      protagonistSwitches: this.protagonistSwitches,
      protagonistEvictions: this.protagonistEvictions,
      npcRecycles: this.npcRecycles,
      npcTemplateEvictions: this.npcTemplateEvictions,
      geometryDeltaFromSteady: geoDelta,
      textureDeltaFromSteady: texDelta,
      recentEvents: this.history.slice()
    };
  }

  public toggleOverlay(force?: boolean): boolean {
    if (typeof document === 'undefined') return false;
    const wantOpen = force ?? this.overlayEl === null;
    if (!wantOpen) {
      if (this.overlayEl && this.overlayEl.parentNode) {
        this.overlayEl.parentNode.removeChild(this.overlayEl);
      }
      this.overlayEl = null;
      return false;
    }
    if (!this.overlayEl) {
      const el = document.createElement('div');
      el.setAttribute('data-testid', 'gpu-memory-monitor-hud');
      Object.assign(el.style, {
        position: 'fixed',
        left: '10px',
        top: '46px',
        zIndex: '90',
        padding: '5px 9px',
        borderRadius: '8px',
        background: 'rgba(15, 23, 42, 0.52)',
        backdropFilter: 'blur(8px)',
        color: '#f8fafc',
        fontFamily: 'monospace',
        fontSize: '10px',
        lineHeight: '1.35',
        pointerEvents: 'none',
        whiteSpace: 'pre'
      });
      document.body.appendChild(el);
      this.overlayEl = el;
      this.recordEvent('manual', 'overlay_enabled');
    }
    return true;
  }

  private renderOverlayText(snap: GpuMemorySnapshot): void {
    if (!this.overlayEl) return;
    const rep = this.getReport();
    this.overlayEl.textContent =
      `GPU Geo:${snap.geometries} Tex:${snap.textures} Prog:${snap.programs} DPR:${snap.pixelRatio.toFixed(2)}\n` +
      `Sw:${rep.protagonistSwitches} NpcRec:${rep.npcRecycles} Evict:${rep.npcTemplateEvictions} [${rep.status}]`;
  }
}

let sharedGpuMemoryMonitor: GpuMemoryMonitor | null = null;

export function getSharedGpuMemoryMonitor(): GpuMemoryMonitor {
  if (!sharedGpuMemoryMonitor) {
    sharedGpuMemoryMonitor = new GpuMemoryMonitor();
  }
  return sharedGpuMemoryMonitor;
}

/**
 * React Three Fiber Host Component (`GpuMemoryMonitorHost`):
 * Enforces `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))` on creation
 * & resize, and samples `renderer.info.memory` every 2.5s with zero per-frame overhead.
 */
export function GpuMemoryMonitorHost(): null {
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    const monitor = getSharedGpuMemoryMonitor();
    gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_MOBILE_PIXEL_RATIO));
    monitor.bindRenderer(gl);

    const onResize = () => {
      if (gl.getPixelRatio() > MAX_MOBILE_PIXEL_RATIO) {
        gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_MOBILE_PIXEL_RATIO));
      }
    };
    window.addEventListener('resize', onResize, { passive: true });

    const intervalId = window.setInterval(() => {
      monitor.recordEvent('heartbeat');
    }, 2500);

    return () => {
      window.removeEventListener('resize', onResize);
      window.clearInterval(intervalId);
    };
  }, [gl]);

  return null;
}
