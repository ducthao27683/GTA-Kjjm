import type { CSSProperties } from 'react';

export interface PhotoCropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function CroppedPhotoFrame({
  src,
  crop,
  alt,
  className = '',
  tintHex
}: {
  src: string;
  crop?: PhotoCropRect;
  alt: string;
  className?: string;
  tintHex?: string;
}) {
  const imgStyle: CSSProperties = crop
    ? {
        position: 'absolute',
        width: `${(100 / crop.w).toFixed(3)}%`,
        height: `${(100 / crop.h).toFixed(3)}%`,
        left: `${((-crop.x / crop.w) * 100).toFixed(3)}%`,
        top: `${((-crop.y / crop.h) * 100).toFixed(3)}%`,
        maxWidth: 'none',
        maxHeight: 'none',
        objectFit: 'fill',
        pointerEvents: 'none',
        userSelect: 'none'
      }
    : {
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        pointerEvents: 'none',
        userSelect: 'none'
      };

  return (
    <div className={`cropped-photo-frame ${className}`}>
      <img src={src} alt={alt} style={imgStyle} loading="lazy" draggable={false} />
      {tintHex && (
        <span
          className="cropped-photo-swatch-dot"
          style={{ backgroundColor: tintHex }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

export type MenuIconKey =
  | 'all'
  | 'patin'
  | 'scooter'
  | 'machines'
  | 'apparel'
  | 'sneakers'
  | 'accessories'
  | 'hat'
  | 'top'
  | 'bottom'
  | 'gloves'
  | 'shoes'
  | 'pickleball'
  | 'gelato'
  | 'bread'
  | 'cake_drink'
  | 'jewelry'
  | 'watch'
  | 'eyewear'
  | 'bag'
  | 'dress'
  | 'coffee'
  | 'tea'
  | 'freeze'
  | 'hair'
  | 'nail'
  | 'skincare'
  | 'family';

export function resolveGroupIconKey(groupId: string): MenuIconKey {
  const g = groupId.toLowerCase();
  if (g === 'all') return 'all';
  if (g.includes('patin')) return 'patin';
  if (g.includes('scooter')) return 'scooter';
  if (g.includes('machine')) return 'machines';
  if (g.includes('trang-suc') || g.includes('jewelry') || g.includes('kim-cuong')) return 'jewelry';
  if (g.includes('dong-ho') || g.includes('watch')) return 'watch';
  if (g.includes('kinh') || g.includes('eyewear') || g.includes('glass')) return 'eyewear';
  if (g.includes('giay') || g.includes('shoe') || g.includes('sneaker')) return 'shoes';
  if (g.includes('tui') || g.includes('bag')) return 'bag';
  if (g.includes('mu') || g.includes('non') || g.includes('hat')) return 'hat';
  if (g.includes('vay') || g.includes('set')) return 'dress';
  if (g.includes('quan') || g.includes('bottom')) return 'bottom';
  if (g.includes('ao') || g.includes('len') || g.includes('top')) return 'top';
  if (g.includes('tre-em') || g.includes('gia-dinh')) return 'family';
  if (g.includes('ca-phe') || g.includes('phindi') || g.includes('coffee')) return 'coffee';
  if (g.includes('tra') || g.includes('tea')) return 'tea';
  if (g.includes('freeze')) return 'freeze';
  if (g.includes('banh')) return 'bread';
  if (g.includes('kem-duong') || g.includes('skin')) return 'skincare';
  if (g.includes('mong') || g.includes('nail')) return 'nail';
  if (g.includes('toc') || g.includes('hair')) return 'hair';
  if (g.includes('gelato')) return 'gelato';
  if (g.includes('cake')) return 'cake_drink';
  if (g.includes('pickle')) return 'pickleball';
  if (g.includes('glove') || g.includes('gang')) return 'gloves';
  return 'accessories';
}

export function MenuCategoryIcon({
  icon,
  size = 18
}: {
  icon: MenuIconKey;
  size?: number;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true
  };

  switch (icon) {
    case 'all':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'patin':
      return (
        <svg {...common}>
          <path d="M5 4h5v6l5 2c1.8.6 3 1.7 3 3.4V17H4V5a1 1 0 0 1 1-1Z" />
          <circle cx="6.5" cy="19.5" r="1.5" />
          <circle cx="11.5" cy="19.5" r="1.5" />
          <circle cx="16.5" cy="19.5" r="1.5" />
        </svg>
      );
    case 'scooter':
      return (
        <svg {...common}>
          <path d="M14 4h3l2 12" />
          <path d="M6 16h11" />
          <circle cx="6" cy="18" r="2.2" />
          <circle cx="19" cy="18" r="2.2" />
        </svg>
      );
    case 'machines':
      return (
        <svg {...common}>
          <path d="M4 17h16" />
          <path d="M6 14h9l3-8h2" />
          <path d="M15 9h3" />
          <circle cx="6" cy="17" r="1.5" />
          <circle cx="18" cy="17" r="1.5" />
        </svg>
      );
    case 'apparel':
    case 'top':
      return (
        <svg {...common}>
          <path d="M8 4 4 7l2.5 3 2-1.2V20h7V8.8l2 1.2L20 7l-4-3-2 2h-4L8 4Z" />
        </svg>
      );
    case 'bottom':
      return (
        <svg {...common}>
          <path d="M6 4h12l-1.2 16h-3.8l-1-9-1 9H7.2L6 4Z" />
        </svg>
      );
    case 'hat':
      return (
        <svg {...common}>
          <path d="M4 14a8 8 0 0 1 16 0" />
          <path d="M3 15.5c4.5 1.5 13.5 1.5 19 0" />
        </svg>
      );
    case 'gloves':
      return (
        <svg {...common}>
          <path d="M7 12V6a1.5 1.5 0 0 1 3 0v4" />
          <path d="M10 10V5a1.5 1.5 0 0 1 3 0v5" />
          <path d="M13 10V6a1.5 1.5 0 0 1 3 0v5" />
          <path d="M16 11V8a1.5 1.5 0 0 1 3 0v6a6 6 0 0 1-6 6h-2a5 5 0 0 1-5-5v-3a1.5 1.5 0 0 1 3 0" />
        </svg>
      );
    case 'sneakers':
    case 'shoes':
      return (
        <svg {...common}>
          <path d="M4 16V9l3 1 3-3 3.5 3.5c2 .8 4.5 1.2 6.5 2.5V17H4Z" />
          <path d="M4 17h16" />
        </svg>
      );
    case 'pickleball':
      return (
        <svg {...common}>
          <rect x="6" y="3" width="10" height="12" rx="4.5" />
          <path d="M11 15v6" />
          <circle cx="19" cy="18" r="2.2" />
        </svg>
      );
    case 'accessories':
      return (
        <svg {...common}>
          <path d="M4 10v4M7 8v8M17 8v8M20 10v4M7 12h10" />
        </svg>
      );
    case 'gelato':
      return (
        <svg {...common}>
          <path d="M7 11a5 5 0 0 1 10 0" />
          <path d="M6.5 11h11l-5.5 10L6.5 11Z" />
          <circle cx="12" cy="5" r="1.4" />
        </svg>
      );
    case 'bread':
      return (
        <svg {...common}>
          <path d="M4 14c0-4.5 3.6-7 8-7s8 2.5 8 7c0 2-1.5 3-3.5 3h-9C5.5 17 4 16 4 14Z" />
          <path d="M9 10.5 11 13M13 10.5 15 13" />
        </svg>
      );
    case 'cake_drink':
      return (
        <svg {...common}>
          <rect x="4" y="12" width="16" height="8" rx="2" />
          <path d="M4 15.5c2 1.2 4-1.2 6 0s4-1.2 6 0 2.5-.8 4 0" />
          <path d="M12 12V7" />
          <circle cx="12" cy="5.5" r="1.5" />
        </svg>
      );
    case 'jewelry':
      return (
        <svg {...common}>
          <polygon points="6 4 18 4 21 9 12 20 3 9 6 4" />
          <path d="M3 9h18M9 4l3 16 3-16" />
        </svg>
      );
    case 'watch':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="5.5" />
          <path d="M9.5 3h5l.8 3.6M9.5 21h5l.8-3.6M12 9.5V12l1.8 1.2" />
        </svg>
      );
    case 'eyewear':
      return (
        <svg {...common}>
          <rect x="3" y="9" width="7.5" height="6" rx="2.5" />
          <rect x="13.5" y="9" width="7.5" height="6" rx="2.5" />
          <path d="M10.5 11.5h3" />
        </svg>
      );
    case 'bag':
      return (
        <svg {...common}>
          <path d="M5 9h14l-1.2 11H6.2L5 9Z" />
          <path d="M9 9V6.5a3 3 0 0 1 6 0V9" />
        </svg>
      );
    case 'dress':
      return (
        <svg {...common}>
          <path d="M9 4h6l-1.2 5L18 20H6l4.2-11L9 4Z" />
        </svg>
      );
    case 'coffee':
      return (
        <svg {...common}>
          <path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9Z" />
          <path d="M16 10h2a2.5 2.5 0 0 1 0 5h-2" />
          <path d="M8 5.5c0-1 1-1.5 1-2.5M12 5.5c0-1 1-1.5 1-2.5" />
        </svg>
      );
    case 'tea':
      return (
        <svg {...common}>
          <path d="M6 8h12l-1.2 12H7.2L6 8Z" />
          <path d="M12 8V4l3-1" />
          <path d="M9 13c1.5-1 4.5-1 6 0" />
        </svg>
      );
    case 'freeze':
      return (
        <svg {...common}>
          <path d="M7 10h10l-1.3 10H8.3L7 10Z" />
          <path d="M7.5 10a4.5 4.5 0 0 1 9 0" />
          <path d="M12 5.5V3l2.5-1" />
        </svg>
      );
    case 'hair':
      return (
        <svg {...common}>
          <circle cx="7.5" cy="7.5" r="2.5" />
          <circle cx="7.5" cy="16.5" r="2.5" />
          <path d="M9.5 9.2 19 18M9.5 14.8 19 6" />
        </svg>
      );
    case 'nail':
      return (
        <svg {...common}>
          <rect x="7" y="10" width="10" height="10" rx="2" />
          <path d="M10 10V4h4v6" />
        </svg>
      );
    case 'skincare':
      return (
        <svg {...common}>
          <rect x="8" y="8" width="8" height="12" rx="2" />
          <path d="M10 8V5h4v3M9 4h6" />
        </svg>
      );
    case 'family':
      return (
        <svg {...common}>
          <circle cx="8" cy="7.5" r="2.5" />
          <circle cx="16.5" cy="8.5" r="2" />
          <path d="M4 19v-2a4 4 0 0 1 8 0v2M13.5 19v-1.5a3 3 0 0 1 6 0V19" />
        </svg>
      );
  }
}
