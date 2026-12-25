import { useRef } from 'react';
import * as THREE from 'three';
import { Text } from '@react-three/drei';
import { useObjectStreamingPosterTexture } from './MallLodEngine';
import { getSharedArchitecturalPanelSurfaceMap } from './staticModelLocalCache';

/**
 * Blended photographic illustration + shop title panel mounted on the BACK face
 * of overhead ceiling shop signboards ("phía sau các biển hiệu shop sát trần
 * cần blender hình ảnh minh họa và có tên Shop").
 * Streams crisp photo texture <=20m in front on Floor 1 and releases GPU VRAM when far or behind player.
 */
export function ShopSignboardBackPanel({
  photoUrl,
  shopName,
  subtitle,
  width,
  height,
  position = [0, 0, -0.12],
  rotation = [0, Math.PI, 0],
  accentColor = '#f5d07a',
  tintColor = '#1e293b',
  onClick
}: {
  photoUrl: string;
  shopName: string;
  subtitle?: string;
  width: number;
  height: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  accentColor?: string;
  tintColor?: string;
  onClick?: (e: { stopPropagation: () => void }) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const photoTex = useObjectStreamingPosterTexture(groupRef, photoUrl, 1, tintColor);

  return (
    <group ref={groupRef} position={position} rotation={rotation} onClick={onClick}>
      {/* Full-bleed photographic illustration backdrop tinted softly behind crisp white typography */}
      <mesh position={[0, 0, 0.002]}>
        <planeGeometry args={[width, height]} />
        <meshStandardMaterial
          map={photoTex}
          roughnessMap={getSharedArchitecturalPanelSurfaceMap()}
          bumpMap={getSharedArchitecturalPanelSurfaceMap()}
          bumpScale={0.004}
          color="#b8c4d4"
          emissive={tintColor}
          emissiveIntensity={0.20}
          roughness={0.38}
          metalness={0.04}
          envMapIntensity={0.72}
        />
      </mesh>
      {/* Crisp top & bottom accent trim bars */}
      <mesh position={[0, height * 0.46, 0.009]}>
        <planeGeometry args={[width - 0.08, 0.032]} />
        <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={0.85} />
      </mesh>
      <mesh position={[0, -height * 0.46, 0.009]}>
        <planeGeometry args={[width - 0.08, 0.032]} />
        <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={0.85} />
      </mesh>
      {/* Bold high-contrast Shop Name */}
      <Text
        position={[0, subtitle ? height * 0.12 : 0, 0.014]}
        fontSize={Math.min(0.36, height * 0.42)}
        fontWeight={900}
        color="#ffffff"
        outlineWidth={0.016}
        outlineColor="#0f172a"
        anchorX="center"
        anchorY="middle"
        maxWidth={width - 0.4}
      >
        {shopName}
      </Text>
      {subtitle && (
        <Text
          position={[0, -height * 0.24, 0.014]}
          fontSize={Math.min(0.16, height * 0.2)}
          fontWeight={700}
          color={accentColor}
          outlineWidth={0.009}
          outlineColor="#0f172a"
          anchorX="center"
          anchorY="middle"
          maxWidth={width - 0.5}
        >
          {subtitle}
        </Text>
      )}
    </group>
  );
}

/**
 * Clickable boutique shelf/cabinet/table info plaque ("bảng thông tin tại kệ/tủ/bàn chứa đồ").
 * Clicking immediately opens the shop's Menu filtered to that location's product group.
 */
export function ShopZoneInfoPlaque({
  position,
  rotation = [0, 0, 0],
  title,
  subtitle = 'Bấm xem sản phẩm',
  accentColor = '#0284c7',
  scale = 1,
  onClick
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  title: string;
  subtitle?: string;
  accentColor?: string;
  scale?: number;
  onClick: () => void;
}) {
  return (
    <group
      position={position}
      rotation={rotation}
      scale={scale}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Slim metallic base */}
      <mesh position={[0, 0.014, 0]}>
        <boxGeometry args={[0.38, 0.028, 0.12]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.26} />
      </mesh>
      {/* Angled white info card */}
      <group position={[0, 0.145, 0]} rotation={[-0.22, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.50, 0.24, 0.024]} />
          <meshStandardMaterial color="#ffffff" roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.104, 0.014]}>
          <planeGeometry args={[0.48, 0.032]} />
          <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={0.55} />
        </mesh>
        <Text
          position={[0, 0.028, 0.015]}
          fontSize={0.056}
          fontWeight={800}
          color="#0f172a"
          anchorX="center"
          anchorY="middle"
          maxWidth={0.44}
        >
          {title}
        </Text>
        <Text
          position={[0, -0.052, 0.015]}
          fontSize={0.036}
          fontWeight={700}
          color={accentColor}
          anchorX="center"
          anchorY="middle"
          maxWidth={0.44}
        >
          {subtitle}
        </Text>
      </group>
    </group>
  );
}
