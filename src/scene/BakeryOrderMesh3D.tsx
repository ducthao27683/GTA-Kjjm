import type { BakeryCategoryId } from './bakeryShopData';
import { BakeryBreadGlbProp, CafeCoffeeGlbProp } from './Tang1FoodDrinkGlbProps';

export interface BakeryOrderMeshProps {
  category: BakeryCategoryId;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  isDrink: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

/**
 * 3D Bakery & Gelato prop shared by Player handheld anchor, tabletop placed orders,
 * and seated/fleeing bakery customers:
 * - Drink: 3D GLB Vietnamese iced coffee/drink (`ly_ca_phe.glb`)
 * - Bread: 3D GLB Vietnamese artisan bánh mỳ (`banh_my.glb`) on porcelain/oak saucer
 * - Gelato: blush-pink La. italiö cup with vibrant artisan gelato scoops, wafer stick & tasting spoon
 * - Cake: porcelain dessert plate with layered mousse cake, whipped cream & berry topper
 */
export function BakeryOrderMesh3D({
  category,
  primaryColor,
  secondaryColor,
  accentColor,
  isDrink,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1
}: BakeryOrderMeshProps) {
  if (isDrink) {
    return (
      <CafeCoffeeGlbProp
        position={position}
        rotation={rotation}
        scale={scale}
        name="bakery-drink-glb"
      />
    );
  }

  if (category === 'bread') {
    return (
      <group position={position} rotation={rotation} scale={scale} name="bakery-bread-glb-order">
        {/* Warm oak/parchment bakery serving saucer */}
        <mesh position={[0, 0.007, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.092, 0.082, 0.014, 20]} />
          <meshStandardMaterial color="#f5ebe0" roughness={0.68} />
        </mesh>
        <BakeryBreadGlbProp
          position={[0, 0.014, 0]}
          rotation={[0, 0.24, 0]}
          scale={0.82}
        />
      </group>
    );
  }

  if (category === 'gelato') {
    return (
      <group position={position} rotation={rotation} scale={scale}>
        {/* Signature blush-pink La. italiö gelato cup */}
        <mesh position={[0, 0.046, 0]} castShadow>
          <cylinderGeometry args={[0.052, 0.036, 0.092, 18]} />
          <meshStandardMaterial color="#f472b6" roughness={0.36} />
        </mesh>
        {/* Crisp white branded sleeve band */}
        <mesh position={[0, 0.048, 0]}>
          <cylinderGeometry args={[0.047, 0.041, 0.036, 18]} />
          <meshStandardMaterial color="#ffffff" roughness={0.35} />
        </mesh>
        {/* 2 lush Italian gelato scoops + swirl crown */}
        <mesh position={[-0.018, 0.104, 0.012]} castShadow>
          <sphereGeometry args={[0.034, 14, 12]} />
          <meshStandardMaterial color={primaryColor} roughness={0.55} />
        </mesh>
        <mesh position={[0.02, 0.102, -0.01]} castShadow>
          <sphereGeometry args={[0.032, 14, 12]} />
          <meshStandardMaterial color={secondaryColor} roughness={0.52} />
        </mesh>
        <mesh position={[0, 0.128, 0]} castShadow>
          <sphereGeometry args={[0.024, 12, 10]} />
          <meshStandardMaterial color={accentColor} roughness={0.48} />
        </mesh>
        {/* Crispy golden waffle roll stick */}
        <mesh position={[0.028, 0.132, 0.015]} rotation={[0.25, 0, -0.42]}>
          <cylinderGeometry args={[0.006, 0.006, 0.075, 8]} />
          <meshStandardMaterial color="#d97706" roughness={0.68} />
        </mesh>
        {/* Tiny pastel tasting spoon */}
        <mesh position={[-0.032, 0.124, -0.008]} rotation={[-0.18, 0, 0.45]}>
          <boxGeometry args={[0.007, 0.072, 0.004]} />
          <meshStandardMaterial color="#fff1f2" roughness={0.32} />
        </mesh>
      </group>
    );
  }

  // Cake slice / mousse dessert on white porcelain plate
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh position={[0, 0.008, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.086, 0.074, 0.015, 20]} />
        <meshStandardMaterial color="#ffffff" roughness={0.26} />
      </mesh>
      <mesh position={[0, 0.042, 0]} castShadow>
        <cylinderGeometry args={[0.052, 0.054, 0.056, 18]} />
        <meshStandardMaterial color={primaryColor} roughness={0.46} />
      </mesh>
      <mesh position={[0, 0.072, 0]}>
        <cylinderGeometry args={[0.053, 0.053, 0.014, 18]} />
        <meshStandardMaterial color={secondaryColor} roughness={0.38} />
      </mesh>
      <mesh position={[0, 0.092, 0]} castShadow>
        <sphereGeometry args={[0.018, 12, 10]} />
        <meshStandardMaterial color={accentColor} roughness={0.32} />
      </mesh>
      <mesh position={[0.062, 0.016, 0]} rotation={[Math.PI / 2, 0, 0.12]}>
        <cylinderGeometry args={[0.003, 0.003, 0.095, 6]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.22} />
      </mesh>
    </group>
  );
}
