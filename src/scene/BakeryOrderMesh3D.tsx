import type { BakeryCategoryId } from './bakeryShopData';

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
 * Crisp 3D Bakery & Gelato prop shared by Player handheld anchor, tabletop placed orders,
 * and seated/fleeing bakery customers:
 * - Gelato: blush-pink La. italiö cup with 2–3 vibrant artisan gelato scoops, wafer stick & tasting spoon
 * - Bread: oak/parchment serving tray with plump golden artisan bun/croissant & glaze highlights
 * - Cake: porcelain dessert plate with layered mousse cake, whipped cream & berry topper
 * - Drink: chilled clear cup with vibrant fruit tea/juice, ice cubes, dome lid & straw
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
      <group position={position} rotation={rotation} scale={scale}>
        {/* Chilled clear drink body */}
        <mesh position={[0, 0.068, 0]} castShadow>
          <cylinderGeometry args={[0.044, 0.032, 0.132, 16]} />
          <meshStandardMaterial color={primaryColor} roughness={0.22} metalness={0.04} />
        </mesh>
        {/* Upper juice/foam highlight layer */}
        <mesh position={[0, 0.118, 0]}>
          <cylinderGeometry args={[0.043, 0.041, 0.028, 16]} />
          <meshStandardMaterial color={secondaryColor} roughness={0.3} />
        </mesh>
        {/* Dome lid */}
        <mesh position={[0, 0.136, 0]}>
          <sphereGeometry args={[0.044, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <meshPhysicalMaterial color="#ffffff" transparent opacity={0.48} roughness={0.1} />
        </mesh>
        {/* Rim ring */}
        <mesh position={[0, 0.135, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.044, 0.004, 8, 18]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.25} />
        </mesh>
        {/* Straw */}
        <mesh position={[0.008, 0.182, 0.004]} rotation={[0.14, 0, -0.1]}>
          <cylinderGeometry args={[0.0042, 0.0042, 0.11, 8]} />
          <meshStandardMaterial color={accentColor} roughness={0.3} />
        </mesh>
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

  if (category === 'bread') {
    return (
      <group position={position} rotation={rotation} scale={scale}>
        {/* Warm oak/parchment bakery serving saucer */}
        <mesh position={[0, 0.008, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.088, 0.078, 0.016, 20]} />
          <meshStandardMaterial color="#f5ebe0" roughness={0.68} />
        </mesh>
        {/* Golden freshly baked artisan bun / croissant */}
        <mesh position={[0, 0.042, 0]} scale={[1.25, 0.72, 0.9]} castShadow>
          <sphereGeometry args={[0.056, 14, 12]} />
          <meshStandardMaterial color={primaryColor} roughness={0.62} />
        </mesh>
        {/* Cream / butter-garlic / golden floss topping strip */}
        <mesh position={[0, 0.068, 0]}>
          <boxGeometry args={[0.075, 0.018, 0.024]} />
          <meshStandardMaterial color={secondaryColor} roughness={0.48} />
        </mesh>
        {/* Secondary pastry accent / sesame glaze */}
        <mesh position={[0.026, 0.056, 0.022]}>
          <sphereGeometry args={[0.015, 8, 8]} />
          <meshStandardMaterial color={accentColor} roughness={0.55} />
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
      {/* Mousse cake base */}
      <mesh position={[0, 0.042, 0]} castShadow>
        <cylinderGeometry args={[0.052, 0.054, 0.056, 18]} />
        <meshStandardMaterial color={primaryColor} roughness={0.46} />
      </mesh>
      {/* Cream glaze layer */}
      <mesh position={[0, 0.072, 0]}>
        <cylinderGeometry args={[0.053, 0.053, 0.014, 18]} />
        <meshStandardMaterial color={secondaryColor} roughness={0.38} />
      </mesh>
      {/* Fresh berry crown */}
      <mesh position={[0, 0.092, 0]} castShadow>
        <sphereGeometry args={[0.018, 12, 10]} />
        <meshStandardMaterial color={accentColor} roughness={0.32} />
      </mesh>
      {/* Dessert fork beside cake */}
      <mesh position={[0.062, 0.016, 0]} rotation={[Math.PI / 2, 0, 0.12]}>
        <cylinderGeometry args={[0.003, 0.003, 0.095, 6]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.22} />
      </mesh>
    </group>
  );
}
