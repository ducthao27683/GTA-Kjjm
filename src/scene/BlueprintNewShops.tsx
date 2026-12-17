import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { LayeredZoneGroup, useObjectStreamingPosterTexture } from './MallLodEngine';
import { StaticBakedModelGroup } from './staticModelLocalCache';
import {
  createCanvasSignTexture,
  getDarkContrastPatternWallTexture,
  getLightSoftPatternWallTexture,
  getSubtlePlanterPatternTexture,
  PHOTO_ASSETS
} from './mallTextures';
import { DetailedPlanterFoliage } from './RealisticPlanterFoliage';
import { BbqRestaurantInterior } from './BbqRestaurantInterior';
import { MallRestroomInterior } from './MallRestroomInterior';
import { WatchEyewearBoutiqueInterior } from './WatchEyewearBoutiqueInterior';
import { BakeryGelatoShopInterior } from './BakeryGelatoShopInterior';
import { SHOP_SHIFT } from './mallLayout';
import { ShopSignboardBackPanel } from './ShopSignboardBackPanel';
import { getSharedRoundedBoxGeo } from './roundedCushionGeo';

/**
 * Reusable solid architectural shop wall with non-metallic architectural stone/plaster baseboard ("chân tường")
 * and patterned interior/exterior plaster texture (zero metallic columns or steel trim).
 */
export function SolidShopWall({
  position,
  length,
  height = 4.65,
  thickness = 0.24,
  rotY = 0,
  map,
  baseboardColor = '#d6d1c9'
}: {
  position: [number, number, number];
  length: number;
  height?: number;
  thickness?: number;
  rotY?: number;
  map: THREE.Texture;
  baseboardColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, height * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, height, thickness]} />
        <meshStandardMaterial color="#ffffff" map={map} roughness={0.56} metalness={0.04} />
      </mesh>
      {/* Solid non-metallic stone/plaster baseboard skirting on both faces ("chân tường") */}
      <mesh position={[0, 0.14, 0]}>
        <boxGeometry args={[length + 0.02, 0.28, thickness + 0.05]} />
        <meshStandardMaterial color={baseboardColor} roughness={0.62} metalness={0.04} />
      </mesh>
      {/* Top plaster cornice cap */}
      <mesh position={[0, height - 0.06, 0]}>
        <boxGeometry args={[length + 0.04, 0.12, thickness + 0.05]} />
        <meshStandardMaterial color={baseboardColor} roughness={0.60} metalness={0.04} />
      </mesh>
    </group>
  );
}

/**
 * Reusable architectural Framed Glass Shop Wall ("tường kính có khung viền xám kim loại sáng và chân tường")
 * with optional clear walkable main entrance opening(s)!
 *
 * Wall runs along local X from -length/2 to +length/2, centered at `position`.
 * `openings` is an array of [startOffset, endOffset] in local X coordinates where clear entrance doorways sit.
 */
export function FramedGlassShopWall({
  position,
  length,
  height = 3.85,
  rotY = 0,
  openings = [],
  frameColor = '#b8c2ce',
  skirtingColor = '#cfd7e0',
  glassTint = '#d8eefc',
  withHeaderBeam = true
}: {
  position: [number, number, number];
  length: number;
  height?: number;
  rotY?: number;
  openings?: Array<[number, number]>;
  frameColor?: string;
  skirtingColor?: string;
  glassTint?: string;
  withHeaderBeam?: boolean;
}) {
  const half = length * 0.5;
  const skirtH = 0.36;
  const doorH = Math.min(3.12, height - 0.48);

  // Split [-half, +half] into solid framed-glass segments around the openings
  const sorted = [...openings].sort((a, b) => a[0] - b[0]);
  const segments: Array<[number, number]> = [];
  let cursor = -half;
  for (const [oStart, oEnd] of sorted) {
    const s = Math.max(-half, oStart);
    const e = Math.min(half, oEnd);
    if (s - cursor > 0.18) segments.push([cursor, s]);
    cursor = Math.max(cursor, e);
  }
  if (half - cursor > 0.18) segments.push([cursor, half]);

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      {/* Continuous bright metallic-grey top header beam spanning the entire facade + doorways */}
      {withHeaderBeam && (
        <mesh position={[0, height - 0.11, 0]} castShadow>
          <boxGeometry args={[length + 0.08, 0.22, 0.16]} />
          <meshStandardMaterial color={frameColor} roughness={0.22} metalness={0.84} />
        </mesh>
      )}

      {/* Transom glass above each entrance doorway */}
      {sorted.map(([oStart, oEnd], oi) => {
        const ow = Math.max(0.2, Math.min(half, oEnd) - Math.max(-half, oStart));
        const oc = (Math.max(-half, oStart) + Math.min(half, oEnd)) * 0.5;
        const transomH = Math.max(0.2, height - 0.22 - doorH);
        return (
          <group key={`door-transom-${oi}`} position={[oc, 0, 0]}>
            <mesh position={[0, doorH, 0]}>
              <boxGeometry args={[ow + 0.08, 0.08, 0.14]} />
              <meshStandardMaterial color={frameColor} roughness={0.22} metalness={0.84} />
            </mesh>
            <mesh position={[0, doorH + transomH * 0.5, 0]}>
              <boxGeometry args={[ow, transomH, 0.035]} />
              <meshPhysicalMaterial
                color={glassTint}
                transparent
                opacity={0.28}
                roughness={0.08}
                metalness={0.05}
                depthWrite={false}
              />
            </mesh>
          </group>
        );
      })}

      {/* Solid framed glass wall segments with skirting ("chân tường") and bright metallic-grey vertical mullions */}
      {segments.map(([sStart, sEnd], si) => {
        const sw = sEnd - sStart;
        const sc = (sStart + sEnd) * 0.5;
        const glassH = height - 0.22 - skirtH;
        const mullionCount = Math.max(2, Math.round(sw / 1.85) + 1);
        return (
          <group key={`glass-seg-${si}`} position={[sc, 0, 0]}>
            <mesh position={[0, skirtH * 0.5, 0]} castShadow receiveShadow>
              <boxGeometry args={[sw, skirtH, 0.18]} />
              <meshStandardMaterial color={skirtingColor} roughness={0.34} metalness={0.38} />
            </mesh>
            <mesh position={[0, skirtH + 0.035, 0]}>
              <boxGeometry args={[sw, 0.07, 0.13]} />
              <meshStandardMaterial color={frameColor} roughness={0.22} metalness={0.84} />
            </mesh>
            <mesh position={[0, 1.24, 0]}>
              <boxGeometry args={[sw, 0.045, 0.08]} />
              <meshStandardMaterial color={frameColor} roughness={0.22} metalness={0.84} />
            </mesh>
            <mesh position={[0, skirtH + glassH * 0.5, 0]}>
              <boxGeometry args={[sw - 0.04, glassH, 0.036]} />
              <meshPhysicalMaterial
                color={glassTint}
                transparent
                opacity={0.26}
                roughness={0.07}
                metalness={0.06}
                depthWrite={false}
              />
            </mesh>
            {Array.from({ length: mullionCount }, (_, mi) => {
              const mx = -sw * 0.5 + (mi / Math.max(1, mullionCount - 1)) * sw;
              return (
                <mesh key={mi} position={[mx, height * 0.5, 0]} castShadow>
                  <boxGeometry args={[0.075, height, 0.13]} />
                  <meshStandardMaterial color={frameColor} roughness={0.22} metalness={0.84} />
                </mesh>
              );
            })}
          </group>
        );
      })}
    </group>
  );
}

/**
 * Framed Photographic Wall Poster using real uploaded studio imagery.
 * Pure PBR surface (emissive=0) with subtle warm ceiling-lamp gallery rail above
 * so posters naturally receive ceiling lighting & color shading ("có đổ màu theo đèn sáng trần").
 */
function FramedPhotoWallPoster({
  position,
  rotY = 0,
  width,
  height,
  imageUrl,
  frameColor = '#b8c2ce'
}: {
  position: [number, number, number];
  rotY?: number;
  width: number;
  height: number;
  imageUrl: string;
  frameColor?: string;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const tex = useObjectStreamingPosterTexture(groupRef, imageUrl, 1, '#cfc7bc');
  return (
    <group ref={groupRef} position={position} rotation={[0, rotY, 0]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[width + 0.12, height + 0.12, 0.06]} />
        <meshStandardMaterial color={frameColor} roughness={0.24} metalness={0.82} />
      </mesh>
      <mesh position={[0, 0, 0.036]} receiveShadow>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial
          map={tex}
          color="#fffaf2"
          roughness={0.50}
          metalness={0.04}
        />
      </mesh>
      {/* Overhead warm gallery lamp bar casting ceiling light across the poster */}
      <mesh position={[0, height * 0.5 + 0.12, 0.14]}>
        <boxGeometry args={[Math.min(width * 0.72, 2.8), 0.036, 0.06]} />
        <meshStandardMaterial color="#bcc6d2" roughness={0.24} metalness={0.84} />
      </mesh>
      <mesh position={[0, height * 0.5 + 0.10, 0.14]}>
        <boxGeometry args={[Math.min(width * 0.68, 2.65), 0.014, 0.032]} />
        <meshStandardMaterial color="#fff7db" emissive="#ffd88a" emissiveIntensity={1.65} />
      </mesh>
    </group>
  );
}

/**
 * Full-Bleed Frameless Exterior Back-Wall Photo Mural ("mặt sau là những ảnh poster thật
 * căng phủ kín cả diện tích, không hở khung sắt thép").
 * Streams crisp photo texture <=20m in front on Floor 1 and releases GPU VRAM when far or behind player.
 */
function FullBleedWallPoster({
  position,
  rotY = 0,
  width,
  height,
  imageUrl
}: {
  position: [number, number, number];
  rotY?: number;
  width: number;
  height: number;
  imageUrl: string;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const tex = useObjectStreamingPosterTexture(meshRef, imageUrl, 1, '#c8beb2');
  return (
    <mesh ref={meshRef} position={position} rotation={[0, rotY, 0]} receiveShadow>
      <planeGeometry args={[width, height]} />
      <meshStandardMaterial
        map={tex}
        color="#fffdf9"
        roughness={0.46}
        metalness={0.02}
      />
    </mesh>
  );
}

/**
 * Reusable greenery planter box bordering open shop corridors.
 */
function OpenFrontagePlanter({
  position,
  length = 2.4,
  rotY = 0
}: {
  position: [number, number, number];
  length?: number;
  rotY?: number;
}) {
  const seedOffset = Math.round(Math.abs(position[0] * 17 + position[2] * 11)) + 31;
  const planterPatternTex = useMemo(() => getSubtlePlanterPatternTexture(2, 1), []);
  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 0.68, 0.46]} />
        <meshStandardMaterial map={planterPatternTex} color="#d8cfc3" roughness={0.62} />
      </mesh>
      <mesh position={[0, 0.672, 0]}>
        <boxGeometry args={[length - 0.08, 0.06, 0.38]} />
        <meshStandardMaterial color="#17110c" roughness={0.96} />
      </mesh>
      <DetailedPlanterFoliage
        length={length}
        width={0.34}
        soilY={0.70}
        heightScale={1.06}
        seedOffset={seedOffset}
      />
    </group>
  );
}

/**
 * Reusable high-visibility Shop Fascia Signboard.
 */
function ShopFasciaBoard({
  position,
  rotY = 0,
  width,
  height = 0.82,
  title,
  subtitle,
  bg,
  fg,
  accent,
  backPhotoUrl,
  backTint = '#111827'
}: {
  position: [number, number, number];
  rotY?: number;
  width: number;
  height?: number;
  title: string;
  subtitle: string;
  bg: string;
  fg: string;
  accent: string;
  backPhotoUrl?: string;
  backTint?: string;
}) {
  const tex = useMemo(
    () => createCanvasSignTexture({ title, subtitle, bg, fg, accent }),
    [title, subtitle, bg, fg, accent]
  );

  useEffect(() => () => tex.dispose(), [tex]);

  return (
    <group position={position} rotation={[0, rotY, 0]}>
      <mesh castShadow>
        <boxGeometry args={[width + 0.14, height + 0.12, 0.16]} />
        <meshStandardMaterial color="#b8c2ce" roughness={0.24} metalness={0.84} />
      </mesh>
      <mesh position={[0, 0, 0.088]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial map={tex} color="#efefef" emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.22} roughness={0.34} />
      </mesh>
      {backPhotoUrl && (
        <ShopSignboardBackPanel
          photoUrl={backPhotoUrl}
          shopName={title}
          subtitle={subtitle}
          width={width}
          height={height}
          position={[0, 0, -0.09]}
          accentColor={accent}
          tintColor={backTint}
        />
      )}
    </group>
  );
}

/* Legacy GoldenGateBbqShop & MallRestroomZone replaced by Blender-detailed BbqRestaurantInterior & MallRestroomInterior */

/**
 * 2. Ô 4 — KEM & BÁNH MỲ (Artisan Gelato & Bakery — OPEN TOP / KHÔNG CÓ TRẦN)
 *    X ∈ [-28.0, -13.0], Z ∈ [-28.0, -13.0]
 *    Light soft blush-pink patterned walls + 2 framed glass main entrances (South & East)!
 */
function KemBanhMyShop() {
  return (
    <LayeredZoneGroup
      name="shop-o4-kem-banh-my"
      centerX={-20.5}
      centerZ={-20.5}
      nearDist={32}
      midDist={62}
      shell={
        <group>
          <OpenFrontagePlanter position={[-25.6, 0, -13.15]} length={2.6} />
          <OpenFrontagePlanter position={[-15.4, 0, -13.15]} length={2.6} />
          <OpenFrontagePlanter position={[-13.15, 0, -25.4]} length={2.6} rotY={Math.PI / 2} />

          <ShopFasciaBoard
            position={[-20.5, 3.72, -13.0]}
            width={8.8}
            height={0.78}
            title="BÁNH MỲ & KEM TƯƠI"
            subtitle="LA ITALIÖ GELATO Ý · BREADTALK FRESHLY BAKED · Ô 4"
            bg="#ec4899"
            fg="#ffffff"
            accent="#fde047"
            backPhotoUrl={PHOTO_ASSETS.bakeryLaItalioMural}
            backTint="#3b1125"
          />
        </group>
      }
      midDetail={<BakeryGelatoShopInterior />}
      nearDetail={null}
    />
  );
}

/**
 * 3. Ô 5 — LẨU THÁI (Thai Hotpot — Outer North Ring with Shop Ceiling)
 *    X ∈ [+13.0, +28.0], Z ∈ [-48.5, -33.5]
 *    Dark high-contrast patterned walls + Framed glass frontage with 2 main entrances (South & West)!
 */
function LauThaiShop() {
  const darkWallTex = useMemo(() => getDarkContrastPatternWallTexture('bbq', 4, 2), []);
  const booths: Array<[number, number]> = [
    [17.1, -41.6],
    [24.1, -41.6],
    [17.1, -36.8],
    [24.1, -36.8]
  ];

  return (
    <LayeredZoneGroup
      name="shop-o5-lau-thai"
      centerX={20.5}
      centerZ={-41.0 + SHOP_SHIFT.northRowDz}
      nearDist={30}
      midDist={62}
      shell={
        <group>
          <mesh position={[20.5, 0.014, -41.0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[15.0, 15.0]} />
            <meshStandardMaterial color="#3c2d25" roughness={0.5} />
          </mesh>
          {/* Continuous 15m walls removed — exact-fit backing kept ONLY behind the North sauce/kitchen bar (8.0m × 2.8m) with rear photo poster */}
          <SolidShopWall position={[20.5, 0, -47.92]} length={8.0} height={2.85} thickness={0.16} map={darkWallTex} baseboardColor="#8f98a6" />
          <FullBleedWallPoster position={[20.5, 1.44, -47.82]} width={7.88} height={2.72} imageUrl={PHOTO_ASSETS.bbqHotpot} />
          <FullBleedWallPoster position={[20.5, 1.44, -48.02]} rotY={Math.PI} width={7.88} height={2.72} imageUrl={PHOTO_ASSETS.bbqHotpot} />
          {/* Open concourse portals with greenery planters */}
          <OpenFrontagePlanter position={[15.4, 0, -33.58]} length={2.5} />
          <OpenFrontagePlanter position={[25.6, 0, -33.58]} length={2.5} />
          <OpenFrontagePlanter position={[13.15, 0, -45.5]} length={2.5} rotY={Math.PI / 2} />

          <ShopFasciaBoard
            position={[20.5, 4.18, -33.42]}
            width={9.2}
            height={0.78}
            title="LẨU THÁI TOMYUM"
            subtitle="CHUA CAY CHUẨN VỊ BANGKOK · Ô 5"
            bg="#b91c1c"
            fg="#fef9c3"
            accent="#facc15"
            backPhotoUrl={PHOTO_ASSETS.bbqHotpot}
            backTint="#2b0c0c"
          />
        </group>
      }
      midDetail={
        <StaticBakedModelGroup cacheKey="shop-o5-lau-thai-static-booths-v2">
          <mesh position={[20.5, 0.54, -46.7]} castShadow>
            <boxGeometry args={[7.8, 1.08, 1.4]} />
            <meshStandardMaterial color="#7f1d1d" roughness={0.42} />
          </mesh>
          {booths.map(([bx, bz], i) => (
            <group key={`hp-${i}`} position={[bx, 0, bz]}>
              <mesh
                geometry={getSharedRoundedBoxGeo(2.0, 0.08, 1.12, 0.032, 0.012)}
                position={[0, 0.74, 0]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial color="#7c4714" roughness={0.4} />
              </mesh>
              <mesh position={[0, 0.37, 0]}>
                <boxGeometry args={[1.25, 0.74, 0.6]} />
                <meshStandardMaterial color="#8d97a4" roughness={0.3} metalness={0.74} />
              </mesh>
              {([-0.90, 0.90] as const).map((sz, si) => (
                <group key={si} position={[0, 0, sz]}>
                  {/* Floor-grounded dark walnut booth plinth & brushed-steel toe kick (zero floating!) */}
                  <mesh position={[0, 0.185, 0]} castShadow receiveShadow>
                    <boxGeometry args={[1.92, 0.37, 0.48]} />
                    <meshStandardMaterial color="#3b2316" roughness={0.54} />
                  </mesh>
                  <mesh position={[0, 0.035, sz > 0 ? -0.245 : 0.245]}>
                    <boxGeometry args={[1.90, 0.07, 0.02]} />
                    <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.24} />
                  </mesh>
                  {/* Plush rounded cognac-terracotta leather seat cushion */}
                  <mesh
                    geometry={getSharedRoundedBoxGeo(1.96, 0.11, 0.52, 0.038, 0.016)}
                    position={[0, 0.415, 0]}
                    castShadow
                    receiveShadow
                  >
                    <meshStandardMaterial color="#b4431a" roughness={0.40} metalness={0.04} />
                  </mesh>
                  {/* Plush rounded leather booth backrest */}
                  <mesh
                    geometry={getSharedRoundedBoxGeo(1.96, 0.52, 0.13, 0.048, 0.018)}
                    position={[0, 0.70, sz > 0 ? 0.20 : -0.20]}
                    castShadow
                  >
                    <meshStandardMaterial color="#9e3814" roughness={0.42} metalness={0.04} />
                  </mesh>
                </group>
              ))}
              <mesh position={[0, 2.55, 0]}>
                <cylinderGeometry args={[0.22, 0.42, 0.38, 14]} />
                <meshStandardMaterial color="#d97706" emissive="#f59e0b" emissiveIntensity={0.45} roughness={0.7} />
              </mesh>
            </group>
          ))}
        </StaticBakedModelGroup>
      }
      nearDetail={
        <group>
          {booths.map(([bx, bz], i) => (
            <group key={`hp-pot-${i}`} position={[bx, 0.84, bz]}>
              <mesh>
                <cylinderGeometry args={[0.24, 0.21, 0.14, 16]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.22} />
              </mesh>
              <mesh position={[0, 0.065, 0]}>
                <cylinderGeometry args={[0.21, 0.21, 0.02, 16]} />
                <meshStandardMaterial color="#ea580c" emissive="#dc2626" emissiveIntensity={0.65} />
              </mesh>
            </group>
          ))}
        </group>
      }
    />
  );
}

/**
 * 4. Ô 6 — PIZZA & MỲ Ý (Italian Wood-Fired Trattoria — Outer North Ring with Shop Ceiling)
 *    X ∈ [+31.5, +46.5], Z ∈ [-48.5, -33.5]
 *    Light warm cream subtle-patterned walls + 2 framed glass main entrances (South & West)!
 */
function PizzaMyYShop() {
  const lightCreamTex = useMemo(() => getLightSoftPatternWallTexture('cream', 4, 2), []);
  const tables: Array<[number, number]> = [
    [35.6, -40.8],
    [42.6, -40.8],
    [35.6, -36.4],
    [42.6, -36.4]
  ];

  return (
    <LayeredZoneGroup
      name="shop-o6-pizza-my-y"
      centerX={39.0 + SHOP_SHIFT.eastColDx}
      centerZ={-41.0 + SHOP_SHIFT.northRowDz}
      nearDist={30}
      midDist={62}
      shell={
        <group>
          <mesh position={[39.0, 0.014, -41.0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[15.0, 15.0]} />
            <meshStandardMaterial color="#efe6d8" roughness={0.48} />
          </mesh>
          {/* Continuous 15m walls removed — exact-fit backing kept ONLY behind North wood-fired oven counter (8.6m × 2.9m) with real photo posters */}
          <SolidShopWall position={[39.0, 0, -47.92]} length={8.6} height={2.95} thickness={0.16} map={lightCreamTex} baseboardColor="#c9bba8" />
          <FullBleedWallPoster position={[39.0, 1.48, -47.82]} width={8.48} height={2.82} imageUrl={PHOTO_ASSETS.pizzaPasta} />
          <FullBleedWallPoster position={[39.0, 1.48, -48.02]} rotY={Math.PI} width={8.48} height={2.82} imageUrl={PHOTO_ASSETS.pizzaPasta} />
          {/* Open concourse portals with greenery planters */}
          <OpenFrontagePlanter position={[33.9, 0, -33.58]} length={2.5} />
          <OpenFrontagePlanter position={[44.1, 0, -33.58]} length={2.5} />
          <OpenFrontagePlanter position={[31.65, 0, -45.5]} length={2.5} rotY={Math.PI / 2} />

          <ShopFasciaBoard
            position={[39.0, 4.18, -33.42]}
            width={9.2}
            height={0.78}
            title="PIZZA & MỲ Ý"
            subtitle="ITALIAN WOOD-FIRED OVEN · PASTA BAR · Ô 6"
            bg="#14532d"
            fg="#ffffff"
            accent="#ef4444"
            backPhotoUrl={PHOTO_ASSETS.pizzaPasta}
            backTint="#0c2617"
          />
        </group>
      }
      midDetail={
        <StaticBakedModelGroup cacheKey="shop-o6-pizza-static-tables-v2">
          <mesh position={[39.0, 0.56, -46.3]} castShadow>
            <boxGeometry args={[8.4, 1.12, 1.8]} />
            <meshStandardMaterial color="#f5ebe0" roughness={0.45} />
          </mesh>
          <mesh position={[39.0, 1.55, -46.8]} castShadow>
            <sphereGeometry args={[1.38, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            <meshStandardMaterial color="#b45309" roughness={0.78} />
          </mesh>
          <mesh position={[39.0, 1.38, -45.55]}>
            <boxGeometry args={[0.92, 0.54, 0.22]} />
            <meshStandardMaterial color="#fb923c" emissive="#f97316" emissiveIntensity={1.8} />
          </mesh>

          {tables.map(([tx, tz], i) => (
            <group key={`pz-t-${i}`} position={[tx, 0, tz]}>
              <mesh
                geometry={getSharedRoundedBoxGeo(1.8, 0.08, 1.05, 0.032, 0.012)}
                position={[0, 0.74, 0]}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial color="#c28b52" roughness={0.44} />
              </mesh>
              <mesh position={[0, 0.37, 0]}>
                <cylinderGeometry args={[0.12, 0.28, 0.74, 12]} />
                <meshStandardMaterial color="#8f99a6" roughness={0.28} metalness={0.78} />
              </mesh>
              <mesh position={[0, 0.02, 0]}>
                <cylinderGeometry args={[0.34, 0.36, 0.04, 16]} />
                <meshStandardMaterial color="#7d8794" roughness={0.3} metalness={0.8} />
              </mesh>
              {([-0.88, 0.88] as const).map((cz, ci) =>
                ([-0.44, 0.44] as const).map((cx, cxi) => (
                  <group
                    key={`${ci}-${cxi}`}
                    position={[cx, 0, cz]}
                    rotation={[0, cz > 0 ? Math.PI : 0, 0]}
                  >
                    {/* 4 floor-grounded tapered warm-walnut legs */}
                    {([-0.18, 0.18] as const).map((lx) =>
                      ([-0.17, 0.17] as const).map((lz) => (
                        <mesh key={`${lx}-${lz}`} position={[lx, 0.205, lz]} castShadow>
                          <cylinderGeometry args={[0.018, 0.013, 0.41, 8]} />
                          <meshStandardMaterial color="#4a2e1b" roughness={0.48} />
                        </mesh>
                      ))
                    )}
                    {/* Rounded olive-green leather padded seat cushion */}
                    <mesh
                      geometry={getSharedRoundedBoxGeo(0.46, 0.076, 0.44, 0.032, 0.014)}
                      position={[0, 0.43, 0]}
                      castShadow
                      receiveShadow
                    >
                      <meshStandardMaterial color="#1f6f3d" roughness={0.42} metalness={0.04} />
                    </mesh>
                    {/* Twin walnut backrest uprights connecting seat to backrest */}
                    {([-0.17, 0.17] as const).map((sx, sxi) => (
                      <mesh key={sxi} position={[sx, 0.58, -0.185]} rotation={[-0.07, 0, 0]} castShadow>
                        <cylinderGeometry args={[0.016, 0.016, 0.34, 8]} />
                        <meshStandardMaterial color="#4a2e1b" roughness={0.48} />
                      </mesh>
                    ))}
                    {/* Rounded padded olive-leather backrest */}
                    <mesh
                      geometry={getSharedRoundedBoxGeo(0.46, 0.28, 0.076, 0.038, 0.014)}
                      position={[0, 0.71, -0.20]}
                      rotation={[-0.07, 0, 0]}
                      castShadow
                    >
                      <meshStandardMaterial color="#1b6336" roughness={0.44} metalness={0.04} />
                    </mesh>
                  </group>
                ))
              )}
            </group>
          ))}
        </StaticBakedModelGroup>
      }
      nearDetail={
        <group>
          {tables.map(([tx, tz], i) => (
            <group key={`pz-pie-${i}`} position={[tx, 0.80, tz]}>
              <mesh>
                <cylinderGeometry args={[0.25, 0.25, 0.025, 16]} />
                <meshStandardMaterial color="#f59e0b" roughness={0.5} />
              </mesh>
              <mesh position={[0, 0.016, 0]}>
                <cylinderGeometry args={[0.21, 0.21, 0.01, 16]} />
                <meshStandardMaterial color="#dc2626" roughness={0.45} />
              </mesh>
            </group>
          ))}
        </group>
      }
    />
  );
}

/* Legacy DongHoKinhMatShop replaced by bright modern WatchEyewearBoutiqueInterior */
/* Legacy HairSalonShop replaced by full JR Beauty Salon in AeonMallWorld (BeautySalonInterior) */

/**
 * Exterior corridor posters strictly mounted on remaining enclosed structures (WC North wall + outer mall perimeter
 * Toshiko & VinFast posters). All individual shop tall-cabinet back posters now live directly on each cabinet's exact backing!
 */
export function RelocatedShopsGlassEnclosures() {
  return (
    <group name="relocated-shops-glass-enclosures">
      {/* Mall Restroom enclosed North wall poster (facing North 10m corridor) */}
      {/* Real BBQ Photo Poster on WC North exterior wall sharing the exact North corridor face with Golden Gate BBQ */}
      <FullBleedWallPoster position={[-15.9, 2.71, -48.56 + SHOP_SHIFT.northRowDz]} rotY={Math.PI} width={5.8} height={5.42} imageUrl={PHOTO_ASSETS.bbqHotpot} />

      {/* Authentic Uploaded TOSHIKO Massage Chair Showroom Poster mounted on West Perimeter Wall */}
      <FramedPhotoWallPoster
        position={[-62.78, 2.65, -20.5]}
        rotY={Math.PI / 2}
        width={6.4}
        height={3.15}
        imageUrl={PHOTO_ASSETS.toshikoMassage}
      />
      {/* Authentic Uploaded VinFast VF8 Posters along East Perimeter Wall */}
      <FramedPhotoWallPoster
        position={[62.78, 2.65, -7.8]}
        rotY={-Math.PI / 2}
        width={3.6}
        height={3.1}
        imageUrl={PHOTO_ASSETS.vinfastVf8Poster}
      />
      <FramedPhotoWallPoster
        position={[62.78, 2.65, 7.8]}
        rotY={-Math.PI / 2}
        width={3.6}
        height={3.1}
        imageUrl={PHOTO_ASSETS.vinfastVf8Road}
      />
      <OpenFrontagePlanter position={[13.3, 0, 14.2]} length={2.2} rotY={Math.PI / 2} />
    </group>
  );
}

/**
 * Renders all Ground Floor blueprint shops + the carved Men/Women Restroom zone with 3-tier spatial LOD.
 */
export function BlueprintNewShops() {
  return (
    <group name="blueprint-new-shops">
      <BbqRestaurantInterior />
      <group position={[0, 0, SHOP_SHIFT.northRowDz]}>
        <MallRestroomInterior />
      </group>
      <KemBanhMyShop />
      <group position={[0, 0, SHOP_SHIFT.northRowDz]}>
        <LauThaiShop />
      </group>
      <group position={[SHOP_SHIFT.eastColDx, 0, SHOP_SHIFT.northRowDz]}>
        <PizzaMyYShop />
      </group>
      <WatchEyewearBoutiqueInterior />
    </group>
  );
}
