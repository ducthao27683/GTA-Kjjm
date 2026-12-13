import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Vf8EnhancedTextureBundle } from './vf8TextureEnhancer';

/**
 * Blender-grade multi-part 3D assemblies aligned 1:1 with `vinfast-vf8.glb`:
 * 1. Four true 3D 20" VinFast VF8 Plus 5-Y-Spoke Diamond-Cut Two-Tone Alloy Wheels
 *    (sculpted rubber sidewall + stepped machined aluminum barrel + 5 beveled Y-split
 *    silver blades + 5 piano-black aero inserts + recessed 5-lug hub + chrome VinFast "V"
 *    center cap + ventilated cross-drilled steel brake rotor + 3D brake caliper).
 * 2. Twin true 3D Multi-Projector Bi-LED Front Headlight Housings + Lower Bumper LED Fog Pods
 *    (recessed smoked bezel + twin sculpted hexagonal chrome shrouds + convex optical glass
 *    projector lenses + glowing L-shaped LED accents + 10-segment crystal eyebrow DRL bar +
 *    glossy curved clear polycarbonate cover lens).
 * 3. Full-Width true 3D Smoked Crystalline Rear Taillight Cluster
 *    (recessed dark housing + sculpted continuous ruby-red V-signature tubes + 20 beveled
 *    3D crystalline brake-light prism cubes + crystalline reverse/turn bars + smoked cover lens).
 */
export function Vf8PrecisionDetailAssemblies({
  textures
}: {
  textures: Vf8EnhancedTextureBundle;
}) {
  // =========================================================================
  // 1. SHARED 3D GEOMETRIES & MATERIALS (Built once, disposed cleanly on unmount)
  // =========================================================================
  const resources = useMemo(() => {
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
      geos.push(g);
      return g;
    };
    const trackM = <T extends THREE.Material>(m: T): T => {
      mats.push(m);
      return m;
    };

    const env = textures.showroomEnv;

    // --- Shared Automotive Materials ---
    const matDiamondAlloy = trackM(
      new THREE.MeshPhysicalMaterial({
        color: '#e8eef5',
        metalness: 0.96,
        roughness: 0.14,
        bumpMap: textures.alloyBrushBump,
        bumpScale: 0.0012,
        clearcoat: 0.95,
        clearcoatRoughness: 0.06,
        envMap: env,
        envMapIntensity: 2.15
      })
    );

    const matRimInnerLip = trackM(
      new THREE.MeshPhysicalMaterial({
        color: '#cfd8e4',
        metalness: 0.92,
        roughness: 0.20,
        clearcoat: 0.8,
        clearcoatRoughness: 0.1,
        envMap: env,
        envMapIntensity: 1.85
      })
    );

    const matGlossBlackAero = trackM(
      new THREE.MeshPhysicalMaterial({
        color: '#101319',
        metalness: 0.28,
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMap: env,
        envMapIntensity: 1.9
      })
    );

    const matDarkBarrel = trackM(
      new THREE.MeshStandardMaterial({
        color: '#0e1015',
        metalness: 0.55,
        roughness: 0.48,
        envMap: env,
        envMapIntensity: 0.75
      })
    );

    const matChrome = trackM(
      new THREE.MeshPhysicalMaterial({
        color: '#f2f6fa',
        metalness: 0.99,
        roughness: 0.05,
        clearcoat: 0.9,
        clearcoatRoughness: 0.03,
        envMap: env,
        envMapIntensity: 2.45
      })
    );

    const matBrakeRotor = trackM(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: textures.brakeRotorColor,
        bumpMap: textures.brakeRotorBump,
        bumpScale: 0.004,
        metalness: 0.88,
        roughness: 0.30,
        envMap: env,
        envMapIntensity: 1.35
      })
    );

    const matBrakeCaliper = trackM(
      new THREE.MeshPhysicalMaterial({
        color: '#343b46',
        metalness: 0.72,
        roughness: 0.34,
        clearcoat: 0.45,
        clearcoatRoughness: 0.2,
        envMap: env,
        envMapIntensity: 1.1
      })
    );

    const matSidewallRubber = trackM(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: textures.tireSidewallColor,
        bumpMap: textures.tireSidewallBump,
        bumpScale: 0.008,
        roughness: 0.88,
        metalness: 0.04,
        envMap: env,
        envMapIntensity: 0.42
      })
    );

    // Lamp Materials
    const matLampHousingBlack = trackM(
      new THREE.MeshPhysicalMaterial({
        color: '#0c0e13',
        metalness: 0.35,
        roughness: 0.18,
        clearcoat: 0.9,
        clearcoatRoughness: 0.08,
        envMap: env,
        envMapIntensity: 1.5
      })
    );

    const matProjectorLens = trackM(
      new THREE.MeshPhysicalMaterial({
        color: '#dcefff',
        emissive: '#bde2ff',
        emissiveIntensity: 1.55,
        metalness: 0.10,
        roughness: 0.03,
        clearcoat: 1.0,
        clearcoatRoughness: 0.015,
        ior: 1.56,
        envMap: env,
        envMapIntensity: 2.4
      })
    );

    const matLedWhiteGlow = trackM(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#e8f5ff',
        emissiveIntensity: 2.35,
        roughness: 0.08,
        metalness: 0.05,
        toneMapped: false
      })
    );

    const matLedAmberCrystal = trackM(
      new THREE.MeshStandardMaterial({
        color: '#f5fbff',
        emissive: '#d6ecff',
        emissiveIntensity: 1.65,
        roughness: 0.12,
        metalness: 0.12,
        envMap: env,
        envMapIntensity: 1.8
      })
    );

    const matClearHeadlampCover = trackM(
      new THREE.MeshPhysicalMaterial({
        color: '#eef6ff',
        metalness: 0.05,
        roughness: 0.018,
        clearcoat: 1.0,
        clearcoatRoughness: 0.012,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        ior: 1.54,
        reflectivity: 1.0,
        envMap: env,
        envMapIntensity: 3.1
      })
    );

    const matTailRubyGlow = trackM(
      new THREE.MeshStandardMaterial({
        color: '#ff2838',
        emissive: '#ff1224',
        emissiveIntensity: 2.3,
        roughness: 0.08,
        metalness: 0.12,
        toneMapped: false
      })
    );

    const matTailRubyCube = trackM(
      new THREE.MeshPhysicalMaterial({
        color: '#d81020',
        emissive: '#e81426',
        emissiveIntensity: 1.55,
        roughness: 0.12,
        metalness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        envMap: env,
        envMapIntensity: 1.9
      })
    );

    const matTailSmokedCover = trackM(
      new THREE.MeshPhysicalMaterial({
        color: '#28060a',
        metalness: 0.12,
        roughness: 0.022,
        clearcoat: 1.0,
        clearcoatRoughness: 0.015,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        envMap: env,
        envMapIntensity: 2.8
      })
    );

    // =========================================================================
    // 2. 3D SCULPTED 20" VF8 PLUS 2-TONE DIAMOND-CUT ALLOY WHEEL GEOMETRIES
    //    Local wheel coords: axle along +Z (facing outward), wheel plane in XY!
    //    Rim outer radius = 0.246m, Tire outer radius = 0.376m.
    // =========================================================================

    // 2a. Sculpted Rubber Tire Sidewall Ring (connects outer rim r=0.242 seamlessly to tire tread r=0.375)
    //     Uses planar XY UV mapping so our 1024x1024 tireSidewallColor/Bump maps radially 1:1!
    const sidewallGeo = trackG(new THREE.RingGeometry(0.240, 0.374, 48, 4));
    {
      const pos = sidewallGeo.attributes.position as THREE.BufferAttribute;
      const uv = sidewallGeo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const r = Math.hypot(x, y);
        // Sculpt realistic bulging convex tire sidewall profile along +Z!
        const t = THREE.MathUtils.clamp((r - 0.240) / (0.374 - 0.240), 0, 1);
        const bulgeZ = Math.sin(t * Math.PI) * 0.016 - (1 - t) * 0.005;
        pos.setZ(i, bulgeZ);
        uv.setXY(i, 0.5 + (x / 0.374) * 0.498, 0.5 - (y / 0.374) * 0.498);
      }
      sidewallGeo.computeVertexNormals();
    }

    // Rounded outer rubber tire shoulder ring mating sidewall seamlessly with tire tread
    const tireShoulderGeo = trackG(new THREE.TorusGeometry(0.368, 0.014, 12, 48));
    tireShoulderGeo.translate(0, 0, -0.004);

    // 2b. Stepped 3D Outer Machined Alloy Rim Flange & Recessed Inner Barrel (LatheGeometry rotated to +Z axis)
    const rimOuterLipGeo = trackG(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.228, -0.016),
          new THREE.Vector2(0.236, 0.002),
          new THREE.Vector2(0.244, 0.008),
          new THREE.Vector2(0.248, 0.005),
          new THREE.Vector2(0.248, -0.006),
          new THREE.Vector2(0.238, -0.014)
        ],
        48
      )
    );
    rimOuterLipGeo.rotateX(Math.PI * 0.5);
    rimOuterLipGeo.computeVertexNormals();

    const innerBarrelGeo = trackG(
      new THREE.CylinderGeometry(0.234, 0.226, 0.195, 40, 1, true)
    );
    innerBarrelGeo.rotateX(Math.PI * 0.5);
    innerBarrelGeo.translate(0, 0, -0.105);

    const innerBackPlateGeo = trackG(new THREE.CircleGeometry(0.224, 36));
    innerBackPlateGeo.translate(0, 0, -0.195);

    // 2c. Iconic VF8 Plus 5-Twin-Spoke Diamond-Cut Y-Blade (matching the attached VF8 photo!)
    //     Each of the 5 sectors has a crisp bright machined-aluminum forked Y/petal blade + a
    //     recessed sculpted piano-black aero-pocket wing nestled right beside it!
    const silverBladeShape = new THREE.Shape();
    // Main left-leaning bright silver blade of the Y-petal
    silverBladeShape.moveTo(-0.016, 0.056);
    silverBladeShape.lineTo(-0.044, 0.148);
    silverBladeShape.lineTo(-0.064, 0.234);
    silverBladeShape.lineTo(-0.022, 0.238);
    silverBladeShape.lineTo(-0.006, 0.156);
    silverBladeShape.lineTo(0.010, 0.156);
    silverBladeShape.lineTo(0.024, 0.238);
    silverBladeShape.lineTo(0.060, 0.232);
    silverBladeShape.lineTo(0.036, 0.140);
    silverBladeShape.lineTo(0.016, 0.056);
    silverBladeShape.closePath();

    const silverSpokeGeo = trackG(
      new THREE.ExtrudeGeometry(silverBladeShape, {
        depth: 0.014,
        bevelEnabled: true,
        bevelThickness: 0.0038,
        bevelSize: 0.0026,
        bevelSegments: 2
      })
    );
    // Subtle authentic concave wheel dish (outer rim slightly further +Z than recessed center hub!)
    {
      const pos = silverSpokeGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const r = Math.hypot(x, y);
        const dishZ = THREE.MathUtils.smoothstep(r, 0.055, 0.238) * 0.019 - 0.024;
        pos.setZ(i, z + dishZ);
      }
      silverSpokeGeo.computeVertexNormals();
    }

    // Gloss piano-black sculpted aero-pocket insert nestled cleanly inside the Y-fork & between spokes
    const blackAeroShape = new THREE.Shape();
    blackAeroShape.moveTo(-0.008, 0.088);
    blackAeroShape.lineTo(-0.024, 0.228);
    blackAeroShape.lineTo(0.024, 0.228);
    blackAeroShape.lineTo(0.008, 0.088);
    blackAeroShape.closePath();

    const blackAeroInsertGeo = trackG(
      new THREE.ExtrudeGeometry(blackAeroShape, {
        depth: 0.012,
        bevelEnabled: true,
        bevelThickness: 0.0025,
        bevelSize: 0.002,
        bevelSegments: 2
      })
    );
    {
      const pos = blackAeroInsertGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const r = Math.hypot(x, y);
        const dishZ = THREE.MathUtils.smoothstep(r, 0.075, 0.232) * 0.016 - 0.029;
        pos.setZ(i, z + dishZ);
      }
      blackAeroInsertGeo.computeVertexNormals();
    }

    // Secondary gloss-black turbine accent fin spanning the outer rim shoulder between main Y-spokes
    const blackFlankShape = new THREE.Shape();
    blackFlankShape.moveTo(0.020, 0.064);
    blackFlankShape.lineTo(0.052, 0.224);
    blackFlankShape.lineTo(0.086, 0.214);
    blackFlankShape.lineTo(0.044, 0.062);
    blackFlankShape.closePath();

    const blackFlankGeo = trackG(
      new THREE.ExtrudeGeometry(blackFlankShape, {
        depth: 0.010,
        bevelEnabled: true,
        bevelThickness: 0.002,
        bevelSize: 0.0018,
        bevelSegments: 2
      })
    );
    {
      const pos = blackFlankGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const r = Math.hypot(x, y);
        const dishZ = THREE.MathUtils.smoothstep(r, 0.060, 0.225) * 0.015 - 0.032;
        pos.setZ(i, z + dishZ);
      }
      blackFlankGeo.computeVertexNormals();
    }

    // 2d. Center Hub Bowl, 5 Chrome Hex Lug Bolts, Gloss-Black Center Cap & 3D Chrome VinFast "V"
    const hubBowlGeo = trackG(new THREE.CylinderGeometry(0.074, 0.082, 0.024, 32));
    hubBowlGeo.rotateX(Math.PI * 0.5);
    hubBowlGeo.translate(0, 0, -0.024);

    const lugPocketGeo = trackG(new THREE.CylinderGeometry(0.0115, 0.0105, 0.014, 14));
    lugPocketGeo.rotateX(Math.PI * 0.5);

    const lugBoltGeo = trackG(new THREE.CylinderGeometry(0.0075, 0.0082, 0.018, 6));
    lugBoltGeo.rotateX(Math.PI * 0.5);

    const centerCapGeo = trackG(new THREE.CylinderGeometry(0.034, 0.036, 0.010, 28));
    centerCapGeo.rotateX(Math.PI * 0.5);
    centerCapGeo.translate(0, 0, -0.011);

    const centerCapRingGeo = trackG(new THREE.TorusGeometry(0.0335, 0.0024, 10, 32));
    centerCapRingGeo.translate(0, 0, -0.006);

    const vEmblemShape = new THREE.Shape();
    vEmblemShape.moveTo(-0.017, 0.012);
    vEmblemShape.lineTo(-0.011, 0.012);
    vEmblemShape.lineTo(0.0, -0.009);
    vEmblemShape.lineTo(0.011, 0.012);
    vEmblemShape.lineTo(0.017, 0.012);
    vEmblemShape.lineTo(0.0025, -0.015);
    vEmblemShape.lineTo(-0.0025, -0.015);
    vEmblemShape.closePath();
    const vEmblemGeo = trackG(
      new THREE.ExtrudeGeometry(vEmblemShape, {
        depth: 0.003,
        bevelEnabled: true,
        bevelThickness: 0.0008,
        bevelSize: 0.0006,
        bevelSegments: 1
      })
    );
    vEmblemGeo.translate(0, 0, -0.0065);

    // 2e. Recessed 3D Ventilated Steel Brake Rotor Disc & Sculpted Brake Caliper
    const brakeRotorGeo = trackG(new THREE.CylinderGeometry(0.172, 0.172, 0.018, 36));
    brakeRotorGeo.rotateX(Math.PI * 0.5);
    brakeRotorGeo.translate(0, 0, -0.088);

    const brakeRotorFaceGeo = trackG(new THREE.CircleGeometry(0.171, 36));
    brakeRotorFaceGeo.translate(0, 0, -0.0785);

    const caliperShape = new THREE.Shape();
    caliperShape.absarc(0, 0, 0.184, -0.44, 0.44, false);
    caliperShape.absarc(0, 0, 0.120, 0.44, -0.44, true);
    caliperShape.closePath();
    const brakeCaliperGeo = trackG(
      new THREE.ExtrudeGeometry(caliperShape, {
        depth: 0.044,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.005,
        bevelSegments: 2
      })
    );
    brakeCaliperGeo.translate(0, 0, -0.104);

    // =========================================================================
    // 3. 3D SCULPTED FRONT HEADLIGHT POD GEOMETRIES (Local pod coords: +Z forward, +X outer)
    //    Dimensions match VF8_Front_Headlamps: width=0.33m, height=0.112m, yaw=17.2°!
    // =========================================================================
    const podShape = new THREE.Shape();
    podShape.moveTo(-0.158, -0.046);
    podShape.lineTo(0.146, -0.042);
    podShape.quadraticCurveTo(0.168, -0.036, 0.168, 0.018);
    podShape.quadraticCurveTo(0.166, 0.056, 0.132, 0.058);
    podShape.lineTo(-0.144, 0.046);
    podShape.quadraticCurveTo(-0.166, 0.038, -0.166, -0.012);
    podShape.quadraticCurveTo(-0.166, -0.044, -0.158, -0.046);

    // Deep smoked piano-black outer frame housing recessed into bumper
    const hlHousingGeo = trackG(
      new THREE.ExtrudeGeometry(podShape, {
        depth: 0.046,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.004,
        bevelSegments: 2
      })
    );
    hlHousingGeo.translate(0, 0, -0.046);

    // Sculpted chrome octagonal/trapezoidal Bi-LED projector shroud frame (2 per headlamp!)
    const shroudOuter = new THREE.Shape();
    shroudOuter.moveTo(-0.048, -0.030);
    shroudOuter.lineTo(0.048, -0.030);
    shroudOuter.lineTo(0.056, -0.008);
    shroudOuter.lineTo(0.046, 0.028);
    shroudOuter.lineTo(-0.046, 0.028);
    shroudOuter.lineTo(-0.056, -0.008);
    shroudOuter.closePath();

    const shroudHole = new THREE.Path();
    shroudHole.absellipse(0, 0, 0.036, 0.022, 0, Math.PI * 2, true, 0);
    shroudOuter.holes.push(shroudHole);

    const hlShroudGeo = trackG(
      new THREE.ExtrudeGeometry(shroudOuter, {
        depth: 0.022,
        bevelEnabled: true,
        bevelThickness: 0.003,
        bevelSize: 0.0025,
        bevelSegments: 2
      })
    );
    hlShroudGeo.translate(0, 0, -0.020);

    // Convex 3D optical glass Bi-LED projector lens dome
    const hlProjectorDomeGeo = trackG(
      new THREE.SphereGeometry(0.028, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52)
    );
    hlProjectorDomeGeo.rotateX(Math.PI * 0.5);
    hlProjectorDomeGeo.scale(1.16, 0.80, 0.72);

    // Glowing L/U-shaped lower LED accent guide hugging each projector (signature VF8 photo detail!)
    const ledBracketGeo = trackG(new THREE.BoxGeometry(0.094, 0.0055, 0.008));
    const ledBracketSideGeo = trackG(new THREE.BoxGeometry(0.0055, 0.026, 0.008));

    // Individual 3D crystalline LED eyebrow segment (10 per side along the upper DRL bar!)
    const eyebrowSegGeo = trackG(new THREE.BoxGeometry(0.023, 0.011, 0.012));

    // Curved clear glossy polycarbonate outer cover lens sealing the 3D headlamp pod
    const hlCoverGeo = trackG(new THREE.ShapeGeometry(podShape, 10));
    {
      const pos = hlCoverGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        // Subtle aerodynamic convexity bulging smoothly outward in +Z
        const dome = (1 - Math.min(1, (x * x) / 0.036 + (y * y) / 0.0045)) * 0.012;
        pos.setZ(i, 0.010 + dome);
      }
      hlCoverGeo.computeVertexNormals();
    }

    // Lower bumper corner LED fog/cornering lamp pod (visible right above silver front splitter in photo!)
    const fogHousingGeo = trackG(new THREE.BoxGeometry(0.165, 0.032, 0.034));
    const fogLedBarGeo = trackG(new THREE.BoxGeometry(0.142, 0.014, 0.012));
    const fogCoverGeo = trackG(new THREE.BoxGeometry(0.158, 0.026, 0.006));

    // =========================================================================
    // 4. 3D SCULPTED SMOKED CRYSTALLINE REAR TAILLIGHT CLUSTER GEOMETRIES
    // =========================================================================
    const tailBackBarGeo = trackG(new THREE.BoxGeometry(0.68, 0.118, 0.044));
    const tailSignatureTubeGeo = trackG(new THREE.CylinderGeometry(0.009, 0.009, 0.66, 12));
    tailSignatureTubeGeo.rotateZ(Math.PI * 0.5);
    const tailCrystalCubeGeo = trackG(new THREE.BoxGeometry(0.046, 0.028, 0.020));
    const tailReverseBarGeo = trackG(new THREE.BoxGeometry(0.32, 0.013, 0.014));
    const tailCoverGeo = trackG(new THREE.BoxGeometry(0.68, 0.118, 0.008));

    return {
      geos,
      mats,
      matDiamondAlloy,
      matRimInnerLip,
      matGlossBlackAero,
      matDarkBarrel,
      matChrome,
      matBrakeRotor,
      matBrakeCaliper,
      matSidewallRubber,
      matLampHousingBlack,
      matProjectorLens,
      matLedWhiteGlow,
      matLedAmberCrystal,
      matClearHeadlampCover,
      matTailRubyGlow,
      matTailRubyCube,
      matTailSmokedCover,
      sidewallGeo,
      tireShoulderGeo,
      rimOuterLipGeo,
      innerBarrelGeo,
      innerBackPlateGeo,
      silverSpokeGeo,
      blackAeroInsertGeo,
      blackFlankGeo,
      hubBowlGeo,
      lugPocketGeo,
      lugBoltGeo,
      centerCapGeo,
      centerCapRingGeo,
      vEmblemGeo,
      brakeRotorGeo,
      brakeRotorFaceGeo,
      brakeCaliperGeo,
      hlHousingGeo,
      hlShroudGeo,
      hlProjectorDomeGeo,
      ledBracketGeo,
      ledBracketSideGeo,
      eyebrowSegGeo,
      hlCoverGeo,
      fogHousingGeo,
      fogLedBarGeo,
      fogCoverGeo,
      tailBackBarGeo,
      tailSignatureTubeGeo,
      tailCrystalCubeGeo,
      tailReverseBarGeo,
      tailCoverGeo
    };
  }, [textures]);

  useEffect(() => {
    return () => {
      resources.geos.forEach((g) => g.dispose());
      resources.mats.forEach((m) => m.dispose());
    };
  }, [resources]);

  // Exact wheel hub positions measured directly from `vinfast-vf8.glb`
  const wheelPlacements: Array<{
    key: string;
    pos: [number, number, number];
    rotY: number;
    caliperAngle: number;
  }> = [
    { key: 'LF', pos: [0.968, 0.375, 1.35], rotY: Math.PI * 0.5, caliperAngle: Math.PI },
    { key: 'LR', pos: [0.968, 0.375, -1.35], rotY: Math.PI * 0.5, caliperAngle: 0 },
    { key: 'RF', pos: [-0.968, 0.375, 1.35], rotY: -Math.PI * 0.5, caliperAngle: 0 },
    { key: 'RR', pos: [-0.968, 0.375, -1.35], rotY: -Math.PI * 0.5, caliperAngle: Math.PI }
  ];

  const spokeAngles = [0, 1, 2, 3, 4].map((i) => (i / 5) * Math.PI * 2);

  return (
    <group name="VF8_Precision_3D_Assemblies">
      {/* ================================================================= */}
      {/* 1. FOUR 3D SCULPTED 20" VF8 PLUS 2-TONE DIAMOND-CUT ALLOY WHEELS  */}
      {/* ================================================================= */}
      {wheelPlacements.map((w) => (
        <group key={w.key} position={w.pos} rotation={[0, w.rotY, 0]}>
          {/* Sculpted 3D Convex Tire Sidewall with Embossed 245/45 R20 Markings & Rounded Shoulder */}
          <mesh geometry={resources.sidewallGeo} material={resources.matSidewallRubber} castShadow receiveShadow />
          <mesh geometry={resources.tireShoulderGeo} material={resources.matSidewallRubber} />

          {/* Stepped Machined-Aluminum Outer Rim Flange & Recessed Gloss-Black Barrel */}
          <mesh geometry={resources.rimOuterLipGeo} material={resources.matDiamondAlloy} castShadow />
          <mesh geometry={resources.innerBarrelGeo} material={resources.matDarkBarrel} />
          <mesh geometry={resources.innerBackPlateGeo} material={resources.matDarkBarrel} />

          {/* Recessed Ventilated Steel Brake Rotor Disc & 3D Sculpted Brake Caliper */}
          <mesh geometry={resources.brakeRotorGeo} material={resources.matRimInnerLip} />
          <mesh geometry={resources.brakeRotorFaceGeo} material={resources.matBrakeRotor} />
          <mesh
            geometry={resources.brakeCaliperGeo}
            material={resources.matBrakeCaliper}
            rotation={[0, 0, w.caliperAngle]}
          />

          {/* 5 Sculpted Concave Y-Split Diamond-Cut Silver Spokes + 5 Gloss-Black Aero Inserts */}
          {spokeAngles.map((ang, sIdx) => (
            <group key={sIdx} rotation={[0, 0, ang]}>
              <mesh geometry={resources.silverSpokeGeo} material={resources.matDiamondAlloy} castShadow />
              <mesh geometry={resources.blackAeroInsertGeo} material={resources.matGlossBlackAero} />
              <mesh geometry={resources.blackFlankGeo} material={resources.matGlossBlackAero} />
            </group>
          ))}

          {/* Recessed Center Hub Bowl + 5 Physical 3D Chrome Hex Lug Bolts */}
          <mesh geometry={resources.hubBowlGeo} material={resources.matGlossBlackAero} />
          {spokeAngles.map((ang, lIdx) => {
            const lugA = ang + Math.PI * 0.2;
            const lx = Math.cos(lugA) * 0.056;
            const ly = Math.sin(lugA) * 0.056;
            return (
              <group key={lIdx} position={[lx, ly, -0.015]}>
                <mesh geometry={resources.lugPocketGeo} material={resources.matDarkBarrel} />
                <mesh geometry={resources.lugBoltGeo} material={resources.matChrome} position={[0, 0, 0.002]} />
              </group>
            );
          })}

          {/* Gloss-Black Center Cap + Chrome Outer Ring + Raised 3D Metallic VinFast "V" Emblem */}
          <mesh geometry={resources.centerCapGeo} material={resources.matGlossBlackAero} />
          <mesh geometry={resources.centerCapRingGeo} material={resources.matChrome} />
          <mesh geometry={resources.vEmblemGeo} material={resources.matChrome} />
        </group>
      ))}

      {/* ================================================================= */}
      {/* 2. TWIN 3D MULTI-PROJECTOR BI-LED FRONT HEADLIGHTS + FOG PODS     */}
      {/* ================================================================= */}
      {([-1, 1] as const).map((side) => (
        <group key={`front-lamp-${side}`}>
          {/* Main Recessed Trapezoidal Dual-Projector Headlamp Pod (no negative scale -> clean outward normals) */}
          <group
            position={[side * 0.562, 0.752, 2.176]}
            rotation={[-0.06, side * 0.305, side * 0.078]}
          >
            {/* Deep smoked piano-black sculpted headlamp housing */}
            <mesh geometry={resources.hlHousingGeo} material={resources.matLampHousingBlack} />

            {/* Upper 10-Segment Crystalline LED Eyebrow DRL / Turn Signal Bar */}
            {Array.from({ length: 10 }, (_, idx) => {
              const sx = -0.128 + idx * 0.0285;
              return (
                <mesh
                  key={idx}
                  position={[sx, 0.044, -0.002]}
                  geometry={resources.eyebrowSegGeo}
                  material={idx % 2 === 0 ? resources.matLedWhiteGlow : resources.matLedAmberCrystal}
                />
              );
            })}

            {/* Twin Sculpted 3D Bi-LED Projector Modules (Inner & Outer) */}
            {[-0.064, 0.064].map((px, pIdx) => (
              <group key={pIdx} position={[px, -0.006, 0.002]}>
                {/* Sculpted Chrome Hexagonal Projector Shroud */}
                <mesh geometry={resources.hlShroudGeo} material={resources.matChrome} />
                {/* Glowing Convex 3D Optical Glass Bi-LED Lens Dome */}
                <mesh
                  position={[0, 0, -0.015]}
                  geometry={resources.hlProjectorDomeGeo}
                  material={resources.matProjectorLens}
                />
                {/* Crisp 3D Glowing U-Bracket LED Accent Guide Under Each Projector */}
                <mesh
                  position={[0, -0.032, 0.003]}
                  geometry={resources.ledBracketGeo}
                  material={resources.matLedWhiteGlow}
                />
                <mesh
                  position={[-0.045, -0.018, 0.003]}
                  geometry={resources.ledBracketSideGeo}
                  material={resources.matLedWhiteGlow}
                />
                <mesh
                  position={[0.045, -0.018, 0.003]}
                  geometry={resources.ledBracketSideGeo}
                  material={resources.matLedWhiteGlow}
                />
              </group>
            ))}

            {/* Curved Glossy Clear Polycarbonate Outer Headlamp Cover Lens */}
            <mesh geometry={resources.hlCoverGeo} material={resources.matClearHeadlampCover} renderOrder={4} />
          </group>

          {/* Lower Bumper Corner Crystal LED Fog / Cornering Lamp Pod */}
          <group
            position={[side * 0.635, 0.352, 2.135]}
            rotation={[0, side * 0.34, 0]}
          >
            <mesh geometry={resources.fogHousingGeo} material={resources.matLampHousingBlack} />
            <mesh position={[0, 0, 0.014]} geometry={resources.fogLedBarGeo} material={resources.matLedWhiteGlow} />
            <mesh position={[0, 0, 0.020]} geometry={resources.fogCoverGeo} material={resources.matClearHeadlampCover} renderOrder={4} />
          </group>
        </group>
      ))}

      {/* ================================================================= */}
      {/* 3. FULL-WIDTH 3D SMOKED CRYSTALLINE REAR TAILLIGHT CLUSTER        */}
      {/* ================================================================= */}
      {([-1, 1] as const).map((side) => (
        <group
          key={`rear-tail-${side}`}
          position={[side * 0.415, 0.930, -2.202]}
          rotation={[0.04, side * -0.185, side * -0.035]}
        >
          {/* Recessed Smoked Gloss-Black Rear Lamp Housing */}
          <mesh geometry={resources.tailBackBarGeo} material={resources.matLampHousingBlack} />

          {/* Upper Continuous 3D Ruby-Red V-Wing LED Signature Light Tube */}
          <mesh
            position={[0, 0.036, -0.018]}
            geometry={resources.tailSignatureTubeGeo}
            material={resources.matTailRubyGlow}
          />

          {/* 12 Individual 3D Beveled Crystalline Ruby-Red LED Brake Matrix Cubes (2 rows x 6) */}
          {[0, 1].map((row) =>
            Array.from({ length: 6 }, (_, col) => {
              const cx = -0.175 + col * 0.070;
              const cy = 0.004 - row * 0.034;
              return (
                <mesh
                  key={`${row}-${col}`}
                  position={[cx, cy, -0.016]}
                  geometry={resources.tailCrystalCubeGeo}
                  material={resources.matTailRubyCube}
                />
              );
            })
          )}

          {/* Recessed Crystalline Silver-White Reverse / Turn Indicator Strip */}
          <mesh
            position={[side * 0.14, -0.045, -0.018]}
            geometry={resources.tailReverseBarGeo}
            material={resources.matLedAmberCrystal}
          />

          {/* Glossy Smoked Polycarbonate Outer Taillight Lens Cover */}
          <mesh
            position={[0, 0, -0.026]}
            geometry={resources.tailCoverGeo}
            material={resources.matTailSmokedCover}
            renderOrder={4}
          />
        </group>
      ))}

      {/* ================================================================= */}
      {/* 4. INTERIOR CABIN: 2 FRONT SEATS, STEERING WHEEL & DASHBOARD      */}
      {/*    Dimly visible through the clear laminated front windshield     */}
      {/* ================================================================= */}
      <group name="VF8_Interior_Cabin" renderOrder={1}>
        {/* Dark matte interior cabin enclosure (floor, rear bulkhead, low door sill walls)
            strictly tucked BELOW the windshield rake & side beltline so ZERO square corners ever protrude outside glass */}
        <mesh position={[0, 0.78, -0.08]}>
          <boxGeometry args={[1.32, 0.06, 1.48]} />
          <meshStandardMaterial color="#121418" roughness={0.92} />
        </mesh>
        <mesh position={[0, 1.12, -0.82]}>
          <boxGeometry args={[1.20, 0.62, 0.06]} />
          <meshStandardMaterial color="#15181e" roughness={0.92} />
        </mesh>
        {([-0.64, 0.64] as const).map((sx, idx) => (
          <mesh key={`cabin-wall-${idx}`} position={[sx, 0.915, -0.14]}>
            <boxGeometry args={[0.05, 0.27, 1.26]} />
            <meshStandardMaterial color="#171a20" roughness={0.88} />
          </mesh>
        ))}

        {/* Sculpted Upper Dashboard Cowl & Center Console Tunnel */}
        <mesh position={[0, 0.99, 0.60]} rotation={[0.14, 0, 0]}>
          <boxGeometry args={[1.24, 0.20, 0.38]} />
          <meshStandardMaterial color="#252932" roughness={0.68} metalness={0.08} />
        </mesh>
        <mesh position={[0, 1.075, 0.55]} rotation={[0.10, 0, 0]}>
          <boxGeometry args={[1.18, 0.05, 0.32]} />
          <meshStandardMaterial color="#2d323d" roughness={0.62} />
        </mesh>
        {/* Center Console & VF8 15.6" Infotainment Screen Silhouette */}
        <mesh position={[0, 0.88, 0.20]}>
          <boxGeometry args={[0.24, 0.22, 0.78]} />
          <meshStandardMaterial color="#1e222a" roughness={0.64} />
        </mesh>
        <mesh position={[0.02, 1.15, 0.46]} rotation={[-0.14, 0.08, 0]}>
          <boxGeometry args={[0.32, 0.18, 0.018]} />
          <meshStandardMaterial
            color="#1e293b"
            emissive="#1e3a5f"
            emissiveIntensity={0.28}
            roughness={0.25}
          />
        </mesh>

        {/* Driver Steering Wheel & Column (+X = Left-Hand Drive in +Z forward frame) */}
        <group position={[0.34, 1.15, 0.44]} rotation={[0.42, 0, 0]} name="VF8_Steering_Wheel">
          {/* Outer sculpted dark leather steering rim */}
          <mesh>
            <torusGeometry args={[0.155, 0.020, 12, 32]} />
            <meshStandardMaterial
              color="#3a404c"
              emissive="#12151b"
              emissiveIntensity={0.35}
              roughness={0.44}
              metalness={0.12}
            />
          </mesh>
          {/* Center airbag hub boss */}
          <mesh position={[0, -0.01, -0.012]} rotation={[Math.PI * 0.5, 0, 0]}>
            <cylinderGeometry args={[0.056, 0.062, 0.044, 18]} />
            <meshStandardMaterial
              color="#2f3540"
              emissive="#101318"
              emissiveIntensity={0.32}
              roughness={0.48}
            />
          </mesh>
          {/* Subtle silver VinFast V emblem on steering hub */}
          <mesh position={[0, -0.01, 0.014]}>
            <boxGeometry args={[0.036, 0.016, 0.004]} />
            <meshStandardMaterial color="#cfd7e3" roughness={0.22} metalness={0.85} />
          </mesh>
          {/* 3 Brushed Satin-Silver Steering Wheel Spokes (Left, Right, Bottom) */}
          <mesh position={[-0.095, -0.005, -0.008]}>
            <boxGeometry args={[0.11, 0.024, 0.014]} />
            <meshStandardMaterial color="#7d8696" roughness={0.35} metalness={0.62} />
          </mesh>
          <mesh position={[0.095, -0.005, -0.008]}>
            <boxGeometry args={[0.11, 0.024, 0.014]} />
            <meshStandardMaterial color="#7d8696" roughness={0.35} metalness={0.62} />
          </mesh>
          <mesh position={[0, -0.088, -0.008]}>
            <boxGeometry args={[0.030, 0.11, 0.014]} />
            <meshStandardMaterial color="#7d8696" roughness={0.35} metalness={0.62} />
          </mesh>
          {/* Steering column stalk connecting into dashboard */}
          <mesh position={[0, -0.015, 0.11]} rotation={[Math.PI * 0.5, 0, 0]}>
            <cylinderGeometry args={[0.034, 0.042, 0.24, 14]} />
            <meshStandardMaterial color="#20242d" roughness={0.70} />
          </mesh>
        </group>

        {/* 2 Sculpted Front Leather Sport Seats (Driver at +0.34, Passenger at -0.34) */}
        {([-0.34, 0.34] as const).map((seatX, idx) => (
          <group key={`vf8-front-seat-${idx}`} position={[seatX, 0.84, 0.02]} name={`VF8_FrontSeat_${idx}`}>
            {/* Seat bottom cushion */}
            <mesh position={[0, 0.04, 0.12]}>
              <boxGeometry args={[0.44, 0.11, 0.44]} />
              <meshStandardMaterial
                color="#464d59"
                emissive="#12151c"
                emissiveIntensity={0.32}
                roughness={0.56}
              />
            </mesh>
            {/* Contoured main seat backrest */}
            <mesh position={[0, 0.31, -0.10]} rotation={[-0.22, 0, 0]}>
              <boxGeometry args={[0.42, 0.48, 0.11]} />
              <meshStandardMaterial
                color="#4b5361"
                emissive="#151921"
                emissiveIntensity={0.36}
                roughness={0.52}
              />
            </mesh>
            {/* Lighter saddle-slate center seat insert panel for legible depth through glass */}
            <mesh position={[0, 0.31, -0.042]} rotation={[-0.22, 0, 0]}>
              <boxGeometry args={[0.25, 0.40, 0.022]} />
              <meshStandardMaterial
                color="#606978"
                emissive="#1a1f29"
                emissiveIntensity={0.38}
                roughness={0.54}
              />
            </mesh>
            {/* Twin lateral sport side bolsters */}
            {([-0.195, 0.195] as const).map((bx, bi) => (
              <mesh key={bi} position={[bx, 0.30, -0.06]} rotation={[-0.22, -Math.sign(bx) * 0.24, 0]}>
                <capsuleGeometry args={[0.048, 0.36, 6, 12]} />
                <meshStandardMaterial
                  color="#3e4552"
                  emissive="#10131a"
                  emissiveIntensity={0.30}
                  roughness={0.54}
                />
              </mesh>
            ))}
            {/* Twin chrome headrest posts */}
            {([-0.055, 0.055] as const).map((px, pi) => (
              <mesh key={pi} position={[px, 0.565, -0.155]} rotation={[-0.18, 0, 0]}>
                <cylinderGeometry args={[0.008, 0.008, 0.075, 8]} />
                <meshStandardMaterial color="#b4becd" roughness={0.25} metalness={0.85} />
              </mesh>
            ))}
            {/* Sculpted Headrest (clearly visible as twin silhouettes through front windshield!) */}
            <mesh position={[0, 0.635, -0.165]} rotation={[-0.14, 0, 0]} scale={[1.0, 0.88, 0.58]}>
              <boxGeometry args={[0.24, 0.17, 0.13]} />
              <meshStandardMaterial
                color="#5a6372"
                emissive="#1b202a"
                emissiveIntensity={0.40}
                roughness={0.50}
              />
            </mesh>
          </group>
        ))}

        {/* Interior Frameless Rearview Mirror mounted under upper windshield header */}
        <group position={[0, 1.435, 0.34]}>
          <mesh position={[0, 0.032, 0.015]} rotation={[0.45, 0, 0]}>
            <cylinderGeometry args={[0.008, 0.010, 0.065, 8]} />
            <meshStandardMaterial color="#181b21" roughness={0.6} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.19, 0.052, 0.024]} />
            <meshStandardMaterial color="#252932" roughness={0.42} metalness={0.2} />
          </mesh>
        </group>
      </group>

      {/* ================================================================= */}
      {/* 5. TWO PARKED FRONT WINDSHIELD WIPERS ALONG LOWER COWL EDGE       */}
      {/*    ("Mép dưới kính lái bổ sung 2 cần gạt nước đang đóng")         */}
      {/* ================================================================= */}
      <group name="VF8_Windshield_Wipers" renderOrder={4}>
        {/* Matte-black aerodynamic cowl plenum trim bar tucked along base of windshield */}
        <mesh position={[0, 1.116, 0.908]} rotation={[-0.42, 0, 0]}>
          <boxGeometry args={[1.38, 0.018, 0.058]} />
          <meshStandardMaterial color="#16181e" roughness={0.78} metalness={0.12} />
        </mesh>

        {/* Wiper 1 (Driver-side, long parked blade resting cleanly along lower right/driver glass) */}
        <group position={[0.03, 1.132, 0.896]} rotation={[-0.50, 0.035, -0.045]}>
          {/* Molded pivot shaft cap & nut cover */}
          <mesh position={[0, 0.008, 0]}>
            <cylinderGeometry args={[0.016, 0.020, 0.022, 14]} />
            <meshStandardMaterial color="#14171d" roughness={0.62} metalness={0.22} />
          </mesh>
          {/* Forged matte-black spring hinge knuckle */}
          <mesh position={[0.042, 0.012, -0.004]} rotation={[0, 0, 0.06]}>
            <boxGeometry args={[0.088, 0.016, 0.018]} />
            <meshStandardMaterial color="#191c23" roughness={0.56} metalness={0.28} />
          </mesh>
          {/* Tapered metallic wiper arm extending to blade clip */}
          <mesh position={[0.20, 0.017, -0.008]} rotation={[0, 0, 0.018]}>
            <boxGeometry args={[0.26, 0.010, 0.012]} />
            <meshStandardMaterial color="#1b1f27" roughness={0.48} metalness={0.35} />
          </mesh>
          {/* Center aerodynamic beam-blade clip */}
          <mesh position={[0.33, 0.014, -0.010]}>
            <boxGeometry args={[0.048, 0.016, 0.018]} />
            <meshStandardMaterial color="#12151a" roughness={0.65} metalness={0.18} />
          </mesh>
          {/* Curved frameless aero rubber wiper blade resting flush on lower glass */}
          <mesh position={[0.33, 0.008, -0.012]} rotation={[0, 0, -0.015]}>
            <boxGeometry args={[0.56, 0.011, 0.014]} />
            <meshStandardMaterial color="#101216" roughness={0.82} metalness={0.05} />
          </mesh>
          <mesh position={[0.33, 0.001, -0.013]} rotation={[0, 0, -0.015]}>
            <boxGeometry args={[0.555, 0.007, 0.004]} />
            <meshStandardMaterial color="#0b0d10" roughness={0.92} metalness={0.02} />
          </mesh>
        </group>

        {/* Wiper 2 (Passenger-side, parked blade nested cleanly beside driver wiper along lower cowl) */}
        <group position={[-0.56, 1.116, 0.896]} rotation={[-0.50, -0.045, 0.055]}>
          {/* Molded pivot shaft cap & nut cover */}
          <mesh position={[0, 0.008, 0]}>
            <cylinderGeometry args={[0.016, 0.020, 0.022, 14]} />
            <meshStandardMaterial color="#14171d" roughness={0.62} metalness={0.22} />
          </mesh>
          {/* Forged matte-black spring hinge knuckle */}
          <mesh position={[0.040, 0.012, -0.004]} rotation={[0, 0, 0.05]}>
            <boxGeometry args={[0.082, 0.016, 0.018]} />
            <meshStandardMaterial color="#191c23" roughness={0.56} metalness={0.28} />
          </mesh>
          {/* Tapered metallic wiper arm */}
          <mesh position={[0.18, 0.017, -0.008]} rotation={[0, 0, 0.015]}>
            <boxGeometry args={[0.23, 0.010, 0.012]} />
            <meshStandardMaterial color="#1b1f27" roughness={0.48} metalness={0.35} />
          </mesh>
          {/* Center aerodynamic beam-blade clip */}
          <mesh position={[0.295, 0.014, -0.010]}>
            <boxGeometry args={[0.046, 0.016, 0.018]} />
            <meshStandardMaterial color="#12151a" roughness={0.65} metalness={0.18} />
          </mesh>
          {/* Curved frameless aero rubber wiper blade resting flush on lower glass */}
          <mesh position={[0.295, 0.008, -0.012]} rotation={[0, 0, -0.01]}>
            <boxGeometry args={[0.50, 0.011, 0.014]} />
            <meshStandardMaterial color="#101216" roughness={0.82} metalness={0.05} />
          </mesh>
          <mesh position={[0.295, 0.001, -0.013]} rotation={[0, 0, -0.01]}>
            <boxGeometry args={[0.495, 0.007, 0.004]} />
            <meshStandardMaterial color="#0b0d10" roughness={0.92} metalness={0.02} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
