import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface BokehOrbSpec {
  baseX: number;
  baseY: number;
  baseZ: number;
  scale: number;
  speed: number;
  phase: number;
  color: string;
  opacity: number;
}

function createSoftBokehTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size * 0.5;
    const grad = ctx.createRadialGradient(cx, cx, 4, cx, cx, cx);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.55)');
    grad.addColorStop(0.8, 'rgba(255, 250, 245, 0.18)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const ARCH_ANGLES = Array.from({ length: 8 }, (_, idx) => (idx / 8) * Math.PI * 2);
const LAMP_ANGLES = Array.from({ length: 10 }, (_, idx) => (idx / 10) * Math.PI * 2 + 0.16);

/**
 * Cảnh 3D sáng trong cho màn hình Đăng nhập & Quản lý nhân vật:
 * Camera xoay tròn chầm chậm 360° quanh sảnh quảng trường đài phun nước AEON Mall
 * tông sáng pastel ban ngày với ánh nắng dịu và hạt bokeh nhẹ.
 */
export function LoginPlazaBokehStage() {
  const { camera, size } = useThree();
  const fountainRippleRef = useRef<THREE.Mesh>(null);
  const fountainJetGroupRef = useRef<THREE.Group>(null);
  const bokehGroupRef = useRef<THREE.Group>(null);

  const bokehTexture = useMemo(() => createSoftBokehTexture(), []);

  useEffect(() => {
    return () => {
      bokehTexture.dispose();
    };
  }, [bokehTexture]);

  const bokehOrbs = useMemo<BokehOrbSpec[]>(() => {
    const palette = ['#ffffff', '#fef3c7', '#fbcfe8', '#bae6fd', '#fde68a', '#e0e7ff'];
    const list: BokehOrbSpec[] = [];
    for (let i = 0; i < 56; i += 1) {
      const angle = (i / 56) * Math.PI * 2 + ((i * 1.618) % 1) * 0.9;
      const radius = 2.6 + ((i * 7) % 18) * 0.72;
      const baseY = 0.8 + ((i * 13) % 16) * 0.34;
      list.push({
        baseX: Math.cos(angle) * radius,
        baseY,
        baseZ: Math.sin(angle) * radius,
        scale: 0.65 + ((i * 5) % 9) * 0.2,
        speed: 0.24 + (i % 7) * 0.05,
        phase: i * 0.73,
        color: palette[i % palette.length],
        opacity: 0.38 + (i % 5) * 0.08
      });
    }
    return list;
  }, []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const isPortrait = size.height > size.width;

    const orbitAngle = t * 0.105 + 0.45;
    const orbitRadius = isPortrait ? 13.2 : 11.0;
    const camY = (isPortrait ? 3.5 : 3.0) + Math.sin(t * 0.26) * 0.2;

    const persp = camera as THREE.PerspectiveCamera;
    const desiredFov = isPortrait ? 54 : 46;
    if (persp.isPerspectiveCamera && Math.abs(persp.fov - desiredFov) > 0.1) {
      persp.fov = desiredFov;
      persp.updateProjectionMatrix();
    }

    camera.position.set(
      Math.cos(orbitAngle) * orbitRadius,
      camY,
      Math.sin(orbitAngle) * orbitRadius
    );
    camera.lookAt(0, isPortrait ? 1.5 : 1.35, 0);

    if (fountainRippleRef.current) {
      const pulse = 1 + Math.sin(t * 2.1) * 0.045;
      fountainRippleRef.current.scale.set(pulse, pulse, 1);
    }

    if (fountainJetGroupRef.current) {
      fountainJetGroupRef.current.rotation.y = t * 0.35;
      const jetScaleY = 0.94 + Math.sin(t * 3.1) * 0.07;
      fountainJetGroupRef.current.scale.set(1, jetScaleY, 1);
    }

    if (bokehGroupRef.current) {
      const children = bokehGroupRef.current.children;
      for (let i = 0; i < children.length; i += 1) {
        const spec = bokehOrbs[i];
        if (!spec) continue;
        const child = children[i];
        child.position.y = spec.baseY + Math.sin(t * spec.speed + spec.phase) * 0.3;
      }
    }
  });

  return (
    <group name="LoginPlazaBokehStage">
      {/* Ánh sáng ban ngày tươi sáng dịu mắt */}
      <hemisphereLight args={['#ffffff', '#cbd5e1', 1.55]} />
      <directionalLight position={[10, 18, 9]} intensity={1.35} color="#fff9ee" />
      <pointLight position={[0, 2.8, 0]} intensity={2.4} distance={15} decay={1.6} color="#7dd3fc" />

      {/* Sân đá cẩm thạch sáng màu kem/trắng */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[30, 48]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.38} metalness={0.08} />
      </mesh>

      {/* Vòng đá trang trí ánh champagne & pastel quanh quảng trường */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
        <ringGeometry args={[3.5, 3.74, 48]} />
        <meshBasicMaterial color="#eab308" transparent opacity={0.42} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
        <ringGeometry args={[7.1, 7.3, 56]} />
        <meshBasicMaterial color="#94a3b8" transparent opacity={0.28} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 0]}>
        <ringGeometry args={[11.2, 11.45, 64]} />
        <meshBasicMaterial color="#f472b6" transparent opacity={0.24} />
      </mesh>

      {/* Đài phun nước trung tâm sáng trong */}
      <group position={[0, 0, 0]}>
        <mesh position={[0, 0.22, 0]}>
          <cylinderGeometry args={[2.55, 2.75, 0.44, 36]} />
          <meshStandardMaterial color="#ffffff" roughness={0.3} metalness={0.08} />
        </mesh>
        <mesh position={[0, 0.45, 0]}>
          <cylinderGeometry args={[2.32, 2.32, 0.06, 36]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#7dd3fc"
            emissiveIntensity={0.35}
            roughness={0.12}
            transparent
            opacity={0.85}
          />
        </mesh>
        <mesh ref={fountainRippleRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.49, 0]}>
          <ringGeometry args={[1.15, 1.95, 36]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.55} />
        </mesh>

        {/* Tháp nước tầng 2 */}
        <mesh position={[0, 0.82, 0]}>
          <cylinderGeometry args={[0.76, 0.96, 0.72, 24]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.28} metalness={0.12} />
        </mesh>
        <mesh position={[0, 1.22, 0]}>
          <cylinderGeometry args={[1.15, 0.75, 0.16, 28]} />
          <meshStandardMaterial color="#f5d08a" roughness={0.26} metalness={0.38} />
        </mesh>

        {/* Cột nước trắng trong */}
        <group ref={fountainJetGroupRef} position={[0, 1.3, 0]}>
          <mesh position={[0, 0.65, 0]}>
            <cylinderGeometry args={[0.08, 0.24, 1.3, 14]} />
            <meshBasicMaterial color="#e0f2fe" transparent opacity={0.68} />
          </mesh>
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const a = (idx / 6) * Math.PI * 2;
            return (
              <mesh
                key={idx}
                position={[Math.cos(a) * 0.62, 0.25, Math.sin(a) * 0.62]}
                rotation={[0, -a, 0.38]}
              >
                <cylinderGeometry args={[0.03, 0.07, 0.72, 8]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.58} />
              </mesh>
            );
          })}
        </group>
      </group>

      {/* Vòng cột đèn trắng thanh lịch & bồn cây xanh tươi */}
      {LAMP_ANGLES.map((angle, idx) => {
        const r = 8.4;
        const x = Math.cos(angle) * r;
        const z = Math.sin(angle) * r;
        return (
          <group key={`lamp-${idx}`} position={[x, 0, z]} rotation={[0, -angle, 0]}>
            {idx % 2 === 0 && (
              <group position={[0, 0, 1.15]}>
                <mesh position={[0, 0.2, 0]}>
                  <boxGeometry args={[1.35, 0.4, 0.68]} />
                  <meshStandardMaterial color="#e2e8f0" roughness={0.45} />
                </mesh>
                <mesh position={[0, 0.56, 0]}>
                  <sphereGeometry args={[0.46, 12, 10]} />
                  <meshStandardMaterial color="#4ade80" roughness={0.72} />
                </mesh>
              </group>
            )}

            <mesh position={[0, 1.55, 0]}>
              <cylinderGeometry args={[0.045, 0.07, 3.1, 10]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.35} roughness={0.3} />
            </mesh>
            <mesh position={[0, 3.22, 0]}>
              <sphereGeometry args={[0.22, 14, 12]} />
              <meshBasicMaterial color="#fffbeb" />
            </mesh>
          </group>
        );
      })}

      {/* Kiến trúc mặt tiền kính hiện đại sáng màu của AEON Mall */}
      {ARCH_ANGLES.map((angle, idx) => {
        const r = 16.5;
        const x = Math.cos(angle) * r;
        const z = Math.sin(angle) * r;
        const isAccentRose = idx % 4 === 0;
        return (
          <group key={`facade-${idx}`} position={[x, 0, z]} rotation={[0, -angle + Math.PI / 2, 0]}>
            <mesh position={[0, 3.6, 0]}>
              <boxGeometry args={[6.8, 7.2, 0.9]} />
              <meshStandardMaterial color="#e2e8f0" roughness={0.42} metalness={0.08} />
            </mesh>
            <mesh position={[0, 2.05, 0.48]}>
              <planeGeometry args={[5.2, 2.7]} />
              <meshBasicMaterial
                color={isAccentRose ? '#fbcfe8' : '#bae6fd'}
                transparent
                opacity={0.52}
              />
            </mesh>
            <mesh position={[0, 5.15, 0.48]}>
              <planeGeometry args={[5.2, 2.1]} />
              <meshBasicMaterial
                color={idx % 2 === 0 ? '#e0f2fe' : '#fef3c7'}
                transparent
                opacity={0.45}
              />
            </mesh>
            <mesh position={[0, 6.95, 0.5]}>
              <boxGeometry args={[6.5, 0.14, 0.08]} />
              <meshBasicMaterial color={isAccentRose ? '#f43f5e' : '#f59e0b'} />
            </mesh>
          </group>
        );
      })}

      {/* Hạt ánh sáng Bokeh mềm tông trắng/pastel */}
      <group ref={bokehGroupRef}>
        {bokehOrbs.map((orb, idx) => (
          <sprite
            key={`bokeh-${idx}`}
            position={[orb.baseX, orb.baseY, orb.baseZ]}
            scale={[orb.scale, orb.scale, 1]}
          >
            <spriteMaterial
              map={bokehTexture}
              color={orb.color}
              transparent
              opacity={orb.opacity}
              depthWrite={false}
            />
          </sprite>
        ))}
      </group>
    </group>
  );
}
