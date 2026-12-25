import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import { liveCarState } from '../scene/carState';
import { liveScooterState } from '../scene/vinfastState';
import { liveSportGearState } from '../scene/sportGearState';

const MAX_STICK_RADIUS = 38;
const DEADZONE = 0.08;

export function MobileControls() {
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
  const isCharacterView = useGameStore((s) => s.isCharacterView);
  const isShopDrawerOpen = useGameStore((s) => s.isShopDrawerOpen);
  const activeNpcDialog = useGameStore((s) => s.activeNpcDialog);
  const seatedMassageChairId = useGameStore((s) => s.seatedMassageChairId);
  const seatedCafeSeatId = useGameStore((s) => s.seatedCafeSeatId);
  const seatedBakerySeatId = useGameStore((s) => s.seatedBakerySeatId);
  const seatedFountainSeatId = useGameStore((s) => s.seatedFountainSeatId);
  const seatedBbqSeatId = useGameStore((s) => s.seatedBbqSeatId);
  const seatedSalonStationId = useGameStore((s) => s.seatedSalonStationId);
  const seatedArcadeSeatId = useGameStore((s) => s.seatedArcadeSeatId);
  const seatedFishSeatId = useGameStore((s) => s.seatedFishSeatId);
  const isFishShooterOpen = useGameStore((s) => s.isFishShooterOpen);
  const activeGunCabinetId = useGameStore((s) => s.activeGunCabinetId);
  const activeClawZoneId = useGameStore((s) => s.activeClawZoneId);
  const bbqMenuOpen = useGameStore((s) => s.bbqMenuOpen);
  const restroomToiletStallId = useGameStore((s) => s.restroomToiletStallId);
  const restroomHandWashActive = useGameStore((s) => s.restroomHandWashActive);
  const restroomKickActive = useGameStore((s) => s.restroomKickActive);
  const carBoardingState = useGameStore((s) => s.carBoardingState);
  const isCarEngineOn = useGameStore((s) => s.isCarEngineOn);
  const isVinFastModalOpen = useGameStore((s) => s.isVinFastModalOpen);
  const isSportShopModalOpen = useGameStore((s) => s.isSportShopModalOpen);
  const isSportMirrorMode = useGameStore((s) => s.isSportMirrorMode);
  const activeSportGymActivity = useGameStore((s) => s.activeSportGymActivity);
  const isBakeryMenuOpen = useGameStore((s) => s.isBakeryMenuOpen);
  const isRidingScooter = useGameStore((s) => s.isRidingScooter);
  const activeSportGear = useGameStore((s) => s.activeSportGear);
  const setMoveInput = useGameStore((s) => s.setMoveInput);

  const baseRef = useRef<HTMLDivElement>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isJoyActive, setIsJoyActive] = useState(false);

  // Car shows the unified walking joystick whenever seated + engine ON; hide only during boarding/exiting or engine OFF
  const isCarLockedOut = carBoardingState !== 'outside' && !(carBoardingState === 'seated' && isCarEngineOn);

  const hideJoystick =
    isMirrorMode ||
    isSportMirrorMode ||
    activeSportGymActivity !== 'none' ||
    isBakeryMenuOpen ||
    isCharacterView ||
    isShopDrawerOpen ||
    activeNpcDialog ||
    seatedMassageChairId ||
    seatedCafeSeatId ||
    seatedBakerySeatId ||
    seatedFountainSeatId ||
    seatedBbqSeatId ||
    seatedSalonStationId ||
    seatedArcadeSeatId ||
    seatedFishSeatId ||
    isFishShooterOpen ||
    activeGunCabinetId ||
    activeClawZoneId ||
    bbqMenuOpen ||
    restroomToiletStallId ||
    restroomHandWashActive ||
    restroomKickActive ||
    isCarLockedOut ||
    isVinFastModalOpen ||
    isSportShopModalOpen;

  // Reset movement joystick whenever controls hide
  useEffect(() => {
    if (hideJoystick) {
      joyPointerIdRef.current = null;
      setKnobOffset({ x: 0, y: 0 });
      setIsJoyActive(false);
      setMoveInput(0, 0);
      liveCarState.steerInput = 0;
      liveScooterState.steerInput = 0;
      liveSportGearState.steerInput = 0;
    }
  }, [hideJoystick, setMoveInput]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      setMoveInput(0, 0);
      liveCarState.steerInput = 0;
      liveScooterState.steerInput = 0;
      liveSportGearState.steerInput = 0;
      liveCarState.isCameraDragging = false;
    };
  }, [setMoveInput]);

  // Right-half camera orbit drag + Desktop Mouse Wheel Zoom + Mobile 2-Finger Pinch-to-Zoom on WebGL canvas.
  // Taps (< 6px movement) pass straight through to R3F onClick handlers on 3D shelves & products.
  useEffect(() => {
    let camPointerId: number | null = null;
    let lastX = 0;
    let lastY = 0;
    let startX = 0;
    let startY = 0;
    let dragged = false;
    let isPinching = false;
    let lastPinchDist = 0;

    const getTouchDist = (t0: Touch, t1: Touch) =>
      Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);

    const onWheel = (e: WheelEvent) => {
      if (!(e.target instanceof HTMLCanvasElement)) return;
      e.preventDefault();
      const rawStep = e.ctrlKey ? e.deltaY * 0.008 : e.deltaY * 0.0012;
      const scaleStep = Math.max(-0.16, Math.min(0.16, rawStep));
      useGameStore.getState().adjustCameraZoom(scaleStep);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        if (
          t0.target instanceof HTMLCanvasElement ||
          t1.target instanceof HTMLCanvasElement
        ) {
          isPinching = true;
          camPointerId = null;
          dragged = false;
          liveCarState.isCameraDragging = false;
          lastPinchDist = getTouchDist(t0, t1);
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!isPinching || e.touches.length !== 2) return;
      const curDist = getTouchDist(e.touches[0], e.touches[1]);
      if (curDist > 8 && lastPinchDist > 8) {
        e.preventDefault();
        const st = useGameStore.getState();
        const ratio = lastPinchDist / curDist;
        st.setCameraZoom(st.cameraZoom * ratio);
      }
      lastPinchDist = curDist;
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        isPinching = false;
        lastPinchDist = 0;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (isPinching || camPointerId !== null) return;
      const st = useGameStore.getState();
      if (st.isMirrorMode) return;
      if (!(e.target instanceof HTMLCanvasElement)) return;
      const fullScreenOrbit = st.isCharacterView || st.activeSportGymActivity !== 'none';
      if (!fullScreenOrbit && e.clientX < window.innerWidth * 0.42) return;

      camPointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragged = false;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isPinching || e.pointerId !== camPointerId) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;

      if (!dragged && Math.hypot(e.clientX - startX, e.clientY - startY) >= 6) {
        dragged = true;
        liveCarState.isCameraDragging = true;
      }

      if (dragged) {
        const st = useGameStore.getState();
        if (st.isMirrorMode) {
          camPointerId = null;
          dragged = false;
          liveCarState.isCameraDragging = false;
          return;
        } else if (st.isCharacterView) {
          st.adjustCharacterViewCamera(-dx * 0.0085, dy * 0.004);
        } else {
          st.adjustCamera(-dx * 0.0068, dy * 0.0045);
        }
      }

      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerEnd = (e: PointerEvent) => {
      if (e.pointerId !== camPointerId) return;
      camPointerId = null;
      dragged = false;
      liveCarState.isCameraDragging = false;
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerEnd, { passive: true });
    window.addEventListener('pointercancel', onPointerEnd, { passive: true });

    return () => {
      liveCarState.isCameraDragging = false;
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
    };
  }, []);

  const updateJoystickFromClient = (clientX: number, clientY: number) => {
    const base = baseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > MAX_STICK_RADIUS) {
      dx = (dx / dist) * MAX_STICK_RADIUS;
      dy = (dy / dist) * MAX_STICK_RADIUS;
    }

    setKnobOffset({ x: dx, y: dy });

    const normX = dx / MAX_STICK_RADIUS;
    const normY = -dy / MAX_STICK_RADIUS; // Up = forward (+1), Down = backward/reverse (-1)
    const mag = Math.hypot(normX, normY);

    if (mag < DEADZONE) {
      setMoveInput(0, 0);
    } else {
      setMoveInput(normX, normY);
    }
  };

  const handleJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== null) return;
    e.stopPropagation();
    joyPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer events in automated tests may not have an active hardware pointer ID
    }
    setIsJoyActive(true);
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerIdRef.current) return;
    e.stopPropagation();
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerIdRef.current) return;
    e.stopPropagation();
    joyPointerIdRef.current = null;
    setIsJoyActive(false);
    setKnobOffset({ x: 0, y: 0 });
    setMoveInput(0, 0);
  };

  if (hideJoystick) {
    return null;
  }

  const ariaLabel =
    carBoardingState === 'seated' && isCarEngineOn
      ? 'Điều khiển xe Hyundai Tucson'
      : isRidingScooter
        ? 'Điều khiển xe máy điện VinFast'
        : activeSportGear === 'patin'
          ? 'Điều khiển Giầy trượt Patin'
          : activeSportGear === 'kick_scooter'
            ? 'Điều khiển Xe Scooter'
            : 'Điều khiển cảm ứng';

  return (
    <div className="mobile-controls-layer" aria-label={ariaLabel}>
      {/* Unified Virtual Joystick for Walking, Car, Motorbike, Patin & Youth Kick Scooter */}
      <div
        ref={baseRef}
        className={`joystick-base ${isJoyActive ? 'active' : ''}`}
        data-testid="virtual-joystick"
        onPointerDown={handleJoyPointerDown}
        onPointerMove={handleJoyPointerMove}
        onPointerUp={handleJoyPointerEnd}
        onPointerCancel={handleJoyPointerEnd}
      >
        <div className="joystick-ring" />
        <div
          className="joystick-knob"
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`
          }}
        />
      </div>
    </div>
  );
}
