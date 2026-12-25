import { HouseId, HousePresetInfo, RoomId } from './types';

/**
 * Shared Architectural & Interior Construction Standards applied across all apartments
 * (Căn số 01, Căn số 02, and future residential units in the Villa Lumière complex).
 */
export const BUILDING_RULES = {
  architecture: {
    wallHeight: 3.2,
    bedroomDoorWidth: 1.2,
    bathroomDoorWidth: 1.02,
    bathroomDoorSwingRule: 'outward_clear_of_vanity',
    nonOverlappingFloorZones: true,
    porchColumnFinish: 'smooth_plaster_no_brick',
    doorFinish: 'faux_wood_grain',
    ceilingSystem: 'recessed_gypsum_coffer_with_hidden_led_and_white_bezel_eye_downlights',
  },
  lightingAndShading: {
    wallHighShadingEnvIntensity: 0.14,
    wallRoughness: 0.94,
    floorAntiGlareMaxClearcoat: 0.62,
    dynamicRoomShadowCaster: true,
    artworkWarmLinearBarLight: true,
    volumetricDownlightBeams: true,
  },
  interiorAndSanitary: {
    sofaSeatFacesCenterAndTv: true,
    armchairBackrestAlignedWithBolsterRim: true,
    wardrobeSlimDepthClearOfDoorway: true,
    showerEnclosureWallToWallNoBathPlants: true,
    toiletNearShowerWithFlushCistern: true,
    waterStreamsClearFoamingFromNozzle: true,
  },
  kitchenAndAudio: {
    matchingUpperAndLowerCabinets: true,
    electricKettleWithBoilGlowAndSteam: true,
    hollowSpinningMicrowave5sChickenRoast: true,
    glassOvenAirFryer5sDrumsticksBake: true,
    layeredFoleyAudio: ['footsteps', 'doors', 'cabinets', 'curtains', 'toilet_flush', 'table_place', 'cooking'],
  },
} as const;

export const FLOORPLAN_MAP_IMAGE_01 = '/assets/Tang1/aistudio/FB_IMG_1797722860940_edit_213504217632511_82dcc630.jpg';
export const FLOORPLAN_MAP_IMAGE_02 = '/assets/house_02_floorplan_ref.jpg';
export const FLOORPLAN_MAP_IMAGE_03 = '/assets/Tang1/aistudio/FB_IMG_1797766204376_3ce49916.jpg';
export const FLOORPLAN_MAP_IMAGE_04 = '/assets/house_04_floorplan_ref.jpg';

export const HOUSE_CATALOG: HousePresetInfo[] = [
  {
    id: 'house_01',
    code: 'House 01',
    name: 'Obsidian Emerald Classic',
    subtitle: 'Đá hoa cương đen vân khói · Tường vàng chanh nhạt · Bàn đen & tranh tông tối',
    floorplanImage: FLOORPLAN_MAP_IMAGE_01,
    highlights: [
      'Sàn đá hoa cương đen vân khói mềm',
      'Sofa cong nhung xanh hướng bàn & TV',
      'Tủ quần áo đen bóng viền vàng, sàn gỗ tối màu',
    ],
    accentHex: '#d9b775',
    spawnPos: [4.45, 1.65, 7.35],
    spawnYaw: 0,
  },
  {
    id: 'house_02',
    code: 'House 02',
    name: 'Crimson Marble Residence',
    subtitle: 'Sơ đồ mặt bằng tường đỏ son · Sàn đá kem vân mây · 3 phòng ngủ gỗ tối & phòng giặt',
    floorplanImage: FLOORPLAN_MAP_IMAGE_02,
    highlights: [
      'Bố cục chuẩn sơ đồ căn số 02 đầy đủ 3 phòng ngủ, 2 WC & phòng giặt',
      'Sofa chữ L & ghế ăn nhung đỏ sang trọng, đảo bar bếp đá đen',
      'Tủ quần áo đen bóng viền vàng, đầy đủ bếp quay/nướng & máy giặt',
    ],
    accentHex: '#c83434',
    spawnPos: [2.5, 1.65, 7.78],
    spawnYaw: -0.18,
  },
  {
    id: 'house_03',
    code: 'House 03',
    name: 'Terracotta Charcoal Courtyard',
    subtitle: 'Sàn gỗ nghệ thuật ấm áp · Nội thất xám than đá trắng · 4 phòng ngủ & phòng thay đồ',
    floorplanImage: FLOORPLAN_MAP_IMAGE_03,
    highlights: [
      '4 phòng ngủ sàn gỗ tối màu & phòng thay đồ trung tâm',
      'Đảo bếp đá trắng Carrara, tủ bếp 2 tông xám than - ghi sáng',
      'Sofa chữ L nhung xám than & vách lam gỗ cửa chính sang trọng',
    ],
    accentHex: '#c46f4e',
    spawnPos: [0.55, 1.65, 7.85],
    spawnYaw: -0.32,
  },
  {
    id: 'house_04',
    code: 'House 04',
    name: 'Champagne Courtyard Villa',
    subtitle: 'Đá marble trắng vân vàng · Nội thất kem champagne · Sân vườn giếng trời & giàn lam giặt',
    floorplanImage: FLOORPLAN_MAP_IMAGE_04,
    highlights: [
      '2 phòng ngủ sàn gỗ tối màu, tủ đen bóng viền vàng, phòng khách sofa kem chữ L',
      'Sân vườn cây xanh trong nhà với lối đá bước dạo & giàn lam gỗ khu giặt',
      'Bếp mở đảo đá trắng Calacatta, đầy đủ lò quay, lò nướng & gương 3D',
    ],
    accentHex: '#cfa65c',
    spawnPos: [-1.05, 1.65, 8.15],
    spawnYaw: 0.36,
  },
];

export const ROOM_LABELS_VI: Record<RoomId, string> = {
  front_deck: 'Hành lang Tầng 4',
  living: 'Phòng khách',
  dining: 'Phòng ăn',
  kitchen: 'Phòng bếp',
  laundry: 'Phòng giặt',
  hallway: 'Hành lang',
  master_bedroom: 'Phòng ngủ 1',
  master_bath: 'Phòng tắm',
  bedroom_2: 'Phòng ngủ 2',
  bedroom_3: 'Phòng ngủ 3',
  bedroom_4: 'Phòng ngủ 4',
  closet: 'Phòng thay đồ',
  courtyard: 'Sân vườn trong nhà',
  bath_3: 'Phòng tắm 2',
};

export function getHouseInfo(id: HouseId): HousePresetInfo {
  return HOUSE_CATALOG.find((h) => h.id === id) ?? HOUSE_CATALOG[0];
}

/**
 * Maps 3D world coordinates (x, z) inside the active apartment footprint onto normalized
 * percentage coordinates (u%, v%) on that house's floorplan minimap image.
 */
export function worldToMinimapPercent(
  x: number,
  z: number,
  houseId: HouseId = 'house_01',
): { u: number; v: number } {
  if (houseId === 'house_04') {
    // House 04 footprint: X -5.8..+5.8 (11.6m), Z -9.2..+9.2 (18.4m)
    const rawU = 8 + ((x + 5.8) / 11.6) * 84;
    const rawV = 5.5 + ((z + 9.2) / 18.4) * 82;
    return {
      u: Math.max(3, Math.min(97, rawU)),
      v: Math.max(2, Math.min(98, rawV)),
    };
  }
  if (houseId === 'house_03') {
    // House 03 footprint: X -6.8..+6.8 (13.6m), Z -8.8..+8.8 (17.6m)
    const rawU = 6 + ((x + 6.8) / 13.6) * 88;
    const rawV = 4.5 + ((z + 8.8) / 17.6) * 85;
    return {
      u: Math.max(3, Math.min(97, rawU)),
      v: Math.max(2, Math.min(98, rawV)),
    };
  }
  if (houseId === 'house_02') {
    // House 02 footprint: X -6.2..+6.2 (12.4m), Z -8.6..+8.6 (17.2m)
    const rawU = 10 + ((x + 6.2) / 12.4) * 80;
    const rawV = 4.5 + ((z + 8.6) / 17.2) * 87;
    return {
      u: Math.max(3, Math.min(97, rawU)),
      v: Math.max(2, Math.min(98, rawV)),
    };
  }
  // House 01 footprint: X -8.4..+8.2, Z -8.2..+8.4
  const rawU = 5 + ((x + 8.4) / 16.6) * 90;
  const rawV = 3.5 + ((z + 8.2) / 16.6) * 87.5;
  return {
    u: Math.max(3, Math.min(97, rawU)),
    v: Math.max(2, Math.min(98, rawV)),
  };
}
