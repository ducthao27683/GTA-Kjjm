import { useEffect, useRef, useState } from 'react';
import gtaShoppingPosterLandscape from '../assets/images/gta_shopping_sparks_landscape_1797470887967.jpg';
import gtaShoppingPosterPortrait from '../assets/images/gta_shopping_sparks_portrait_1797470890338.jpg';

export interface GtaLoadingScreenProps {
  percent: number;
  stageLabel: string;
  fadingOut: boolean;
  onPosterReady?: () => void;
}

/**
 * Full-screen Sim City 3 sunlit mall-interior splash poster ("GTA Shopping") starring our
 * protagonist full-body gliding on sparking roller skates while holding her Cosmic Orange iPhone 17,
 * with borderless title at TOP and real 0%–100% local asset caching progress bar at bottom.
 */
export function GtaLoadingScreen({
  percent,
  stageLabel,
  fadingOut,
  onPosterReady
}: GtaLoadingScreenProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const notifiedRef = useRef(false);
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));

  const signalPosterReady = () => {
    if (notifiedRef.current) return;
    notifiedRef.current = true;
    onPosterReady?.();
  };

  useEffect(() => {
    if (imgRef.current?.complete) {
      signalPosterReady();
    }
  });

  return (
    <div
      className={`gta-splash-overlay${fadingOut ? ' is-fading-out' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Màn hình tải game GTA Shopping"
    >
      {/* Full-bleed Sim City 3 indoor shopping mall key-art poster with full-body heroine on sparking skates */}
      <div className="gta-splash-art-frame">
        {!imgFailed ? (
          <picture className="gta-splash-picture">
            <source media="(orientation: portrait)" srcSet={gtaShoppingPosterPortrait} />
            <img
              ref={imgRef}
              src={gtaShoppingPosterLandscape}
              alt="Poster GTA Shopping - Nhân vật chính trượt patin tóe lửa cầm iPhone 17 màu cam trong siêu thị"
              className="gta-splash-poster-img"
              referrerPolicy="no-referrer"
              decoding="sync"
              fetchPriority="high"
              onLoad={signalPosterReady}
              onError={() => {
                setImgFailed(true);
                signalPosterReady();
              }}
            />
          </picture>
        ) : (
          <div className="gta-splash-poster-fallback" aria-hidden="true" />
        )}

        {/* Measured cinematic contrast scrim ensuring high contrast for title & loading bar */}
        <div className="gta-splash-scrim" aria-hidden="true" />
        {/* Crisp outer frame border */}
        <div className="gta-splash-border-frame" aria-hidden="true" />
      </div>

      {/* Foreground Title Emblem & Bottom 0%–100% Loading Bar */}
      <div className="gta-splash-content">
        {/* Clean, borderless "GTA Shopping" title emblem (no text outline/stroke) */}
        <div className="gta-title-emblem-wrap" role="heading" aria-level={1} aria-label="GTA Shopping">
          <svg
            className="gta-title-svg"
            viewBox="0 0 920 190"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <defs>
              {/* Crisp sunlit ivory-to-gold gradient for "GTA" */}
              <linearGradient id="gtaWordGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="55%" stopColor="#fef08a" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>

              {/* Vibrant warm gold-to-rose gradient for "Shopping" */}
              <linearGradient id="shoppingWordGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fffbeb" />
                <stop offset="32%" stopColor="#fde047" />
                <stop offset="72%" stopColor="#fb7185" />
                <stop offset="100%" stopColor="#e11d48" />
              </linearGradient>

              {/* Subtle speed-slash accent ribbon */}
              <linearGradient id="gtaSlashGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#f43f5e" stopOpacity="0" />
                <stop offset="22%" stopColor="#f43f5e" />
                <stop offset="55%" stopColor="#facc15" />
                <stop offset="82%" stopColor="#f43f5e" />
                <stop offset="100%" stopColor="#f43f5e" stopOpacity="0" />
              </linearGradient>

              <filter id="gtaSoftGlow" x="-10%" y="-15%" width="120%" height="140%">
                <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#090510" floodOpacity="0.52" />
              </filter>
            </defs>

            {/* Decorative slim accent ribbon beneath the title */}
            <g transform="rotate(-1.6 460 154)">
              <polygon
                points="110,158 820,148 806,156 96,166"
                fill="url(#gtaSlashGrad)"
                opacity="0.88"
              />
            </g>

            {/* Clean borderless "GTA Shopping" wordmark — strictly stroke="none" */}
            <g transform="rotate(-1.8 460 95)" filter="url(#gtaSoftGlow)">
              <text
                x="460"
                y="128"
                textAnchor="middle"
                stroke="none"
              >
                <tspan
                  fontFamily="'Anton', 'Be Vietnam Pro', Impact, sans-serif"
                  fontSize="106"
                  fontWeight="800"
                  letterSpacing="4"
                  fill="url(#gtaWordGrad)"
                >
                  GTA
                </tspan>
                <tspan
                  fontFamily="'Pattaya', 'Be Vietnam Pro', Georgia, serif"
                  fontSize="118"
                  fontWeight="400"
                  dx="18"
                  fill="url(#shoppingWordGrad)"
                >
                  Shopping
                </tspan>
              </text>
            </g>
          </svg>
        </div>

        {/* Bottom Loading Progress Panel (0% -> 100%) */}
        <div className="gta-loading-footer" aria-live="polite">
          <div className="gta-loading-meta">
            <span className="gta-loading-stage">{stageLabel}</span>
            <span className="gta-loading-percent">{clamped}%</span>
          </div>

          <div
            className="gta-loading-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={clamped}
            aria-label="Tiến độ tải dữ liệu 3D về thiết bị"
          >
            <div
              className="gta-loading-fill"
              style={{ transform: `scaleX(${clamped / 100})` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
