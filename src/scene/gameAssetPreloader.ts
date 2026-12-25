import * as THREE from 'three';
import type { FacialExpression } from '../store/useGameStore';
import { PHOTO_ASSETS } from './mallTextures';
import { WINMART_PHOTOS } from './winmartState';
import { preloadExpressionTextures, preloadSafeGLTF } from './safeTextureLoader';
import {
  fetchJsonWithLocalCache,
  prefetchImageBlobToLocalCache,
  warmAllBakedStaticModelsFromLocalCache
} from './staticModelLocalCache';
import { preloadLodAssetManifestAndBinaries } from './lodModelVramManager';
import { soundManager } from '../audio/soundManager';

export interface AssetPreloadProgress {
  percent: number; // 0..90 (final 90..100 is live WebGL scene initialization & first frame commit)
  stageLabel: string;
}

const CHARACTER_EXPRESSION_URLS: Record<FacialExpression, string> = {
  neutral: '/textures/expressions/neutral.png',
  smile: '/textures/expressions/smile.png',
  serious: '/textures/expressions/serious.png',
  surprised: '/textures/expressions/surprised.png',
  shy: '/textures/expressions/shy.png',
  thinking: '/textures/expressions/thinking.png',
  puzzled: '/textures/expressions/puzzled.png',
  sad: '/textures/expressions/sad.png',
  calm: '/textures/expressions/calm.png'
};

const CORE_3D_MODELS: ReadonlyArray<{ url: string; fallback?: string; label: string }> = [
  {
    url: '/models/characters/kjjm/character-studio.glb?v=11',
    fallback: '/models/characters/kjjm/character.glb',
    label: 'Đang tải mô hình 3D nhân vật chính Kjjm về bộ nhớ máy...'
  },
  {
    url: '/models/characters/kjjm/Outfit/wardrobe_pack.glb',
    label: 'Đang tải bộ trang phục 3D vào bộ nhớ tạm...'
  },
  {
    url: '/models/shops/showroom/hyundai_tucson_2025.glb',
    label: 'Đang tải mô hình 3D ô tô Hyundai Tucson 2025...'
  }
];

const EXTRA_POSTER_URLS: readonly string[] = [
  '/textures/character-face.png',
  '/textures/plaza-backdrop.jpg',
  '/assets/Tang1/aistudio/y-nghia-logo-hyundai_c74ba701.jpg',
  '/assets/Tang1/aistudio/IMG_5bc6776f-b1e9-4688-9330-cd3e93cb72aa_1cadf443.jpg',
  '/assets/Tang1/aistudio/hyundai_Tay_Ninh__1__24f2dad9.jpg',
  '/assets/Tang1/aistudio/IMG_47f9d8ad-cc28-46e0-807f-8eaf8df81f97_24f2dad9.jpg',
  '/assets/Tang1/jewelry_boutique/celeb_song_hyekyo_1.jpg',
  '/assets/Tang1/jewelry_boutique/celeb_song_hyekyo_2.jpg',
  '/assets/Tang1/jewelry_boutique/celeb_fan_bingbing_1.jpg',
  '/assets/Tang1/jewelry_boutique/celeb_fan_bingbing_2.jpg',
  '/assets/Tang1/jewelry_boutique/celeb_aishwarya_cannes.jpg',
  '/assets/Tang1/jewelry_boutique/model_jewelry_glamour.jpg',
  '/assets/Tang1/jewelry_boutique/diamond_necklace_hero.jpg',
  '/assets/Tang1/jewelry_boutique/diamond_topaz_necklace.jpg',
  '/assets/Tang1/jewelry_boutique/diamond_on_blue.jpg',
  '/assets/Tang1/jewelry_boutique/emerald_diamond_bracelet.jpg',
  '/assets/Tang1/jewelry_boutique/gold_wedding_rings.jpg',
  '/assets/Tang1/jewelry_boutique/diamond_three_stone_ring.jpg'
];

let preloadSingleton: Promise<void> | null = null;
const progressSubscribers = new Set<(info: AssetPreloadProgress) => void>();
let latestProgress: AssetPreloadProgress = {
  percent: 0,
  stageLabel: 'Đang chuẩn bị tải dữ liệu game về máy...'
};

function broadcastProgress(percent: number, stageLabel: string): void {
  const clamped = Math.max(0, Math.min(90, Math.round(percent)));
  latestProgress = {
    percent: Math.max(latestProgress.percent, clamped),
    stageLabel
  };
  progressSubscribers.forEach((cb) => {
    try {
      cb(latestProgress);
    } catch {
      // ignore subscriber error
    }
  });
}

/**
 * Downloads & caches all fixed game data, pre-generated 3-tier LOD 3D GLB models,
 * character models/expressions, and detailed shop poster images from the server into
 * the device's local temporary IndexedDB + RAM cache, reporting true granular progress 0% -> 90%.
 */
export function preloadAllGameAssetsToLocalCache(
  onProgress: (info: AssetPreloadProgress) => void
): Promise<void> {
  progressSubscribers.add(onProgress);
  onProgress(latestProgress);

  if (preloadSingleton) {
    return preloadSingleton.finally(() => {
      progressSubscribers.delete(onProgress);
    });
  }

  THREE.Cache.enabled = true;

  preloadSingleton = (async () => {
    const emit = (percent: number, stageLabel: string) => {
      broadcastProgress(percent, stageLabel);
    };

    emit(2, 'Đang mở bộ nhớ tạm thiết bị (Local Cache)...');

    // Stage 1: Hydrate previously baked static 3D architectural models, local BGM soundtrack + fixed JSON catalogs (0% -> 12%)
    await Promise.allSettled([
      warmAllBakedStaticModelsFromLocalCache(),
      soundManager.preloadBgmToLocalCache(),
      fetchJsonWithLocalCache('/data/catalog.json'),
      fetchJsonWithLocalCache('/data/npcs.json')
    ]);
    emit(12, 'Đang tải nhạc nền & dữ liệu gian hàng vào bộ nhớ máy...');

    // Stage 2: Download & parse core 3D GLB character/wardrobe models in parallel into local IndexedDB + RAM (12% -> 36%)
    let modelDone = 0;
    await Promise.allSettled(
      CORE_3D_MODELS.map(async (item) => {
        try {
          await preloadSafeGLTF(item.url, item.fallback);
        } catch {
          // Non-fatal; useSafeGLTF handles graceful fallback
        }
        modelDone++;
        emit(
          12 + (modelDone / CORE_3D_MODELS.length) * 24,
          modelDone < CORE_3D_MODELS.length
            ? item.label
            : 'Đang tải trước kho Model 3D đồ vật & cửa hàng (LOD 0-1-2) về máy...'
        );
      })
    );

    // Stage 3: Preload ALL 132 pre-generated 3D .glb LOD assets (LOD0/LOD1/LOD2) into Local IndexedDB (36% -> 58%)
    // Raw .glb binaries stay cached locally and only upload to GPU VRAM dynamically by distance!
    emit(37, 'Đang tải trước kho Model 3D bàn ghế, kệ tủ, máy móc & NPC (LOD 0-1-2)...');
    try {
      await preloadLodAssetManifestAndBinaries((completed, total) => {
        const ratio = completed / Math.max(1, total);
        const pct = 37 + ratio * 21;
        const label =
          ratio < 0.35
            ? `Đang lưu trước Model 3D khối xa LOD 0 về Local (${completed}/${total})...`
            : ratio < 0.72
              ? `Đang lưu trước Model 3D góc cạnh LOD 1 về Local (${completed}/${total})...`
              : `Đang lưu trước Model 3D chi tiết 100% LOD 2 về Local (${completed}/${total})...`;
        emit(pct, label);
      });
    } catch {
      // Non-fatal: individual LOD models retry on-demand
    }

    // Stage 4: Character facial expressions (58% -> 68%)
    emit(59, 'Đang tải biểu cảm khuôn mặt & chất liệu nhân vật...');
    try {
      await preloadExpressionTextures(CHARACTER_EXPRESSION_URLS);
    } catch {
      // Safe fallback handled internally
    }
    emit(68, 'Đang tải hình ảnh chi tiết các Shop & Khu vực siêu thị...');

    // Stage 5: Prefetch all detailed shop posters & fixed mall textures into local IndexedDB (68% -> 90%)
    const uniquePosterUrls = Array.from(
      new Set<string>([
        ...Object.values(PHOTO_ASSETS),
        ...Object.values(WINMART_PHOTOS),
        ...EXTRA_POSTER_URLS
      ])
    );

    const totalPosters = uniquePosterUrls.length;
    let completedPosters = 0;
    const concurrency = 12;
    let cursor = 0;

    const worker = async () => {
      while (cursor < totalPosters) {
        const idx = cursor++;
        const url = uniquePosterUrls[idx];
        try {
          await prefetchImageBlobToLocalCache(url);
        } catch {
          // Continue loading remaining assets smoothly
        }
        completedPosters++;
        const ratio = completedPosters / Math.max(1, totalPosters);
        const pct = 68 + ratio * 22;
        const label =
          ratio < 0.35
            ? 'Đang lưu hình ảnh chi tiết các Shop về máy...'
            : ratio < 0.7
              ? 'Đang đồng bộ chất liệu nội thất & khu vực siêu thị...'
              : 'Đang hoàn tất lưu dữ liệu cố định vào bộ nhớ tạm...';
        emit(pct, label);
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, totalPosters) }, () => worker()));
    emit(90, 'Đang khởi tạo đồ họa 3D AEON MALL...');
  })();

  return preloadSingleton.finally(() => {
    progressSubscribers.delete(onProgress);
  });
}
