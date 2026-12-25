import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { soundManager } from '../audio/soundManager';
import { useGameStore } from '../store/useGameStore';
import {
  ChibiAvatar,
  resolveChibiPalette,
  useChibiExpressionTextures,
  type ChibiExpression,
  type ChibiRigRefs,
  type ResolveChibiPaletteOptions
} from './ChibiAvatar';
import {
  isNpcSuppressedAt,
  LIVE_NPC_COLLIDERS,
  SHOPS_LAYOUT,
  resolveObstacleCollision,
  winmartLocalToWorld
} from './mallLayout';
import {
  liveCombatBus,
  pickRandomGroundPose,
  computeNpcGroundPose,
  type NpcGroundPose
} from './combatState';
import { playNpcPanicScreamSfx } from './npcPostureRules';
import { liveScooterState } from './vinfastState';
import {
  computeNpcAgileCarDodge,
  liveCarState,
  resolveNpcAgainstCar,
  TUCSON_DIMS
} from './carState';

interface PatrolShopperArchetype {
  id: string;
  walkSpeed: number;
  pauseSeconds: number;
  waypoints: Array<[number, number]>;
  startWaypointIndex?: number;
  paletteOpts: Omit<ResolveChibiPaletteOptions, 'role'>;
}

type MaleCombatPhase =
  | 'patrol'
  | 'knockback'
  | 'knockdown_initial'
  | 'getting_up'
  | 'angry_charge'
  | 'stagger_sway'
  | 'floor_pain'
  | 'kneel_collapse'
  | 'stagger_fall_still'
  | 'getting_up_calm';

/**
 * 16 Diverse Realistic Vietnamese Mall Shoppers:
 * - Includes 7 adult Male NPCs across the Main Atrium, Boutiques, and WinMart (who collide, react aggressively,
 *   and engage in interactive Đấm / Đá confrontations rather than yielding).
 * - Includes Female NPCs wearing short pleated mini skirts ("váy ngắn") and short shorts ("quần sóc ngắn"),
 *   dresses, and chic mall outfits.
 */
const MALL_PATROL_SHOPPERS: PatrolShopperArchetype[] = [
  // 1. Atrium Male Shopper (Sky-blue rolled-sleeve shirt, khaki pants, dual shopping bags)
  {
    id: 'shopper_blue_shirt_man',
    walkSpeed: 0.92,
    pauseSeconds: 1.6,
    waypoints: [
      [-45.0, -9.2],
      [-26.0, -9.2],
      [-10.2, -9.2],
      [-10.2, 9.2],
      [-26.0, 9.2],
      [-45.0, 9.2]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4101,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#9bd2ec',
      collarColorOverride: '#c5e7f7',
      ribbonColorOverride: '#1b74d8',
      bottomColorOverride: '#9e9278',
      shoeColorOverride: '#f4f4f2',
      propKind: 'dual_bags',
      secondaryBagColor: '#ff85b3'
    }
  },
  // 2. Atrium Woman strolling North-South concourse past Golden Gate BBQ, Fountain & Canifa
  {
    id: 'shopper_striped_dress_lady',
    walkSpeed: 0.92,
    pauseSeconds: 1.6,
    waypoints: [
      [-8.5, -42.0],
      [-8.5, -16.0],
      [-10.5, 0.0],
      [-8.5, 16.0],
      [-8.5, 42.0],
      [-8.5, 16.0],
      [-10.5, 0.0]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 4102,
      gender: 'female',
      hairStyle: 'long_straight',
      outfitKindOverride: 'wrap_dress',
      topColorOverride: '#f5efe2',
      collarColorOverride: '#e8dec8',
      ribbonColorOverride: '#c59b48',
      shoeColorOverride: '#b88d68',
      graphicBadge: 'stripes',
      propKind: 'dual_bags',
      secondaryBagColor: '#6ce8c8'
    }
  },
  // 3. Chic Belted Beige Trench-Coat Woman with Dark Sunglasses & Black Tote
  {
    id: 'shopper_beige_trench_sunglasses',
    walkSpeed: 0.98,
    pauseSeconds: 1.8,
    waypoints: [
      [8.5, 42.0],
      [8.5, 14.0],
      [10.8, 0.0],
      [8.5, -14.0],
      [8.5, -42.0],
      [0.0, -42.0],
      [8.5, -14.0],
      [8.5, 14.0]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 4205,
      gender: 'female',
      hairStyle: 'low_bun',
      outfitKindOverride: 'trench_coat',
      topColorOverride: '#d8bea4',
      collarColorOverride: '#c7a98c',
      ribbonColorOverride: '#17181c',
      shoeColorOverride: '#261f1d',
      wearSunglasses: true,
      propKind: 'bag'
    }
  },
  // 4. Streetwear Young Woman strolling East Grand Avenue past Escalators & VinFast Showroom
  {
    id: 'shopper_streetwear_drew_smiley',
    walkSpeed: 0.88,
    pauseSeconds: 2.0,
    waypoints: [
      [12.0, -9.8],
      [34.0, -9.8],
      [41.5, -6.5],
      [41.5, 6.5],
      [34.0, 9.8],
      [12.0, 9.8]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 4308,
      gender: 'female',
      hairStyle: 'long_straight',
      outfitKindOverride: 'streetwear_oversize',
      topColorOverride: '#47484e',
      collarColorOverride: '#3b3c42',
      bottomColorOverride: '#3d587a',
      shoeColorOverride: '#f2f2f0',
      graphicBadge: 'drew_smiley',
      shortShorts: true,
      propKind: 'none'
    }
  },
  // 5. Atrium Male Shopper (Converted from female -> Male in crisp white casual shirt & charcoal trousers!)
  {
    id: 'shopper_atrium_male_white_shirt',
    walkSpeed: 0.86,
    pauseSeconds: 2.0,
    waypoints: [
      [-10.2, 10.2],
      [10.2, 10.2],
      [10.2, -10.2],
      [-10.2, -10.2]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 4412,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#f7f8fa',
      collarColorOverride: '#e4e7ed',
      ribbonColorOverride: '#263448',
      bottomColorOverride: '#232834',
      shoeColorOverride: '#ecebe6',
      propKind: 'none'
    }
  },
  // 6. Young Boy strolling North F&B Concourse (Golden Gate BBQ, Lẩu Thái, Kem & Bánh mỳ)
  {
    id: 'shopper_child_boy_red_tee',
    walkSpeed: 0.80,
    pauseSeconds: 2.2,
    waypoints: [
      [-38.0, -30.8],
      [-14.0, -30.8],
      [14.0, -30.8],
      [38.0, -30.8],
      [14.0, -30.8],
      [-14.0, -30.8]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 4415,
      gender: 'male',
      isChild: true,
      topColorOverride: '#d9282e',
      collarColorOverride: '#4d6f8e',
      bottomColorOverride: '#4a6e91',
      shoeColorOverride: '#22252c',
      shortsBottom: true
    }
  },
  // 7. Schoolgirl strolling South Fashion Concourse (UNIQLO, Canifa, Hair Salon, Vascara)
  {
    id: 'shopper_child_girl_pleated_skirt',
    walkSpeed: 0.80,
    pauseSeconds: 2.2,
    waypoints: [
      [-42.0, 30.8],
      [-20.0, 30.8],
      [-4.0, 30.8],
      [-4.0, 14.0],
      [-24.0, 10.8],
      [-42.0, 10.8]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4419,
      gender: 'female',
      isChild: true,
      hairStyle: 'shoulder_layered',
      topColorOverride: '#f8fafc',
      collarColorOverride: '#ffffff',
      bottomColorOverride: '#191b22',
      shoeColorOverride: '#efb8c8',
      miniSkirt: true,
      propKind: 'balloon',
      balloonColor: '#ff74b8'
    }
  },
  // 8. Streetwear Male Youth strolling West Entrance Promenade & Tucson Showroom
  {
    id: 'shopper_youth_glasses_mask',
    walkSpeed: 0.94,
    pauseSeconds: 1.7,
    waypoints: [
      [-47.5, -18.0],
      [-47.5, -6.5],
      [-47.5, 6.5],
      [-47.5, 18.0],
      [-42.0, 9.5],
      [-26.0, 9.5],
      [-26.0, -9.5],
      [-42.0, -9.5]
    ],
    startWaypointIndex: 2,
    paletteOpts: {
      seed: 4503,
      gender: 'male',
      outfitKindOverride: 'streetwear_oversize',
      topColorOverride: '#1b1d23',
      collarColorOverride: '#252830',
      bottomColorOverride: '#191b20',
      shoeColorOverride: '#2d3138',
      wearGlasses: true,
      graphicBadge: 'french_text',
      shortsBottom: true
    }
  },
  // 9. Vascara (Ô 12) & South Fashion Arcade Male Shopper
  {
    id: 'shopper_vascara_male_backpack',
    walkSpeed: 0.90,
    pauseSeconds: 2.0,
    waypoints: [
      [-20.5, 30.6],
      [-20.5, 36.8],
      [-16.2, 39.2],
      [-24.2, 39.2],
      [-24.2, 34.5],
      [-12.0, 30.6]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4609,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#3b4a3e',
      collarColorOverride: '#2e3b31',
      ribbonColorOverride: '#2a2d33',
      bottomColorOverride: '#22262e',
      shoeColorOverride: '#ece8df',
      wearBackpack: true,
      backpackColor: '#353842'
    }
  },
  // 10. Young Man browsing Ô 7 Đồng hồ & Ô 8 Kim Dung Trang sức & Kim cương
  {
    id: 'shopper_jewelry_male_polo',
    walkSpeed: 0.84,
    pauseSeconds: 2.4,
    waypoints: [
      [20.5, -10.8],
      [38.5, -10.8],
      [38.5, -16.5],
      [42.2, -20.5],
      [35.2, -20.5],
      [30.0, -10.8]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4711,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#1d2026',
      collarColorOverride: '#282c34',
      bottomColorOverride: '#b5a68e',
      shoeColorOverride: '#1f2229'
    }
  },
  // 11. Chic Woman browsing Ô 8 Trang sức & North-East Concourse
  {
    id: 'shopper_jewelry_white_tee_lady',
    walkSpeed: 0.85,
    pauseSeconds: 2.4,
    waypoints: [
      [29.8, -12.0],
      [29.8, -30.5],
      [44.0, -30.5],
      [44.0, -11.5],
      [35.5, -11.5]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4724,
      gender: 'female',
      hairStyle: 'low_bun',
      outfitKindOverride: 'skirt_blouse',
      topColorOverride: '#ffffff',
      collarColorOverride: '#f0eee9',
      ribbonColorOverride: '#c69863',
      bottomColorOverride: '#1d2b45',
      shoeColorOverride: '#f2f2f0',
      miniSkirt: true,
      propKind: 'bag'
    }
  },
  // 12. UNIQLO (Ô 9) & Canifa (Ô 10) Fashion Shopper
  {
    id: 'shopper_uniqlo_sage_pants',
    walkSpeed: 0.86,
    pauseSeconds: 2.3,
    waypoints: [
      [-39.0, 11.2],
      [-39.0, 18.2],
      [-35.0, 22.0],
      [-29.8, 22.0],
      [-29.8, 11.2],
      [-20.5, 11.2]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4815,
      gender: 'female',
      hairStyle: 'long_straight',
      outfitKindOverride: 'streetwear_oversize',
      topColorOverride: '#1c1e24',
      collarColorOverride: '#252830',
      bottomColorOverride: '#6d91b8',
      shoeColorOverride: '#f2f4f6',
      wearGlasses: true,
      shortShorts: true
    }
  },
  // 13. WinMart (Ô 13, 14) Male Shopper with rolling basket
  {
    id: 'shopper_winmart_male_red_polo',
    walkSpeed: 0.84,
    pauseSeconds: 2.3,
    waypoints: [
      winmartLocalToWorld(-5.6, 15.2),
      winmartLocalToWorld(-5.6, 24.5),
      winmartLocalToWorld(-5.6, 28.0),
      winmartLocalToWorld(-1.4, 28.0),
      winmartLocalToWorld(-1.4, 21.2),
      winmartLocalToWorld(-5.6, 21.2)
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4902,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#c83438',
      collarColorOverride: '#f5dede',
      bottomColorOverride: '#232833',
      shoeColorOverride: '#e5dfd5',
      propKind: 'rolling_basket'
    }
  },
  // 14. WinMart (Ô 13, 14) Male Shopper pulling groceries basket
  {
    id: 'shopper_winmart_male_groceries',
    walkSpeed: 0.86,
    pauseSeconds: 2.2,
    waypoints: [
      winmartLocalToWorld(5.0, 15.2),
      winmartLocalToWorld(5.0, 21.2),
      winmartLocalToWorld(6.7, 21.2),
      winmartLocalToWorld(6.7, 36.0),
      winmartLocalToWorld(2.6, 36.0),
      winmartLocalToWorld(2.6, 21.2),
      winmartLocalToWorld(5.0, 21.2)
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 4918,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#f5f6f8',
      collarColorOverride: '#e2e6ec',
      bottomColorOverride: '#303642',
      shoeColorOverride: '#f0f2f5',
      wearMask: true,
      maskColor: '#ffffff',
      propKind: 'rolling_basket'
    }
  },
  // 15. WinMart (Ô 13, 14) Deep-Aisle Female Shopper
  {
    id: 'shopper_winmart_deep_mom',
    walkSpeed: 0.82,
    pauseSeconds: 2.5,
    waypoints: [
      winmartLocalToWorld(-11.4, 16.5),
      winmartLocalToWorld(-11.4, 26.5),
      winmartLocalToWorld(-11.4, 36.2),
      winmartLocalToWorld(-5.6, 36.2),
      winmartLocalToWorld(-5.6, 28.0),
      winmartLocalToWorld(-11.4, 28.0)
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 4931,
      gender: 'female',
      hairStyle: 'low_bun',
      outfitKindOverride: 'skirt_blouse',
      topColorOverride: '#f7e6c4',
      collarColorOverride: '#fff7e6',
      bottomColorOverride: '#2d3b4e',
      shoeColorOverride: '#e8e2d8',
      miniSkirt: true,
      propKind: 'rolling_basket'
    }
  },
  // 16. WinMart (Ô 13, 14) East-Aisle Female Shopper
  {
    id: 'shopper_winmart_east_aisle',
    walkSpeed: 0.88,
    pauseSeconds: 2.1,
    waypoints: [
      winmartLocalToWorld(11.4, 15.4),
      winmartLocalToWorld(11.4, 28.0),
      winmartLocalToWorld(11.4, 36.2),
      winmartLocalToWorld(6.7, 36.2),
      winmartLocalToWorld(6.7, 28.0),
      winmartLocalToWorld(11.4, 28.0)
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 4947,
      gender: 'female',
      hairStyle: 'shoulder_layered',
      outfitKindOverride: 'skirt_blouse',
      topColorOverride: '#cfe5f7',
      collarColorOverride: '#ffffff',
      bottomColorOverride: '#4d6f96',
      shoeColorOverride: '#f2f2f0',
      shortShorts: true,
      propKind: 'rolling_basket'
    }
  },
  // 17. Central Lobby Fountain Ring — Chic Female Shopper (Coral blouse & pleated mini-skirt)
  {
    id: 'shopper_lobby_fountain_coral',
    walkSpeed: 0.94,
    pauseSeconds: 1.8,
    waypoints: [
      [-10.6, -9.2],
      [10.6, -9.2],
      [10.6, 9.2],
      [-10.6, 9.2]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 5101,
      gender: 'female',
      hairStyle: 'long_straight',
      outfitKindOverride: 'skirt_blouse',
      topColorOverride: '#fb7185',
      collarColorOverride: '#fff1f2',
      bottomColorOverride: '#1e293b',
      shoeColorOverride: '#f8fafc',
      miniSkirt: true,
      propKind: 'bag'
    }
  },
  // 18. Central Lobby Fountain Ring — Casual Male Shopper (Mint polo & navy chinos)
  {
    id: 'shopper_lobby_fountain_mint_man',
    walkSpeed: 0.98,
    pauseSeconds: 1.5,
    waypoints: [
      [10.8, 9.4],
      [-10.8, 9.4],
      [-10.8, -9.4],
      [10.8, -9.4]
    ],
    startWaypointIndex: 2,
    paletteOpts: {
      seed: 5119,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#5eead4',
      collarColorOverride: '#ccfbf1',
      bottomColorOverride: '#1e3a5f',
      shoeColorOverride: '#ffffff',
      propKind: 'bag'
    }
  },
  // 19. North Main Hall Promenade (around Sport - Thể thao Pavilion & Restroom Corridor) — Sporty Woman
  {
    id: 'shopper_north_sport_hall_woman',
    walkSpeed: 1.02,
    pauseSeconds: 1.7,
    waypoints: [
      [-9.8, -34.8],
      [9.8, -34.8],
      [9.8, -21.5],
      [-9.8, -21.5]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 5137,
      gender: 'female',
      hairStyle: 'high_ponytail',
      outfitKindOverride: 'skirt_blouse',
      topColorOverride: '#38bdf8',
      collarColorOverride: '#f0f9ff',
      bottomColorOverride: '#f8fafc',
      shoeColorOverride: '#0ea5e9',
      shortShorts: true,
      propKind: 'cup'
    }
  },
  // 20. North Main Hall Outer Loop (East & North of Sport Pavilion) — Athletic Male Visitor
  {
    id: 'shopper_north_sport_loop_man',
    walkSpeed: 0.96,
    pauseSeconds: 2.0,
    waypoints: [
      [10.2, -35.2],
      [10.2, -52.8],
      [10.2, -35.2],
      [10.2, -14.2],
      [-9.6, -14.2],
      [-9.6, -34.6]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 5153,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#f59e0b',
      collarColorOverride: '#fef3c7',
      bottomColorOverride: '#334155',
      shoeColorOverride: '#f1f5f9',
      propKind: 'bag'
    }
  },
  // 21. South Grand Spine Corridor (Fashion Wing ↔ WinMart) — Pastel Dress Lady
  {
    id: 'shopper_south_spine_lavender',
    walkSpeed: 0.90,
    pauseSeconds: 1.9,
    waypoints: [
      [-10.4, 12.0],
      [10.4, 12.0],
      [10.4, 44.0],
      [-10.4, 44.0]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 5171,
      gender: 'female',
      hairStyle: 'wavy_bob',
      outfitKindOverride: 'skirt_blouse',
      topColorOverride: '#c4b5fd',
      collarColorOverride: '#f5f3ff',
      bottomColorOverride: '#4c1d95',
      shoeColorOverride: '#ede9fe',
      miniSkirt: true,
      propKind: 'bag'
    }
  },
  // 22. South Grand Spine Corridor — Young Male Shopper
  {
    id: 'shopper_south_spine_man',
    walkSpeed: 0.96,
    pauseSeconds: 1.6,
    waypoints: [
      [9.6, 44.5],
      [9.6, 12.8],
      [-9.6, 12.8],
      [-9.6, 44.5]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 5189,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#e2e8f0',
      collarColorOverride: '#ffffff',
      bottomColorOverride: '#475569',
      shoeColorOverride: '#1e293b',
      propKind: 'cup'
    }
  },
  // 23. West Fashion Concourse (UNIQLO / Canifa / JR Beauty / Giày Túi Mũ) — Stylish Female Shopper
  {
    id: 'shopper_west_fashion_corridor',
    walkSpeed: 0.91,
    pauseSeconds: 2.2,
    waypoints: [
      [-50.5, 31.2],
      [-15.5, 31.2],
      [-15.5, 11.4],
      [-50.5, 11.4]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 5207,
      gender: 'female',
      hairStyle: 'shoulder_layered',
      outfitKindOverride: 'skirt_blouse',
      topColorOverride: '#fde047',
      collarColorOverride: '#fefce8',
      bottomColorOverride: '#334155',
      shoeColorOverride: '#ffffff',
      miniSkirt: true,
      propKind: 'bag'
    }
  },
  // 24. West Food & Cafe Promenade (BBQ / Highlands / Kem & Bánh mỳ) — Male Stroller
  {
    id: 'shopper_west_food_promenade',
    walkSpeed: 0.93,
    pauseSeconds: 1.8,
    waypoints: [
      [-50.5, -31.6],
      [-21.5, -31.6],
      [-21.5, -9.8],
      [-50.5, -9.8]
    ],
    startWaypointIndex: 2,
    paletteOpts: {
      seed: 5223,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#86efac',
      collarColorOverride: '#dcfce7',
      bottomColorOverride: '#1e293b',
      shoeColorOverride: '#f8fafc',
      propKind: 'bag'
    }
  },
  // 25. East Food & Jewelry Promenade (Lẩu Thái / Pizza / Đồng hồ / Kim Dung) — Elegant Female Shopper
  {
    id: 'shopper_east_luxury_promenade',
    walkSpeed: 0.89,
    pauseSeconds: 2.1,
    waypoints: [
      [15.8, -31.6],
      [51.0, -31.6],
      [51.0, -9.8],
      [15.8, -9.8]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 5241,
      gender: 'female',
      hairStyle: 'low_bun',
      outfitKindOverride: 'skirt_blouse',
      topColorOverride: '#f9a8d4',
      collarColorOverride: '#fdf2f8',
      bottomColorOverride: '#3b0764',
      shoeColorOverride: '#fce7f3',
      miniSkirt: true,
      propKind: 'bag'
    }
  },
  // 26. East Grand Boulevard (Escalator ↔ VinFast Showroom) — Male Visitor
  {
    id: 'shopper_east_boulevard_man',
    walkSpeed: 0.97,
    pauseSeconds: 1.7,
    waypoints: [
      [34.5, -9.2],
      [52.0, -9.2],
      [52.0, 9.2],
      [34.5, 9.2]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 5261,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#93c5fd',
      collarColorOverride: '#eff6ff',
      bottomColorOverride: '#27272a',
      shoeColorOverride: '#e2e8f0',
      propKind: 'cup'
    }
  },
  // 27. WinMart Supermarket — Center Grocery Aisle Female Shopper
  {
    id: 'shopper_winmart_center_grocery',
    walkSpeed: 0.86,
    pauseSeconds: 2.3,
    waypoints: [
      winmartLocalToWorld(-1.4, 15.8),
      winmartLocalToWorld(-1.4, 28.0),
      winmartLocalToWorld(2.6, 28.0),
      winmartLocalToWorld(2.6, 15.8)
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 5279,
      gender: 'female',
      hairStyle: 'high_ponytail',
      outfitKindOverride: 'skirt_blouse',
      topColorOverride: '#fed7aa',
      collarColorOverride: '#fff7ed',
      bottomColorOverride: '#334155',
      shoeColorOverride: '#ffffff',
      shortShorts: true,
      propKind: 'rolling_basket'
    }
  },
  // 28. WinMart Supermarket — Deep Chiller & Produce Aisle Male Shopper
  {
    id: 'shopper_winmart_produce_man',
    walkSpeed: 0.84,
    pauseSeconds: 2.4,
    waypoints: [
      winmartLocalToWorld(-11.4, 36.2),
      winmartLocalToWorld(-1.4, 36.2),
      winmartLocalToWorld(6.7, 36.2),
      winmartLocalToWorld(6.7, 28.0),
      winmartLocalToWorld(-1.4, 28.0)
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 5297,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#a7f3d0',
      collarColorOverride: '#ecfdf5',
      bottomColorOverride: '#1f2937',
      shoeColorOverride: '#f1f5f9',
      propKind: 'rolling_basket'
    }
  },
  // 29. WinMart Supermarket — Front Concourse & Checkout Promenade Shopper
  {
    id: 'shopper_winmart_front_concourse',
    walkSpeed: 0.88,
    pauseSeconds: 2.0,
    waypoints: [
      winmartLocalToWorld(-10.2, 15.5),
      winmartLocalToWorld(-5.6, 15.5),
      winmartLocalToWorld(5.0, 15.5),
      winmartLocalToWorld(10.5, 15.5),
      winmartLocalToWorld(10.5, 21.2),
      winmartLocalToWorld(-5.6, 21.2)
    ],
    startWaypointIndex: 2,
    paletteOpts: {
      seed: 5311,
      gender: 'female',
      hairStyle: 'long_straight',
      outfitKindOverride: 'skirt_blouse',
      topColorOverride: '#e9d5ff',
      collarColorOverride: '#faf5ff',
      bottomColorOverride: '#1e293b',
      shoeColorOverride: '#f8fafc',
      miniSkirt: true,
      propKind: 'rolling_basket'
    }
  },
  // 30. WinMart Supermarket — East Beverages & Snacks Aisle Shopper
  {
    id: 'shopper_winmart_beverages_man',
    walkSpeed: 0.87,
    pauseSeconds: 2.2,
    waypoints: [
      winmartLocalToWorld(6.7, 15.8),
      winmartLocalToWorld(6.7, 28.0),
      winmartLocalToWorld(11.4, 28.0),
      winmartLocalToWorld(11.4, 15.8)
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 5333,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#fca5a5',
      collarColorOverride: '#fef2f2',
      bottomColorOverride: '#334155',
      shoeColorOverride: '#ffffff',
      wearMask: true,
      maskColor: '#ffffff',
      propKind: 'rolling_basket'
    }
  },
  // 31. Elderly Gentleman with Silver Hair, Glasses & Walking Cane (North-East Main Concourse near Sport)
  {
    id: 'shopper_elderly_grandpa_concourse',
    walkSpeed: 0.48,
    pauseSeconds: 3.4,
    waypoints: [
      [11.2, -16.2],
      [11.2, -4.5],
      [11.2, 6.2],
      [18.0, 6.2],
      [18.0, -9.8]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 6101,
      gender: 'male',
      isElderly: true,
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#ede4d3',
      collarColorOverride: '#faf6ee',
      bottomColorOverride: '#4b5563',
      shoeColorOverride: '#3b2f2a',
      wearGlasses: true,
      propKind: 'cane'
    }
  },
  // 32. Elderly Grandmother with Silver Bun & Walking Cane (Central Atrium & Bakery Promenade)
  {
    id: 'shopper_elderly_grandma_atrium',
    walkSpeed: 0.46,
    pauseSeconds: 3.6,
    waypoints: [
      [-11.2, -11.5],
      [-11.2, 4.2],
      [-4.2, 9.2],
      [6.5, 9.2],
      [6.5, -11.2]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 6107,
      gender: 'female',
      isElderly: true,
      hairStyle: 'low_bun',
      outfitKindOverride: 'wrap_dress',
      topColorOverride: '#cbb6e2',
      ribbonColorOverride: '#8b6bb5',
      bottomColorOverride: '#b8a0d4',
      shoeColorOverride: '#4b3b36',
      wearGlasses: true,
      propKind: 'cane'
    }
  },
  // 33. Pregnant Woman in Pastel Mint Maternity Dress (South-West Mall Concourse)
  {
    id: 'shopper_pregnant_mom_mint',
    walkSpeed: 0.58,
    pauseSeconds: 2.8,
    waypoints: [
      [-11.4, -4.5],
      [-11.4, 11.8],
      [-2.5, 11.8],
      [11.4, 11.8],
      [11.4, 2.5]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 6113,
      gender: 'female',
      isPregnant: true,
      hairStyle: 'shoulder_layered',
      outfitKindOverride: 'wrap_dress',
      topColorOverride: '#b8ebd8',
      ribbonColorOverride: '#5cb89a',
      bottomColorOverride: '#b8ebd8',
      shoeColorOverride: '#f8fafc',
      propKind: 'bag'
    }
  },
  // 34. Pregnant Woman in Soft Peach Maternity Dress (North Atrium near Sport Pavilion)
  {
    id: 'shopper_pregnant_mom_peach',
    walkSpeed: 0.56,
    pauseSeconds: 2.9,
    waypoints: [
      [-9.8, -15.4],
      [-9.8, -26.5],
      [9.8, -26.5],
      [9.8, -15.4]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 6119,
      gender: 'female',
      isPregnant: true,
      hairStyle: 'half_up',
      outfitKindOverride: 'wrap_dress',
      topColorOverride: '#ffd3c4',
      ribbonColorOverride: '#e88b74',
      bottomColorOverride: '#ffd3c4',
      shoeColorOverride: '#fef3c7',
      propKind: 'none'
    }
  },
  // 35. Wheelchair Shopper #1 — Strictly South Concourse & WinMart/Entrance Promenade (Z >= +10.2)
  // Guaranteed >= 25.4m away from Wheelchair Shopper #2 at all times!
  {
    id: 'shopper_wheelchair_man_boulevard',
    walkSpeed: 0.72,
    pauseSeconds: 2.6,
    waypoints: [
      [11.8, 10.2],
      [11.8, 22.8],
      [1.8, 22.8],
      [-10.4, 21.8],
      [-10.4, 10.6],
      [2.0, 10.2]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 6125,
      gender: 'male',
      isWheelchair: true,
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#3b82f6',
      collarColorOverride: '#60a5fa',
      bottomColorOverride: '#1e293b',
      shoeColorOverride: '#f8fafc',
      propKind: 'none'
    }
  },
  // 36. Wheelchair Shopper #2 — Strictly North Sport & Escalator Gallery (Z <= -15.2)
  // Guaranteed >= 25.4m away from Wheelchair Shopper #1 at all times!
  {
    id: 'shopper_wheelchair_woman_north',
    walkSpeed: 0.68,
    pauseSeconds: 2.8,
    waypoints: [
      [-10.2, -15.2],
      [-10.2, -25.8],
      [10.2, -25.8],
      [10.2, -15.2]
    ],
    startWaypointIndex: 2,
    paletteOpts: {
      seed: 6131,
      gender: 'female',
      isWheelchair: true,
      hairStyle: 'side_lob',
      outfitKindOverride: 'wide_trousers',
      topColorOverride: '#fef08a',
      collarColorOverride: '#fef9c3',
      bottomColorOverride: '#334155',
      shoeColorOverride: '#f1f5f9',
      propKind: 'none'
    }
  },
  // 37. Cheerful Young Boy with Sunny Yellow Balloon near Sport Pavilion
  {
    id: 'shopper_kid_boy_sport',
    walkSpeed: 0.94,
    pauseSeconds: 2.0,
    waypoints: [
      [-8.8, -13.6],
      [8.8, -13.6],
      [8.8, -24.5],
      [-8.8, -24.5]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 6137,
      gender: 'male',
      isChild: true,
      topColorOverride: '#34d399',
      bottomColorOverride: '#1d4ed8',
      shoeColorOverride: '#ffffff',
      propKind: 'balloon',
      balloonColor: '#facc15'
    }
  },
  // 38. Cheerful Young Girl with Pink Balloon near Bakery & Gelato Shop
  {
    id: 'shopper_kid_girl_bakery',
    walkSpeed: 0.90,
    pauseSeconds: 2.2,
    waypoints: [
      [-11.8, -13.5],
      [-11.8, -24.0],
      [-11.8, -8.5],
      [-21.5, -10.8]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 6143,
      gender: 'female',
      isChild: true,
      hairStyle: 'twin_buns',
      topColorOverride: '#fbcfe8',
      bottomColorOverride: '#f472b6',
      shoeColorOverride: '#ffffff',
      propKind: 'balloon',
      balloonColor: '#fb7185'
    }
  },
  // Wide-roaming Hall Shopper pushing a loaded WinMart silver mesh shopping cart
  {
    id: 'shopper_hall_cart_pusher',
    walkSpeed: 0.78,
    pauseSeconds: 2.0,
    waypoints: [
      [11.0, 32.0],
      [11.0, 10.5],
      [26.0, 10.5],
      [34.0, 10.5],
      [34.0, -10.5],
      [11.0, -10.5]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 6201,
      gender: 'female',
      propKind: 'shopping_cart'
    }
  },
  // Wide-roaming Hall Shopper pulling a loaded WinMart rolling basket
  {
    id: 'shopper_hall_basket_puller',
    walkSpeed: 0.84,
    pauseSeconds: 1.8,
    waypoints: [
      [-11.0, 34.0],
      [-11.0, 10.2],
      [-32.0, 10.2],
      [-32.0, -10.2],
      [-11.0, -10.2]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 6202,
      gender: 'female',
      propKind: 'rolling_basket'
    }
  },
  // 3 Dispersed Gangster / Thug ("Đầu gấu") Patrol NPCs — fightable alongside Guards & Police!
  {
    id: 'gangster_north_concourse',
    walkSpeed: 0.96,
    pauseSeconds: 1.4,
    waypoints: [
      [-33.0, -33.0],
      [-8.5, -33.0],
      [12.0, -33.0],
      [33.0, -33.0]
    ],
    startWaypointIndex: 0,
    paletteOpts: {
      seed: 6301,
      gender: 'male',
      shopId: 'gangster-north',
      outfitKindOverride: 'streetwear_oversize',
      topColorOverride: '#18181b',
      bottomColorOverride: '#27272a',
      wearSunglasses: true
    }
  },
  {
    id: 'gangster_south_concourse',
    walkSpeed: 0.94,
    pauseSeconds: 1.5,
    waypoints: [
      [-34.0, 33.0],
      [-10.0, 33.0],
      [10.0, 33.0],
      [-10.0, 10.5]
    ],
    startWaypointIndex: 1,
    paletteOpts: {
      seed: 6302,
      gender: 'male',
      shopId: 'gangster-south',
      outfitKindOverride: 'streetwear_oversize',
      topColorOverride: '#7f1d1d',
      bottomColorOverride: '#111827',
      wearSunglasses: true
    }
  },
  {
    id: 'gangster_east_arcade',
    walkSpeed: 0.95,
    pauseSeconds: 1.4,
    waypoints: [
      [33.0, -24.0],
      [33.0, -10.5],
      [10.8, -10.5],
      [10.8, -33.0]
    ],
    startWaypointIndex: 2,
    paletteOpts: {
      seed: 6303,
      gender: 'male',
      shopId: 'gangster-east',
      outfitKindOverride: 'streetwear_oversize',
      topColorOverride: '#312e81',
      bottomColorOverride: '#0f172a',
      wearSunglasses: true
    }
  }
];

interface PlayerMotionSnapshot {
  x: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
  initialized: boolean;
}

const _playerMotion: PlayerMotionSnapshot = {
  x: 0,
  z: 0,
  vx: 0,
  vz: 0,
  speed: 0,
  initialized: false
};

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Progressive 3-tier distance layer controller for hallway & atrium NPCs:
 * - Tier 0 (<= 14m): Full detail — core body + fine handheld props/accessories + shadows + crisp opacity
 * - Tier 1 (14m–25m): Mid core layer — hides `npc-fine-detail-layer` props/accessories & shadows, gentle fade
 * - Tier 2 (> 26m): Far culled — hidden completely to save WebGL draw calls & GPU fill rate
 */
function applyNpcDistanceLayer(root: THREE.Object3D, tier: 0 | 1 | 2) {
  const showRoot = tier < 2;
  if (root.visible !== showRoot) root.visible = showRoot;
  if (!showRoot) return;

  const isMid = tier === 1;
  root.traverse((obj) => {
    if (obj.name === 'npc-fine-detail-layer') {
      obj.visible = !isMid;
      return;
    }
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = !isMid;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
        if (mat.userData.__origOpacity === undefined) {
          mat.userData.__origOpacity = mat.opacity;
          mat.userData.__origTransparent = mat.transparent;
        }
        if (isMid) {
          mat.transparent = true;
          mat.opacity = Math.min(mat.userData.__origOpacity as number, 0.72);
        } else {
          mat.opacity = mat.userData.__origOpacity as number;
          mat.transparent = mat.userData.__origTransparent as boolean;
        }
        mat.needsUpdate = true;
      }
    }
  });
}

function PatrollingShopperInstance({
  config,
  index
}: {
  config: PatrolShopperArchetype;
  index: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const rigRefs = useRef<ChibiRigRefs>({
    torso: null,
    head: null,
    leftArm: null,
    leftForearm: null,
    rightArm: null,
    rightForearm: null,
    leftLeg: null,
    leftCalf: null,
    rightLeg: null,
    rightCalf: null,
    faceMat: null
  });

  const palette = useMemo(
    () =>
      resolveChibiPalette({
        role: 'customer',
        ...config.paletteOpts
      }),
    [config]
  );

  const isProtectedNpc = Boolean(
    palette.isChild || palette.isElderly || palette.isPregnant || palette.isWheelchair
  );
  const isCombatMale = palette.gender === 'male' && !isProtectedNpc;
  const exprTextures = useChibiExpressionTextures(palette);

  const bodyRadius = palette.isWheelchair ? 0.38 : palette.isChild ? 0.22 : 0.29;
  const startIdx = (config.startWaypointIndex ?? 0) % config.waypoints.length;
  const nextIdx = (startIdx + 1) % config.waypoints.length;
  const initPos = config.waypoints[startIdx];
  const nextPos = config.waypoints[nextIdx];
  const initRotY = Math.atan2(nextPos[0] - initPos[0], nextPos[1] - initPos[1]);

  const simRef = useRef({
    x: initPos[0],
    z: initPos[1],
    rotY: initRotY,
    waypointIdx: nextIdx,
    pauseUntil: -1,
    walkCycle: index * 1.37,
    knockVelX: 0,
    knockVelZ: 0,
    scoldUntil: -1,
    bumpAt: -10,
    bumpCooldownUntil: -1,
    scoldCount: 0,
    yieldSide: 0 as -1 | 0 | 1,
    appliedExpr: 'neutral' as ChibiExpression,
    nextBlinkAt: 1.8 + index * 0.65,
    blinkUntil: -1,
    // Progressive 3-tier Distance LOD state (0 = near full, 1 = mid core layer, 2 = far culled)
    frameTick: index,
    lodTier: 0 as 0 | 1 | 2,
    // Male combat state machine
    combatPhase: 'patrol' as MaleCombatPhase,
    combatPhaseStartedAt: -10,
    combatPhaseEndsAt: -1,
    combatCooldownUntil: -1,
    hitCount: 0,
    staggerDir: 1 as -1 | 1,
    staggerReaction: 'head' as 'head' | 'stomach' | 'cheek' | 'knee_gut',
    groundPose: 'curl_up' as NpcGroundPose,
    lastSwingSoundAt: -10,
    fallSoundPlayed: false,
    // Car interaction & crowd panic fleeing state
    carKnockdownUntil: -1,
    carKnockdownStartedAt: -10,
    carHitCooldownUntil: -1,
    carDodgeSide: 0 as -1 | 0 | 1,
    panicUntil: -1,
    panicAngleOffset: 0,
    lastScreamAt: -10
  });

  useEffect(() => {
    // When a pooled walking shopper rig migrates from a distant visited area to a newly
    // approached patrol route, cleanly re-anchor simulation state & transform!
    const s = simRef.current;
    s.x = initPos[0];
    s.z = initPos[1];
    s.rotY = initRotY;
    s.waypointIdx = nextIdx;
    s.pauseUntil = -1;
    s.knockVelX = 0;
    s.knockVelZ = 0;
    s.scoldUntil = -1;
    s.appliedExpr = 'neutral';
    s.combatPhase = 'patrol';
    s.hitCount = 0;
    s.carKnockdownUntil = -1;
    s.panicUntil = -1;
    s.lodTier = 0;

    if (groupRef.current) {
      groupRef.current.position.set(initPos[0], 0, initPos[1]);
      groupRef.current.rotation.set(0, initRotY, 0);
      applyNpcDistanceLayer(groupRef.current, 0);
    }
    if (rigRefs.current.faceMat) {
      rigRefs.current.faceMat.map = exprTextures.neutral;
      rigRefs.current.faceMat.needsUpdate = true;
    }

    LIVE_NPC_COLLIDERS.set(config.id, {
      x: s.x,
      z: s.z,
      radius: bodyRadius,
      isStaff: false
    });
    return () => {
      LIVE_NPC_COLLIDERS.delete(config.id);
      if (liveCombatBus.activeNpcId === config.id) {
        liveCombatBus.activeNpcId = null;
        useGameStore.getState().setActiveAngryNpcId(null);
      }
    };
  }, [config.id, bodyRadius, initPos, initRotY, nextIdx, exprTextures]);

  useFrame((state, rawDelta) => {
    const grp = groupRef.current;
    const rig = rigRefs.current;
    if (!grp || !rig.torso || !rig.head) return;

    const sim = simRef.current;
    sim.frameTick += 1;
    const t = state.clock.elapsedTime;

    const px = _playerMotion.x;
    const pz = _playerMotion.z;
    const pvx = _playerMotion.vx;
    const pvz = _playerMotion.vz;
    const pSpeed = _playerMotion.speed;

    const toPlayerX = px - sim.x;
    const toPlayerZ = pz - sim.z;
    const distToPlayer = Math.hypot(toPlayerX, toPlayerZ);

    // Hide & steer away patrolling shoppers whenever in car OR inside mirror exclusion zone!
    if (isNpcSuppressedAt(sim.x, sim.z)) {
      if (grp.visible) grp.visible = false;
      LIVE_NPC_COLLIDERS.delete(config.id);
      const stNow = useGameStore.getState();
      if ((stNow.isMirrorMode || stNow.isSportMirrorMode) && distToPlayer < 8.4) {
        const dtPush = Math.min(rawDelta, 0.05);
        const awayLen = Math.max(distToPlayer, 0.001);
        const pushX = sim.x - (toPlayerX / awayLen) * 2.2 * dtPush;
        const pushZ = sim.z - (toPlayerZ / awayLen) * 2.2 * dtPush;
        const [rx, rz] = resolveObstacleCollision(pushX, pushZ, bodyRadius);
        sim.x = rx;
        sim.z = rz;
        grp.position.set(sim.x, 0, sim.z);
      }
      return;
    }
    if (!LIVE_NPC_COLLIDERS.has(config.id)) {
      LIVE_NPC_COLLIDERS.set(config.id, {
        x: sim.x,
        z: sim.z,
        radius: bodyRadius,
        isStaff: false
      });
    }

    // Progressive 3-tier Distance LOD for hallway/atrium NPCs:
    // Tier 0 (<= 14m): Full detail + fine accessories/props + shadows + expressions
    // Tier 1 (14m–25.5m): Core silhouette only (hides fine props/accessories & shadows), 1/3 tick cadence
    // Tier 2 (> 26.5m): Hidden completely to save GPU draw calls & CPU updates
    const inCombat = isCombatMale && sim.combatPhase !== 'patrol';
    const carDist = Math.hypot(liveCarState.x - sim.x, liveCarState.z - sim.z);
    const nearActiveCar =
      carDist < 15.0 &&
      (Math.abs(liveCarState.speed) > 0.1 ||
        liveCarState.hornActive ||
        t < sim.carKnockdownUntil ||
        t < sim.panicUntil ||
        t - liveCarState.lastCrowdPanicAt < 4.0);

    let targetTier: 0 | 1 | 2 = 0;
    if (!inCombat && !nearActiveCar) {
      const farThreshold = sim.lodTier === 2 ? 25.0 : 27.0;
      const midThreshold = sim.lodTier >= 1 ? 13.0 : 14.5;
      if (distToPlayer > farThreshold) {
        targetTier = 2;
      } else if (distToPlayer > midThreshold) {
        targetTier = 1;
      }
    }

    if (targetTier !== sim.lodTier) {
      sim.lodTier = targetTier;
      applyNpcDistanceLayer(grp, targetTier);
    }

    // Far culled NPCs skip rendering & animate only occasionally to preserve route flow
    if (sim.lodTier === 2) {
      if (sim.frameTick % 8 !== index % 8) return;
    } else if (sim.lodTier === 1 && sim.frameTick % 3 !== index % 3) {
      // Mid-layer NPCs update at 1/3 frame cadence to cut CPU/GPU cost
      return;
    }

    const dt = Math.min(rawDelta * (sim.lodTier === 2 ? 6.0 : sim.lodTier === 1 ? 2.4 : 1.0), 0.12);
    const nowMs = performance.now();

    const prevX = sim.x;
    const prevZ = sim.z;

    // 1. Apply active knockback velocity impulse
    if (Math.abs(sim.knockVelX) > 0.01 || Math.abs(sim.knockVelZ) > 0.01) {
      const nextKX = sim.x + sim.knockVelX * dt;
      const nextKZ = sim.z + sim.knockVelZ * dt;
      const [clampedKX, clampedKZ] = resolveObstacleCollision(nextKX, nextKZ, bodyRadius);
      sim.x = clampedKX;
      sim.z = clampedKZ;
      const decay = Math.exp(-5.4 * dt);
      sim.knockVelX *= decay;
      sim.knockVelZ *= decay;
    }

    const invDist = distToPlayer > 1e-4 ? 1 / distToPlayer : 0;
    const dirToPlayerX = toPlayerX * invDist;
    const dirToPlayerZ = toPlayerZ * invDist;

    const fwdX = Math.sin(sim.rotY);
    const fwdZ = Math.cos(sim.rotY);
    const frontDot = fwdX * dirToPlayerX + fwdZ * dirToPlayerZ;
    const playerClosingDot = -(pvx * dirToPlayerX + pvz * dirToPlayerZ);

    // =========================================================================
    // 0. HYUNDAI TUCSON GUARANTEED AGILE DODGING & PANIC SCATTER
    //    ("Xe không thể đâm, cán lên người vì người NPC sẽ luôn né được")
    // =========================================================================
    const storeState = useGameStore.getState();
    const isDrivingAnyVehicle = storeState.carBoardingState !== 'outside' || storeState.isRidingScooter;
    if (isDrivingAnyVehicle) {
      sim.scoldUntil = -1;
      LIVE_NPC_COLLIDERS.delete(config.id);
      if (isCombatMale && sim.combatPhase !== 'patrol') {
        sim.combatPhase = 'patrol';
        if (liveCombatBus.activeNpcId === config.id) {
          liveCombatBus.activeNpcId = null;
          storeState.setActiveAngryNpcId(null);
        }
      }
      return;
    }
    const isCarSeated = storeState.carBoardingState !== 'outside';
    if (isCarSeated) {
      // Hide hall/corridor NPCs completely & remove colliders while driving the car!
      LIVE_NPC_COLLIDERS.delete(config.id);
      if (groupRef.current) groupRef.current.visible = false;
      return;
    }

    // Fast vehicle panic scatter + random screams when motorbike / scooter / patin approaches within 5.8m!
    const [curPx, , curPz] = storeState.playerPosition;
    const ridingFastVehicle =
      storeState.isRidingScooter || liveScooterState.isRiding || storeState.activeSportGear !== 'none';
    const vehX = liveScooterState.isRiding ? liveScooterState.x : curPx;
    const vehZ = liveScooterState.isRiding ? liveScooterState.z : curPz;
    const vehDist = Math.hypot(sim.x - vehX, sim.z - vehZ);
    if (ridingFastVehicle && vehDist < 5.8) {
      const awayX = sim.x - vehX;
      const awayZ = sim.z - vehZ;
      const fleeAngle = Math.atan2(awayX, awayZ) + (index % 2 === 0 ? 0.55 : -0.55);
      const fleeStep = Math.min(0.24, dt * 3.15);
      const [fx, fz] = resolveObstacleCollision(
        sim.x + Math.sin(fleeAngle) * fleeStep,
        sim.z + Math.cos(fleeAngle) * fleeStep,
        bodyRadius
      );
      sim.x = fx;
      sim.z = fz;
      sim.rotY += normalizeAngle(fleeAngle - sim.rotY) * Math.min(1, dt * 14.0);
      sim.panicUntil = Math.max(sim.panicUntil, t + 2.2);
      if (t - sim.lastScreamAt > 2.2) {
        sim.lastScreamAt = t;
        playNpcPanicScreamSfx(palette.gender === 'female');
        soundManager.playCrowdPanicScream(palette.gender === 'male', index + Math.floor(t * 2), palette.isChild);
      }
    } else if (!config.id.startsWith('gangster_')) {
      // Quick polite sidestep dodge when player walks directly toward an ordinary hall NPC (< 2.0m)!
      const pDist = Math.hypot(sim.x - curPx, sim.z - curPz);
      if (pDist > 0.05 && pDist < 2.0 && _playerMotion.speed > 0.25) {
        const sideSign = index % 2 === 0 ? 1 : -1;
        const awayAngle = Math.atan2(sim.x - curPx, sim.z - curPz) + sideSign * 0.72;
        const dodgeStep = dt * 1.65;
        const [dx2, dz2] = resolveObstacleCollision(
          sim.x + Math.sin(awayAngle) * dodgeStep,
          sim.z + Math.cos(awayAngle) * dodgeStep,
          bodyRadius
        );
        sim.x = dx2;
        sim.z = dz2;
        sim.rotY += normalizeAngle(awayAngle - sim.rotY) * Math.min(1, dt * 10.0);
      }
    }

    const carSpeed = liveCarState.speed;
    const absCarSpeed = Math.abs(carSpeed);
    const isCarKnockdown = false;
    let isCarDodging = false;
    let isPanicking = false;

    // A) Proactive agile side-leap evasion whenever the Tucson approaches or comes near
    const dodge = computeNpcAgileCarDodge(
      sim.x,
      sim.z,
      bodyRadius,
      sim.carDodgeSide,
      dt,
      resolveObstacleCollision
    );
    if (dodge.dodging) {
      isCarDodging = true;
      isPanicking = true;
      sim.carDodgeSide = dodge.side > 0 ? 1 : dodge.side < 0 ? -1 : 0;
      sim.x = dodge.x;
      sim.z = dodge.z;
      sim.rotY += normalizeAngle(dodge.yaw - sim.rotY) * Math.min(1, dt * 14.0);
      if (absCarSpeed > 0.25) {
        sim.panicUntil = Math.max(sim.panicUntil, t + 2.6 + (index % 3) * 0.45);
      }
      if (absCarSpeed > 0.30 && t - sim.lastScreamAt > 2.2 && carDist < 10.5) {
        sim.lastScreamAt = t;
        soundManager.playCrowdPanicScream(palette.gender === 'male', index + Math.floor(t * 2), palette.isChild);
      }
    } else {
      // B) Crowd panic scatter & screaming when car approaches, speeds, honks, enters shops, or smashes fixtures!
      const carInsideShop = Math.abs(liveCarState.x) > 9.9 || liveCarState.z > 19.9;
      const recentCrashPanic = t - liveCarState.lastCrowdPanicAt < 4.0;
      const hornBlaring = liveCarState.hornActive || nowMs < liveCarState.hornUntilMs;
      const carFwdX = Math.sin(liveCarState.yaw) * Math.sign(carSpeed || 1);
      const carFwdZ = Math.cos(liveCarState.yaw) * Math.sign(carSpeed || 1);
      const toNpcX = sim.x - liveCarState.x;
      const toNpcZ = sim.z - liveCarState.z;
      const aheadProj = toNpcX * carFwdX + toNpcZ * carFwdZ;
      const inApproachCone = absCarSpeed > 0.22 && aheadProj > -1.5 && aheadProj < 14.0 && carDist < 13.5;

      const panicTrigger =
        inApproachCone ||
        (carDist < 10.8 &&
          (absCarSpeed > 0.30 || hornBlaring || recentCrashPanic || (carInsideShop && absCarSpeed > 0.14)));

      if (panicTrigger) {
        if (t >= sim.panicUntil) {
          sim.panicAngleOffset = (((index * 73 + Math.floor(t * 7)) % 100) / 100 - 0.5) * 1.65;
        }
        sim.panicUntil = Math.max(sim.panicUntil, t + 3.0 + (index % 3) * 0.55);
      }

      if (t < sim.panicUntil && carDist < 15.5) {
        isPanicking = true;
        isCarDodging = true;

        if (t - sim.lastScreamAt > 2.4 + (index % 4) * 0.55 && carDist < 12.0) {
          sim.lastScreamAt = t;
          soundManager.playCrowdPanicScream(palette.gender === 'male', index + Math.floor(t * 2), palette.isChild);
        }

        const awayX = sim.x - liveCarState.x;
        const awayZ = sim.z - liveCarState.z;
        const baseAngle = Math.atan2(awayX, awayZ) + sim.panicAngleOffset;
        const escX = Math.sin(baseAngle);
        const escZ = Math.cos(baseAngle);
        const panicSpeed = 3.75 + (index % 3) * 0.34;
        const [fleeX, fleeZ] = resolveObstacleCollision(
          sim.x + escX * panicSpeed * dt,
          sim.z + escZ * panicSpeed * dt,
          bodyRadius
        );
        sim.x = fleeX;
        sim.z = fleeZ;
        sim.rotY += normalizeAngle(baseAngle - sim.rotY) * Math.min(1, dt * 12.5);
      } else if (carDist > 7.5) {
        sim.carDodgeSide = 0;
      }
    }

    // =========================================================================
    // A. ADULT MALE NPC COLLISION & INTERACTIVE "Đấm" / "Đá" COMBAT SYSTEM
    //    Male NPCs do NOT sidestep/yield; colliding knocks them back or down,
    //    they get up angrily and charge to punch/kick, and player can Đấm / Đá!
    // =========================================================================
    if (isCombatMale && !isCarSeated && !isCarKnockdown && !isCarDodging) {
      // Check initial collision from ANY direction while patrolling
      if (
        sim.combatPhase === 'patrol' &&
        distToPlayer < 0.86 &&
        t >= sim.combatCooldownUntil &&
        (pSpeed > 0.09 || distToPlayer < 0.68)
      ) {
        const pushAwayX = -dirToPlayerX || -fwdX;
        const pushAwayZ = -dirToPlayerZ || -fwdZ;
        const knockHardFall = (index + sim.hitCount) % 2 === 0 || pSpeed > 1.35;

        sim.knockVelX = pushAwayX * (knockHardFall ? 4.3 : 3.6);
        sim.knockVelZ = pushAwayZ * (knockHardFall ? 4.3 : 3.6);
        sim.combatPhase = knockHardFall ? 'knockdown_initial' : 'knockback';
        sim.combatPhaseStartedAt = t;
        sim.combatPhaseEndsAt = t + (knockHardFall ? 1.15 : 0.62);
        sim.fallSoundPlayed = false;
        sim.staggerDir = (index + sim.hitCount) % 2 === 0 ? 1 : -1;

        soundManager.playCollisionImpact();
        if (knockHardFall) {
          window.setTimeout(() => soundManager.playFloorFall(), 160);
        }
        soundManager.playMaleAngryShout(index + sim.hitCount);
      }

      // Check incoming Player "Đấm" (Punch) or "Đá" (Kick) strike impact
      const isVulnerablePhase =
        sim.combatPhase === 'angry_charge' ||
        sim.combatPhase === 'getting_up' ||
        sim.combatPhase === 'knockback' ||
        sim.combatPhase === 'stagger_sway';

      if (
        isVulnerablePhase &&
        liveCombatBus.attackSeq > liveCombatBus.consumedImpactSeq &&
        liveCombatBus.attackMove !== null &&
        nowMs - liveCombatBus.attackStartedAtMs >= 135 &&
        nowMs - liveCombatBus.attackStartedAtMs <= 460 &&
        (liveCombatBus.attackTargetNpcId === config.id || liveCombatBus.activeNpcId === config.id) &&
        distToPlayer < 1.45
      ) {
        liveCombatBus.consumedImpactSeq = liveCombatBus.attackSeq;
        const move = liveCombatBus.attackMove;
        sim.hitCount += 1;
        sim.staggerDir = sim.hitCount % 2 === 0 ? 1 : -1;

        const awayX = -dirToPlayerX;
        const awayZ = -dirToPlayerZ;
        // Require 3 hits (or 2 hits if a heavy knee strike lands) to knock the angry male NPC down!
        const isFloorKnockdown = sim.hitCount >= 3 || (move === 'knee' && sim.hitCount >= 2);

        if (move === 'kick') {
          soundManager.playKickHit();
        } else if (move === 'slap') {
          soundManager.playSlapHit();
        } else if (move === 'knee') {
          soundManager.playKneeStrike();
        } else if (move === 'shove') {
          soundManager.playShoveImpact();
        } else {
          soundManager.playPunchHit();
        }

        if (isFloorKnockdown) {
          // Car key is exclusively held by the Hyundai Tucson showroom security/sales guard!
          sim.hitCount = 0;
          sim.fallSoundPlayed = false;
          sim.groundPose = pickRandomGroundPose(sim.groundPose);

          // Distinct cinematic knockdowns ending in a randomized ground pose
          // (co người / ôm đầu / ôm bụng / nằm sấp):
          if (move === 'knee' || (index + Math.floor(t)) % 2 === 0) {
            sim.knockVelX = awayX * 1.4;
            sim.knockVelZ = awayZ * 1.4;
            sim.combatPhase = 'kneel_collapse';
            sim.combatPhaseStartedAt = t;
            sim.combatPhaseEndsAt = t + 8.0; // 3.0s kneeling + 0.45s fall + 4.55s on ground
            soundManager.playMalePainCry(index + 2, true);
          } else {
            sim.knockVelX = awayX * (move === 'kick' ? 3.8 : 3.2);
            sim.knockVelZ = awayZ * (move === 'kick' ? 3.8 : 3.2);
            sim.combatPhase = 'stagger_fall_still';
            sim.combatPhaseStartedAt = t;
            sim.combatPhaseEndsAt = t + 6.4; // 1.15s unsteady stagger + 0.4s collapse + 4.85s on ground
            soundManager.playMalePainCry(index + 3, true);
          }
        } else {
          // 1st / 2nd hit: distinct reaction per move (Tát ôm má, Lên gối gập bụng, Đá ôm bụng, Đấm ôm đầu)
          sim.staggerReaction =
            move === 'slap'
              ? 'cheek'
              : move === 'knee'
                ? 'knee_gut'
                : move === 'kick'
                  ? 'stomach'
                  : 'head';
          sim.knockVelX = awayX * (move === 'kick' ? 3.6 : move === 'knee' ? 2.4 : 3.1);
          sim.knockVelZ = awayZ * (move === 'kick' ? 3.6 : move === 'knee' ? 2.4 : 3.1);
          sim.combatPhase = 'stagger_sway';
          sim.combatPhaseStartedAt = t;
          sim.combatPhaseEndsAt = t + (move === 'knee' ? 1.55 : 1.32);
          soundManager.playMalePainCry(move === 'kick' || move === 'knee' ? 1 : 0, false);
        }
      }

      // Trigger floor thud audio at the exact collapse moment for kneel_collapse (3.05s) and stagger_fall_still (1.15s)
      if (sim.combatPhase === 'kneel_collapse' && !sim.fallSoundPlayed && t - sim.combatPhaseStartedAt >= 3.05) {
        sim.fallSoundPlayed = true;
        soundManager.playFloorFall();
      } else if (
        sim.combatPhase === 'stagger_fall_still' &&
        !sim.fallSoundPlayed &&
        t - sim.combatPhaseStartedAt >= 1.15
      ) {
        sim.fallSoundPlayed = true;
        soundManager.playFloorFall();
      }

      // Advance Male Combat State Machine transitions
      if (sim.combatPhase === 'knockback' && t >= sim.combatPhaseEndsAt) {
        sim.combatPhase = 'angry_charge';
        sim.combatPhaseStartedAt = t;
        sim.combatPhaseEndsAt = t + 11.0;
        soundManager.playMaleAngryShout(index + sim.hitCount + 1);
      } else if (sim.combatPhase === 'knockdown_initial' && t >= sim.combatPhaseEndsAt) {
        sim.combatPhase = 'getting_up';
        sim.combatPhaseStartedAt = t;
        sim.combatPhaseEndsAt = t + 0.82;
      } else if (sim.combatPhase === 'getting_up' && t >= sim.combatPhaseEndsAt) {
        sim.combatPhase = 'angry_charge';
        sim.combatPhaseStartedAt = t;
        sim.combatPhaseEndsAt = t + 11.5;
        soundManager.playMaleAngryShout(index + sim.hitCount + 2);
      } else if (sim.combatPhase === 'stagger_sway' && t >= sim.combatPhaseEndsAt) {
        sim.combatPhase = 'angry_charge';
        sim.combatPhaseStartedAt = t;
        sim.combatPhaseEndsAt = t + 10.0;
      } else if (
        (sim.combatPhase === 'floor_pain' ||
          sim.combatPhase === 'kneel_collapse' ||
          sim.combatPhase === 'stagger_fall_still') &&
        t >= sim.combatPhaseEndsAt
      ) {
        sim.combatPhase = 'getting_up_calm';
        sim.combatPhaseStartedAt = t;
        sim.combatPhaseEndsAt = t + 0.95;
      } else if (sim.combatPhase === 'getting_up_calm' && t >= sim.combatPhaseEndsAt) {
        sim.combatPhase = 'patrol';
        sim.combatCooldownUntil = t + 6.5;
      } else if (
        sim.combatPhase === 'angry_charge' &&
        (t >= sim.combatPhaseEndsAt || distToPlayer > 6.8)
      ) {
        sim.combatPhase = 'patrol';
        sim.combatCooldownUntil = t + 3.5;
      }

      // Keep combat buttons visible through knockback/stagger/falling until NPC actually lies down on the floor!
      const isFightingThisNpc =
        liveCombatBus.activeNpcId === config.id ||
        useGameStore.getState().activeAngryNpcId === config.id;
      const isStillFallingToFloor =
        (sim.combatPhase === 'kneel_collapse' && t - sim.combatPhaseStartedAt < 3.05) ||
        (sim.combatPhase === 'stagger_fall_still' && t - sim.combatPhaseStartedAt < 1.15);
      const inActiveFightPhase =
        sim.combatPhase === 'angry_charge' ||
        sim.combatPhase === 'stagger_sway' ||
        sim.combatPhase === 'knockback' ||
        sim.combatPhase === 'getting_up' ||
        isStillFallingToFloor;
      const wantsCombatHud =
        inActiveFightPhase && distToPlayer <= (isFightingThisNpc ? 2.15 : 1.35);

      if (wantsCombatHud) {
        if (liveCombatBus.activeNpcId === null || liveCombatBus.activeNpcId === config.id) {
          liveCombatBus.activeNpcId = config.id;
          liveCombatBus.targetX = sim.x;
          liveCombatBus.targetZ = sim.z;
          if (useGameStore.getState().activeAngryNpcId !== config.id) {
            useGameStore.getState().setActiveAngryNpcId(config.id);
          }
        }
      } else if (liveCombatBus.activeNpcId === config.id) {
        liveCombatBus.activeNpcId = null;
        useGameStore.getState().setActiveAngryNpcId(null);
      }
    }

    // =========================================================================
    // B. FEMALE & PROTECTED NPC BEHAVIOR (Polite front-yield; protected NPCs never scold/fight)
    // =========================================================================
    const isRearApproach = frontDot < -0.06;
    if (
      !isCombatMale &&
      !isProtectedNpc &&
      !isCarSeated &&
      !isCarKnockdown &&
      !isCarDodging &&
      isRearApproach &&
      distToPlayer < 0.98 &&
      pSpeed > 0.14 &&
      playerClosingDot > 0.05 &&
      t >= sim.bumpCooldownUntil
    ) {
      const pushAwayX = -dirToPlayerX;
      const pushAwayZ = -dirToPlayerZ;
      const sideBias = index % 2 === 0 ? 0.28 : -0.28;
      const impulseX = pushAwayX - pushAwayZ * sideBias;
      const impulseZ = pushAwayZ + pushAwayX * sideBias;
      const impLen = Math.hypot(impulseX, impulseZ) || 1;

      sim.knockVelX = (impulseX / impLen) * 3.15;
      sim.knockVelZ = (impulseZ / impLen) * 3.15;
      sim.bumpAt = t;
      sim.scoldUntil = t + 3.4;
      sim.bumpCooldownUntil = t + 4.35;
      sim.yieldSide = 0;

      soundManager.playNpcBumpReaction(palette.gender === 'male', index + sim.scoldCount, palette.isChild);
      sim.scoldCount += 1;
    }

    const isScolding = !isCombatMale && !isCarKnockdown && !isCarDodging && t < sim.scoldUntil;

    let isYielding = false;
    if (!isCombatMale && !isCarSeated && !isCarKnockdown && !isCarDodging && !isScolding && distToPlayer < 1.98 && frontDot >= -0.06) {
      isYielding = true;
      const perpX = -dirToPlayerZ;
      const perpZ = dirToPlayerX;

      if (sim.yieldSide === 0) {
        const predPX = px + pvx * 0.35;
        const predPZ = pz + pvz * 0.35;
        const [candAX, candAZ] = resolveObstacleCollision(
          sim.x + perpX * 0.8,
          sim.z + perpZ * 0.8,
          bodyRadius
        );
        const [candBX, candBZ] = resolveObstacleCollision(
          sim.x - perpX * 0.8,
          sim.z - perpZ * 0.8,
          bodyRadius
        );
        const distA = Math.hypot(candAX - predPX, candAZ - predPZ);
        const distB = Math.hypot(candBX - predPX, candBZ - predPZ);
        sim.yieldSide = distA >= distB ? 1 : -1;
      }

      const closeness = THREE.MathUtils.clamp((1.98 - distToPlayer) / 1.35, 0.18, 1.0);
      const stepSpeed = 2.05 * closeness;
      const moveX = (perpX * sim.yieldSide * 0.88 - dirToPlayerX * 0.30) * stepSpeed * dt;
      const moveZ = (perpZ * sim.yieldSide * 0.88 - dirToPlayerZ * 0.30) * stepSpeed * dt;
      const [yieldX, yieldZ] = resolveObstacleCollision(sim.x + moveX, sim.z + moveZ, bodyRadius);
      sim.x = yieldX;
      sim.z = yieldZ;

      const politeAngle = Math.atan2(toPlayerX, toPlayerZ);
      sim.rotY += normalizeAngle(politeAngle - sim.rotY) * Math.min(1, dt * 5.2);
    } else if (distToPlayer > 2.25) {
      sim.yieldSide = 0;
    }

    // =========================================================================
    // C. LOCOMOTION (Angry Charge vs Scolding vs Waypoint Patrol)
    // =========================================================================
    const facePlayerYaw = Math.atan2(toPlayerX, toPlayerZ);

    if (isCarKnockdown || isCarDodging) {
      // Handled by vehicle collision / active dodge above
    } else if (isCombatMale && sim.combatPhase === 'angry_charge') {
      sim.rotY += normalizeAngle(facePlayerYaw - sim.rotY) * Math.min(1, dt * 12.0);
      // Charge angrily right up to striking range (~0.92m)
      if (distToPlayer > 0.94) {
        const chargeStep = 1.92 * dt;
        const [cx, cz] = resolveObstacleCollision(
          sim.x + dirToPlayerX * chargeStep,
          sim.z + dirToPlayerZ * chargeStep,
          bodyRadius
        );
        sim.x = cx;
        sim.z = cz;
      } else if (t - sim.lastSwingSoundAt > 1.35) {
        sim.lastSwingSoundAt = t;
        soundManager.playMaleAngryShout(index + Math.floor(t));
      }
    } else if (
      isCombatMale &&
      (sim.combatPhase === 'knockback' ||
        sim.combatPhase === 'getting_up' ||
        sim.combatPhase === 'stagger_sway')
    ) {
      sim.rotY += normalizeAngle(facePlayerYaw - sim.rotY) * Math.min(1, dt * 9.0);
    } else if (isScolding) {
      sim.rotY += normalizeAngle(facePlayerYaw - sim.rotY) * Math.min(1, dt * 11.5);
    } else if (!isYielding && (!isCombatMale || sim.combatPhase === 'patrol')) {
      if (t >= sim.pauseUntil) {
        const target = config.waypoints[sim.waypointIdx];
        const dxW = target[0] - sim.x;
        const dzW = target[1] - sim.z;
        const distW = Math.hypot(dxW, dzW);

        if (distW < 0.24) {
          sim.waypointIdx = (sim.waypointIdx + 1) % config.waypoints.length;
          sim.pauseUntil = t + config.pauseSeconds;
        } else {
          const desiredYaw = Math.atan2(dxW, dzW);
          sim.rotY += normalizeAngle(desiredYaw - sim.rotY) * Math.min(1, dt * 4.8);

          // Distant NPCs move slower ("di chuyển ít hơn")
          const speedMul = sim.lodTier >= 1 ? 0.42 : 1.0;
          const step = config.walkSpeed * speedMul * dt;
          const nextX = sim.x + (dxW / distW) * step;
          const nextZ = sim.z + (dzW / distW) * step;
          const [resolvedX, resolvedZ] = resolveObstacleCollision(nextX, nextZ, bodyRadius);
          sim.x = resolvedX;
          sim.z = resolvedZ;
        }
      }
    }

    // 5. Gentle NPC-to-NPC separation (skipped when lying on floor)
    if (
      !isCombatMale ||
      (sim.combatPhase !== 'floor_pain' &&
        sim.combatPhase !== 'kneel_collapse' &&
        sim.combatPhase !== 'stagger_fall_still' &&
        sim.combatPhase !== 'knockdown_initial')
    ) {
      for (const [otherId, other] of LIVE_NPC_COLLIDERS.entries()) {
        if (otherId === config.id) continue;
        const sdx = sim.x - other.x;
        const sdz = sim.z - other.z;
        const minSep = bodyRadius + other.radius + 0.04;
        const dSq = sdx * sdx + sdz * sdz;
        if (dSq < minSep * minSep && dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const push = (minSep - d) * 0.55;
          const [sepX, sepZ] = resolveObstacleCollision(
            sim.x + (sdx / d) * push,
            sim.z + (sdz / d) * push,
            bodyRadius
          );
          sim.x = sepX;
          sim.z = sepZ;
        }
      }
    }

    // 5b. Strict Solid Vehicle Separation: upright NPCs can NEVER walk through or stand inside the Tucson!
    if (!isCarKnockdown) {
      const [carSafeX, carSafeZ] = resolveNpcAgainstCar(sim.x, sim.z, bodyRadius);
      if (carSafeX !== sim.x || carSafeZ !== sim.z) {
        const [wallSafeX, wallSafeZ] = resolveObstacleCollision(carSafeX, carSafeZ, bodyRadius);
        sim.x = wallSafeX;
        sim.z = wallSafeZ;
      }
    }

    // Sync live collider
    const liveEntry = LIVE_NPC_COLLIDERS.get(config.id);
    if (liveEntry) {
      liveEntry.x = sim.x;
      liveEntry.z = sim.z;
    }

    const actualMoveDist = Math.hypot(sim.x - prevX, sim.z - prevZ);
    const actualSpeed = dt > 1e-4 ? actualMoveDist / dt : 0;
    const isMoving = actualSpeed > 0.08;

    if (isMoving) {
      sim.walkCycle += dt * (4.6 + actualSpeed * 3.4);
    }

    // =========================================================================
    // D. FULL-BODY ARTICULATION (Combat Poses, Floor Pain Curl, Walking, Scold)
    // =========================================================================
    const phase = index * 1.43;
    let rootY = isMoving && !isScolding && !inCombat ? Math.abs(Math.sin(sim.walkCycle)) * 0.017 : 0;
    let rootPitch = 0;
    let rootRoll = 0;

    let torsoPitch = 0.02;
    let torsoYaw = 0;
    let torsoRoll = 0;
    let headPitch = 0.01;
    let headYaw = 0;
    let headRoll = 0;

    let armPitchL = 0.02;
    let armRollL = 0.09;
    let elbowPitchL = -0.16;

    let armPitchR = 0.02;
    let armRollR = -0.09;
    let elbowPitchR = -0.16;

    let legPitchL = 0;
    let legPitchR = 0;
    let calfPitchL = 0;
    let calfPitchR = 0;

    const holdsRightProp = Boolean(palette.propKind && palette.propKind !== 'none');
    const holdsLeftBag = palette.propKind === 'dual_bags';

    if (isCarKnockdown) {
      // Knocked sprawling onto the marble floor by the Hyundai Tucson (stays cleanly ON TOP of y=0!)
      const elapsed = t - sim.carKnockdownStartedAt;
      const dropEase = 1 - Math.pow(1 - THREE.MathUtils.clamp(elapsed / 0.24, 0, 1), 3);
      const writhe = Math.sin(elapsed * 6.8) * 0.06;
      rootY = THREE.MathUtils.lerp(0, 0.27, dropEase);
      rootRoll = sim.staggerDir * 1.46 * dropEase + writhe * 0.35;
      rootPitch = -0.06 * dropEase;
      torsoPitch = 0.42 + writhe * 0.5;
      headPitch = 0.28;
      armPitchL = -1.62;
      armRollL = -0.25;
      elbowPitchL = -1.65;
      armPitchR = -1.66;
      armRollR = 0.25;
      elbowPitchR = -1.68;
      legPitchL = -1.05 + writhe * 0.5;
      calfPitchL = 1.45;
      legPitchR = -0.88 - writhe * 0.4;
      calfPitchR = 1.32;
    } else if (isCombatMale && sim.combatPhase === 'knockback') {
      const u = THREE.MathUtils.clamp((t - sim.combatPhaseStartedAt) / 0.62, 0, 1);
      torsoPitch = -0.32 * Math.sin(u * Math.PI);
      torsoRoll = sim.staggerDir * 0.18 * Math.sin(u * Math.PI);
      headPitch = -0.22;
      armPitchL = -0.85;
      armRollL = 0.42;
      elbowPitchL = -0.35;
      armPitchR = -0.92;
      armRollR = -0.45;
      elbowPitchR = -0.35;
      legPitchL = -0.28;
      calfPitchL = 0.35;
      legPitchR = 0.24;
      calfPitchR = 0.18;
    } else if (isCombatMale && sim.combatPhase === 'knockdown_initial') {
      // Knocked flat backward cleanly ON TOP of the mall floor (raised rootY so back/shoulders/head never clip below y=0!)
      const u = THREE.MathUtils.clamp((t - sim.combatPhaseStartedAt) / 0.35, 0, 1);
      const fallEase = 1 - Math.pow(1 - u, 3);
      rootY = THREE.MathUtils.lerp(0, 0.28, fallEase);
      rootPitch = -1.34 * fallEase;
      rootRoll = sim.staggerDir * 0.16 * fallEase;
      torsoPitch = 0.22;
      headPitch = 0.34;
      armPitchL = -0.78;
      armRollL = 0.52;
      elbowPitchL = -0.45;
      armPitchR = -0.68;
      armRollR = -0.52;
      elbowPitchR = -0.50;
      legPitchL = -0.52;
      calfPitchL = 0.78;
      legPitchR = -0.32;
      calfPitchR = 0.52;
    } else if (
      isCombatMale &&
      (sim.combatPhase === 'getting_up' || sim.combatPhase === 'getting_up_calm')
    ) {
      const dur = sim.combatPhase === 'getting_up' ? 0.82 : 0.95;
      const u = THREE.MathUtils.clamp((t - sim.combatPhaseStartedAt) / dur, 0, 1);
      const rise = u * u * (3 - 2 * u);
      rootY = THREE.MathUtils.lerp(0.30, 0, rise);
      rootPitch = THREE.MathUtils.lerp(-0.90, 0, rise);
      rootRoll = THREE.MathUtils.lerp(sim.staggerDir * 0.42, 0, rise);
      torsoPitch = THREE.MathUtils.lerp(0.58, 0.12, rise);
      armPitchL = THREE.MathUtils.lerp(-1.05, -0.35, rise);
      armPitchR = THREE.MathUtils.lerp(-1.05, -0.35, rise);
      elbowPitchL = -0.45;
      elbowPitchR = -0.45;
      legPitchL = THREE.MathUtils.lerp(-0.85, -0.1, rise);
      calfPitchL = THREE.MathUtils.lerp(1.25, 0.15, rise);
      legPitchR = THREE.MathUtils.lerp(-0.55, 0.08, rise);
      calfPitchR = THREE.MathUtils.lerp(0.85, 0.1, rise);
    } else if (isCombatMale && sim.combatPhase === 'angry_charge') {
      // Aggressive charging & throwing angry punches/kicks toward the player!
      const s = Math.sin(sim.walkCycle * 1.15);
      const inStrikeDist = distToPlayer < 1.28;
      const swingCycle = Math.sin((t - sim.combatPhaseStartedAt) * 7.8);
      const kickPulse = Math.max(0, Math.sin((t - sim.combatPhaseStartedAt) * 3.9));

      if (inStrikeDist) {
        // Fighting stance throwing alternating furious punches & menacing front kicks
        torsoPitch = 0.16 + Math.abs(swingCycle) * 0.08;
        torsoYaw = swingCycle * 0.34;
        torsoRoll = -swingCycle * 0.08;
        headPitch = -0.06;
        headYaw = -swingCycle * 0.14;

        armPitchR = -1.42 - Math.max(0, swingCycle) * 0.35;
        armRollR = -0.14;
        elbowPitchR = -0.95 + Math.max(0, swingCycle) * 0.82;

        armPitchL = -1.28 - Math.max(0, -swingCycle) * 0.32;
        armRollL = 0.16;
        elbowPitchL = -0.98 + Math.max(0, -swingCycle) * 0.78;

        if (kickPulse > 0.78) {
          // Threatening angry kick swing
          legPitchR = -1.08 * ((kickPulse - 0.78) / 0.22);
          calfPitchR = 0.25;
          legPitchL = 0.12;
          calfPitchL = 0.15;
        } else {
          legPitchL = -0.18;
          calfPitchL = 0.26;
          legPitchR = 0.22;
          calfPitchR = 0.22;
        }
      } else {
        // Fast aggressive jog with raised clenched fists
        rootY = Math.abs(s) * 0.032;
        torsoPitch = 0.18;
        torsoYaw = -s * 0.14;
        legPitchL = s * 0.56;
        legPitchR = -s * 0.56;
        calfPitchL = Math.max(0, -Math.cos(sim.walkCycle * 1.15)) * 0.75 + 0.12;
        calfPitchR = Math.max(0, Math.cos(sim.walkCycle * 1.15)) * 0.75 + 0.12;

        armPitchL = -1.05 - s * 0.22;
        armRollL = 0.18;
        elbowPitchL = -1.15;
        armPitchR = -1.15 + s * 0.22;
        armRollR = -0.18;
        elbowPitchR = -1.18;
      }
    } else if (isCombatMale && sim.combatPhase === 'stagger_sway') {
      // Hit 1 or Hit 2: distinct reaction per move (cheek slap, knee gut fold, stomach kick, head punch)
      const elapsed = t - sim.combatPhaseStartedAt;
      const sway = Math.sin(elapsed * 10.5) * Math.exp(-elapsed * 0.95);
      rootY = Math.abs(Math.sin(elapsed * 8.5)) * 0.022;

      if (sim.staggerReaction === 'cheek') {
        // Slapped hard across the cheek: head whips sideways & right hand clutches stinging cheek!
        torsoPitch = -0.18 + sway * 0.10;
        torsoRoll = sim.staggerDir * 0.28 + sway * 0.22;
        torsoYaw = -sim.staggerDir * 0.42;
        headPitch = -0.12;
        headYaw = -sim.staggerDir * 0.68;
        headRoll = sim.staggerDir * 0.28;
        armPitchR = -1.78;
        armRollR = 0.22;
        elbowPitchR = -1.82;
        armPitchL = -0.35;
        armRollL = 0.45;
        elbowPitchL = -0.62;
      } else if (sim.staggerReaction === 'knee_gut') {
        // Kneed in the stomach: folds deeply forward grasping solar plexus with knees buckling!
        rootY = -0.10;
        torsoPitch = 0.72 + Math.sin(elapsed * 8.5) * 0.10;
        torsoRoll = sway * 0.18;
        torsoYaw = sim.staggerDir * 0.10;
        headPitch = 0.52;
        headYaw = 0;
        headRoll = sway * 0.12;
        armPitchL = -0.82;
        armRollL = -0.38;
        elbowPitchL = -1.58;
        armPitchR = -0.84;
        armRollR = 0.38;
        elbowPitchR = -1.60;
      } else if (sim.staggerReaction === 'stomach') {
        // Kicked in the stomach: doubles forward clutching belly with BOTH hands
        torsoPitch = 0.42 + Math.sin(elapsed * 7.2) * 0.14;
        torsoRoll = sim.staggerDir * 0.22 + sway * 0.24;
        torsoYaw = sim.staggerDir * 0.18;
        headPitch = 0.34;
        headYaw = -sim.staggerDir * 0.16;
        headRoll = sim.staggerDir * 0.18;
        armPitchL = -0.76;
        armRollL = -0.34;
        elbowPitchL = -1.48;
        armPitchR = -0.78;
        armRollR = 0.34;
        elbowPitchR = -1.52;
      } else {
        // Punched in the head/face: leans backward clutching head/temples
        torsoPitch = -0.34 + Math.sin(elapsed * 6.5) * 0.16;
        torsoRoll = sim.staggerDir * 0.30 + sway * 0.28;
        torsoYaw = sim.staggerDir * 0.24;
        headPitch = -0.28;
        headYaw = -sim.staggerDir * 0.28;
        headRoll = sim.staggerDir * 0.22;
        armPitchL = -1.92 + sway * 0.14;
        armRollL = -0.24;
        elbowPitchL = -1.86;
        armPitchR = -1.96 - sway * 0.14;
        armRollR = 0.24;
        elbowPitchR = -1.88;
      }

      legPitchL = Math.sin(elapsed * 8.5) * 0.36 - 0.14;
      calfPitchL = sim.staggerReaction === 'knee_gut' ? 0.62 : 0.34;
      legPitchR = -Math.sin(elapsed * 8.5) * 0.36 + 0.14;
      calfPitchR = sim.staggerReaction === 'knee_gut' ? 0.65 : 0.38;
    } else if (isCombatMale && sim.combatPhase === 'kneel_collapse') {
      // NEW Effect 1: Drops to both knees hunched in agony for 3.0s, then collapses flat on back lying motionless!
      const elapsed = t - sim.combatPhaseStartedAt;
      if (elapsed < 3.0) {
        const dropU = THREE.MathUtils.clamp(elapsed / 0.36, 0, 1);
        const dropEase = 1 - Math.pow(1 - dropU, 3);
        const shiver = Math.sin(elapsed * 16.0) * 0.03;
        const sway = Math.sin(elapsed * 3.8) * 0.05;
        rootY = THREE.MathUtils.lerp(0, -0.36, dropEase);
        rootPitch = 0.08 * dropEase;
        rootRoll = sway * dropEase;
        torsoPitch = 0.62 * dropEase + shiver;
        torsoRoll = sway * 0.8;
        headPitch = 0.45 * dropEase;
        headYaw = Math.sin(elapsed * 4.5) * 0.14;
        armPitchL = -0.78 * dropEase;
        armRollL = -0.34 * dropEase;
        elbowPitchL = -1.52 * dropEase;
        armPitchR = -0.80 * dropEase;
        armRollR = 0.34 * dropEase;
        elbowPitchR = -1.55 * dropEase;
        legPitchL = -0.08 * dropEase;
        calfPitchL = 1.68 * dropEase;
        legPitchR = -0.05 * dropEase;
        calfPitchR = 1.68 * dropEase;
      } else {
        const fallU = THREE.MathUtils.clamp((elapsed - 3.0) / 0.44, 0, 1);
        const fallEase = fallU * fallU * (3 - 2 * fallU);
        const gp = computeNpcGroundPose(sim.groundPose, Math.max(0, elapsed - 3.0), sim.staggerDir, 0);
        rootY = THREE.MathUtils.lerp(-0.36, gp.rootY, fallEase);
        rootPitch = THREE.MathUtils.lerp(0.08, gp.rootPitch, fallEase);
        rootRoll = THREE.MathUtils.lerp(0, gp.rootRoll, fallEase);
        torsoPitch = THREE.MathUtils.lerp(0.62, gp.torsoPitch, fallEase);
        torsoYaw = THREE.MathUtils.lerp(0, gp.torsoYaw, fallEase);
        torsoRoll = THREE.MathUtils.lerp(0, gp.torsoRoll, fallEase);
        headPitch = THREE.MathUtils.lerp(0.45, gp.headPitch, fallEase);
        headYaw = THREE.MathUtils.lerp(0, gp.headYaw, fallEase);
        headRoll = THREE.MathUtils.lerp(0, gp.headRoll, fallEase);
        armPitchL = THREE.MathUtils.lerp(-0.78, gp.armPitchL, fallEase);
        armRollL = THREE.MathUtils.lerp(-0.34, gp.armRollL, fallEase);
        elbowPitchL = THREE.MathUtils.lerp(-1.52, gp.elbowPitchL, fallEase);
        armPitchR = THREE.MathUtils.lerp(-0.80, gp.armPitchR, fallEase);
        armRollR = THREE.MathUtils.lerp(0.34, gp.armRollR, fallEase);
        elbowPitchR = THREE.MathUtils.lerp(-1.55, gp.elbowPitchR, fallEase);
        legPitchL = THREE.MathUtils.lerp(-0.08, gp.legPitchL, fallEase);
        calfPitchL = THREE.MathUtils.lerp(1.68, gp.calfPitchL, fallEase);
        legPitchR = THREE.MathUtils.lerp(-0.05, gp.legPitchR, fallEase);
        calfPitchR = THREE.MathUtils.lerp(1.68, gp.calfPitchR, fallEase);
      }
    } else if (isCombatMale && sim.combatPhase === 'stagger_fall_still') {
      // NEW Effect 2: Staggers backward unsteadily (~1.15s), then topples over and lies completely motionless!
      const elapsed = t - sim.combatPhaseStartedAt;
      if (elapsed < 1.15) {
        const u = elapsed / 1.15;
        const wobble = Math.sin(elapsed * 11.0) * (0.28 + u * 0.24);
        rootY = Math.abs(Math.sin(elapsed * 9.0)) * 0.025;
        rootPitch = -0.16 - u * 0.28;
        rootRoll = wobble * 0.35;
        torsoPitch = -0.25 - u * 0.24;
        torsoRoll = wobble * 0.55;
        torsoYaw = Math.cos(elapsed * 7.5) * 0.22;
        headPitch = -0.22;
        headRoll = -wobble * 0.35;
        armPitchL = -1.25 + Math.sin(elapsed * 12) * 0.35;
        armRollL = 0.58;
        elbowPitchL = -0.65;
        armPitchR = -1.25 - Math.sin(elapsed * 12) * 0.35;
        armRollR = -0.58;
        elbowPitchR = -0.65;
        legPitchL = Math.sin(elapsed * 10.5) * 0.42;
        calfPitchL = 0.38;
        legPitchR = -Math.sin(elapsed * 10.5) * 0.42;
        calfPitchR = 0.42;
      } else {
        const fallU = THREE.MathUtils.clamp((elapsed - 1.15) / 0.38, 0, 1);
        const fallEase = 1 - Math.pow(1 - fallU, 3);
        const gp = computeNpcGroundPose(sim.groundPose, Math.max(0, elapsed - 1.15), sim.staggerDir, 0);
        rootY = THREE.MathUtils.lerp(0.02, gp.rootY, fallEase);
        rootPitch = THREE.MathUtils.lerp(-0.44, gp.rootPitch, fallEase);
        rootRoll = THREE.MathUtils.lerp(sim.staggerDir * 0.14, gp.rootRoll, fallEase);
        torsoPitch = THREE.MathUtils.lerp(-0.48, gp.torsoPitch, fallEase);
        torsoYaw = THREE.MathUtils.lerp(0, gp.torsoYaw, fallEase);
        torsoRoll = THREE.MathUtils.lerp(0, gp.torsoRoll, fallEase);
        headPitch = THREE.MathUtils.lerp(-0.22, gp.headPitch, fallEase);
        headYaw = THREE.MathUtils.lerp(0, gp.headYaw, fallEase);
        headRoll = THREE.MathUtils.lerp(0, gp.headRoll, fallEase);
        armPitchL = THREE.MathUtils.lerp(-1.25, gp.armPitchL, fallEase);
        armRollL = THREE.MathUtils.lerp(0.58, gp.armRollL, fallEase);
        elbowPitchL = THREE.MathUtils.lerp(-0.65, gp.elbowPitchL, fallEase);
        armPitchR = THREE.MathUtils.lerp(-1.25, gp.armPitchR, fallEase);
        armRollR = THREE.MathUtils.lerp(-0.58, gp.armRollR, fallEase);
        elbowPitchR = THREE.MathUtils.lerp(-0.65, gp.elbowPitchR, fallEase);
        legPitchL = THREE.MathUtils.lerp(0, gp.legPitchL, fallEase);
        calfPitchL = THREE.MathUtils.lerp(0.38, gp.calfPitchL, fallEase);
        legPitchR = THREE.MathUtils.lerp(0, gp.legPitchR, fallEase);
        calfPitchR = THREE.MathUtils.lerp(0.42, gp.calfPitchR, fallEase);
      }
    } else if (isCombatMale && sim.combatPhase === 'floor_pain') {
      const elapsed = t - sim.combatPhaseStartedAt;
      const dropEase = 1 - Math.pow(1 - THREE.MathUtils.clamp(elapsed / 0.28, 0, 1), 3);
      const gp = computeNpcGroundPose(sim.groundPose, elapsed, sim.staggerDir, 0);
      rootY = THREE.MathUtils.lerp(0, gp.rootY, dropEase);
      rootRoll = gp.rootRoll * dropEase;
      rootPitch = gp.rootPitch * dropEase;
      torsoPitch = gp.torsoPitch * dropEase;
      torsoYaw = gp.torsoYaw * dropEase;
      torsoRoll = gp.torsoRoll * dropEase;
      headPitch = gp.headPitch * dropEase;
      headYaw = gp.headYaw * dropEase;
      headRoll = gp.headRoll * dropEase;
      armPitchL = gp.armPitchL;
      armRollL = gp.armRollL;
      elbowPitchL = gp.elbowPitchL;
      armPitchR = gp.armPitchR;
      armRollR = gp.armRollR;
      elbowPitchR = gp.elbowPitchR;
      legPitchL = gp.legPitchL;
      calfPitchL = gp.calfPitchL;
      legPitchR = gp.legPitchR;
      calfPitchR = gp.calfPitchR;
    } else if (isScolding) {
      const sinceBump = t - sim.bumpAt;
      const stumbleJolt = sinceBump < 0.30 ? Math.sin((sinceBump / 0.30) * Math.PI) * 0.26 : 0;
      const scoldShake = Math.sin(t * 13.5);
      const fingerJab = Math.sin(t * 15.5);

      torsoPitch = 0.10 + stumbleJolt;
      torsoYaw = scoldShake * 0.06;
      torsoRoll = Math.cos(t * 7.0) * 0.03;

      headPitch = -0.04 + Math.abs(fingerJab) * 0.06;
      headYaw = scoldShake * 0.14;
      headRoll = Math.sin(t * 8.5) * 0.06;

      armPitchR = -1.36 + fingerJab * 0.12;
      armRollR = -0.06;
      elbowPitchR = -0.18 + fingerJab * 0.24;

      armPitchL = 0.14;
      armRollL = 0.46;
      elbowPitchL = -0.94;

      legPitchL = -0.08;
      calfPitchL = 0.12;
      legPitchR = 0.08;
      calfPitchR = 0.05;
    } else if (isPanicking) {
      // Panicked screaming sprint with raised flailing arms ("chạy tán loạn la hét")
      const s = Math.sin(sim.walkCycle * 1.45);
      const c = Math.cos(sim.walkCycle * 1.45);
      rootY = Math.abs(s) * 0.042;
      torsoPitch = 0.24;
      torsoYaw = -s * 0.14;
      torsoRoll = c * 0.08;
      headPitch = -0.10;
      headYaw = Math.sin(t * 9.5 + phase) * 0.26;
      headRoll = Math.cos(t * 8.2 + phase) * 0.12;

      armPitchL = -2.35 + s * 0.36;
      armRollL = 0.38 + Math.sin(t * 11 + phase) * 0.14;
      elbowPitchL = -0.75;
      armPitchR = -2.35 - s * 0.36;
      armRollR = -0.38 - Math.sin(t * 11 + phase) * 0.14;
      elbowPitchR = -0.75;

      legPitchL = s * 0.68;
      legPitchR = -s * 0.68;
      calfPitchL = Math.max(0, -c) * 0.92 + 0.14;
      calfPitchR = Math.max(0, c) * 0.92 + 0.14;
    } else if (isMoving) {
      const s = Math.sin(sim.walkCycle);
      const c = Math.cos(sim.walkCycle);

      legPitchL = s * 0.40;
      legPitchR = -s * 0.40;
      calfPitchL = Math.max(0, -c) * 0.56 + (s < 0 ? 0.08 : 0.02);
      calfPitchR = Math.max(0, c) * 0.56 + (s > 0 ? 0.08 : 0.02);

      torsoYaw = -s * 0.055;
      torsoRoll = c * 0.022;
      torsoPitch = isYielding ? 0.06 : 0.025;

      headYaw = isYielding ? 0 : Math.sin(t * 0.7 + phase) * 0.10;
      headPitch = isYielding ? 0.08 : 0.015;

      const isRightHandBag = palette.propKind === 'bag' || palette.propKind === 'dual_bags';
      const isPushingCart = palette.propKind === 'shopping_cart';
      const isHoldingBalloon = palette.propKind === 'balloon';
      const isHoldingCane = palette.propKind === 'cane';

      if (palette.isWheelchair) {
        // Seated calmly in wheelchair with smooth synchronized rim-pushing arm stroke
        rootY = 0;
        legPitchL = -1.44;
        legPitchR = -1.44;
        calfPitchL = 1.40;
        calfPitchR = 1.40;
        torsoPitch = 0.08 + Math.max(0, s) * 0.06;
        torsoYaw = 0;
        torsoRoll = 0;
        const pushPhase = Math.sin(sim.walkCycle * 0.9);
        armPitchL = -0.34 - pushPhase * 0.28;
        armRollL = 0.18;
        elbowPitchL = -0.58 + pushPhase * 0.22;
        armPitchR = -0.34 - pushPhase * 0.28;
        armRollR = -0.18;
        elbowPitchR = -0.58 + pushPhase * 0.22;
      } else if (isPushingCart) {
        armPitchL = -0.64;
        armRollL = 0.04;
        elbowPitchL = -0.34;
        armPitchR = -0.64;
        armRollR = -0.04;
        elbowPitchR = -0.34;
      } else {
        armPitchL = holdsLeftBag ? -s * 0.07 : palette.isPregnant ? -0.22 : -s * 0.30;
        elbowPitchL = holdsLeftBag ? -0.03 : palette.isPregnant ? -0.45 : -0.16 - Math.max(0, s) * 0.16;

        if (isHoldingCane) {
          armPitchR = -0.38 + s * 0.10;
          elbowPitchR = -0.42;
          torsoPitch = 0.09;
        } else if (palette.propKind === 'rolling_basket') {
          armPitchR = 0.24 + s * 0.02;
          elbowPitchR = -0.14;
        } else if (isHoldingBalloon) {
          armPitchR = -0.52 + s * 0.04;
          elbowPitchR = -0.56;
        } else if (palette.propKind === 'basket') {
          armPitchR = -0.28 + s * 0.08;
          elbowPitchR = -0.52;
        } else if (isRightHandBag) {
          armPitchR = s * 0.07;
          elbowPitchR = -0.03;
        } else if (holdsRightProp) {
          armPitchR = -0.14 + s * 0.10;
          elbowPitchR = -0.34;
        } else {
          armPitchR = s * 0.30;
          elbowPitchR = -0.16 - Math.max(0, -s) * 0.16;
        }
      }
    } else {
      const isRightHandBag = palette.propKind === 'bag' || palette.propKind === 'dual_bags';
      const isPushingCart = palette.propKind === 'shopping_cart';
      const isHoldingBalloon = palette.propKind === 'balloon';
      const isHoldingCane = palette.propKind === 'cane';
      torsoPitch = isYielding ? 0.07 : palette.isElderly ? 0.08 : Math.sin(t * 1.9 + phase) * 0.02;
      torsoRoll = Math.sin(t * 1.1 + phase) * 0.025;
      headYaw = isYielding ? 0 : Math.sin(t * 0.85 + phase) * 0.22;
      headPitch = isYielding ? 0.09 : 0.02 + Math.sin(t * 1.3 + phase) * 0.03;

      if (palette.isWheelchair) {
        legPitchL = -1.44;
        legPitchR = -1.44;
        calfPitchL = 1.40;
        calfPitchR = 1.40;
        armPitchL = -0.36;
        armRollL = 0.18;
        elbowPitchL = -0.62;
        armPitchR = -0.36;
        armRollR = -0.18;
        elbowPitchR = -0.62;
      } else if (isPushingCart) {
        armPitchL = -0.64;
        armRollL = 0.04;
        elbowPitchL = -0.34;
        armPitchR = -0.64;
        armRollR = -0.04;
        elbowPitchR = -0.34;
      } else {
        if (isHoldingCane) {
          armPitchR = -0.36;
          elbowPitchR = -0.44;
        } else if (palette.propKind === 'rolling_basket') {
          armPitchR = 0.24;
          elbowPitchR = -0.14;
        } else if (isHoldingBalloon) {
          armPitchR = -0.52;
          elbowPitchR = -0.56;
        } else if (isRightHandBag) {
          armPitchR = 0.02;
          elbowPitchR = -0.03;
        } else if (holdsRightProp) {
          armPitchR = -0.16;
          elbowPitchR = palette.propKind === 'basket' ? -0.52 : -0.36;
        }
        if (holdsLeftBag) {
          armPitchL = 0.02;
          elbowPitchL = -0.03;
        } else if (palette.isPregnant) {
          armPitchL = -0.24;
          elbowPitchL = -0.52;
        }
      }
    }

    const k = inCombat || isScolding ? 13.0 : 8.5;
    grp.position.set(sim.x, THREE.MathUtils.damp(grp.position.y, rootY, k, dt), sim.z);
    grp.rotation.y = sim.rotY;
    grp.rotation.x = THREE.MathUtils.damp(grp.rotation.x, rootPitch, k, dt);
    grp.rotation.z = THREE.MathUtils.damp(grp.rotation.z, rootRoll, k, dt);

    rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, torsoPitch, k, dt);
    rig.torso.rotation.y = THREE.MathUtils.damp(rig.torso.rotation.y, torsoYaw, k, dt);
    rig.torso.rotation.z = THREE.MathUtils.damp(rig.torso.rotation.z, torsoRoll, k, dt);

    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, headPitch, k, dt);
    rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, headYaw, k, dt);
    rig.head.rotation.z = THREE.MathUtils.damp(rig.head.rotation.z, headRoll, k, dt);

    if (rig.leftArm && rig.leftForearm) {
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, armPitchL, k, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, armRollL, k, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, elbowPitchL, k, dt);
    }
    if (rig.rightArm && rig.rightForearm) {
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, armPitchR, k, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, armRollR, k, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, elbowPitchR, k, dt);
    }
    if (rig.leftLeg && rig.leftCalf) {
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, legPitchL, k, dt);
      rig.leftCalf.rotation.x = THREE.MathUtils.damp(rig.leftCalf.rotation.x, calfPitchL, k, dt);
    }
    if (rig.rightLeg && rig.rightCalf) {
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, legPitchR, k, dt);
      rig.rightCalf.rotation.x = THREE.MathUtils.damp(rig.rightCalf.rotation.x, calfPitchR, k, dt);
    }

    // 7. Facial Expression & Natural Blinking (active only at Tier 0 close range)
    if (rig.faceMat && sim.lodTier === 0) {
      if (!isScolding && !inCombat && t >= sim.nextBlinkAt) {
        sim.blinkUntil = t + 0.14;
        sim.nextBlinkAt = t + 2.7 + (index % 3) * 0.85;
      }

      let desiredExpr: ChibiExpression = 'neutral';
      if (
        isCarKnockdown ||
        (isCombatMale &&
          (sim.combatPhase === 'floor_pain' ||
            sim.combatPhase === 'kneel_collapse' ||
            sim.combatPhase === 'stagger_fall_still' ||
            sim.combatPhase === 'stagger_sway' ||
            sim.combatPhase === 'knockdown_initial'))
      ) {
        desiredExpr = 'pain';
      } else if (
        isScolding ||
        (isCombatMale &&
          (sim.combatPhase === 'angry_charge' ||
            sim.combatPhase === 'knockback' ||
            sim.combatPhase === 'getting_up'))
      ) {
        desiredExpr = 'angry';
      } else if (isPanicking) {
        desiredExpr = 'surprised';
      } else if (t < sim.blinkUntil) {
        desiredExpr = 'blink';
      } else if (isYielding) {
        desiredExpr = 'smile';
      } else if (Math.sin(t * 0.42 + phase) > 0.35) {
        desiredExpr = 'smile';
      }

      if (desiredExpr !== sim.appliedExpr) {
        sim.appliedExpr = desiredExpr;
        rig.faceMat.map = exprTextures[desiredExpr];
        rig.faceMat.needsUpdate = true;
      }
    }
  });

  return (
    <group
      ref={groupRef}
      name={`mall-shopper-${config.id}`}
      position={[initPos[0], 0, initPos[1]]}
      rotation={[0, initRotY, 0]}
    >
      <ChibiAvatar
        palette={palette}
        pose="standing"
        initialTexture={exprTextures.neutral}
        rigRefs={rigRefs}
      />
    </group>
  );
}

interface FamilyMemberSpec {
  id: string;
  /** Lateral offset (left/right) relative to family leader heading */
  offsetRight: number;
  /** Longitudinal offset (forward/back) relative to family leader heading */
  offsetForward: number;
  paletteOpts: Omit<ResolveChibiPaletteOptions, 'role'>;
}

interface FamilyGroupConfig {
  id: string;
  walkSpeed: number;
  pauseSeconds: number;
  waypoints: Array<[number, number]>;
  startWaypointIndex: number;
  members: FamilyMemberSpec[];
}

/**
 * 3 Cohesive Family NPC Groups strolling together through the Atrium & WinMart:
 * - Adults pushing floor-flush 3D supermarket shopping carts ("xe chở giỏ hàng")
 * - Partners carrying bright multi-brand, multi-size shopping bags
 * - Children walking happily alongside holding colorful floating helium balloons!
 */
const MALL_FAMILY_GROUPS: FamilyGroupConfig[] = [
  // Family 1: Central-West Atrium Promenade (Dad pushing shopping cart, Mom with bright bags, Daughter with cherry-red balloon)
  {
    id: 'family_atrium_promenade',
    walkSpeed: 0.78,
    pauseSeconds: 2.2,
    waypoints: [
      [-11.8, -12.6],
      [-11.8, 1.8],
      [-11.8, 12.6],
      [-4.2, 13.4],
      [-4.2, 7.6],
      [-11.8, 4.4],
      [-11.8, -7.8]
    ],
    startWaypointIndex: 0,
    members: [
      {
        id: 'fam1_dad_cart',
        offsetRight: 0,
        offsetForward: 0,
        paletteOpts: {
          seed: 7101,
          gender: 'male',
          outfitKindOverride: 'male_casual_shirt',
          topColorOverride: '#4d9ee8',
          collarColorOverride: '#ffffff',
          bottomColorOverride: '#c7b89c',
          shoeColorOverride: '#f4f4f2',
          propKind: 'shopping_cart'
        }
      },
      {
        id: 'fam1_mom_bags',
        offsetRight: 0.86,
        offsetForward: -0.08,
        paletteOpts: {
          seed: 7102,
          gender: 'female',
          hairStyle: 'long_straight',
          outfitKindOverride: 'wrap_dress',
          topColorOverride: '#ffe6ec',
          collarColorOverride: '#ffd0dc',
          ribbonColorOverride: '#ff7096',
          shoeColorOverride: '#f8f5f0',
          propKind: 'dual_bags'
        }
      },
      {
        id: 'fam1_daughter_balloon',
        offsetRight: 1.48,
        offsetForward: 0.24,
        paletteOpts: {
          seed: 7103,
          gender: 'female',
          isChild: true,
          hairStyle: 'ponytail_neat',
          topColorOverride: '#fff176',
          collarColorOverride: '#ffffff',
          bottomColorOverride: '#ff6f91',
          shoeColorOverride: '#ffffff',
          miniSkirt: true,
          propKind: 'balloon',
          balloonColor: '#ff3b5c'
        }
      }
    ]
  },
  // Family 2: WinMart Supermarket & Concourse (Mom pushing shopping cart, Dad with bright bags, 2 kids with sky-blue & yellow balloons)
  {
    id: 'family_winmart_shoppers',
    walkSpeed: 0.74,
    pauseSeconds: 2.5,
    waypoints: [
      winmartLocalToWorld(-1.4, 15.6),
      winmartLocalToWorld(-1.4, 21.8),
      winmartLocalToWorld(2.6, 21.8),
      winmartLocalToWorld(2.6, 33.8),
      winmartLocalToWorld(-5.4, 33.8),
      winmartLocalToWorld(-5.4, 21.8)
    ],
    startWaypointIndex: 0,
    members: [
      {
        id: 'fam2_mom_cart',
        offsetRight: 0,
        offsetForward: 0,
        paletteOpts: {
          seed: 7201,
          gender: 'female',
          hairStyle: 'half_up',
          outfitKindOverride: 'skirt_blouse',
          topColorOverride: '#ffffff',
          collarColorOverride: '#e3f4ec',
          bottomColorOverride: '#5cb896',
          shoeColorOverride: '#f5f5f2',
          propKind: 'shopping_cart'
        }
      },
      {
        id: 'fam2_dad_bags',
        offsetRight: -0.88,
        offsetForward: -0.10,
        paletteOpts: {
          seed: 7202,
          gender: 'male',
          outfitKindOverride: 'male_casual_shirt',
          topColorOverride: '#f8fafc',
          collarColorOverride: '#dbeafe',
          bottomColorOverride: '#3b4e6b',
          shoeColorOverride: '#f0f2f5',
          propKind: 'dual_bags'
        }
      },
      {
        id: 'fam2_son_balloon',
        offsetRight: 0.82,
        offsetForward: 0.30,
        paletteOpts: {
          seed: 7203,
          gender: 'male',
          isChild: true,
          topColorOverride: '#38bdf8',
          collarColorOverride: '#ffffff',
          bottomColorOverride: '#334155',
          shoeColorOverride: '#ffffff',
          shortsBottom: true,
          propKind: 'balloon',
          balloonColor: '#29c5ff'
        }
      },
      {
        id: 'fam2_girl_balloon',
        offsetRight: -1.46,
        offsetForward: 0.16,
        paletteOpts: {
          seed: 7204,
          gender: 'female',
          isChild: true,
          hairStyle: 'shoulder_layered',
          topColorOverride: '#ffb3d9',
          collarColorOverride: '#ffffff',
          bottomColorOverride: '#ffffff',
          shoeColorOverride: '#ffd166',
          miniSkirt: true,
          propKind: 'balloon',
          balloonColor: '#ffd629'
        }
      }
    ]
  },
  // Family 3: East Promenade & Atrium Loop (Dad pushing shopping cart, Mom with bright boutique bags, Son with mint balloon)
  {
    id: 'family_east_concourse',
    walkSpeed: 0.76,
    pauseSeconds: 2.3,
    waypoints: [
      [11.2, 13.8],
      [11.2, 3.2],
      [11.2, -9.8],
      [4.2, -13.8],
      [-5.2, -13.8],
      [5.4, -12.8],
      [11.2, -5.2]
    ],
    startWaypointIndex: 0,
    members: [
      {
        id: 'fam3_dad_cart',
        offsetRight: 0,
        offsetForward: 0,
        paletteOpts: {
          seed: 7301,
          gender: 'male',
          outfitKindOverride: 'male_casual_shirt',
          topColorOverride: '#e8f5e9',
          collarColorOverride: '#c8e6c9',
          bottomColorOverride: '#526070',
          shoeColorOverride: '#f8fafc',
          propKind: 'shopping_cart'
        }
      },
      {
        id: 'fam3_mom_bags',
        offsetRight: -0.86,
        offsetForward: -0.06,
        paletteOpts: {
          seed: 7302,
          gender: 'female',
          hairStyle: 'side_lob',
          outfitKindOverride: 'wide_trousers',
          topColorOverride: '#fff3c4',
          collarColorOverride: '#ffffff',
          bottomColorOverride: '#64748b',
          shoeColorOverride: '#f4f0e8',
          propKind: 'dual_bags'
        }
      },
      {
        id: 'fam3_boy_balloon',
        offsetRight: 0.84,
        offsetForward: 0.22,
        paletteOpts: {
          seed: 7303,
          gender: 'male',
          isChild: true,
          topColorOverride: '#ff7043',
          collarColorOverride: '#ffffff',
          bottomColorOverride: '#3b82f6',
          shoeColorOverride: '#ffffff',
          shortsBottom: true,
          propKind: 'balloon',
          balloonColor: '#2ee69d'
        }
      }
    ]
  }
];

interface SharedFamilyLeaderState {
  x: number;
  z: number;
  rotY: number;
  waypointIdx: number;
  pauseUntil: number;
  isMoving: boolean;
  walkCycle: number;
}

function FamilyMemberInstance({
  member,
  leaderRef,
  memberIndex
}: {
  member: FamilyMemberSpec;
  leaderRef: React.MutableRefObject<SharedFamilyLeaderState>;
  memberIndex: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const rigRefs = useRef<ChibiRigRefs>({
    torso: null,
    head: null,
    leftArm: null,
    leftForearm: null,
    rightArm: null,
    rightForearm: null,
    leftLeg: null,
    leftCalf: null,
    rightLeg: null,
    rightCalf: null,
    faceMat: null
  });

  const palette = useMemo(
    () =>
      resolveChibiPalette({
        role: 'customer',
        ...member.paletteOpts
      }),
    [member]
  );

  const exprTextures = useChibiExpressionTextures(palette);
  const bodyRadius = palette.isChild ? 0.22 : 0.29;
  const phase = memberIndex * 1.15;

  const initLeader = leaderRef.current;
  const initFwdX = Math.sin(initLeader.rotY);
  const initFwdZ = Math.cos(initLeader.rotY);
  const initRightX = Math.cos(initLeader.rotY);
  const initRightZ = -Math.sin(initLeader.rotY);
  const initX = initLeader.x + initRightX * member.offsetRight + initFwdX * member.offsetForward;
  const initZ = initLeader.z + initRightZ * member.offsetRight + initFwdZ * member.offsetForward;

  const simRef = useRef({
    x: initX,
    z: initZ,
    rotY: initLeader.rotY,
    carDodgeSide: 0 as -1 | 0 | 1,
    walkCycle: memberIndex * 0.7,
    nextBlinkAt: 2.2 + memberIndex * 0.65,
    blinkUntil: 0,
    appliedExpr: 'smile' as ChibiExpression
  });

  useEffect(() => {
    const id = member.id;
    LIVE_NPC_COLLIDERS.set(id, { x: initX, z: initZ, radius: bodyRadius, isStaff: false });
    return () => {
      LIVE_NPC_COLLIDERS.delete(id);
    };
  }, [member.id, initX, initZ, bodyRadius]);

  useFrame((state, rawDelta) => {
    const grp = groupRef.current;
    const rig = rigRefs.current;
    if (!grp || !rig.torso || !rig.head) return;
    const st = useGameStore.getState();
    if (st.carBoardingState !== 'outside' || st.isRidingScooter || isNpcSuppressedAt(simRef.current.x, simRef.current.z)) {
      if (grp.visible) grp.visible = false;
      LIVE_NPC_COLLIDERS.delete(member.id);
      return;
    }
    if (!grp.visible) grp.visible = true;

    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const sim = simRef.current;
    const leader = leaderRef.current;

    const fwdX = Math.sin(leader.rotY);
    const fwdZ = Math.cos(leader.rotY);
    const rightX = Math.cos(leader.rotY);
    const rightZ = -Math.sin(leader.rotY);
    const targetX = leader.x + rightX * member.offsetRight + fwdX * member.offsetForward;
    const targetZ = leader.z + rightZ * member.offsetRight + fwdZ * member.offsetForward;

    // Agile car dodge & panic scatter so family shoppers & kids run away in panic when Tucson approaches
    const carDist = Math.hypot(liveCarState.x - sim.x, liveCarState.z - sim.z);
    const absCarSpeed = Math.abs(liveCarState.speed);
    const carFwdX = Math.sin(liveCarState.yaw) * Math.sign(liveCarState.speed || 1);
    const carFwdZ = Math.cos(liveCarState.yaw) * Math.sign(liveCarState.speed || 1);
    const aheadProj = (sim.x - liveCarState.x) * carFwdX + (sim.z - liveCarState.z) * carFwdZ;
    const familyPanicNear =
      (absCarSpeed > 0.24 && aheadProj > -1.2 && aheadProj < 13.0 && carDist < 12.5) ||
      (carDist < 9.5 && (absCarSpeed > 0.35 || liveCarState.hornActive || t - liveCarState.lastCrowdPanicAt < 3.8));

    const dodge = computeNpcAgileCarDodge(
      sim.x,
      sim.z,
      bodyRadius,
      sim.carDodgeSide,
      dt,
      resolveObstacleCollision
    );
    let stepMove = 0;
    let isFamilyPanicking = false;

    if (dodge.dodging) {
      isFamilyPanicking = true;
      sim.carDodgeSide = dodge.side > 0 ? 1 : dodge.side < 0 ? -1 : 0;
      stepMove = Math.hypot(dodge.x - sim.x, dodge.z - sim.z);
      sim.x = dodge.x;
      sim.z = dodge.z;
      sim.rotY = normalizeAngle(sim.rotY + normalizeAngle(dodge.yaw - sim.rotY) * Math.min(1, dt * 14));
    } else if (familyPanicNear) {
      isFamilyPanicking = true;
      const scatterAngle =
        Math.atan2(sim.x - liveCarState.x, sim.z - liveCarState.z) + Math.sin(phase * 3.7) * 0.72;
      const escX = Math.sin(scatterAngle);
      const escZ = Math.cos(scatterAngle);
      const sprint = palette.isChild ? 3.55 : 3.85;
      const [rx, rz] = resolveObstacleCollision(
        sim.x + escX * sprint * dt,
        sim.z + escZ * sprint * dt,
        bodyRadius
      );
      const [cx, cz] = resolveNpcAgainstCar(rx, rz, bodyRadius);
      stepMove = Math.hypot(cx - sim.x, cz - sim.z);
      sim.x = cx;
      sim.z = cz;
      sim.rotY = normalizeAngle(sim.rotY + normalizeAngle(scatterAngle - sim.rotY) * Math.min(1, dt * 12));
    } else {
      const dx = targetX - sim.x;
      const dz = targetZ - sim.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.04) {
        const catchupSpeed = Math.min(2.6, Math.max(0.85, dist * 2.4));
        const move = Math.min(dist, catchupSpeed * dt);
        const nx = sim.x + (dx / dist) * move;
        const nz = sim.z + (dz / dist) * move;
        const [rx, rz] = resolveObstacleCollision(nx, nz, bodyRadius);
        const [cx, cz] = resolveNpcAgainstCar(rx, rz, bodyRadius);
        stepMove = Math.hypot(cx - sim.x, cz - sim.z);
        sim.x = cx;
        sim.z = cz;
      }
      const desiredYaw = dist > 0.55 ? Math.atan2(dx, dz) : leader.rotY;
      sim.rotY = normalizeAngle(sim.rotY + normalizeAngle(desiredYaw - sim.rotY) * Math.min(1, dt * 6.5));
    }

    const col = LIVE_NPC_COLLIDERS.get(member.id);
    if (col) {
      col.x = sim.x;
      col.z = sim.z;
    }

    const isMoving = stepMove > 0.0025;
    if (isMoving) {
      sim.walkCycle += (stepMove / Math.max(dt, 1e-4)) * dt * (palette.isChild ? 5.6 : 4.2);
    }

    const s = Math.sin(sim.walkCycle);
    const c = Math.cos(sim.walkCycle);
    const isPushingCart = palette.propKind === 'shopping_cart';
    const isHoldingBalloon = palette.propKind === 'balloon';
    const isDualBags = palette.propKind === 'dual_bags';

    let legPitchL = 0;
    let legPitchR = 0;
    let calfPitchL = 0;
    let calfPitchR = 0;
    let torsoPitch = 0.02;
    let torsoYaw = 0;
    let torsoRoll = 0;
    let headPitch = 0.01;
    let headYaw = Math.sin(t * 0.7 + phase) * 0.14;
    let armPitchL = 0.02;
    let armRollL = 0.09;
    let elbowPitchL = -0.14;
    let armPitchR = 0.02;
    let armRollR = -0.09;
    let elbowPitchR = -0.14;

    if (isMoving) {
      legPitchL = s * 0.38;
      legPitchR = -s * 0.38;
      calfPitchL = Math.max(0, -c) * 0.54 + (s < 0 ? 0.07 : 0.02);
      calfPitchR = Math.max(0, c) * 0.54 + (s > 0 ? 0.07 : 0.02);
      torsoYaw = -s * 0.045;
      torsoRoll = c * 0.02;
      torsoPitch = isPushingCart ? 0.045 : 0.025;
    } else {
      torsoPitch = Math.sin(t * 1.8 + phase) * 0.018;
      torsoRoll = Math.sin(t * 1.1 + phase) * 0.02;
    }

    if (isFamilyPanicking) {
      torsoPitch = 0.16;
      armPitchL = -2.35 + Math.sin(t * 14 + phase) * 0.38;
      armRollL = 0.42;
      elbowPitchL = -0.35;
      armPitchR = -2.35 - Math.sin(t * 14 + phase) * 0.38;
      armRollR = -0.42;
      elbowPitchR = -0.35;
    } else if (isPushingCart) {
      armPitchL = -0.64;
      armRollL = 0.04;
      elbowPitchL = -0.34;
      armPitchR = -0.64;
      armRollR = -0.04;
      elbowPitchR = -0.34;
    } else if (isHoldingBalloon) {
      armPitchR = -0.52 + (isMoving ? s * 0.04 : Math.sin(t * 1.6 + phase) * 0.03);
      elbowPitchR = -0.56;
      armPitchL = isMoving ? -s * 0.32 : 0.04;
      elbowPitchL = isMoving ? -0.18 : -0.12;
    } else if (isDualBags) {
      armPitchL = isMoving ? -s * 0.07 : 0.02;
      elbowPitchL = -0.03;
      armPitchR = isMoving ? s * 0.07 : 0.02;
      elbowPitchR = -0.03;
    }

    const k = 8.5;
    grp.position.set(sim.x, 0, sim.z);
    grp.rotation.y = sim.rotY;

    rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, torsoPitch, k, dt);
    rig.torso.rotation.y = THREE.MathUtils.damp(rig.torso.rotation.y, torsoYaw, k, dt);
    rig.torso.rotation.z = THREE.MathUtils.damp(rig.torso.rotation.z, torsoRoll, k, dt);
    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, headPitch, k, dt);
    rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, headYaw, k, dt);

    if (rig.leftArm && rig.leftForearm) {
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, armPitchL, k, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, armRollL, k, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, elbowPitchL, k, dt);
    }
    if (rig.rightArm && rig.rightForearm) {
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, armPitchR, k, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, armRollR, k, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, elbowPitchR, k, dt);
    }
    if (rig.leftLeg && rig.leftCalf) {
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, legPitchL, k, dt);
      rig.leftCalf.rotation.x = THREE.MathUtils.damp(rig.leftCalf.rotation.x, calfPitchL, k, dt);
    }
    if (rig.rightLeg && rig.rightCalf) {
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, legPitchR, k, dt);
      rig.rightCalf.rotation.x = THREE.MathUtils.damp(rig.rightCalf.rotation.x, calfPitchR, k, dt);
    }

    if (rig.faceMat) {
      if (t >= sim.nextBlinkAt) {
        sim.blinkUntil = t + 0.14;
        sim.nextBlinkAt = t + 2.8 + (memberIndex % 3) * 0.75;
      }
      const desiredExpr: ChibiExpression = dodge.dodging
        ? 'surprised'
        : t < sim.blinkUntil
          ? 'blink'
          : 'smile';
      if (desiredExpr !== sim.appliedExpr) {
        sim.appliedExpr = desiredExpr;
        rig.faceMat.map = exprTextures[desiredExpr];
        rig.faceMat.needsUpdate = true;
      }
    }
  });

  return (
    <group
      ref={groupRef}
      name={`mall-family-${member.id}`}
      position={[initX, 0, initZ]}
      rotation={[0, initLeader.rotY, 0]}
    >
      <ChibiAvatar
        palette={palette}
        pose="standing"
        initialTexture={exprTextures.smile}
        rigRefs={rigRefs}
      />
    </group>
  );
}

function FamilyGroupController({ group }: { group: FamilyGroupConfig }) {
  const familyRootRef = useRef<THREE.Group>(null);
  const lodTierRef = useRef<0 | 1 | 2>(0);
  const lodCheckRef = useRef(0);
  const startIdx = group.startWaypointIndex % group.waypoints.length;
  const nextIdx = (startIdx + 1) % group.waypoints.length;
  const initPos = group.waypoints[startIdx];
  const nextPos = group.waypoints[nextIdx];
  const initRotY = Math.atan2(nextPos[0] - initPos[0], nextPos[1] - initPos[1]);

  const leaderRef = useRef<SharedFamilyLeaderState>({
    x: initPos[0],
    z: initPos[1],
    rotY: initRotY,
    waypointIdx: nextIdx,
    pauseUntil: 0,
    isMoving: true,
    walkCycle: 0
  });

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const leader = leaderRef.current;

    // Progressive 3-tier distance layering for atrium family groups
    lodCheckRef.current += dt;
    if (lodCheckRef.current >= 0.22 && familyRootRef.current) {
      lodCheckRef.current = 0;
      const dist = Math.hypot(_playerMotion.x - leader.x, _playerMotion.z - leader.z);
      const farCut = lodTierRef.current === 2 ? 25.0 : 27.5;
      const midCut = lodTierRef.current >= 1 ? 13.2 : 14.8;
      const nextTier: 0 | 1 | 2 = dist > farCut ? 2 : dist > midCut ? 1 : 0;
      if (nextTier !== lodTierRef.current) {
        lodTierRef.current = nextTier;
        applyNpcDistanceLayer(familyRootRef.current, nextTier);
      }
    }

    if (t < leader.pauseUntil) {
      leader.isMoving = false;
      return;
    }

    const wp = group.waypoints[leader.waypointIdx];
    const dx = wp[0] - leader.x;
    const dz = wp[1] - leader.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.35) {
      leader.waypointIdx = (leader.waypointIdx + 1) % group.waypoints.length;
      leader.pauseUntil = t + group.pauseSeconds;
      leader.isMoving = false;
      return;
    }

    const step = Math.min(dist, group.walkSpeed * dt);
    const nx = leader.x + (dx / dist) * step;
    const nz = leader.z + (dz / dist) * step;
    const [sx, sz] = resolveObstacleCollision(nx, nz, 0.34);
    leader.x = sx;
    leader.z = sz;
    leader.isMoving = true;

    const targetYaw = Math.atan2(dx, dz);
    leader.rotY = normalizeAngle(leader.rotY + normalizeAngle(targetYaw - leader.rotY) * Math.min(1, dt * 4.5));
  });

  return (
    <group ref={familyRootRef} name={`family-group-${group.id}`}>
      {group.members.map((member, mIdx) => (
        <FamilyMemberInstance
          key={member.id}
          member={member}
          leaderRef={leaderRef}
          memberIndex={mIdx}
        />
      ))}
    </group>
  );
}

interface ShopMirrorNpcSpec {
  id: string;
  shopId: 'clothing' | 'canifa' | 'sports' | 'shoes';
  gender: 'male' | 'female';
  name: string;
  browsePos: [number, number];
  phaseOffset: number;
  paletteOpts: Omit<ResolveChibiPaletteOptions, 'role'>;
}

const SHOP_MIRROR_NPCS: ShopMirrorNpcSpec[] = [
  {
    id: 'mirror_npc_uniqlo_man',
    shopId: 'clothing',
    gender: 'male',
    name: 'Khách nam soi gương UNIQLO',
    browsePos: [-40.2, 18.8],
    phaseOffset: 0,
    paletteOpts: {
      seed: 9401,
      gender: 'male',
      outfitKindOverride: 'male_casual_shirt',
      topColorOverride: '#2c4a72',
      bottomColorOverride: '#3a3e46',
      shoeColorOverride: '#f4f4f2',
      propKind: 'none'
    }
  },
  {
    id: 'mirror_npc_canifa_woman',
    shopId: 'canifa',
    gender: 'female',
    name: 'Khách nữ soi gương CANIFA',
    browsePos: [-23.2, 24.8],
    phaseOffset: 6.5,
    paletteOpts: {
      seed: 9402,
      gender: 'female',
      hairStyle: 'ponytail_neat',
      outfitKindOverride: 'wide_trousers',
      topColorOverride: '#f3c7d2',
      bottomColorOverride: '#284b7a',
      shoeColorOverride: '#f8fafc',
      propKind: 'none'
    }
  },
  {
    id: 'mirror_npc_vascara_woman',
    shopId: 'shoes',
    gender: 'female',
    name: 'Khách nữ soi gương Giày Túi',
    browsePos: [-21.4, 48.0],
    phaseOffset: 3.2,
    paletteOpts: {
      seed: 9403,
      gender: 'female',
      hairStyle: 'long_straight',
      outfitKindOverride: 'wrap_dress',
      topColorOverride: '#f5d0d8',
      bottomColorOverride: '#3b2e42',
      shoeColorOverride: '#e5c1b5',
      propKind: 'none'
    }
  }
];

type MirrorNpcPhase =
  | 'browsing'
  | 'walk_to_mirror'
  | 'admiring_mirror'
  | 'stagger_back'
  | 'angry_charge'
  | 'stagger_sway'
  | 'kneel_collapse'
  | 'stagger_fall_still'
  | 'getting_up';

function ShopMirrorNpcInstance({ spec, index }: { spec: ShopMirrorNpcSpec; index: number }) {
  const shop = useMemo(() => SHOPS_LAYOUT.find((s) => s.id === spec.shopId)!, [spec.shopId]);
  const groupRef = useRef<THREE.Group>(null);
  const rigRefs = useRef<ChibiRigRefs>({
    torso: null,
    head: null,
    leftArm: null,
    leftForearm: null,
    rightArm: null,
    rightForearm: null,
    leftLeg: null,
    leftCalf: null,
    rightLeg: null,
    rightCalf: null,
    faceMat: null
  });

  const palette = useMemo(
    () => resolveChibiPalette({ role: 'customer', ...spec.paletteOpts }),
    [spec]
  );
  const exprTextures = useChibiExpressionTextures(palette);

  const mirrorX = shop.mirrorStandPosition[0];
  const mirrorZ = shop.mirrorStandPosition[2];
  const mirrorYaw = shop.mirrorStandFacingY;

  const simRef = useRef({
    x: mirrorX,
    z: mirrorZ,
    rotY: mirrorYaw,
    phase: 'admiring_mirror' as MirrorNpcPhase,
    phaseStart: -spec.phaseOffset,
    phaseEnd: 15.0 + index * 2.5,
    knockVx: 0,
    knockVz: 0,
    walkCycle: index * 1.1,
    hitCount: 0,
    staggerDir: 1 as -1 | 1,
    staggerReaction: 'cheek' as 'head' | 'stomach' | 'cheek' | 'knee_gut',
    groundPose: 'hold_stomach' as NpcGroundPose,
    fallSoundPlayed: false,
    appliedExpr: 'neutral' as ChibiExpression
  });

  useEffect(() => {
    const npcId = spec.id;
    // Re-anchor pooled mirror customer rig cleanly when migrating between fashion shops
    const s = simRef.current;
    s.x = mirrorX;
    s.z = mirrorZ;
    s.rotY = mirrorYaw;
    s.phase = 'admiring_mirror';
    s.phaseStart = -spec.phaseOffset;
    s.phaseEnd = 15.0 + index * 2.5;
    s.knockVx = 0;
    s.knockVz = 0;
    s.hitCount = 0;
    s.fallSoundPlayed = false;
    s.appliedExpr = 'neutral';

    if (groupRef.current) {
      groupRef.current.position.set(mirrorX, 0, mirrorZ);
      groupRef.current.rotation.set(0, mirrorYaw, 0);
    }
    if (rigRefs.current.faceMat) {
      rigRefs.current.faceMat.map = exprTextures.neutral;
      rigRefs.current.faceMat.needsUpdate = true;
    }

    return () => {
      LIVE_NPC_COLLIDERS.delete(npcId);
      if (liveCombatBus.nearbyMirrorNpcId === npcId) {
        liveCombatBus.nearbyMirrorNpcId = null;
        useGameStore.getState().setNearbyMirrorNpc(null);
      }
      if (liveCombatBus.activeNpcId === npcId) {
        liveCombatBus.activeNpcId = null;
        useGameStore.getState().setActiveAngryNpcId(null);
      }
    };
  }, [spec.id, spec.phaseOffset, mirrorX, mirrorZ, mirrorYaw, index, exprTextures]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const nowMs = performance.now();
    const sim = simRef.current;
    const group = groupRef.current;
    if (!group) return;

    const store = useGameStore.getState();
    if (
      store.carBoardingState !== 'outside' ||
      store.isRidingScooter ||
      isNpcSuppressedAt(sim.x, sim.z, spec.shopId)
    ) {
      if (group.visible) group.visible = false;
      LIVE_NPC_COLLIDERS.delete(spec.id);
      if (liveCombatBus.nearbyMirrorNpcId === spec.id) {
        liveCombatBus.nearbyMirrorNpcId = null;
        store.setNearbyMirrorNpc(null);
      }
      if (store.isMirrorMode && store.mirrorShopId === spec.shopId) {
        sim.phase = 'browsing';
        sim.x = spec.browsePos[0];
        sim.z = spec.browsePos[1];
        group.position.set(sim.x, 0, sim.z);
      }
      return;
    }
    if (!group.visible) group.visible = true;
    const [px, , pz] = store.playerPosition;
    const dxP = px - sim.x;
    const dzP = pz - sim.z;
    const distToPlayer = Math.hypot(dxP, dzP);
    const dirToPlayerX = distToPlayer > 0.001 ? dxP / distToPlayer : 0;
    const dirToPlayerZ = distToPlayer > 0.001 ? dzP / distToPlayer : 1;

    // 1. Check incoming "Tát" / "Xô đẩy" while standing at mirror OR combat hits when angry male
    const canBeSlappedOrShoved =
      sim.phase === 'admiring_mirror' || sim.phase === 'walk_to_mirror' || sim.phase === 'browsing';
    const isInFight = sim.phase === 'angry_charge' || sim.phase === 'stagger_sway';

    if (
      (canBeSlappedOrShoved || isInFight) &&
      liveCombatBus.attackSeq > liveCombatBus.consumedImpactSeq &&
      liveCombatBus.attackMove !== null &&
      nowMs - liveCombatBus.attackStartedAtMs >= 135 &&
      nowMs - liveCombatBus.attackStartedAtMs <= 460 &&
      (liveCombatBus.attackTargetNpcId === spec.id ||
        (isInFight && liveCombatBus.activeNpcId === spec.id) ||
        (canBeSlappedOrShoved && liveCombatBus.nearbyMirrorNpcId === spec.id)) &&
      distToPlayer < 2.85
    ) {
      liveCombatBus.consumedImpactSeq = liveCombatBus.attackSeq;
      const move = liveCombatBus.attackMove;
      const awayX = -dirToPlayerX;
      const awayZ = -dirToPlayerZ;
      sim.staggerDir = (sim.hitCount + index) % 2 === 0 ? 1 : -1;

      if (move === 'slap') soundManager.playSlapHit();
      else if (move === 'shove') soundManager.playShoveImpact();
      else if (move === 'knee') soundManager.playKneeStrike();
      else if (move === 'kick') soundManager.playKickHit();
      else soundManager.playPunchHit();

      if (canBeSlappedOrShoved) {
        // Slapped or shoved at the shop mirror! Reels backward staggering
        sim.knockVx = awayX * (move === 'shove' ? 4.4 : 3.2);
        sim.knockVz = awayZ * (move === 'shove' ? 4.4 : 3.2);
        sim.staggerReaction = move === 'slap' ? 'cheek' : 'stomach';
        sim.phase = 'stagger_back';
        sim.phaseStart = t;
        sim.phaseEnd = t + 1.18;
        sim.hitCount = 1;
        if (spec.gender === 'male') {
          soundManager.playMaleAngryShout(index + 3);
          store.setToast('Khách nam bị xô đẩy trước gương nổi giận lao vào đánh! Hãy tự vệ!');
        } else {
          soundManager.playStaffSmallScream(index + 1);
          store.setToast('Khách nữ giật mình lảo đảo lùi ra khỏi gương!');
        }
      } else if (spec.gender === 'male') {
        sim.hitCount += 1;
        const isKo = sim.hitCount >= 3 || (move === 'knee' && sim.hitCount >= 2);
        if (isKo) {
          sim.hitCount = 0;
          sim.fallSoundPlayed = false;
          sim.groundPose = pickRandomGroundPose(sim.groundPose);
          if (move === 'knee' || index % 2 === 0) {
            sim.knockVx = awayX * 1.4;
            sim.knockVz = awayZ * 1.4;
            sim.phase = 'kneel_collapse';
            sim.phaseStart = t;
            sim.phaseEnd = t + 7.8;
          } else {
            sim.knockVx = awayX * 3.5;
            sim.knockVz = awayZ * 3.5;
            sim.phase = 'stagger_fall_still';
            sim.phaseStart = t;
            sim.phaseEnd = t + 6.2;
          }
          soundManager.playMalePainCry(index + 2, true);
        } else {
          sim.staggerReaction =
            move === 'slap'
              ? 'cheek'
              : move === 'knee'
                ? 'knee_gut'
                : move === 'kick'
                  ? 'stomach'
                  : 'head';
          sim.knockVx = awayX * 3.0;
          sim.knockVz = awayZ * 3.0;
          sim.phase = 'stagger_sway';
          sim.phaseStart = t;
          sim.phaseEnd = t + 1.3;
          soundManager.playMalePainCry(1, false);
        }
      }
    }

    // Floor thud timing
    if (sim.phase === 'kneel_collapse' && !sim.fallSoundPlayed && t - sim.phaseStart >= 3.05) {
      sim.fallSoundPlayed = true;
      soundManager.playFloorFall();
    } else if (sim.phase === 'stagger_fall_still' && !sim.fallSoundPlayed && t - sim.phaseStart >= 1.15) {
      sim.fallSoundPlayed = true;
      soundManager.playFloorFall();
    }

    // 2. State transitions
    if (sim.phase === 'admiring_mirror' && t >= sim.phaseEnd) {
      sim.phase = 'browsing';
      sim.phaseStart = t;
      sim.phaseEnd = t + 8.0 + index * 2.0;
    } else if (sim.phase === 'browsing' && t >= sim.phaseEnd) {
      // Only return to mirror if player isn't using mirror mode in this shop
      if (!(store.isMirrorMode && store.mirrorShopId === spec.shopId)) {
        sim.phase = 'walk_to_mirror';
        sim.phaseStart = t;
      } else {
        sim.phaseEnd = t + 4.0;
      }
    } else if (sim.phase === 'stagger_back' && t >= sim.phaseEnd) {
      if (spec.gender === 'male') {
        sim.phase = 'angry_charge';
        sim.phaseStart = t;
        sim.phaseEnd = t + 12.0;
        soundManager.playMaleAngryShout(index + 5);
      } else {
        sim.phase = 'browsing';
        sim.phaseStart = t;
        sim.phaseEnd = t + 12.0;
      }
    } else if (sim.phase === 'stagger_sway' && t >= sim.phaseEnd) {
      sim.phase = 'angry_charge';
      sim.phaseStart = t;
      sim.phaseEnd = t + 10.0;
    } else if (
      (sim.phase === 'kneel_collapse' || sim.phase === 'stagger_fall_still') &&
      t >= sim.phaseEnd
    ) {
      sim.phase = 'getting_up';
      sim.phaseStart = t;
      sim.phaseEnd = t + 1.0;
    } else if (sim.phase === 'getting_up' && t >= sim.phaseEnd) {
      sim.phase = 'browsing';
      sim.phaseStart = t;
      sim.phaseEnd = t + 12.0;
    } else if (sim.phase === 'angry_charge' && (t >= sim.phaseEnd || distToPlayer > 7.2)) {
      sim.phase = 'browsing';
      sim.phaseStart = t;
      sim.phaseEnd = t + 9.0;
    }

    // 3. Movement & velocity damping
    let movingSpeed = 0;
    if (Math.abs(sim.knockVx) > 0.02 || Math.abs(sim.knockVz) > 0.02) {
      const [nx, nz] = resolveObstacleCollision(sim.x + sim.knockVx * dt, sim.z + sim.knockVz * dt, 0.28);
      sim.x = nx;
      sim.z = nz;
      const damp = Math.exp(-5.0 * dt);
      sim.knockVx *= damp;
      sim.knockVz *= damp;
    } else if (sim.phase === 'walk_to_mirror') {
      const dmx = mirrorX - sim.x;
      const dmz = mirrorZ - sim.z;
      const dm = Math.hypot(dmx, dmz);
      if (dm < 0.14) {
        sim.x = mirrorX;
        sim.z = mirrorZ;
        sim.phase = 'admiring_mirror';
        sim.phaseStart = t;
        sim.phaseEnd = t + 16.0;
      } else {
        const spd = 1.05;
        const step = Math.min(dm, spd * dt);
        const [nx, nz] = resolveObstacleCollision(sim.x + (dmx / dm) * step, sim.z + (dmz / dm) * step, 0.28);
        sim.x = nx;
        sim.z = nz;
        sim.rotY = normalizeAngle(sim.rotY + normalizeAngle(Math.atan2(dmx, dmz) - sim.rotY) * Math.min(1, dt * 6));
        movingSpeed = spd;
      }
    } else if (sim.phase === 'browsing') {
      const [bx, bz] = spec.browsePos;
      const dbx = bx - sim.x;
      const dbz = bz - sim.z;
      const db = Math.hypot(dbx, dbz);
      if (db > 0.18) {
        const spd = 1.0;
        const step = Math.min(db, spd * dt);
        const [nx, nz] = resolveObstacleCollision(sim.x + (dbx / db) * step, sim.z + (dbz / db) * step, 0.28);
        sim.x = nx;
        sim.z = nz;
        sim.rotY = normalizeAngle(sim.rotY + normalizeAngle(Math.atan2(dbx, dbz) - sim.rotY) * Math.min(1, dt * 6));
        movingSpeed = spd;
      }
    } else if (sim.phase === 'admiring_mirror') {
      sim.rotY = normalizeAngle(sim.rotY + normalizeAngle(mirrorYaw - sim.rotY) * Math.min(1, dt * 5));
    } else if (sim.phase === 'angry_charge') {
      const targetYaw = Math.atan2(dxP, dzP);
      sim.rotY = normalizeAngle(sim.rotY + normalizeAngle(targetYaw - sim.rotY) * Math.min(1, dt * 11));
      if (distToPlayer > 0.96) {
        const spd = 2.45;
        const [nx, nz] = resolveObstacleCollision(
          sim.x + dirToPlayerX * spd * dt,
          sim.z + dirToPlayerZ * spd * dt,
          0.28
        );
        sim.x = nx;
        sim.z = nz;
        movingSpeed = spd;
      }
    } else if (sim.phase === 'stagger_back' || sim.phase === 'stagger_sway') {
      const faceYaw = Math.atan2(dxP, dzP);
      sim.rotY = normalizeAngle(sim.rotY + normalizeAngle(faceYaw - sim.rotY) * Math.min(1, dt * 9));
    }

    if (movingSpeed > 0.05) {
      sim.walkCycle += dt * (movingSpeed * 4.5);
    }

    // 4. Publish nearby mirror prompt (Tát / Xô đẩy) & male combat HUD strictly within ~1m
    const canOfferMirrorSlap =
      sim.phase === 'admiring_mirror' &&
      !store.isMirrorMode &&
      !store.isCharacterView &&
      store.carBoardingState === 'outside' &&
      !store.isRidingScooter &&
      store.shopliftPhase === 'none' &&
      store.activeAngryNpcId === null &&
      distToPlayer < 1.15;

    if (canOfferMirrorSlap) {
      if (liveCombatBus.nearbyMirrorNpcId === null || liveCombatBus.nearbyMirrorNpcId === spec.id) {
        liveCombatBus.nearbyMirrorNpcId = spec.id;
        liveCombatBus.nearbyMirrorX = sim.x;
        liveCombatBus.nearbyMirrorZ = sim.z;
        if (store.nearbyMirrorNpc?.id !== spec.id) {
          store.setNearbyMirrorNpc({ id: spec.id, shopId: spec.shopId, gender: spec.gender });
        }
      }
    } else if (liveCombatBus.nearbyMirrorNpcId === spec.id) {
      liveCombatBus.nearbyMirrorNpcId = null;
      store.setNearbyMirrorNpc(null);
    }

    const isFightingShopNpc =
      liveCombatBus.activeNpcId === spec.id || store.activeAngryNpcId === spec.id;
    const isStillFallingToFloor =
      (sim.phase === 'kneel_collapse' && t - sim.phaseStart < 3.05) ||
      (sim.phase === 'stagger_fall_still' && t - sim.phaseStart < 1.15);
    const wantsCombat =
      spec.gender === 'male' &&
      (sim.phase === 'angry_charge' ||
        sim.phase === 'stagger_sway' ||
        sim.phase === 'stagger_back' ||
        isStillFallingToFloor) &&
      distToPlayer <= (isFightingShopNpc ? 4.2 : 1.85);
    if (wantsCombat) {
      if (liveCombatBus.activeNpcId === null || liveCombatBus.activeNpcId === spec.id) {
        liveCombatBus.activeNpcId = spec.id;
        liveCombatBus.targetX = sim.x;
        liveCombatBus.targetZ = sim.z;
        if (store.activeAngryNpcId !== spec.id) {
          store.setActiveAngryNpcId(spec.id);
        }
      }
    } else if (liveCombatBus.activeNpcId === spec.id) {
      liveCombatBus.activeNpcId = null;
      store.setActiveAngryNpcId(null);
    }

    if (sim.phase === 'kneel_collapse' || sim.phase === 'stagger_fall_still') {
      LIVE_NPC_COLLIDERS.delete(spec.id);
    } else {
      LIVE_NPC_COLLIDERS.set(spec.id, { x: sim.x, z: sim.z, radius: 0.28, isStaff: false });
    }

    // 5. Skeletal pose
    let rootY = 0;
    let rootPitch = 0;
    let rootRoll = 0;
    let torsoPitch = 0;
    let torsoYaw = 0;
    let torsoRoll = 0;
    let headPitch = 0;
    let headYaw = 0;
    let headRoll = 0;
    let armPitchL = 0;
    let armRollL = 0.08;
    let elbowL = -0.18;
    let armPitchR = 0;
    let armRollR = -0.08;
    let elbowR = -0.18;
    let legL = 0;
    let legR = 0;
    let calfL = 0;
    let calfR = 0;

    if (sim.phase === 'admiring_mirror') {
      // Checking outfit in mirror — gentle side turns & fixing collar/hair
      torsoYaw = Math.sin(t * 0.9 + index) * 0.22;
      headYaw = Math.sin(t * 1.15 + index) * 0.16;
      headPitch = -0.04 + Math.sin(t * 0.7) * 0.04;
      armPitchR = -0.68 + Math.sin(t * 1.6) * 0.12;
      elbowR = -1.15;
      armRollR = -0.14;
      armPitchL = -0.14;
      armRollL = 0.24;
      elbowL = -0.58;
    } else if (sim.phase === 'stagger_back' || sim.phase === 'stagger_sway') {
      const elapsed = t - sim.phaseStart;
      const sway = Math.sin(elapsed * 11.0) * Math.exp(-elapsed * 0.9);
      torsoPitch = sim.staggerReaction === 'knee_gut' ? 0.68 : -0.26;
      torsoRoll = sim.staggerDir * 0.26 + sway * 0.25;
      headYaw = -sim.staggerDir * 0.55;
      armPitchR = sim.staggerReaction === 'cheek' ? -1.75 : -1.05;
      elbowR = -1.72;
      armPitchL = -0.82;
      elbowL = -1.1;
      legL = Math.sin(elapsed * 9) * 0.35;
      legR = -Math.sin(elapsed * 9) * 0.35;
      calfL = 0.32;
      calfR = 0.32;
    } else if (sim.phase === 'angry_charge') {
      const swing = Math.sin((t - sim.phaseStart) * 8.2);
      torsoPitch = 0.16;
      torsoYaw = swing * 0.24;
      armPitchL = -1.35 + swing * 0.45;
      elbowL = -1.12;
      armPitchR = -1.35 - swing * 0.45;
      elbowR = -1.12;
      if (movingSpeed > 0.1) {
        const w = Math.sin(sim.walkCycle);
        legL = w * 0.55;
        legR = -w * 0.55;
        calfL = Math.max(0, -w) * 0.7 + 0.1;
        calfR = Math.max(0, w) * 0.7 + 0.1;
      }
    } else if (sim.phase === 'kneel_collapse') {
      const elapsed = t - sim.phaseStart;
      if (elapsed < 3.0) {
        const dropEase = 1 - Math.pow(1 - THREE.MathUtils.clamp(elapsed / 0.36, 0, 1), 3);
        rootY = THREE.MathUtils.lerp(0, -0.36, dropEase);
        torsoPitch = 0.62 * dropEase + Math.sin(elapsed * 16) * 0.03;
        headPitch = 0.44 * dropEase;
        armPitchL = -0.78 * dropEase;
        elbowL = -1.52 * dropEase;
        armPitchR = -0.80 * dropEase;
        elbowR = -1.55 * dropEase;
        calfL = 1.68 * dropEase;
        calfR = 1.68 * dropEase;
      } else {
        const fallEase = THREE.MathUtils.clamp((elapsed - 3.0) / 0.44, 0, 1);
        const gp = computeNpcGroundPose(sim.groundPose, Math.max(0, elapsed - 3.0), sim.staggerDir, 0);
        rootY = THREE.MathUtils.lerp(-0.36, gp.rootY, fallEase);
        rootPitch = THREE.MathUtils.lerp(0.08, gp.rootPitch, fallEase);
        rootRoll = THREE.MathUtils.lerp(0, gp.rootRoll, fallEase);
        torsoPitch = THREE.MathUtils.lerp(0.62, gp.torsoPitch, fallEase);
        torsoYaw = THREE.MathUtils.lerp(0, gp.torsoYaw, fallEase);
        torsoRoll = THREE.MathUtils.lerp(0, gp.torsoRoll, fallEase);
        headPitch = THREE.MathUtils.lerp(0.44, gp.headPitch, fallEase);
        headYaw = THREE.MathUtils.lerp(0, gp.headYaw, fallEase);
        headRoll = THREE.MathUtils.lerp(0, gp.headRoll, fallEase);
        armPitchL = THREE.MathUtils.lerp(-0.78, gp.armPitchL, fallEase);
        armRollL = THREE.MathUtils.lerp(0, gp.armRollL, fallEase);
        elbowL = THREE.MathUtils.lerp(-1.52, gp.elbowPitchL, fallEase);
        armPitchR = THREE.MathUtils.lerp(-0.80, gp.armPitchR, fallEase);
        armRollR = THREE.MathUtils.lerp(0, gp.armRollR, fallEase);
        elbowR = THREE.MathUtils.lerp(-1.55, gp.elbowPitchR, fallEase);
        legL = THREE.MathUtils.lerp(0, gp.legPitchL, fallEase);
        calfL = THREE.MathUtils.lerp(1.68, gp.calfPitchL, fallEase);
        legR = THREE.MathUtils.lerp(0, gp.legPitchR, fallEase);
        calfR = THREE.MathUtils.lerp(1.68, gp.calfPitchR, fallEase);
      }
    } else if (sim.phase === 'stagger_fall_still') {
      const elapsed = t - sim.phaseStart;
      if (elapsed < 1.15) {
        const wobble = Math.sin(elapsed * 11) * 0.36;
        rootPitch = -0.22 - (elapsed / 1.15) * 0.24;
        torsoRoll = wobble;
        armPitchL = -1.2;
        armRollL = 0.56;
        armPitchR = -1.2;
        armRollR = -0.56;
        legL = Math.sin(elapsed * 10) * 0.38;
        legR = -Math.sin(elapsed * 10) * 0.38;
      } else {
        const fallEase = THREE.MathUtils.clamp((elapsed - 1.15) / 0.38, 0, 1);
        const gp = computeNpcGroundPose(sim.groundPose, Math.max(0, elapsed - 1.15), sim.staggerDir, 0);
        rootY = THREE.MathUtils.lerp(0.02, gp.rootY, fallEase);
        rootPitch = THREE.MathUtils.lerp(-0.46, gp.rootPitch, fallEase);
        rootRoll = THREE.MathUtils.lerp(0, gp.rootRoll, fallEase);
        torsoPitch = THREE.MathUtils.lerp(0, gp.torsoPitch, fallEase);
        torsoYaw = THREE.MathUtils.lerp(0, gp.torsoYaw, fallEase);
        torsoRoll = THREE.MathUtils.lerp(0, gp.torsoRoll, fallEase);
        headPitch = THREE.MathUtils.lerp(0, gp.headPitch, fallEase);
        headYaw = THREE.MathUtils.lerp(0, gp.headYaw, fallEase);
        headRoll = THREE.MathUtils.lerp(0, gp.headRoll, fallEase);
        armPitchL = THREE.MathUtils.lerp(-1.2, gp.armPitchL, fallEase);
        armRollL = THREE.MathUtils.lerp(0.56, gp.armRollL, fallEase);
        elbowL = THREE.MathUtils.lerp(0, gp.elbowPitchL, fallEase);
        armPitchR = THREE.MathUtils.lerp(-1.2, gp.armPitchR, fallEase);
        armRollR = THREE.MathUtils.lerp(-0.56, gp.armRollR, fallEase);
        elbowR = THREE.MathUtils.lerp(0, gp.elbowPitchR, fallEase);
        legL = THREE.MathUtils.lerp(0, gp.legPitchL, fallEase);
        calfL = THREE.MathUtils.lerp(0, gp.calfPitchL, fallEase);
        legR = THREE.MathUtils.lerp(0, gp.legPitchR, fallEase);
        calfR = THREE.MathUtils.lerp(0, gp.calfPitchR, fallEase);
      }
    } else if (movingSpeed > 0.05) {
      const s = Math.sin(sim.walkCycle);
      legL = s * 0.42;
      legR = -s * 0.42;
      calfL = Math.max(0, -s) * 0.52;
      calfR = Math.max(0, s) * 0.52;
      armPitchL = -s * 0.34;
      armPitchR = s * 0.34;
      rootY = Math.abs(Math.cos(sim.walkCycle)) * 0.018;
    }

    group.position.set(sim.x, rootY, sim.z);
    group.rotation.set(rootPitch, sim.rotY, rootRoll);

    const rig = rigRefs.current;
    const k = 12;
    if (rig.torso) {
      rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, torsoPitch, k, dt);
      rig.torso.rotation.y = THREE.MathUtils.damp(rig.torso.rotation.y, torsoYaw, k, dt);
      rig.torso.rotation.z = THREE.MathUtils.damp(rig.torso.rotation.z, torsoRoll, k, dt);
    }
    if (rig.head) {
      rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, headPitch, k, dt);
      rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, headYaw, k, dt);
      rig.head.rotation.z = THREE.MathUtils.damp(rig.head.rotation.z, headRoll, k, dt);
    }
    if (rig.leftArm && rig.leftForearm) {
      rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, armPitchL, k, dt);
      rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, armRollL, k, dt);
      rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, elbowL, k, dt);
    }
    if (rig.rightArm && rig.rightForearm) {
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, armPitchR, k, dt);
      rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, armRollR, k, dt);
      rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, elbowR, k, dt);
    }
    if (rig.leftLeg && rig.leftCalf) {
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, legL, k, dt);
      rig.leftCalf.rotation.x = THREE.MathUtils.damp(rig.leftCalf.rotation.x, calfL, k, dt);
    }
    if (rig.rightLeg && rig.rightCalf) {
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, legR, k, dt);
      rig.rightCalf.rotation.x = THREE.MathUtils.damp(rig.rightCalf.rotation.x, calfR, k, dt);
    }

    if (rig.faceMat) {
      let expr: ChibiExpression = 'smile';
      if (
        sim.phase === 'kneel_collapse' ||
        sim.phase === 'stagger_fall_still' ||
        sim.phase === 'stagger_sway' ||
        (sim.phase === 'stagger_back' && spec.gender === 'female')
      ) {
        expr = 'pain';
      } else if (sim.phase === 'angry_charge' || (sim.phase === 'stagger_back' && spec.gender === 'male')) {
        expr = 'angry';
      }
      if (expr !== sim.appliedExpr) {
        sim.appliedExpr = expr;
        rig.faceMat.map = exprTextures[expr];
        rig.faceMat.needsUpdate = true;
      }
    }
  });

  return (
    <group ref={groupRef} name={`mall-shopper-${spec.id}`} position={[mirrorX, 0, mirrorZ]}>
      <ChibiAvatar
        palette={palette}
        initialTexture={exprTextures.neutral}
        rigRefs={rigRefs}
      />
    </group>
  );
}

// Separate the strictly 2 disjoint wheelchair NPCs from the spatially pooled walking shoppers
const WHEELCHAIR_SHOPPERS = MALL_PATROL_SHOPPERS.filter((s) => Boolean(s.paletteOpts.isWheelchair));
const WALKING_PATROL_SHOPPERS = MALL_PATROL_SHOPPERS.filter((s) => !s.paletteOpts.isWheelchair);
const WALKING_SHOPPER_BY_ID = new Map(WALKING_PATROL_SHOPPERS.map((s) => [s.id, s]));
const MIRROR_SHOPPER_BY_ID = new Map(SHOP_MIRROR_NPCS.map((s) => [s.id, s]));

const PATROL_POOL_SIZE = 20;
const PATROL_MIGRATION_RADIUS_SQ = 46 * 46;
const MIRROR_POOL_SIZE = 4;
const MIRROR_MIGRATION_RADIUS_SQ = 38 * 38;

function assignStickyPoolSlots(
  currentSlots: Array<string | null>,
  desiredIds: string[],
  poolSize: number
): { nextSlots: Array<string | null>; changed: boolean } {
  const desiredSet = new Set(desiredIds);
  const nextSlots: Array<string | null> = Array.from({ length: poolSize }, (_, i) => {
    const cur = currentSlots[i] ?? null;
    return cur !== null && desiredSet.has(cur) ? cur : null;
  });

  const assigned = new Set(nextSlots.filter((id): id is string => id !== null));
  for (const wantId of desiredIds) {
    if (assigned.has(wantId)) continue;
    const emptyIdx = nextSlots.findIndex((id) => id === null);
    if (emptyIdx === -1) break;
    nextSlots[emptyIdx] = wantId;
    assigned.add(wantId);
  }

  let changed = nextSlots.length !== currentSlots.length;
  if (!changed) {
    for (let i = 0; i < poolSize; i++) {
      if (nextSlots[i] !== currentSlots[i]) {
        changed = true;
        break;
      }
    }
  }
  return { nextSlots, changed };
}

export function NpcCharacters() {
  const [patrolPoolIds, setPatrolPoolIds] = useState<Array<string | null>>(() =>
    Array.from({ length: PATROL_POOL_SIZE }, (_, i) => WALKING_PATROL_SHOPPERS[i]?.id ?? null)
  );
  const patrolPoolIdsRef = useRef<Array<string | null>>(patrolPoolIds);

  const [mirrorPoolIds, setMirrorPoolIds] = useState<Array<string | null>>(() =>
    Array.from({ length: MIRROR_POOL_SIZE }, (_, i) => SHOP_MIRROR_NPCS[i]?.id ?? null)
  );
  const mirrorPoolIdsRef = useRef<Array<string | null>>(mirrorPoolIds);
  const lastPoolCheckRef = useRef(-10);

  useEffect(() => {
    const [c1x, c1z] = winmartLocalToWorld(-4.07, 12.95);
    const [c2x, c2z] = winmartLocalToWorld(-0.62, 12.95);
    const [c3x, c3z] = winmartLocalToWorld(2.83, 12.95);
    const [sgx, sgz] = winmartLocalToWorld(5.35, 13.05);
    const staffColliders: Array<[string, number, number]> = [
      ['winmart_cashier_1', c1x, c1z],
      ['winmart_cashier_2', c2x, c2z],
      ['winmart_cashier_3', c3x, c3z],
      ['winmart_security_guard', sgx, sgz]
    ];
    for (const [id, cx, cz] of staffColliders) {
      LIVE_NPC_COLLIDERS.set(id, { x: cx, z: cz, radius: 0.32, isStaff: true });
    }
    return () => {
      for (const [id] of staffColliders) {
        LIVE_NPC_COLLIDERS.delete(id);
      }
    };
  }, []);

  useFrame((state, rawDelta) => {
    const [px, , pz] = useGameStore.getState().playerPosition;
    const dt = Math.max(rawDelta, 1e-4);
    if (!_playerMotion.initialized) {
      _playerMotion.x = px;
      _playerMotion.z = pz;
      _playerMotion.vx = 0;
      _playerMotion.vz = 0;
      _playerMotion.speed = 0;
      _playerMotion.initialized = true;
    } else {
      const vx = (px - _playerMotion.x) / dt;
      const vz = (pz - _playerMotion.z) / dt;
      _playerMotion.vx = _playerMotion.vx * 0.45 + vx * 0.55;
      _playerMotion.vz = _playerMotion.vz * 0.45 + vz * 0.55;
      _playerMotion.speed = Math.hypot(_playerMotion.vx, _playerMotion.vz);
      _playerMotion.x = px;
      _playerMotion.z = pz;
    }

    // Periodically migrate fixed customer rig pools from distant visited areas to newly approached areas
    const t = state.clock.elapsedTime;
    if (t - lastPoolCheckRef.current < 0.34) return;
    lastPoolCheckRef.current = t;

    const activeCombatId = liveCombatBus.activeNpcId;

    // 1. Walking hallway & atrium shoppers pool (14 reusable rigs migrating smoothly across all routes)
    const scoredWalkers = WALKING_PATROL_SHOPPERS.map((shopper) => {
      const col = LIVE_NPC_COLLIDERS.get(shopper.id);
      const startWp = shopper.waypoints[(shopper.startWaypointIndex ?? 0) % shopper.waypoints.length];
      const sx = col ? col.x : startWp[0];
      const sz = col ? col.z : startWp[1];
      const d2 = (px - sx) * (px - sx) + (pz - sz) * (pz - sz);
      const mustKeep = activeCombatId === shopper.id;
      return { id: shopper.id, d2, score: (mustKeep ? -1e7 : 0) + d2, mustKeep };
    })
      .filter((item) => item.mustKeep || item.d2 <= PATROL_MIGRATION_RADIUS_SQ)
      .sort((a, b) => a.score - b.score);

    const desiredWalkIds = scoredWalkers.slice(0, PATROL_POOL_SIZE).map((w) => w.id);
    const walkRes = assignStickyPoolSlots(patrolPoolIdsRef.current, desiredWalkIds, PATROL_POOL_SIZE);
    if (walkRes.changed) {
      patrolPoolIdsRef.current = walkRes.nextSlots;
      setPatrolPoolIds(walkRes.nextSlots);
    }

    // 2. Boutique mirror shoppers pool (2 reusable rigs migrating across UNIQLO / CANIFA / VASCARA)
    const scoredMirrors = SHOP_MIRROR_NPCS.map((spec) => {
      const shop = SHOPS_LAYOUT.find((s) => s.id === spec.shopId);
      const col = LIVE_NPC_COLLIDERS.get(spec.id);
      const mx = col ? col.x : (shop?.mirrorStandPosition[0] ?? spec.browsePos[0]);
      const mz = col ? col.z : (shop?.mirrorStandPosition[2] ?? spec.browsePos[1]);
      const d2 = (px - mx) * (px - mx) + (pz - mz) * (pz - mz);
      const mustKeep = activeCombatId === spec.id || liveCombatBus.nearbyMirrorNpcId === spec.id;
      return { id: spec.id, d2, score: (mustKeep ? -1e7 : 0) + d2, mustKeep };
    })
      .filter((item) => item.mustKeep || item.d2 <= MIRROR_MIGRATION_RADIUS_SQ)
      .sort((a, b) => a.score - b.score);

    const desiredMirrorIds = scoredMirrors.slice(0, MIRROR_POOL_SIZE).map((m) => m.id);
    const mirrorRes = assignStickyPoolSlots(
      mirrorPoolIdsRef.current,
      desiredMirrorIds,
      MIRROR_POOL_SIZE
    );
    if (mirrorRes.changed) {
      mirrorPoolIdsRef.current = mirrorRes.nextSlots;
      setMirrorPoolIds(mirrorRes.nextSlots);
    }
  });

  const isDrivingVehicle = useGameStore((s) => s.carBoardingState !== 'outside');

  return (
    <group name="aeonMallPatrollingShoppers" visible={!isDrivingVehicle}>
      {/* Patrolling walkers (all strictly standing/walking on feet — zero floating mid-air seated rigs!) */}

      {/* Fixed reusable pool of 14 walking shopper rigs migrating seamlessly across zones */}
      {patrolPoolIds.map((shopperId, slotIdx) => {
        if (!shopperId) return null;
        const shopper = WALKING_SHOPPER_BY_ID.get(shopperId);
        if (!shopper) return null;
        return <PatrollingShopperInstance key={`walk-pool-${slotIdx}`} config={shopper} index={slotIdx} />;
      })}

      {/* Family groups with progressive 3-tier distance layering */}
      {MALL_FAMILY_GROUPS.map((family) => (
        <FamilyGroupController key={family.id} group={family} />
      ))}

      {/* Fixed reusable pool of 2 boutique mirror shopper rigs migrating across fashion shops */}
      {mirrorPoolIds.map((mirrorId, slotIdx) => {
        if (!mirrorId) return null;
        const spec = MIRROR_SHOPPER_BY_ID.get(mirrorId);
        if (!spec) return null;
        return <ShopMirrorNpcInstance key={`mirror-pool-${slotIdx}`} spec={spec} index={slotIdx} />;
      })}
    </group>
  );
}
