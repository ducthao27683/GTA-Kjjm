import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { livePlayerTransform } from './characterRefinement';

/**
 * ============================================================================
 * MALL CINEMATIC SHOP LIGHTING, FEATHERED VOLUMETRIC DOMES & LAMP SHADOW FIELD
 * ============================================================================
 * Architectural & Cinematic Lighting Principles:
 *  1. Main Lobby / Corridors: Soft, balanced daytime ceiling illumination (handled in tandem
 *     with `ZoneLightingController.tsx`).
 *  2. Inside Shops: Illumination is dominated by:
 *     - Strong overhead shop ceiling spotlights (`ceiling_spot`)
 *     - Suspended warm-gold pendant dome/funnel lamps (`golden_pendant`)
 *     - Warm-gold (3000K) & crisp-white (5000K) shelf/cabinet display lights (`shelf_cabinet`)
 *  3. Feathered Volumetric Dome Optics:
 *     - View-space Fresnel rim dissolution (`pow(abs(dot(N, V)), 2.55)`) eliminates 100% of
 *       hard outer funnel edges ("làm mờ mạnh viền ngoài của vùng phễu tỏa").
 *     - Dual axial + core boost concentrates luminance toward the dome center & near the
 *       glowing lamp face ("đi vào tâm vòm và gần mặt đèn hơn sẽ sáng mạnh hơn").
 *     - Surrounding Corona Glow halos + atmospheric mist veils create soft cinematic Glow & Fog.
 *  4. Dynamic Lamp-Driven Shadows:
 *     - Pooled real-time shadow-casting `THREE.SpotLight` (1024x1024 PCFSoftShadowMap, penumbra 0.92)
 *       + 3 local companion lights dynamically bind to the active shop's overhead lamps so nearby
 *       3D furniture, merchandise, NPCs, and the protagonist cast live moving shadows.
 *     - Zero-GC `sampleMallLampShadowAndLight()` projects directional dynamic ground shadows
 *       for every NPC and character inside each lamp's cone.
 */

export type ShopLampKind = 'ceiling_spot' | 'golden_pendant' | 'shelf_cabinet';

export interface ShopLampSpec {
  id: string;
  kind: ShopLampKind;
  x: number;
  /** World height of the glowing lamp face / lens */
  y: number;
  /** Ceiling anchor Y (used for pendant suspension cords) */
  ceilingY: number;
  z: number;
  colorHex: string;
  /** Cone vertical reach downward from lamp face */
  coneLength: number;
  /** Cone top radius at lamp face */
  topRadius: number;
  /** Cone spread radius at floor / shelf target */
  bottomRadius: number;
  /** Relative luminous power (1.0 standard .. 1.8 strong ceiling spot) */
  power: number;
  /** Target surface Y for the soft floor/shelf light pool (0.016 floor, ~0.95..1.15 shelf/counter) */
  poolSurfaceY: number;
}

export interface ShopLightRigZone {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  fogTintHex: string;
  fogDensityInside: number;
  ambientDimFactor: number; // How much global corridor daylight dims inside this shop (0.28..0.46)
  mistColorHex: string;
  lamps: ShopLampSpec[];
}

function makeGridLamps(
  prefix: string,
  xs: readonly number[],
  zs: readonly number[],
  opts: {
    kind: ShopLampKind;
    y: number;
    ceilingY?: number;
    colorHex: string;
    coneLength: number;
    topRadius: number;
    bottomRadius: number;
    power: number;
    poolSurfaceY?: number;
  }
): ShopLampSpec[] {
  const list: ShopLampSpec[] = [];
  let idx = 0;
  for (let ix = 0; ix < xs.length; ix++) {
    for (let iz = 0; iz < zs.length; iz++) {
      list.push({
        id: `${prefix}_${idx++}`,
        kind: opts.kind,
        x: xs[ix],
        y: opts.y,
        ceilingY: opts.ceilingY ?? opts.y + 0.04,
        z: zs[iz],
        colorHex: opts.colorHex,
        coneLength: opts.coneLength,
        topRadius: opts.topRadius,
        bottomRadius: opts.bottomRadius,
        power: opts.power,
        poolSurfaceY: opts.poolSurfaceY ?? 0.016
      });
    }
  }
  return list;
}

function makeShelfRowLamps(
  prefix: string,
  coords: ReadonlyArray<[number, number]>,
  opts: {
    y?: number;
    colorHex: string;
    coneLength?: number;
    topRadius?: number;
    bottomRadius?: number;
    power?: number;
    poolSurfaceY?: number;
  }
): ShopLampSpec[] {
  const y = opts.y ?? 2.28;
  return coords.map(([x, z], i) => ({
    id: `${prefix}_shelf_${i}`,
    kind: 'shelf_cabinet',
    x,
    y,
    ceilingY: y + 0.05,
    z,
    colorHex: opts.colorHex,
    coneLength: opts.coneLength ?? 1.55,
    topRadius: opts.topRadius ?? 0.11,
    bottomRadius: opts.bottomRadius ?? 0.82,
    power: opts.power ?? 1.05,
    poolSurfaceY: opts.poolSurfaceY ?? 0.018
  }));
}

/**
 * Complete Architectural Shop Lighting Registry aligned 1:1 with AEON Mall Floor 1 Blueprint Zones.
 */
export const SHOP_CINEMATIC_LIGHT_ZONES: readonly ShopLightRigZone[] = [
  // 1. Ô 1 + Ô 2 — Golden Gate BBQ (X ∈ [-46.5, -13.0], Z ∈ [-53.0, -38.0])
  {
    id: 'o1-2-bbq',
    minX: -46.5,
    maxX: -13.0,
    minZ: -53.0,
    maxZ: -38.0,
    fogTintHex: '#3b2416',
    fogDensityInside: 0.0082,
    ambientDimFactor: 0.30,
    mistColorHex: '#ffbe73',
    lamps: [
      // Strong warm ceiling downlights
      ...makeGridLamps('bbq_ceil', [-43.0, -34.0, -25.0, -17.0], [-50.2, -40.8], {
        kind: 'ceiling_spot',
        y: 4.46,
        colorHex: '#ffd296',
        coneLength: 3.4,
        topRadius: 0.15,
        bottomRadius: 1.55,
        power: 1.45
      }),
      // Suspended warm golden-amber pendant funnel lamps directly above BBQ grill tables
      ...makeGridLamps('bbq_pend', [-41.5, -36.5, -31.5, -26.5, -21.0], [-47.5, -43.2], {
        kind: 'golden_pendant',
        y: 2.74,
        ceilingY: 4.50,
        colorHex: '#ffb347',
        coneLength: 2.25,
        topRadius: 0.20,
        bottomRadius: 1.38,
        power: 1.55
      }),
      // Warm golden buffet & counter display cabinet lights along back/side wall
      ...makeShelfRowLamps(
        'bbq_buffet',
        [
          [-44.8, -45.5],
          [-38.8, -51.6],
          [-30.5, -51.6],
          [-22.2, -51.6],
          [-15.2, -45.5]
        ],
        { y: 2.26, colorHex: '#ffcc70', bottomRadius: 0.95, power: 1.15 }
      )
    ]
  },

  // 2. Sảnh Bắc — Sport Pavilion (X ∈ [-7.5, 7.5], Z ∈ [-53.0, -38.0])
  {
    id: 'sport-the-thao',
    minX: -7.5,
    maxX: 7.5,
    minZ: -53.0,
    maxZ: -38.0,
    fogTintHex: '#253246',
    fogDensityInside: 0.0064,
    ambientDimFactor: 0.38,
    mistColorHex: '#d8eeff',
    lamps: [
      ...makeGridLamps('sport_ceil', [-4.4, 0.0, 4.4], [-49.5, -45.5, -41.5], {
        kind: 'ceiling_spot',
        y: 4.55,
        colorHex: '#eef7ff',
        coneLength: 3.6,
        topRadius: 0.16,
        bottomRadius: 1.65,
        power: 1.55
      }),
      // Crisp white & warm gold gear/patin/sneaker rack shelf lights
      ...makeShelfRowLamps(
        'sport_rack',
        [
          [-6.2, -48.5],
          [-6.2, -42.5],
          [6.2, -48.5],
          [6.2, -42.5],
          [0.0, -51.6]
        ],
        { y: 2.32, colorHex: '#f4f9ff', bottomRadius: 0.92, power: 1.2 }
      )
    ]
  },

  // 3. Ô 5 - 6 — Game Center, Billiards & Jade-Onyx Bar (X ∈ [13.0, 53.0], Z ∈ [-53.0, -38.0])
  {
    id: 'o5-o6-game-center',
    minX: 13.0,
    maxX: 53.0,
    minZ: -53.0,
    maxZ: -38.0,
    fogTintHex: '#18142c',
    fogDensityInside: 0.0088,
    ambientDimFactor: 0.25,
    mistColorHex: '#f5b971',
    lamps: [
      // Focused overhead arcade & table downlights
      ...makeGridLamps('gc_ceil', [18.0, 26.0, 39.5, 46.5], [-49.5, -41.5], {
        kind: 'ceiling_spot',
        y: 4.48,
        colorHex: '#ffe3b8',
        coneLength: 3.45,
        topRadius: 0.15,
        bottomRadius: 1.55,
        power: 1.38
      }),
      // Twin Warm Golden Funnel Pendant Lamps over Tournament Billiards Table & Jade-Onyx Bar Counter
      ...makeShelfRowLamps('gc_bar_bottles', [[48.6, -49.5], [51.2, -46.2], [51.2, -42.5]], {
        y: 2.35,
        colorHex: '#ffd166',
        bottomRadius: 0.95,
        power: 1.28
      }),
      {
        id: 'gc_pend_billiards_w',
        kind: 'golden_pendant',
        x: 32.0,
        y: 2.68,
        ceilingY: 4.52,
        z: -43.2,
        colorHex: '#ffbe42',
        coneLength: 2.15,
        topRadius: 0.22,
        bottomRadius: 1.55,
        power: 1.75,
        poolSurfaceY: 0.016
      },
      {
        id: 'gc_pend_billiards_e',
        kind: 'golden_pendant',
        x: 34.0,
        y: 2.68,
        ceilingY: 4.52,
        z: -43.2,
        colorHex: '#ffbe42',
        coneLength: 2.15,
        topRadius: 0.22,
        bottomRadius: 1.55,
        power: 1.75,
        poolSurfaceY: 0.016
      },
      {
        id: 'gc_pend_bar_1',
        kind: 'golden_pendant',
        x: 47.2,
        y: 2.76,
        ceilingY: 4.52,
        z: -46.8,
        colorHex: '#ffc45c',
        coneLength: 2.2,
        topRadius: 0.19,
        bottomRadius: 1.35,
        power: 1.5,
        poolSurfaceY: 0.016
      },
      {
        id: 'gc_pend_bar_2',
        kind: 'golden_pendant',
        x: 47.2,
        y: 2.76,
        ceilingY: 4.52,
        z: -43.0,
        colorHex: '#ffc45c',
        coneLength: 2.2,
        topRadius: 0.19,
        bottomRadius: 1.35,
        power: 1.5,
        poolSurfaceY: 0.016
      },
      // Crisp white plushie showcase shelf lights along Claw Machine arcade bay
      ...makeShelfRowLamps('gc_claw_cabinet', [[16.5, -51.4], [21.5, -51.4], [26.5, -51.4]], {
        y: 2.34,
        colorHex: '#f5fbff',
        bottomRadius: 0.95,
        power: 1.2
      })
    ]
  },

  // 4. Ô 3 — Highlands Coffee (X ∈ [-53.0, -38.0], Z ∈ [-28.0, -13.0])
  {
    id: 'o3-highlands',
    minX: -53.0,
    maxX: -38.0,
    minZ: -28.0,
    maxZ: -13.0,
    fogTintHex: '#3d281a',
    fogDensityInside: 0.0076,
    ambientDimFactor: 0.32,
    mistColorHex: '#ffc97e',
    lamps: [
      ...makeGridLamps('hl_ceil', [-50.0, -45.5, -41.0], [-25.2, -16.2], {
        kind: 'ceiling_spot',
        y: 4.22,
        colorHex: '#ffdba6',
        coneLength: 3.3,
        topRadius: 0.14,
        bottomRadius: 1.48,
        power: 1.4
      }),
      // Warm 2700K golden pendant dome lamps above coffee tables & lounge sofa
      ...makeGridLamps('hl_pend', [-49.2, -45.5, -41.8], [-22.2, -18.2], {
        kind: 'golden_pendant',
        y: 2.76,
        ceilingY: 4.26,
        colorHex: '#ffbb4d',
        coneLength: 2.25,
        topRadius: 0.20,
        bottomRadius: 1.36,
        power: 1.6
      }),
      // Warm gold espresso bar & pastry cabinet shelf lights
      ...makeShelfRowLamps(
        'hl_bar_shelf',
        [
          [-48.5, -26.4],
          [-45.5, -26.4],
          [-42.5, -26.4],
          [-51.6, -21.0]
        ],
        { y: 2.20, colorHex: '#ffd175', bottomRadius: 0.88, power: 1.25 }
      )
    ]
  },

  // 5. Ô 4 — Kem & Bánh mỳ / Bakery & Gelato (X ∈ [-28.0, -13.0], Z ∈ [-28.0, -13.0])
  {
    id: 'o4-bakery',
    minX: -28.0,
    maxX: -13.0,
    minZ: -28.0,
    maxZ: -13.0,
    fogTintHex: '#422d26',
    fogDensityInside: 0.0072,
    ambientDimFactor: 0.34,
    mistColorHex: '#ffd99e',
    lamps: [
      ...makeGridLamps('bk_ceil', [-25.0, -20.5, -16.0], [-25.0, -16.0], {
        kind: 'ceiling_spot',
        y: 4.22,
        colorHex: '#ffe5bd',
        coneLength: 3.3,
        topRadius: 0.14,
        bottomRadius: 1.5,
        power: 1.42
      }),
      ...makeGridLamps('bk_pend', [-23.8, -17.2], [-22.5, -18.0], {
        kind: 'golden_pendant',
        y: 2.80,
        ceilingY: 4.26,
        colorHex: '#ffc966',
        coneLength: 2.25,
        topRadius: 0.19,
        bottomRadius: 1.35,
        power: 1.55
      }),
      // Warm gold freshly-baked bread shelf lights + crisp white Italian Gelato vitrine lights!
      ...makeShelfRowLamps('bk_bread_gold', [[-26.5, -23.5], [-26.5, -18.5], [-23.5, -26.5]], {
        y: 2.18,
        colorHex: '#ffd172',
        bottomRadius: 0.9,
        power: 1.25
      }),
      ...makeShelfRowLamps('bk_gelato_white', [[-18.2, -26.2], [-15.0, -23.0]], {
        y: 2.12,
        colorHex: '#f5fbff',
        bottomRadius: 0.88,
        power: 1.25
      })
    ]
  },

  // 6. Ô 7 — Đồng hồ & Kính mắt / Watch & Eyewear (X ∈ [13.0, 28.0], Z ∈ [-28.0, -13.0])
  {
    id: 'o7-watch',
    minX: 13.0,
    maxX: 28.0,
    minZ: -28.0,
    maxZ: -13.0,
    fogTintHex: '#2f2c28',
    fogDensityInside: 0.0068,
    ambientDimFactor: 0.34,
    mistColorHex: '#fff0d4',
    lamps: [
      ...makeGridLamps('wt_ceil', [16.5, 20.5, 24.5], [-24.5, -16.5], {
        kind: 'ceiling_spot',
        y: 4.25,
        colorHex: '#fff4e0',
        coneLength: 3.35,
        topRadius: 0.14,
        bottomRadius: 1.48,
        power: 1.5
      }),
      {
        id: 'wt_pend_center',
        kind: 'golden_pendant',
        x: 20.5,
        y: 2.88,
        ceilingY: 4.28,
        z: -20.5,
        colorHex: '#ffd275',
        coneLength: 2.3,
        topRadius: 0.21,
        bottomRadius: 1.45,
        power: 1.6,
        poolSurfaceY: 0.016
      },
      // Crisp 5200K diamond-white watch vitrine lights & warm-gold eyewear wall cabinet strips
      ...makeShelfRowLamps('wt_cabinet_white', [[14.6, -24.0], [14.6, -18.0], [26.4, -24.0], [26.4, -18.0]], {
        y: 2.22,
        colorHex: '#f4faff',
        bottomRadius: 0.86,
        power: 1.28
      }),
      ...makeShelfRowLamps('wt_cabinet_gold', [[18.0, -26.5], [23.0, -26.5]], {
        y: 2.24,
        colorHex: '#ffd685',
        bottomRadius: 0.88,
        power: 1.22
      })
    ]
  },

  // 7. Ô 8 — Kim Dung Luxury Jewelry (X ∈ [38.0, 53.0], Z ∈ [-28.0, -13.0])
  {
    id: 'o8-jewelry',
    minX: 38.0,
    maxX: 53.0,
    minZ: -28.0,
    maxZ: -13.0,
    fogTintHex: '#382d20',
    fogDensityInside: 0.0072,
    ambientDimFactor: 0.32,
    mistColorHex: '#ffe2a4',
    lamps: [
      ...makeGridLamps('jw_ceil', [41.2, 45.5, 49.8], [-24.6, -16.4], {
        kind: 'ceiling_spot',
        y: 4.28,
        colorHex: '#fff3db',
        coneLength: 3.4,
        topRadius: 0.15,
        bottomRadius: 1.5,
        power: 1.52
      }),
      ...makeGridLamps('jw_pend', [43.2, 47.8], [-20.5], {
        kind: 'golden_pendant',
        y: 2.90,
        ceilingY: 4.32,
        colorHex: '#ffcc66',
        coneLength: 2.35,
        topRadius: 0.21,
        bottomRadius: 1.44,
        power: 1.65
      }),
      // Sparkling white diamond counter lights & warm gold wall jewelry cabinet lights
      ...makeShelfRowLamps('jw_vitrine_white', [[42.5, -24.8], [45.5, -24.8], [48.5, -24.8]], {
        y: 2.12,
        colorHex: '#f7fcff',
        bottomRadius: 0.86,
        power: 1.32
      }),
      ...makeShelfRowLamps('jw_wall_gold', [[39.5, -22.5], [39.5, -17.5], [51.5, -22.5]], {
        y: 2.28,
        colorHex: '#ffd378',
        bottomRadius: 0.88,
        power: 1.25
      })
    ]
  },

  // 8. Ô 9 — UNIQLO LifeWear (X ∈ [-53.0, -38.0], Z ∈ [13.0, 28.0])
  {
    id: 'o9-uniqlo',
    minX: -53.0,
    maxX: -38.0,
    minZ: 13.0,
    maxZ: 28.0,
    fogTintHex: '#2f2c29',
    fogDensityInside: 0.0068,
    ambientDimFactor: 0.35,
    mistColorHex: '#fff1dc',
    lamps: [
      ...makeGridLamps('uq_ceil', [-50.0, -45.5, -41.0], [16.2, 20.5, 24.8], {
        kind: 'ceiling_spot',
        y: 4.28,
        colorHex: '#fff4e3',
        coneLength: 3.4,
        topRadius: 0.15,
        bottomRadius: 1.52,
        power: 1.52
      }),
      // Crisp white & warm-gold wall wardrobe rack & folded sweater shelf lights
      ...makeShelfRowLamps(
        'uq_rack_white',
        [
          [-51.6, 16.5],
          [-51.6, 20.5],
          [-51.6, 24.5],
          [-39.4, 17.5],
          [-39.4, 23.5]
        ],
        { y: 2.36, colorHex: '#f7fbff', bottomRadius: 0.92, power: 1.24 }
      ),
      ...makeShelfRowLamps('uq_display_gold', [[-47.5, 26.5], [-43.5, 26.5]], {
        y: 2.32,
        colorHex: '#ffd993',
        bottomRadius: 0.9,
        power: 1.2
      })
    ]
  },

  // 9. Ô 10 — CANIFA Fashion (X ∈ [-28.0, -13.0], Z ∈ [13.0, 28.0])
  {
    id: 'o10-canifa',
    minX: -28.0,
    maxX: -13.0,
    minZ: 13.0,
    maxZ: 28.0,
    fogTintHex: '#362d26',
    fogDensityInside: 0.0068,
    ambientDimFactor: 0.35,
    mistColorHex: '#ffebd0',
    lamps: [
      ...makeGridLamps('cf_ceil', [-24.8, -20.5, -16.2], [16.4, 24.6], {
        kind: 'ceiling_spot',
        y: 4.28,
        colorHex: '#fff1db',
        coneLength: 3.4,
        topRadius: 0.15,
        bottomRadius: 1.52,
        power: 1.48
      }),
      ...makeGridLamps('cf_pend', [-22.8, -18.2], [20.5], {
        kind: 'golden_pendant',
        y: 2.86,
        ceilingY: 4.30,
        colorHex: '#ffca6b',
        coneLength: 2.3,
        topRadius: 0.20,
        bottomRadius: 1.38,
        power: 1.52
      }),
      ...makeShelfRowLamps(
        'cf_wardrobe_shelf',
        [
          [-26.6, 17.0],
          [-26.6, 22.5],
          [-14.4, 17.0],
          [-14.4, 22.5],
          [-20.5, 26.5]
        ],
        { y: 2.34, colorHex: '#ffe1a8', bottomRadius: 0.9, power: 1.22 }
      )
    ]
  },

  // 10. Ô 11 — JR Beauty & Nail Salon (X ∈ [-53.0, -38.0], Z ∈ [38.0, 53.0])
  {
    id: 'o11-salon',
    minX: -53.0,
    maxX: -38.0,
    minZ: 38.0,
    maxZ: 53.0,
    fogTintHex: '#3b2b2f',
    fogDensityInside: 0.0072,
    ambientDimFactor: 0.34,
    mistColorHex: '#ffe4dc',
    lamps: [
      ...makeGridLamps('sl_ceil', [-49.5, -45.5, -41.5], [41.5, 49.5], {
        kind: 'ceiling_spot',
        y: 4.34,
        colorHex: '#fff0e4',
        coneLength: 3.45,
        topRadius: 0.15,
        bottomRadius: 1.52,
        power: 1.48
      }),
      ...makeGridLamps('sl_pend', [-47.8, -43.2], [45.5], {
        kind: 'golden_pendant',
        y: 2.84,
        ceilingY: 4.38,
        colorHex: '#ffcb78',
        coneLength: 2.3,
        topRadius: 0.20,
        bottomRadius: 1.38,
        power: 1.54
      }),
      // Crisp white styling mirror & cosmetic product cabinet lights
      ...makeShelfRowLamps(
        'sl_vanity_white',
        [
          [-39.4, 42.7],
          [-39.4, 47.5],
          [-51.5, 44.0],
          [-51.5, 49.0],
          [-45.5, 51.5]
        ],
        { y: 2.28, colorHex: '#f8fbff', bottomRadius: 0.9, power: 1.26 }
      )
    ]
  },

  // 11. Ô 12 — Vascara Shoes, Bags & Hats (X ∈ [-28.0, -13.0], Z ∈ [38.0, 53.0])
  {
    id: 'o12-vascara',
    minX: -28.0,
    maxX: -13.0,
    minZ: 38.0,
    maxZ: 53.0,
    fogTintHex: '#3a2e22',
    fogDensityInside: 0.0072,
    ambientDimFactor: 0.33,
    mistColorHex: '#ffe3ad',
    lamps: [
      ...makeGridLamps('vs_ceil', [-24.8, -20.5, -16.2], [41.5, 49.5], {
        kind: 'ceiling_spot',
        y: 4.34,
        colorHex: '#fff1d9',
        coneLength: 3.45,
        topRadius: 0.15,
        bottomRadius: 1.52,
        power: 1.5
      }),
      ...makeGridLamps('vs_pend', [-23.0, -18.0], [45.5], {
        kind: 'golden_pendant',
        y: 2.86,
        ceilingY: 4.38,
        colorHex: '#ffc864',
        coneLength: 2.3,
        topRadius: 0.20,
        bottomRadius: 1.4,
        power: 1.58
      }),
      // Warm gold & white handbag / shoe wall cabinet shelf lights
      ...makeShelfRowLamps(
        'vs_bag_gold',
        [
          [-26.6, 42.0],
          [-26.6, 46.5],
          [-14.4, 42.0],
          [-14.4, 47.0]
        ],
        { y: 2.28, colorHex: '#ffd47e', bottomRadius: 0.88, power: 1.25 }
      ),
      ...makeShelfRowLamps('vs_shoe_white', [[-22.5, 51.5], [-18.0, 51.5]], {
        y: 2.26,
        colorHex: '#f6fbff',
        bottomRadius: 0.88,
        power: 1.24
      })
    ]
  },

  // 12. Ô 13, 14 — Siêu thị WinMart (X ∈ [13.0, 48.5], Z ∈ [13.0, 48.5])
  {
    id: 'o13-14-winmart',
    minX: 13.0,
    maxX: 48.5,
    minZ: 13.0,
    maxZ: 48.5,
    fogTintHex: '#24323d',
    fogDensityInside: 0.0062,
    ambientDimFactor: 0.36,
    mistColorHex: '#e6f5ff',
    lamps: [
      // Strong 4800K supermarket ceiling bay downlights across aisles
      ...makeGridLamps('wm_ceil', [18.0, 26.5, 35.0, 43.5], [18.0, 26.5, 35.0, 43.5], {
        kind: 'ceiling_spot',
        y: 4.46,
        colorHex: '#f4faff',
        coneLength: 3.55,
        topRadius: 0.17,
        bottomRadius: 1.75,
        power: 1.52
      }),
      // Warm golden pendant lamps over Fresh Produce & Bakery island
      ...makeGridLamps('wm_pend', [21.5, 29.5], [22.0, 30.5], {
        kind: 'golden_pendant',
        y: 2.88,
        ceilingY: 4.50,
        colorHex: '#ffc962',
        coneLength: 2.35,
        topRadius: 0.21,
        bottomRadius: 1.48,
        power: 1.55
      }),
      // Crisp bright white refrigerated cooler & perimeter grocery shelf lights
      ...makeShelfRowLamps(
        'wm_cooler_white',
        [
          [46.8, 19.0],
          [46.8, 27.0],
          [46.8, 35.0],
          [46.8, 43.0],
          [20.0, 46.8],
          [29.0, 46.8],
          [38.0, 46.8]
        ],
        { y: 2.25, colorHex: '#e8f8ff', bottomRadius: 1.05, power: 1.32 }
      )
    ]
  }
];

function distToBox2D(x: number, z: number, minX: number, maxX: number, minZ: number, maxZ: number): number {
  const dx = x < minX ? minX - x : x > maxX ? x - maxX : 0;
  const dz = z < minZ ? minZ - z : z > maxZ ? z - maxZ : 0;
  return Math.hypot(dx, dz);
}

/**
 * Live zero-GC shared atmosphere telemetry read by `ZoneLightingController` and `CinematicPostProcessing`
 * so stepping from the soft daytime corridor into any Shop smoothly shifts ambient contrast, fog & bloom!
 */
export const liveShopLightingAtmosphere = {
  /** 0.0 in Main Lobby / Corridors -> 1.0 strictly inside a Shop */
  shopInteriorBlend: 0,
  activeShopId: null as string | null,
  activeAmbientDimFactor: 1.0,
  activeFogDensity: 0.0022,
  activeFogTint: new THREE.Color('#edf1f6')
};

export interface SampledLampShadowResult {
  /** 0 in corridor -> 1 inside shop */
  insideShopBlend: number;
  /** 0 outside lamp cones -> 1 directly at bright center under a lamp */
  lampConeStrength: number;
  /** World XZ shadow offset away from the dominant overhead lamp */
  offsetX: number;
  offsetZ: number;
  /** World rotation Y (radians) aligning major axis of elliptical shadow away from lamp */
  angleY: number;
  /** Dynamic elongation factor >= 1.0 as subject moves radially through the lamp cone */
  stretch: number;
  /** Final recommended contact shadow opacity */
  shadowOpacity: number;
  /** Dominant nearby lamp color Hex (for subtle character/NPC rim/ambient response) */
  lampColorHex: string;
}

const _defaultShadowSample: SampledLampShadowResult = {
  insideShopBlend: 0,
  lampConeStrength: 0,
  offsetX: 0,
  offsetZ: 0,
  angleY: 0,
  stretch: 1,
  shadowOpacity: 0.44,
  lampColorHex: '#fffaf2'
};

/**
 * Zero-GC O(1) spatial query evaluating how overhead Shop lamps (or gentle Corridor ceiling lights)
 * cast a dynamic directional shadow & local illumination on any character, NPC, or prop at `(wx, wy, wz)`.
 */
export function sampleMallLampShadowAndLight(
  wx: number,
  wy: number,
  wz: number,
  out: SampledLampShadowResult = _defaultShadowSample
): SampledLampShadowResult {
  // Upper floors (Floor 2 / Floor 4) use balanced daylight concourse shadow
  if (wy > 2.8) {
    out.insideShopBlend = 0;
    out.lampConeStrength = 0.25;
    out.offsetX = -0.04;
    out.offsetZ = -0.04;
    out.angleY = Math.PI * 0.25;
    out.stretch = 1.06;
    out.shadowOpacity = 0.48;
    out.lampColorHex = '#f5f8fc';
    return out;
  }

  let bestZone: ShopLightRigZone | null = null;
  let bestZoneDist = Infinity;
  for (let i = 0; i < SHOP_CINEMATIC_LIGHT_ZONES.length; i++) {
    const z = SHOP_CINEMATIC_LIGHT_ZONES[i];
    const d = distToBox2D(wx, wz, z.minX, z.maxX, z.minZ, z.maxZ);
    if (d < bestZoneDist) {
      bestZoneDist = d;
      bestZone = z;
    }
  }

  // Smoothly blend across the 2.4m shop entrance threshold
  const insideBlend = bestZone ? THREE.MathUtils.clamp(1.0 - bestZoneDist / 2.4, 0, 1) : 0;
  out.insideShopBlend = insideBlend;

  if (!bestZone || insideBlend <= 0.01) {
    // Main Lobby / Corridor: gentle daytime ceiling light -> soft, subtle centered ground shadow
    out.lampConeStrength = 0;
    out.offsetX = -0.035;
    out.offsetZ = -0.04;
    out.angleY = 0.68;
    out.stretch = 1.05;
    out.shadowOpacity = 0.42;
    out.lampColorHex = '#f4f7fb';
    return out;
  }

  // Evaluate weighted shadow projection across nearby lamps inside this shop!
  const lamps = bestZone.lamps;
  let totalW = 0;
  let sumVecX = 0;
  let sumVecZ = 0;
  let peakConeStrength = 0;
  let dominantColor = '#fff2db';
  let dominantW = -1;

  for (let i = 0; i < lamps.length; i++) {
    const lm = lamps[i];
    const dx = wx - lm.x;
    const dz = wz - lm.z;
    const horizDist = Math.hypot(dx, dz);
    // Effective feathered cone reach on floor
    const maxReach = lm.bottomRadius * 2.35;
    if (horizDist >= maxReach) continue;

    const normR = horizDist / maxReach;
    // Smooth Gaussian-like bell curve: strongest at dome center (normR = 0), strongly feathered at outer rim (normR -> 1)!
    const smoothFalloff = (1 - normR * normR) * (1 - normR);
    const lampH = Math.max(1.2, lm.y - wy);
    // Closer lamp faces (pendants & shelf lights) cast stronger localized contrast when right beneath them!
    const proximityBoost = THREE.MathUtils.clamp(3.2 / lampH, 0.85, 1.55);
    const w = smoothFalloff * lm.power * proximityBoost;

    if (w > peakConeStrength) {
      peakConeStrength = w;
    }
    if (w > dominantW) {
      dominantW = w;
      dominantColor = lm.colorHex;
    }

    // Horizontal projection vector away from lamp scaled by (dx / lampH)
    sumVecX += (dx / lampH) * w;
    sumVecZ += (dz / lampH) * w;
    totalW += w;
  }

  const coneStrength = THREE.MathUtils.clamp(peakConeStrength, 0, 1.25);
  out.lampConeStrength = Math.min(1, coneStrength);
  out.lampColorHex = dominantColor;

  if (totalW > 1e-4) {
    const avgProjX = sumVecX / totalW;
    const avgProjZ = sumVecZ / totalW;
    const projMag = Math.hypot(avgProjX, avgProjZ);
    const clampedMag = Math.min(0.62, projMag);
    const scale = projMag > 1e-4 ? clampedMag / projMag : 0;

    const offX = avgProjX * scale * 0.42 * insideBlend;
    const offZ = avgProjZ * scale * 0.42 * insideBlend;
    out.offsetX = THREE.MathUtils.lerp(-0.035, offX, insideBlend);
    out.offsetZ = THREE.MathUtils.lerp(-0.04, offZ, insideBlend);
    out.angleY = projMag > 0.02 ? Math.atan2(avgProjX, avgProjZ) : 0;
    out.stretch = 1.0 + clampedMag * 0.68 * insideBlend;
  } else {
    out.offsetX = 0;
    out.offsetZ = 0;
    out.angleY = 0;
    out.stretch = 1.04;
  }

  // Shadow opacity: soft 0.42 in daylight corridor -> dark, rich 0.84..0.92 inside bright lamp core,
  // softening naturally to ~0.34 in dim spaces between cones!
  const shopShadowOp = THREE.MathUtils.clamp(0.32 + coneStrength * 0.56, 0.30, 0.92);
  out.shadowOpacity = THREE.MathUtils.lerp(0.42, shopShadowOp, insideBlend);
  return out;
}

/**
 * Custom Feathered Fresnel-Radial + Axial-Core Volumetric Light Cone/Dome Shader:
 * - Dissolves outer funnel silhouette smoothly to 0 (`pow(fresnelCore, 2.55)`) -> zero sharp cone edge!
 * - Concentrates brightness toward the dome's center axis AND near the lamp face (`pow(vUv.y, 1.72)`).
 */
export function createFeatheredVolumetricConeMaterial(
  colorHex: string,
  baseOpacity = 0.24
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: baseOpacity },
      uGain: { value: 1.0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uGain;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        // 1. View-space radial core vs outer silhouette rim:
        //    fresnel = 0.0 at outer cone boundary -> 1.0 dead-center through the dome axis!
        float fresnel = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float outerFeather = pow(smoothstep(0.05, 0.96, fresnel), 2.55);
        float centerCoreBoost = 1.0 + pow(fresnel, 4.8) * 1.15;

        // 2. Axial falloff: much brighter near the lamp face (vUv.y -> 1.0), melting softly downward (vUv.y -> 0.0)
        float y = clamp(vUv.y, 0.0, 1.0);
        float axialMain = pow(y, 1.72) * smoothstep(0.0, 0.26, y) * smoothstep(1.0, 0.93, y);
        float nearLampHotspot = pow(y, 4.2) * smoothstep(1.0, 0.92, y) * pow(fresnel, 1.65) * 0.95;

        float alpha = (axialMain * outerFeather * centerCoreBoost + nearLampHotspot * outerFeather) * uOpacity * uGain;
        if (alpha < 0.0015) discard;

        // Subtle warm-white hot core shift right near the lamp face
        vec3 finalCol = mix(uColor, vec3(1.0, 0.99, 0.96), clamp(nearLampHotspot * 0.45, 0.0, 0.55));
        gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.95));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending
  });
}

let _sharedGaussianGlowTex: THREE.CanvasTexture | null = null;
/** Ultra-smooth Gaussian radial glow texture (bright hot core -> strongly blurred zero-edge outer halo) */
export function getSharedFeatheredGaussianGlowTexture(): THREE.CanvasTexture {
  if (_sharedGaussianGlowTex) return _sharedGaussianGlowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(128, 128);
  const data = img.data;
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const nx = (x + 0.5 - 64) / 64;
      const ny = (y + 0.5 - 64) / 64;
      const r = Math.min(1, Math.hypot(nx, ny));
      // Steep Gaussian core + wide silky zero-rim tail ("mờ mạnh viền ngoài, vào tâm sáng mạnh hơn")
      const core = Math.exp(-r * r * 6.8);
      const halo = Math.pow(1 - r, 3.2) * 0.42;
      const a = Math.min(1, core * 0.85 + halo);
      const idx = (y * 128 + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  _sharedGaussianGlowTex = tex;
  return tex;
}

/**
 * Renders the visual 3D fixtures, feathered volumetric domes, lamp-face corona glows,
 * floor pools, and soft cinematic atmospheric fog veils for a single Shop zone,
 * streamed dynamically when the player is within 34m on Floor 1!
 */
function SingleShopVolumetricFixtureRig({ zone }: { zone: ShopLightRigZone }) {
  const groupRef = useRef<THREE.Group>(null);
  const glowTex = useMemo(() => getSharedFeatheredGaussianGlowTexture(), []);

  const cx = (zone.minX + zone.maxX) * 0.5;
  const cz = (zone.minZ + zone.maxZ) * 0.5;
  const spanX = zone.maxX - zone.minX;
  const spanZ = zone.maxZ - zone.minZ;

  // Deduplicate cone materials per (colorHex + kind) inside this shop for minimal draw overhead
  const coneMats = useMemo(() => {
    const map = new Map<string, THREE.ShaderMaterial>();
    for (const lm of zone.lamps) {
      const key = `${lm.kind}_${lm.colorHex}`;
      if (!map.has(key)) {
        const baseOp =
          lm.kind === 'golden_pendant' ? 0.30 : lm.kind === 'shelf_cabinet' ? 0.26 : 0.22;
        map.set(key, createFeatheredVolumetricConeMaterial(lm.colorHex, baseOp));
      }
    }
    return map;
  }, [zone.lamps]);

  useEffect(() => {
    return () => {
      for (const m of coneMats.values()) m.dispose();
    };
  }, [coneMats]);

  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;
    const py = livePlayerTransform.y;
    if (py > 3.2) {
      g.visible = false;
      return;
    }
    const d = distToBox2D(
      livePlayerTransform.x,
      livePlayerTransform.z,
      zone.minX,
      zone.maxX,
      zone.minZ,
      zone.maxZ
    );
    const vis = d <= 34.0;
    g.visible = vis;
    if (!vis) return;

    // Intensify volumetric dome richness & surrounding glow as player approaches / enters the shop!
    const enterBoost = THREE.MathUtils.clamp(1.28 - d / 24.0, 0.42, 1.28);
    for (const mat of coneMats.values()) {
      mat.uniforms.uGain.value = enterBoost;
    }
  });

  return (
    <group ref={groupRef} name={`cinematic-shop-light-rig-${zone.id}`}>
      {/* Soft Artistic Atmospheric Glow & Light-Fog Cushion floating gently inside the Shop */}
      <mesh position={[cx, 2.35, cz]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <planeGeometry args={[spanX * 0.96, spanZ * 0.96]} />
        <meshBasicMaterial
          map={glowTex}
          color={zone.mistColorHex}
          transparent
          opacity={0.085}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[cx, 1.25, cz]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <planeGeometry args={[spanX * 0.88, spanZ * 0.88]} />
        <meshBasicMaterial
          map={glowTex}
          color={zone.mistColorHex}
          transparent
          opacity={0.055}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {zone.lamps.map((lm) => {
        const coneMat = coneMats.get(`${lm.kind}_${lm.colorHex}`)!;
        const isPendant = lm.kind === 'golden_pendant';
        const isShelf = lm.kind === 'shelf_cabinet';
        const cordLen = Math.max(0.1, lm.ceilingY - lm.y);

        return (
          <group key={lm.id} position={[lm.x, 0, lm.z]}>
            {/* 1. Physical Lamp Fixture: Golden Suspended Pendant OR Shelf/Cabinet Strip OR Ceiling Spot */}
            {isPendant ? (
              <group>
                {/* Ceiling brass canopy & slender suspension cord */}
                <mesh position={[0, lm.ceilingY - 0.015, 0]}>
                  <cylinderGeometry args={[0.055, 0.068, 0.03, 14]} />
                  <meshStandardMaterial color="#c99b3b" metalness={0.86} roughness={0.22} />
                </mesh>
                <mesh position={[0, lm.y + cordLen * 0.5, 0]}>
                  <cylinderGeometry args={[0.008, 0.008, cordLen, 8]} />
                  <meshStandardMaterial color="#b8892d" metalness={0.82} roughness={0.28} />
                </mesh>
                {/* Brushed Gold Flared Pendant Funnel Shade */}
                <mesh position={[0, lm.y + 0.11, 0]}>
                  <cylinderGeometry args={[0.052, lm.topRadius * 1.08, 0.22, 22, 1, true]} />
                  <meshStandardMaterial
                    color="#d9a438"
                    metalness={0.86}
                    roughness={0.22}
                    side={THREE.FrontSide}
                  />
                </mesh>
                {/* Glowing Warm Golden Inner Reflector & Filament Bulb */}
                <mesh position={[0, lm.y + 0.108, 0]}>
                  <cylinderGeometry args={[0.049, lm.topRadius * 1.04, 0.215, 22, 1, true]} />
                  <meshStandardMaterial
                    color="#fff4d2"
                    emissive={lm.colorHex}
                    emissiveIntensity={2.6}
                    roughness={0.25}
                    side={THREE.BackSide}
                    toneMapped={false}
                  />
                </mesh>
                <mesh position={[0, lm.y + 0.045, 0]}>
                  <sphereGeometry args={[0.056, 14, 10]} />
                  <meshStandardMaterial
                    color="#ffffff"
                    emissive="#fff0c2"
                    emissiveIntensity={4.2}
                    toneMapped={false}
                  />
                </mesh>
              </group>
            ) : isShelf ? (
              <group position={[0, lm.y, 0]}>
                {/* Sleek Shelf / Cabinet Display Light Bar Canopy */}
                <mesh position={[0, 0.018, 0]}>
                  <boxGeometry args={[0.46, 0.028, 0.11]} />
                  <meshStandardMaterial color="#272b34" metalness={0.78} roughness={0.28} />
                </mesh>
                <mesh position={[0, 0.001, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[0.42, 0.082]} />
                  <meshStandardMaterial
                    color="#ffffff"
                    emissive={lm.colorHex}
                    emissiveIntensity={3.8}
                    toneMapped={false}
                  />
                </mesh>
              </group>
            ) : (
              <group position={[0, lm.y, 0]}>
                {/* Strong Architectural Recessed Shop Ceiling Spotlight */}
                <mesh position={[0, 0.016, 0]}>
                  <cylinderGeometry args={[0.16, 0.18, 0.032, 18]} />
                  <meshStandardMaterial color="#1f232b" metalness={0.78} roughness={0.28} />
                </mesh>
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[0.135, 18]} />
                  <meshStandardMaterial
                    color="#ffffff"
                    emissive={lm.colorHex}
                    emissiveIntensity={4.0}
                    toneMapped={false}
                  />
                </mesh>
              </group>
            )}

            {/* 2. Bright Corona Glow Halo right at the Lamp Face ("gần mặt đèn hơn sẽ sáng mạnh hơn + Glow") */}
            <mesh position={[0, lm.y - 0.012, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={5}>
              <planeGeometry args={[lm.topRadius * 6.8, lm.topRadius * 6.8]} />
              <meshBasicMaterial
                map={glowTex}
                color={lm.colorHex}
                transparent
                opacity={0.44}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>

            {/* 3. Outer Feathered Volumetric Funnel Dome + Concentrated Inner Core Dome */}
            <mesh position={[0, lm.y - lm.coneLength * 0.5, 0]} material={coneMat} renderOrder={4}>
              <cylinderGeometry args={[lm.topRadius, lm.bottomRadius, lm.coneLength, 24, 1, true]} />
            </mesh>
            <mesh
              position={[0, lm.y - lm.coneLength * 0.36, 0]}
              material={coneMat}
              renderOrder={5}
            >
              <cylinderGeometry
                args={[lm.topRadius * 0.56, lm.bottomRadius * 0.46, lm.coneLength * 0.72, 18, 1, true]}
              />
            </mesh>

            {/* 4. Ultra-Feathered Gaussian Floor / Shelf Light Pool (bright center, blurred outer rim) */}
            <mesh
              position={[0, lm.poolSurfaceY, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              renderOrder={2}
            >
              <planeGeometry args={[lm.bottomRadius * 2.5, lm.bottomRadius * 2.5]} />
              <meshBasicMaterial
                map={glowTex}
                color={lm.colorHex}
                transparent
                opacity={isPendant ? 0.24 : isShelf ? 0.22 : 0.17}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-3}
                polygonOffsetUnits={-3}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Pooled Real-Time GPU Shop Lighting & Dynamic Shadow Caster:
 * - 1 Hero Shadow-Casting `THREE.SpotLight` (1024x1024 PCFSoftShadowMap, penumbra 0.92)
 *   that tracks the active overhead shop lamp above the player so nearby 3D props, shelves,
 *   mannequins, NPCs, and the protagonist cast live dynamic shadows responding to movement!
 * - 3 Companion High-Output Local `THREE.PointLight`s illuminating surrounding pendant & shelf lamps!
 */
export function MallCinematicShopLighting() {
  const { scene, gl } = useThree();
  const heroSpotRef = useRef<THREE.SpotLight>(null);
  const heroTarget = useMemo(() => {
    const t = new THREE.Object3D();
    t.name = 'mall-hero-shop-spotlight-target';
    return t;
  }, []);
  const fillLight0Ref = useRef<THREE.PointLight>(null);
  const fillLight1Ref = useRef<THREE.PointLight>(null);
  const fillLight2Ref = useRef<THREE.PointLight>(null);

  const smoothHeroPos = useMemo(() => new THREE.Vector3(0, 4.4, 0), []);
  const smoothHeroAim = useMemo(() => new THREE.Vector3(0, 0, 0), []);
  const smoothHeroCol = useMemo(() => new THREE.Color('#fff2db'), []);
  const tmpCol = useMemo(() => new THREE.Color(), []);
  const rankedBuffer = useMemo<Array<{ lamp: ShopLampSpec; distSq: number }>>(() => [], []);

  useEffect(() => {
    scene.add(heroTarget);
    const spot = heroSpotRef.current;
    if (spot) {
      spot.target = heroTarget;
      spot.shadow.mapSize.set(1024, 1024);
      spot.shadow.camera.near = 0.45;
      spot.shadow.camera.far = 11.5;
      spot.shadow.bias = -0.00035;
      spot.shadow.normalBias = 0.018;
      spot.shadow.radius = 3.2;
    }
    return () => {
      scene.remove(heroTarget);
    };
  }, [scene, heroTarget]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const blend = 1 - Math.exp(-6.5 * dt);
    const px = livePlayerTransform.x;
    const py = livePlayerTransform.y;
    const pz = livePlayerTransform.z;

    // 1. Resolve closest Shop zone & smooth interior transition factor (0 in corridor -> 1 inside shop)
    let activeZone: ShopLightRigZone | null = null;
    let minZoneDist = Infinity;
    if (py < 2.8) {
      for (let i = 0; i < SHOP_CINEMATIC_LIGHT_ZONES.length; i++) {
        const z = SHOP_CINEMATIC_LIGHT_ZONES[i];
        const d = distToBox2D(px, pz, z.minX, z.maxX, z.minZ, z.maxZ);
        if (d < minZoneDist) {
          minZoneDist = d;
          activeZone = z;
        }
      }
    }

    const targetInteriorBlend =
      activeZone && py < 2.8 ? THREE.MathUtils.clamp(1.0 - minZoneDist / 2.6, 0, 1) : 0;
    liveShopLightingAtmosphere.shopInteriorBlend = THREE.MathUtils.lerp(
      liveShopLightingAtmosphere.shopInteriorBlend,
      targetInteriorBlend,
      1 - Math.exp(-4.2 * dt)
    );
    const shopBlend = liveShopLightingAtmosphere.shopInteriorBlend;

    if (activeZone && shopBlend > 0.02) {
      liveShopLightingAtmosphere.activeShopId = activeZone.id;
      liveShopLightingAtmosphere.activeAmbientDimFactor = THREE.MathUtils.lerp(
        1.0,
        activeZone.ambientDimFactor,
        shopBlend
      );
      liveShopLightingAtmosphere.activeFogDensity = THREE.MathUtils.lerp(
        0.0022,
        activeZone.fogDensityInside,
        shopBlend
      );
      tmpCol.set(activeZone.fogTintHex);
      liveShopLightingAtmosphere.activeFogTint.set('#edf1f6').lerp(tmpCol, shopBlend * 0.68);
    } else {
      liveShopLightingAtmosphere.activeShopId = null;
      liveShopLightingAtmosphere.activeAmbientDimFactor = 1.0;
      liveShopLightingAtmosphere.activeFogDensity = 0.0022;
      liveShopLightingAtmosphere.activeFogTint.set('#edf1f6');
    }

    const spot = heroSpotRef.current;
    const fills = [fillLight0Ref.current, fillLight1Ref.current, fillLight2Ref.current];

    if (!activeZone || shopBlend < 0.015) {
      if (spot) {
        spot.intensity = THREE.MathUtils.lerp(spot.intensity, 0, blend);
        spot.visible = spot.intensity > 0.02;
      }
      for (const fl of fills) {
        if (fl) {
          fl.intensity = THREE.MathUtils.lerp(fl.intensity, 0, blend);
          fl.visible = fl.intensity > 0.02;
        }
      }
      return;
    }

    // 2. Rank lamps inside the active shop by proximity to player so the closest ceiling/pendant/shelf lamps
    //    drive live 3D PBR highlights AND real-time dynamic shadows!
    rankedBuffer.length = 0;
    for (let i = 0; i < activeZone.lamps.length; i++) {
      const lm = activeZone.lamps[i];
      const dx = lm.x - px;
      const dz = lm.z - pz;
      // Weight slightly in favor of overhead pendants & ceiling spots for clean downward 3D shadow casting
      const shadowBias = lm.kind === 'shelf_cabinet' ? 1.35 : 1.0;
      rankedBuffer.push({ lamp: lm, distSq: (dx * dx + dz * dz) * shadowBias });
    }
    rankedBuffer.sort((a, b) => a.distSq - b.distSq);

    const heroLamp = rankedBuffer[0]?.lamp;
    if (spot && heroLamp) {
      spot.visible = true;
      smoothHeroPos.x = THREE.MathUtils.lerp(smoothHeroPos.x, heroLamp.x, blend);
      smoothHeroPos.y = THREE.MathUtils.lerp(smoothHeroPos.y, Math.max(2.35, heroLamp.y), blend);
      smoothHeroPos.z = THREE.MathUtils.lerp(smoothHeroPos.z, heroLamp.z, blend);
      spot.position.copy(smoothHeroPos);

      // Aim downward from the overhead lamp slightly toward the player/nearby props so shadows sweep naturally as you walk!
      const aimX = THREE.MathUtils.lerp(heroLamp.x, px, 0.36);
      const aimZ = THREE.MathUtils.lerp(heroLamp.z, pz, 0.36);
      smoothHeroAim.x = THREE.MathUtils.lerp(smoothHeroAim.x, aimX, blend);
      smoothHeroAim.y = 0;
      smoothHeroAim.z = THREE.MathUtils.lerp(smoothHeroAim.z, aimZ, blend);
      heroTarget.position.copy(smoothHeroAim);
      heroTarget.updateMatrixWorld();

      tmpCol.set(heroLamp.colorHex);
      smoothHeroCol.lerp(tmpCol, blend);
      spot.color.copy(smoothHeroCol);

      const targetSpotInt = 11.5 * heroLamp.power * shopBlend;
      spot.intensity = THREE.MathUtils.lerp(spot.intensity, targetSpotInt, blend);
      if (gl.shadowMap.enabled) {
        spot.castShadow = true;
        gl.shadowMap.needsUpdate = true;
      }
    }

    // 3. Position 3 Companion Local Fill Lights at surrounding ceiling/pendant/shelf fixtures
    for (let k = 0; k < 3; k++) {
      const fl = fills[k];
      const entry = rankedBuffer[k + 1];
      if (!fl) continue;
      if (!entry) {
        fl.intensity = THREE.MathUtils.lerp(fl.intensity, 0, blend);
        fl.visible = fl.intensity > 0.02;
        continue;
      }
      const lm = entry.lamp;
      fl.visible = true;
      fl.position.x = THREE.MathUtils.lerp(fl.position.x, lm.x, blend);
      fl.position.y = THREE.MathUtils.lerp(fl.position.y, lm.y - 0.12, blend);
      fl.position.z = THREE.MathUtils.lerp(fl.position.z, lm.z, blend);
      tmpCol.set(lm.colorHex);
      fl.color.lerp(tmpCol, blend);
      const targetFillInt = (lm.kind === 'shelf_cabinet' ? 3.4 : 4.2) * lm.power * shopBlend;
      fl.intensity = THREE.MathUtils.lerp(fl.intensity, targetFillInt, blend);
    }
  });

  return (
    <group name="mall-cinematic-shop-lighting-system">
      {/* Pooled Hero Shadow-Casting Overhead Shop SpotLight (penumbra = 0.92 for ultra-feathered outer cone rim!) */}
      <spotLight
        ref={heroSpotRef}
        name="mall-hero-shop-shadow-spotlight"
        userData={{ __essentialCinematicLight: true }}
        position={[0, 4.4, 0]}
        angle={Math.PI * 0.37}
        penumbra={0.92}
        distance={13.5}
        decay={1.45}
        intensity={0}
        castShadow
      />

      {/* 3 Companion High-Output Local Pendant / Shelf / Ceiling Fill Lights */}
      <pointLight
        ref={fillLight0Ref}
        userData={{ __essentialCinematicLight: true }}
        distance={9.5}
        decay={1.7}
        intensity={0}
      />
      <pointLight
        ref={fillLight1Ref}
        userData={{ __essentialCinematicLight: true }}
        distance={9.5}
        decay={1.7}
        intensity={0}
      />
      <pointLight
        ref={fillLight2Ref}
        userData={{ __essentialCinematicLight: true }}
        distance={8.5}
        decay={1.8}
        intensity={0}
      />

      {/* Per-Shop Feathered Volumetric Lamp Domes, Golden Pendants, Shelf Lights & Mist Cushions */}
      {SHOP_CINEMATIC_LIGHT_ZONES.map((zone) => (
        <SingleShopVolumetricFixtureRig key={zone.id} zone={zone} />
      ))}
    </group>
  );
}
