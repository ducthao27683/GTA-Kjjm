import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useGameStore } from '../store/useGameStore';
import { getClawZoneById } from './gameCenterState';
import { clawSidePipScreenRect, clawTopPipScreenRect } from './clawLiveState';

/**
 * Mounted ONLY while `activeClawZoneId !== null`:
 * 1) Locks the main camera into a Full-Vertical-Height Front Cabinet View filling 100dvh.
 * 2) Renders a 2nd zero-copy WebGL viewport (`gl.setViewport` + `gl.setScissor`) from a
 *    90° Side-Glass Depth Camera directly into the vertical mini-screen.
 * 3) Renders a 3rd zero-copy WebGL viewport from a Top-Down Overhead Camera looking straight
 *    down into the cabinet so the player can align the claw X/Z drop coordinates with 100% precision!
 */
export function ClawArcadeMultiViewRenderer() {
  const activeClawZoneId = useGameStore((s) => s.activeClawZoneId);
  const { camera } = useThree();

  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    const prevFov = persp.isPerspectiveCamera ? persp.fov : 50;
    return () => {
      if (persp.isPerspectiveCamera) {
        persp.fov = prevFov;
        persp.updateProjectionMatrix();
      }
    };
  }, [camera]);

  const sideCam = useMemo(() => new THREE.PerspectiveCamera(46, 0.56, 0.15, 12), []);
  const topCam = useMemo(() => {
    const c = new THREE.PerspectiveCamera(48, 1.15, 0.15, 12);
    c.up.set(0, 0, -1);
    return c;
  }, []);
  const lookTarget = useMemo(() => new THREE.Vector3(), []);
  const sideLookTarget = useMemo(() => new THREE.Vector3(), []);
  const topLookTarget = useMemo(() => new THREE.Vector3(), []);
  const darkSideBg = useMemo(() => new THREE.Color('#0b1d3a'), []);

  useFrame(({ gl, scene, size }) => {
    const zone = getClawZoneById(activeClawZoneId);
    const persp = camera as THREE.PerspectiveCamera;

    if (!zone) {
      gl.setScissorTest(false);
      gl.setViewport(0, 0, size.width, size.height);
      gl.autoClear = true;
      gl.render(scene, camera);
      return;
    }

    if (persp.isPerspectiveCamera) {
      const aspect = size.width / Math.max(1, size.height);
      const desiredFov = aspect < 0.85 ? 58 : 52;
      if (Math.abs(persp.fov - desiredFov) > 0.2) {
        persp.fov = desiredFov;
        persp.updateProjectionMatrix();
      }
      const camDist = aspect < 0.72 ? 2.48 : aspect < 1.0 ? 2.28 : 2.15;
      persp.position.set(zone.x, 1.44, zone.z + camDist);
      lookTarget.set(zone.x, 1.35, zone.z - 0.05);
      persp.lookAt(lookTarget);
      persp.updateMatrixWorld();
    }

    // Pass 1: Main Full-Vertical Front Glass View
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
    gl.autoClear = true;
    gl.render(scene, camera);

    const canvasRect = gl.domElement.getBoundingClientRect();

    // Pass 2: Vertical Side-Depth Mini-Screen ("màn hình dọc nhỏ chiếu chiều sâu tủ kính")
    if (
      clawSidePipScreenRect.visible &&
      clawSidePipScreenRect.width > 24 &&
      clawSidePipScreenRect.height > 24
    ) {
      const pipLeft = Math.round(clawSidePipScreenRect.left - canvasRect.left);
      const pipWidth = Math.round(clawSidePipScreenRect.width);
      const pipHeight = Math.round(clawSidePipScreenRect.height);
      const pipBottom = Math.round(
        canvasRect.height -
          (clawSidePipScreenRect.top - canvasRect.top + clawSidePipScreenRect.height)
      );

      if (pipWidth > 16 && pipHeight > 16) {
        sideCam.aspect = pipWidth / pipHeight;
        sideCam.fov = 46;
        sideCam.updateProjectionMatrix();
        sideCam.position.set(zone.x + 1.88, 1.54, zone.z + 0.02);
        sideLookTarget.set(zone.x - 0.10, 1.44, zone.z + 0.02);
        sideCam.lookAt(sideLookTarget);
        sideCam.updateMatrixWorld();

        const prevBg = scene.background;
        const prevFog = scene.fog;
        const sideBlackBackdrop = scene.getObjectByName(`claw-side-depth-black-bg-${zone.id}`);
        if (sideBlackBackdrop) sideBlackBackdrop.visible = true;
        scene.background = darkSideBg;
        scene.fog = null;

        gl.autoClear = false;
        gl.setScissorTest(true);
        gl.setScissor(pipLeft, pipBottom, pipWidth, pipHeight);
        gl.setViewport(pipLeft, pipBottom, pipWidth, pipHeight);
        gl.clear(true, true, false);
        gl.render(scene, sideCam);

        scene.background = prevBg;
        scene.fog = prevFog;
        if (sideBlackBackdrop) sideBlackBackdrop.visible = false;
      }
    }

    // Pass 3: Top-Down Overhead Mini-Screen ("màn hình nhìn từ trên xuống để căn vị trí thả móc")
    if (
      clawTopPipScreenRect.visible &&
      clawTopPipScreenRect.width > 24 &&
      clawTopPipScreenRect.height > 24
    ) {
      const topLeft = Math.round(clawTopPipScreenRect.left - canvasRect.left);
      const topWidth = Math.round(clawTopPipScreenRect.width);
      const topHeight = Math.round(clawTopPipScreenRect.height);
      const topBottom = Math.round(
        canvasRect.height -
          (clawTopPipScreenRect.top - canvasRect.top + clawTopPipScreenRect.height)
      );

      if (topWidth > 16 && topHeight > 16) {
        topCam.aspect = topWidth / topHeight;
        topCam.fov = 46;
        topCam.up.set(0, 0, -1);
        topCam.updateProjectionMatrix();
        topCam.position.set(zone.x, 2.86, zone.z + 0.02);
        topLookTarget.set(zone.x, 1.05, zone.z + 0.02);
        topCam.lookAt(topLookTarget);
        topCam.updateMatrixWorld();

        const prevBg = scene.background;
        const prevFog = scene.fog;
        const topRoof = scene.getObjectByName(`claw-top-roof-${zone.id}`);
        if (topRoof) topRoof.visible = false;
        scene.background = darkSideBg;
        scene.fog = null;

        gl.autoClear = false;
        gl.setScissorTest(true);
        gl.setScissor(topLeft, topBottom, topWidth, topHeight);
        gl.setViewport(topLeft, topBottom, topWidth, topHeight);
        gl.clear(true, true, false);
        gl.render(scene, topCam);

        scene.background = prevBg;
        scene.fog = prevFog;
        if (topRoof) topRoof.visible = true;
      }
    }

    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
    gl.autoClear = true;
  }, 1);

  return null;
}
