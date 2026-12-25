import * as THREE from 'three';
import { MaterialLibrary } from './textures';
import {
  buildBlackPedestalPlanterInstance,
  createClassicalGoldBorderCarpetTexture,
  createCorridorPlanterSharedAssets,
  createLargeRoomPlaqueTexture,
} from './corridorDecorShared';

export interface NightBackdropBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Front entrance opening X range on South (+Z) side connecting to Floor 4 Corridor */
  frontEntryMinX?: number;
  frontEntryMaxX?: number;
}

/**
 * 4th-Floor Luxury Apartment Exterior Surroundings:
 * 1. OUTSIDE THE MAIN ENTRANCE DOOR (`phía trước cửa chính`, South `+Z` at `frontEntryMinX..frontEntryMaxX`):
 *    Renders the flush, level Floor 4 Luxury Penthouse Corridor (`Hành lang Tầng 4`) with Calacatta
 *    marble floor, royal burgundy & 24K gold velvet runner carpet, cream Venetian plaster walls,
 *    dark mahogany wainscot skirting, sparkling 24K gold moldings, opposite mahogany-and-gold
 *    numbered apartment doors across the corridor, and warm hidden LED ceiling coves & chandeliers!
 * 2. OUTSIDE ALL PERIMETER WINDOWS & CURTAINS (`phía ngoài các cửa sổ rèm sát tường dọc nhà`):
 *    Renders ONLY a soft, deep, atmospheric dark misty void (`không gian tối mờ ảo, không có cảnh vật nào khác`)
 *    with zero trees, zero gardens, zero buildings, zero streetlamps, and ultra-low (<20 meshes, 0 extra textures) GPU cost!
 */
export function createNightGardenAndCityBackdrop(
  mats: MaterialLibrary,
  bounds: NightBackdropBounds,
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'villa-dark-window-void';
  g.userData.occlusionExempt = true;

  const { minX, maxX, minZ, maxZ, frontEntryMinX = -1.6, frontEntryMaxX = 1.6 } = bounds;
  const doorCenterX = (frontEntryMinX + frontEntryMaxX) * 0.5;
  const alcoveMinX = frontEntryMinX - 0.16;
  const alcoveMaxX = frontEntryMaxX + 0.16;
  const alcoveW = alcoveMaxX - alcoveMinX;
  const alcoveDepth = 1.18; // Separates the front entrance doorway cleanly from any flanking South windows!
  const corridorDepth = 5.4;
  const corridorSpanX = 22.0;
  const wallH = 3.28;

  // =========================================================================
  // 1. ATMOSPHERIC DARK MISTY VOID OUTSIDE ALL PERIMETER CURTAINED WINDOWS
  //    ("phía ngoài các cửa sổ rèm sát tường dọc nhà sẽ là không gian tối mờ ảo,
  //     không có cảnh vật nào khác")
  // =========================================================================
  const deepVoidMat = new THREE.MeshBasicMaterial({
    color: '#05070c',
    side: THREE.DoubleSide,
    fog: false,
  });
  const softMistVeilMat = new THREE.MeshBasicMaterial({
    color: '#0e1320',
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const lowerMistHorizonMat = new THREE.MeshBasicMaterial({
    color: '#131928',
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });

  const padInner = 0.62;
  const padOuter = 1.55;
  const shroudH = 4.6;
  const shroudY = 1.75;
  const fullW = maxX - minX + padOuter * 2.4;
  const fullD = maxZ - minZ + padOuter * 2.4;

  const addVoidPanel = (
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    ry: number,
    mat: THREE.Material,
  ) => {
    if (w <= 0.05) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.userData.noShadow = true;
    m.userData.occlusionExempt = true;
    g.add(m);
  };

  // North (-Z) Dark Misty Void outside North windows
  addVoidPanel(fullW, shroudH, (minX + maxX) * 0.5, shroudY, minZ - padOuter, 0, deepVoidMat);
  addVoidPanel(fullW, shroudH, (minX + maxX) * 0.5, shroudY, minZ - padInner, 0, softMistVeilMat);
  addVoidPanel(fullW, 1.45, (minX + maxX) * 0.5, 1.15, minZ - padInner * 1.4, 0, lowerMistHorizonMat);

  // West (-X) Dark Misty Void outside West windows
  addVoidPanel(fullD, shroudH, minX - padOuter, shroudY, (minZ + maxZ) * 0.5, Math.PI / 2, deepVoidMat);
  addVoidPanel(fullD, shroudH, minX - padInner, shroudY, (minZ + maxZ) * 0.5, Math.PI / 2, softMistVeilMat);
  addVoidPanel(fullD, 1.45, minX - padInner * 1.4, 1.15, (minZ + maxZ) * 0.5, Math.PI / 2, lowerMistHorizonMat);

  // East (+X) Dark Misty Void outside East windows
  addVoidPanel(fullD, shroudH, maxX + padOuter, shroudY, (minZ + maxZ) * 0.5, -Math.PI / 2, deepVoidMat);
  addVoidPanel(fullD, shroudH, maxX + padInner, shroudY, (minZ + maxZ) * 0.5, -Math.PI / 2, softMistVeilMat);
  addVoidPanel(fullD, 1.45, maxX + padInner * 1.4, 1.15, (minZ + maxZ) * 0.5, -Math.PI / 2, lowerMistHorizonMat);

  // South (+Z) Flanking Dark Misty Void strictly outside South windows (left & right of the front entrance alcove!)
  const southLeftW = alcoveMinX - (minX - padOuter);
  if (southLeftW > 0.2) {
    const cx = (minX - padOuter + alcoveMinX) * 0.5;
    addVoidPanel(southLeftW, shroudH, cx, shroudY, maxZ + alcoveDepth - 0.08, Math.PI, deepVoidMat);
    addVoidPanel(southLeftW, shroudH, cx, shroudY, maxZ + 0.56, Math.PI, softMistVeilMat);
  }
  const southRightW = maxX + padOuter - alcoveMaxX;
  if (southRightW > 0.2) {
    const cx = (alcoveMaxX + maxX + padOuter) * 0.5;
    addVoidPanel(southRightW, shroudH, cx, shroudY, maxZ + alcoveDepth - 0.08, Math.PI, deepVoidMat);
    addVoidPanel(southRightW, shroudH, cx, shroudY, maxZ + 0.56, Math.PI, softMistVeilMat);
  }

  // Dark floor & top void skirt under/over window gaps so zero light leaks at steep angles
  const darkBaseFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(fullW + 4, fullD + 4),
    deepVoidMat,
  );
  darkBaseFloor.rotation.x = -Math.PI / 2;
  darkBaseFloor.position.set((minX + maxX) * 0.5, -0.35, (minZ + maxZ) * 0.5);
  darkBaseFloor.userData.noShadow = true;
  darkBaseFloor.userData.occlusionExempt = true;
  g.add(darkBaseFloor);

  // =========================================================================
  // 2. TẦNG 4 LUXURY PENTHOUSE CORRIDOR OUTSIDE MAIN ENTRANCE DOOR
  //    ("bên ngoài căn hộ phía trước cửa chính sẽ là hành lang tầng 4")
  // =========================================================================
  const corridorGroup = new THREE.Group();
  corridorGroup.name = 'villa-attached-floor4-corridor';
  const corrStartZ = maxZ + alcoveDepth;
  const corrCenterZ = corrStartZ + corridorDepth * 0.5;
  const corrFarZ = corrStartZ + corridorDepth;

  const corridorPlasterMat = mats.champagnePlasterWall;
  const corridorFloorMat = mats.calacattaMarbleFloor;
  const goldMat = mats.polishedGold;
  const mahoganyMat = mats.mahoganyOrnateDoor;
  const carpetMat = mats.velvetCrimson;

  const coveGlowMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#fbbf24',
    emissiveIntensity: 1.95,
    roughness: 0.2,
  });

  // A. Recessed Front Doorway Alcove connecting Main Door (`maxZ`) flush to Floor 4 Corridor (`corrStartZ`)
  const alcoveFloor = new THREE.Mesh(
    new THREE.BoxGeometry(alcoveW + 0.08, 0.14, alcoveDepth + 0.22),
    corridorFloorMat,
  );
  alcoveFloor.position.set(doorCenterX, -0.072, maxZ + alcoveDepth * 0.5);
  alcoveFloor.receiveShadow = true;
  corridorGroup.add(alcoveFloor);

  // 24K Gold Threshold Sill right outside the main entrance door
  const goldThreshold = new THREE.Mesh(
    new THREE.BoxGeometry(alcoveW - 0.12, 0.014, 0.14),
    goldMat,
  );
  goldThreshold.position.set(doorCenterX, 0.004, maxZ + 0.08);
  corridorGroup.add(goldThreshold);

  // Alcove Left & Right Side-Return Walls (isolating the corridor completely from flanking South windows!)
  [-1, 1].forEach((side) => {
    const wx = side < 0 ? alcoveMinX : alcoveMaxX;
    const sideWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, wallH, alcoveDepth + 0.08),
      corridorPlasterMat,
    );
    sideWall.position.set(wx, wallH * 0.5, maxZ + alcoveDepth * 0.5);
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.18, alcoveDepth + 0.06),
      mahoganyMat,
    );
    skirt.position.set(wx, 0.09, maxZ + alcoveDepth * 0.5);
    const pilasterGold = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, wallH, 0.1),
      goldMat,
    );
    pilasterGold.position.set(wx, wallH * 0.5, corrStartZ - 0.02);
    corridorGroup.add(sideWall, skirt, pilasterGold);
  });

  // Alcove Ceiling Soffit & 24K Gold Crown Header
  const alcoveCeil = new THREE.Mesh(
    new THREE.BoxGeometry(alcoveW + 0.24, 0.14, alcoveDepth + 0.12),
    mats.ceilingWhite,
  );
  alcoveCeil.position.set(doorCenterX, wallH + 0.05, maxZ + alcoveDepth * 0.5);
  const alcoveCrown = new THREE.Mesh(
    new THREE.BoxGeometry(alcoveW + 0.32, 0.14, 0.14),
    goldMat,
  );
  alcoveCrown.position.set(doorCenterX, wallH - 0.08, corrStartZ);
  corridorGroup.add(alcoveCeil, alcoveCrown);

  // B. Main Floor 4 Corridor Calacatta Marble Floor + Classical Golden-Bordered Burgundy Runner Carpet
  const corrFloor = new THREE.Mesh(
    new THREE.BoxGeometry(corridorSpanX, 0.16, corridorDepth + 0.2),
    corridorFloorMat,
  );
  corrFloor.position.set(doorCenterX, -0.082, corrCenterZ);
  corrFloor.receiveShadow = true;
  corridorGroup.add(corrFloor);

  const classicalCarpetTex = createClassicalGoldBorderCarpetTexture(8);
  const classicalCarpetMat = new THREE.MeshStandardMaterial({
    map: classicalCarpetTex,
    roughness: 0.82,
    metalness: 0.08,
  });
  const runnerCarpet = new THREE.Mesh(
    new THREE.BoxGeometry(corridorSpanX - 0.8, 0.014, 2.28),
    classicalCarpetMat,
  );
  runnerCarpet.position.set(doorCenterX, 0.006, corrCenterZ);
  corridorGroup.add(runnerCarpet);

  [-1.15, 1.15].forEach((rz) => {
    const border = new THREE.Mesh(
      new THREE.BoxGeometry(corridorSpanX - 0.8, 0.016, 0.045),
      goldMat,
    );
    border.position.set(doorCenterX, 0.008, corrCenterZ + rz);
    corridorGroup.add(border);
  });

  // Center Row of Sculpted Black-Pedestal Planters with Detailed Blended 3D Leaves down the middle of the corridor
  const planterAssets = createCorridorPlanterSharedAssets();
  [-6.8, -2.3, 2.3, 6.8].forEach((dxOff, idx) => {
    const planter = buildBlackPedestalPlanterInstance(planterAssets, idx + 10);
    planter.position.set(doorCenterX + dxOff, 0.008, corrCenterZ);
    corridorGroup.add(planter);
  });

  // C. Corridor Near Wall (`corrStartZ`, split cleanly around our apartment's entry alcove!)
  const wingW = (corridorSpanX - alcoveW) * 0.5;
  [-1, 1].forEach((side) => {
    const cx =
      side < 0
        ? alcoveMinX - wingW * 0.5
        : alcoveMaxX + wingW * 0.5;
    const nearWing = new THREE.Mesh(
      new THREE.BoxGeometry(wingW, wallH, 0.16),
      corridorPlasterMat,
    );
    nearWing.position.set(cx, wallH * 0.5, corrStartZ);
    const nearSkirt = new THREE.Mesh(
      new THREE.BoxGeometry(wingW, 0.2, 0.19),
      mahoganyMat,
    );
    nearSkirt.position.set(cx, 0.1, corrStartZ);
    const nearGold = new THREE.Mesh(
      new THREE.BoxGeometry(wingW, 0.07, 0.19),
      goldMat,
    );
    nearGold.position.set(cx, wallH - 0.1, corrStartZ);
    corridorGroup.add(nearWing, nearSkirt, nearGold);
  });

  // D. Corridor Opposite Far Wall (`corrFarZ`) + End Walls + 2 Opposite Mahogany & 24K Gold Apartment Doors!
  const farWall = new THREE.Mesh(
    new THREE.BoxGeometry(corridorSpanX, wallH, 0.18),
    corridorPlasterMat,
  );
  farWall.position.set(doorCenterX, wallH * 0.5, corrFarZ);
  const farSkirt = new THREE.Mesh(
    new THREE.BoxGeometry(corridorSpanX, 0.2, 0.21),
    mahoganyMat,
  );
  farSkirt.position.set(doorCenterX, 0.1, corrFarZ);
  const farCrown = new THREE.Mesh(
    new THREE.BoxGeometry(corridorSpanX, 0.08, 0.22),
    goldMat,
  );
  farCrown.position.set(doorCenterX, wallH - 0.1, corrFarZ);
  corridorGroup.add(farWall, farSkirt, farCrown);

  // Corridor West & East End Walls (with warm decorative evening lobby portal panels)
  [-1, 1].forEach((side) => {
    const ex = doorCenterX + side * (corridorSpanX * 0.5);
    const endWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, wallH, corridorDepth + 0.2),
      corridorPlasterMat,
    );
    endWall.position.set(ex, wallH * 0.5, corrCenterZ);
    corridorGroup.add(endWall);
  });

  // Two Opposite Luxury Mahogany & 24K Gold Apartment Doors directly visible across the Floor 4 Corridor!
  (
    [
      [-3.8, '402'],
      [3.8, '404'],
    ] as const
  ).forEach(([dxOff, oppCode]) => {
    const ox = doorCenterX + dxOff;
    const doorW = 1.24;
    const doorH = 2.46;
    const dz = corrFarZ - 0.11;

    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(doorW, doorH, 0.065),
      mahoganyMat,
    );
    leaf.position.set(ox, doorH * 0.5, dz);

    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.14, doorH + 0.14, 0.12), goldMat);
    jambL.position.set(ox - doorW * 0.5 - 0.07, doorH * 0.5, dz);
    const jambR = jambL.clone();
    jambR.position.x = ox + doorW * 0.5 + 0.07;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.36, 0.16, 0.14), goldMat);
    lintel.position.set(ox, doorH + 0.08, dz);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.05), goldMat);
    handle.position.set(ox - doorW * 0.34, 1.05, dz - 0.045);

    // Large, High-Visibility Backlit Gold Suite Plaque next to & above opposite door
    const oppPlaqueTex = createLargeRoomPlaqueTexture(oppCode);
    const oppPlaqueMat = new THREE.MeshStandardMaterial({
      map: oppPlaqueTex,
      emissiveMap: oppPlaqueTex,
      emissive: new THREE.Color('#fffbeb'),
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const plaqueBezel = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.034), goldMat);
    plaqueBezel.position.set(ox - doorW * 0.5 - 0.5, 1.62, dz - 0.02);
    const plaqueFace = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.37), oppPlaqueMat);
    plaqueFace.rotation.y = Math.PI;
    plaqueFace.position.set(ox - doorW * 0.5 - 0.5, 1.62, dz - 0.04);

    corridorGroup.add(leaf, jambL, jambR, lintel, handle, plaqueBezel, plaqueFace);
  });

  // E. Corridor Coffered Ceiling, Hidden Golden Cove LED Strips & Chandeliers + Single Soft Corridor Fill Light
  const corrCeil = new THREE.Mesh(
    new THREE.BoxGeometry(corridorSpanX, 0.16, corridorDepth + 0.24),
    mats.ceilingWhite,
  );
  corrCeil.position.set(doorCenterX, wallH + 0.08, corrCenterZ);
  corridorGroup.add(corrCeil);

  [corrStartZ + 0.32, corrFarZ - 0.32].forEach((lz) => {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(corridorSpanX - 0.6, 0.036, 0.075),
      coveGlowMat,
    );
    strip.position.set(doorCenterX, wallH - 0.02, lz);
    corridorGroup.add(strip);
  });

  [-4.8, 0, 4.8].forEach((cxOff) => {
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.4, 0.07, 20),
      goldMat,
    );
    ring.position.set(doorCenterX + cxOff, wallH - 0.04, corrCenterZ);
    const diffuser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.2, 0.08, 20),
      coveGlowMat,
    );
    diffuser.position.set(doorCenterX + cxOff, wallH - 0.1, corrCenterZ);
    corridorGroup.add(ring, diffuser);
  });

  const corrLight = new THREE.PointLight(0xffe6b3, 1.65, 11.5, 1.9);
  corrLight.position.set(doorCenterX, 2.78, corrStartZ + 1.85);
  corridorGroup.add(corrLight);

  corridorGroup.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = false;
      o.userData.noCastShadow = true;
    }
  });

  g.add(corridorGroup);
  return g;
}
