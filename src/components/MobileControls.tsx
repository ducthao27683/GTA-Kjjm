import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import { liveCarState } from '../scene/carState';

const MAX_STICK_RADIUS = 38;
const DEADZONE = 0.08;
const MAX_WHEEL_DEG = 135;

export function MobileControls() {
  const isMirrorMode = useGameStore((s) => s.isMirrorMode);
  const isCharacterView = useGameStore((s) => s.isCharacterView);
  const isShopDrawerOpen = useGameStore((s) => s.isShopDrawerOpen);
  const activeNpcDialog = useGameStore((s) => s.activeNpcDialog);
  const seatedMassageChairId = useGameStore((s) => s.seatedMassageChairId);
  const carBoardingState = useGameStore((s) => s.carBoardingState);
  const isCarEngineOn = useGameStore((s) => s.isCarEngineOn);
  const setMoveInput = useGameStore((s) => s.setMoveInput);

  const baseRef = useRef<HTMLDivElement>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isJoyActive, setIsJoyActive] = useState(false);

  // Interactive translucent steering wheel state (replaces joystick when seated + engine ON)
  const wheelRef = useRef<HTMLDivElement>(null);
  const wheelSvgRef = useRef<HTMLDivElement>(null);
  const wheelPointerIdRef = useRef<number | null>(null);
  const wheelDragStartXRef = useRef(0);
  const wheelStartDegRef = useRef(0);
  const wheelLastAngleRef = useRef(0);
  const wheelDegRef = useRef(0);
  const [isWheelActive, setIsWheelActive] = useState(false);

  const isInCar = carBoardingState !== 'outside';
  const showSteeringWheel =
    carBoardingState === 'seated' &&
    isCarEngineOn &&
    !isMirrorMode &&
    !isCharacterView &&
    !isShopDrawerOpen &&
    !activeNpcDialog;

  // Reset movement joystick whenever controls hide or player boards/drives the car
  useEffect(() => {
    if (
      isMirrorMode ||
      isCharacterView ||
      isShopDrawerOpen ||
      activeNpcDialog ||
      seatedMassageChairId ||
      isInCar
    ) {
      joyPointerIdRef.current = null;
      setKnobOffset({ x: 0, y: 0 });
      setIsJoyActive(false);
      setMoveInput(0, 0);
    }
  }, [
    isMirrorMode,
    isCharacterView,
    isShopDrawerOpen,
    activeNpcDialog,
    seatedMassageChairId,
    isInCar,
    setMoveInput
  ]);

  // Smooth steering wheel return-to-center & keyboard steering visual sync
  useEffect(() => {
    if (!showSteeringWheel) {
      wheelPointerIdRef.current = null;
      wheelDegRef.current = 0;
      setIsWheelActive(false);
      liveCarState.steerInput = 0;
      return;
    }

    let rafId = 0;
    const tick = () => {
      if (wheelPointerIdRef.current === null) {
        // Spring visual wheel smoothly toward current liveCarState.steerInput (supports keyboard A/D too)
        const targetDeg = liveCarState.steerInput * MAX_WHEEL_DEG;
        wheelDegRef.current += (targetDeg - wheelDegRef.current) * 0.24;
        if (Math.abs(wheelDegRef.current) < 0.35 && Math.abs(targetDeg) < 0.01) {
          wheelDegRef.current = 0;
        }
      }
      if (wheelSvgRef.current) {
        wheelSvgRef.current.style.transform = `rotate(${wheelDegRef.current.toFixed(1)}deg)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      wheelPointerIdRef.current = null;
      liveCarState.steerInput = 0;
    };
  }, [showSteeringWheel]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      setMoveInput(0, 0);
      liveCarState.steerInput = 0;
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
      // Normalize & clamp wheel delta across notched mouse wheels & smooth trackpad pinch (ctrlKey)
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
        // Spreading 2 fingers apart (curDist > lastPinchDist) reduces cameraZoom (< 1 = closer zoom-in!)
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
      // Never rotate background scene in Mirror Mode (character turns via the 4 translucent mirror arrows)
      if (st.isMirrorMode) return;
      if (!(e.target instanceof HTMLCanvasElement)) return;
      // In 360° Character View, allow swiping anywhere on the canvas
      if (!st.isCharacterView && e.clientX < window.innerWidth * 0.42) return;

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
    const normY = -dy / MAX_STICK_RADIUS; // Up = forward (+1)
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

  // Translucent Steering Wheel pointer handlers: supports both intuitive rim rotation & horizontal swipe
  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPointerIdRef.current !== null) return;
    e.stopPropagation();
    wheelPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture fallback
    }
    setIsWheelActive(true);
    wheelDragStartXRef.current = e.clientX;
    wheelStartDegRef.current = wheelDegRef.current;

    const el = wheelRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      wheelLastAngleRef.current = Math.atan2(e.clientY - cy, e.clientX - cx);
    }
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== wheelPointerIdRef.current) return;
    e.stopPropagation();
    const el = wheelRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const distFromCenter = Math.hypot(dx, dy);

    let nextDeg = wheelDegRef.current;
    if (distFromCenter >= 20) {
      // Smooth angular rotation around the wheel rim
      const curAngle = Math.atan2(dy, dx);
      let deltaRad = curAngle - wheelLastAngleRef.current;
      while (deltaRad > Math.PI) deltaRad -= Math.PI * 2;
      while (deltaRad < -Math.PI) deltaRad += Math.PI * 2;
      wheelLastAngleRef.current = curAngle;
      nextDeg = wheelDegRef.current + (deltaRad * 180) / Math.PI * 1.15;
    } else {
      // Near wheel hub: horizontal drag steers intuitively left/right
      nextDeg = wheelStartDegRef.current + (e.clientX - wheelDragStartXRef.current) * 1.65;
    }

    nextDeg = Math.max(-MAX_WHEEL_DEG, Math.min(MAX_WHEEL_DEG, nextDeg));
    wheelDegRef.current = nextDeg;
    liveCarState.steerInput = Math.max(-1, Math.min(1, nextDeg / MAX_WHEEL_DEG));
    if (wheelSvgRef.current) {
      wheelSvgRef.current.style.transform = `rotate(${nextDeg.toFixed(1)}deg)`;
    }
  };

  const handleWheelPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== wheelPointerIdRef.current) return;
    e.stopPropagation();
    wheelPointerIdRef.current = null;
    setIsWheelActive(false);
    liveCarState.steerInput = 0;
  };

  if (showSteeringWheel) {
    return (
      <div className="mobile-controls-layer" aria-label="Vô lăng điều khiển xe Hyundai Tucson">
        <div
          ref={wheelRef}
          className={`car-steering-wheel-dock ${isWheelActive ? 'active' : ''}`}
          data-testid="car-steering-wheel"
          role="slider"
          aria-label="Vô lăng xoay bánh xe"
          aria-valuemin={-100}
          aria-valuemax={100}
          aria-valuenow={Math.round(liveCarState.steerInput * 100)}
          onPointerDown={handleWheelPointerDown}
          onPointerMove={handleWheelPointerMove}
          onPointerUp={handleWheelPointerEnd}
          onPointerCancel={handleWheelPointerEnd}
        >
          <div ref={wheelSvgRef} className="car-steering-wheel">
            <svg viewBox="0 0 128 128" width="128" height="128" aria-hidden="true">
              {/* Outer translucent steering wheel rim */}
              <circle
                cx="64"
                cy="64"
                r="52"
                fill="none"
                stroke="rgba(255, 255, 255, 0.78)"
                strokeWidth="12"
              />
              <circle
                cx="64"
                cy="64"
                r="52"
                fill="none"
                stroke="rgba(18, 28, 46, 0.34)"
                strokeWidth="6"
              />
              {/* 12-o'clock top alignment notch */}
              <rect
                x="60"
                y="6.5"
                width="8"
                height="12"
                rx="3"
                fill="rgba(255, 255, 255, 0.96)"
              />
              {/* Left, right & bottom Tucson 3-spoke arms */}
              <path
                d="M 16 60 L 47 62 L 47 72 L 16 70 Z"
                fill="rgba(255, 255, 255, 0.62)"
              />
              <path
                d="M 112 60 L 81 62 L 81 72 L 112 70 Z"
                fill="rgba(255, 255, 255, 0.62)"
              />
              <path
                d="M 55 78 L 73 78 L 70 112 L 58 112 Z"
                fill="rgba(255, 255, 255, 0.62)"
              />
              {/* Center hub + subtle Hyundai oval emblem */}
              <circle
                cx="64"
                cy="66"
                r="20"
                fill="rgba(18, 28, 48, 0.42)"
                stroke="rgba(255, 255, 255, 0.78)"
                strokeWidth="2.5"
              />
              <ellipse
                cx="64"
                cy="66"
                rx="11"
                ry="6.5"
                fill="none"
                stroke="rgba(255, 255, 255, 0.92)"
                strokeWidth="1.8"
              />
              <path
                d="M 59 69.5 L 62 62.5 M 69 62.5 L 66 69.5 M 60.5 66.8 C 63 65.4 65 66.2 67.5 65.2"
                fill="none"
                stroke="rgba(255, 255, 255, 0.94)"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      </div>
    );
  }

  if (
    isMirrorMode ||
    isCharacterView ||
    isShopDrawerOpen ||
    activeNpcDialog ||
    seatedMassageChairId ||
    isInCar
  ) {
    return null;
  }

  return (
    <div className="mobile-controls-layer" aria-label="Điều khiển cảm ứng">
      {/* Left-half Virtual Joystick */}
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

