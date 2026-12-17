import type { ReactNode } from 'react';

export type HudIconKind =
  | 'punch'
  | 'kick'
  | 'slap'
  | 'knee'
  | 'fight'
  | 'shove'
  | 'yank'
  | 'sit'
  | 'stand'
  | 'drink'
  | 'place_cup'
  | 'phone'
  | 'shop'
  | 'chat'
  | 'mirror'
  | 'cart'
  | 'basket'
  | 'return_cart'
  | 'view'
  | 'card'
  | 'bag_pickup'
  | 'bag_stow'
  | 'key_pickup'
  | 'car_door'
  | 'engine'
  | 'horn'
  | 'drive_fwd'
  | 'drive_rev'
  | 'exit_vehicle'
  | 'scooter_unlock'
  | 'scooter_mount'
  | 'scooter_gas'
  | 'money'
  | 'elevator_call'
  | 'elevator_up'
  | 'elevator_down'
  | 'elevator_door'
  | 'return_item'
  | 'rob_item'
  | 'grill'
  | 'utensils'
  | 'steal_food'
  | 'menu'
  | 'wash_hands'
  | 'toilet'
  | 'check_done';

const STROKE_PROPS = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const
};

export function HudActionIcon({
  kind,
  size = 24
}: {
  kind: HudIconKind;
  size?: number;
}) {
  const renderPaths = (): ReactNode => {
    switch (kind) {
      case 'fight':
      case 'punch':
        return (
          <>
            <path d="M7 11V7.5a1.5 1.5 0 0 1 3 0V10" {...STROKE_PROPS} />
            <path d="M10 10V6.5a1.5 1.5 0 0 1 3 0V10" {...STROKE_PROPS} />
            <path d="M13 10V7a1.5 1.5 0 0 1 3 0v3.5" {...STROKE_PROPS} />
            <path d="M16 9.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-2a5 5 0 0 1-5-5v-2.5a1.5 1.5 0 0 1 3 0V13" {...STROKE_PROPS} />
            <path d="M4 5l2 1.5M19.5 4.5l-1.5 2" {...STROKE_PROPS} />
          </>
        );
      case 'kick':
        return (
          <>
            <circle cx="7" cy="5.5" r="2" {...STROKE_PROPS} />
            <path d="M7.5 8l1.5 5 8-3.5" {...STROKE_PROPS} />
            <path d="M9 13l-2.5 6.5" {...STROKE_PROPS} />
            <path d="M17 9.5l3-1.2M19 6.5l1.5-.8M19.5 12l1.8.4" {...STROKE_PROPS} />
          </>
        );
      case 'slap':
        return (
          <>
            <path d="M18 11V6a1.5 1.5 0 0 0-3 0v4" {...STROKE_PROPS} />
            <path d="M15 9.5V5a1.5 1.5 0 0 0-3 0v5" {...STROKE_PROPS} />
            <path d="M12 10V5.8a1.5 1.5 0 0 0-3 0V12" {...STROKE_PROPS} />
            <path d="M9 12.5L6.8 10a1.5 1.5 0 0 0-2.2 2l4.4 6A5 5 0 0 0 13 20h1a5 5 0 0 0 5-5v-4a1.5 1.5 0 0 0-1-1.4" {...STROKE_PROPS} />
            <path d="M3.5 5.5l2 1.5M5 3.5l1 2" {...STROKE_PROPS} />
          </>
        );
      case 'knee':
        return (
          <>
            <circle cx="8" cy="5" r="2" {...STROKE_PROPS} />
            <path d="M8.5 7.5l1.5 5 5.5-2.2-1 5.2" {...STROKE_PROPS} />
            <path d="M10 12.5L8 19.5" {...STROKE_PROPS} />
            <path d="M17.5 8.5l2-1.5M18 12l2.2.2" {...STROKE_PROPS} />
          </>
        );
      case 'shove':
        return (
          <>
            <path d="M4 12h9" {...STROKE_PROPS} />
            <polyline points="9.5 8 13.5 12 9.5 16" {...STROKE_PROPS} />
            <path d="M16.5 6.5v11" {...STROKE_PROPS} />
            <path d="M19.5 9v6" {...STROKE_PROPS} />
          </>
        );
      case 'yank':
        return (
          <>
            <path d="M19 12H9" {...STROKE_PROPS} />
            <polyline points="13 8 9 12 13 16" {...STROKE_PROPS} />
            <path d="M5 7v10" {...STROKE_PROPS} />
          </>
        );
      case 'sit':
        return (
          <>
            <path d="M7 5v9h10" {...STROKE_PROPS} />
            <path d="M7 14v5M17 14v5" {...STROKE_PROPS} />
            <circle cx="11.5" cy="7.2" r="1.6" {...STROKE_PROPS} />
            <path d="M11.5 9.2v2.8h3.5" {...STROKE_PROPS} />
          </>
        );
      case 'stand':
        return (
          <>
            <circle cx="12" cy="5.5" r="2" {...STROKE_PROPS} />
            <path d="M12 8v6m0 0l-2.5 5.5M12 14l2.5 5.5" {...STROKE_PROPS} />
            <path d="M17.5 10V4.5m0 0L15 7m2.5-2.5L20 7" {...STROKE_PROPS} />
          </>
        );
      case 'drink':
        return (
          <>
            <path d="M7 8h10l-1.2 11a1.5 1.5 0 0 1-1.5 1.3H9.7A1.5 1.5 0 0 1 8.2 19L7 8z" {...STROKE_PROPS} />
            <path d="M6 8h12" {...STROKE_PROPS} />
            <path d="M13 8l1.6-4.5h2.4" {...STROKE_PROPS} />
          </>
        );
      case 'place_cup':
        return (
          <>
            <path d="M8.5 5h7l-.8 7.5h-5.4L8.5 5z" {...STROKE_PROPS} />
            <path d="M12 12.5v3.5m0 0l-2-2m2 2l2-2" {...STROKE_PROPS} />
            <path d="M4.5 19h15" {...STROKE_PROPS} />
          </>
        );
      case 'phone':
        return (
          <>
            <rect x="7.5" y="3.5" width="9" height="17" rx="2" {...STROKE_PROPS} />
            <line x1="11" y1="17.5" x2="13" y2="17.5" {...STROKE_PROPS} />
          </>
        );
      case 'shop':
        return (
          <>
            <path d="M6 9h12l-1 11H7L6 9z" {...STROKE_PROPS} />
            <path d="M9 9V6.8a3 3 0 0 1 6 0V9" {...STROKE_PROPS} />
          </>
        );
      case 'chat':
        return (
          <>
            <path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6a2.5 2.5 0 0 1-2.5 2.5H10l-4 3.5V15a2.5 2.5 0 0 1-1-2v-6.5z" {...STROKE_PROPS} />
            <line x1="9" y1="9" x2="15" y2="9" {...STROKE_PROPS} />
            <line x1="9" y1="12" x2="13" y2="12" {...STROKE_PROPS} />
          </>
        );
      case 'mirror':
        return (
          <>
            <ellipse cx="12" cy="11" rx="5.5" ry="7.5" {...STROKE_PROPS} />
            <path d="M9.5 8.5l2-2M10 12l4-4" {...STROKE_PROPS} />
            <path d="M8.5 20.5h7" {...STROKE_PROPS} />
          </>
        );
      case 'cart':
        return (
          <>
            <path d="M3.5 5h2.5l2 9.5h9.8l1.7-6.5H7" {...STROKE_PROPS} />
            <circle cx="9.5" cy="18.5" r="1.4" {...STROKE_PROPS} />
            <circle cx="16.5" cy="18.5" r="1.4" {...STROKE_PROPS} />
          </>
        );
      case 'basket':
        return (
          <>
            <path d="M5 10h14l-1.5 8.5h-11L5 10z" {...STROKE_PROPS} />
            <path d="M8.5 10l2-5.5M15.5 10l-2-5.5" {...STROKE_PROPS} />
            <line x1="10" y1="13" x2="10" y2="16" {...STROKE_PROPS} />
            <line x1="14" y1="13" x2="14" y2="16" {...STROKE_PROPS} />
          </>
        );
      case 'return_cart':
        return (
          <>
            <path d="M4 11h12l-1.4 7H5.4L4 11z" {...STROKE_PROPS} />
            <path d="M16 6h4v4" {...STROKE_PROPS} />
            <path d="M20 6l-5 5" {...STROKE_PROPS} />
          </>
        );
      case 'view':
        return (
          <>
            <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" {...STROKE_PROPS} />
            <circle cx="12" cy="12" r="2.6" {...STROKE_PROPS} />
          </>
        );
      case 'card':
        return (
          <>
            <rect x="3.5" y="6" width="17" height="12" rx="2" {...STROKE_PROPS} />
            <line x1="3.5" y1="10" x2="20.5" y2="10" {...STROKE_PROPS} />
            <line x1="7" y1="14.5" x2="11" y2="14.5" {...STROKE_PROPS} />
          </>
        );
      case 'bag_pickup':
        return (
          <>
            <path d="M6.5 10h11l-1 9.5h-9L6.5 10z" {...STROKE_PROPS} />
            <path d="M9.2 10V7.8a2.8 2.8 0 0 1 5.6 0V10" {...STROKE_PROPS} />
            <path d="M12 17v-4.5m0 0l-2 2m2-2l2 2" {...STROKE_PROPS} />
          </>
        );
      case 'bag_stow':
        return (
          <>
            <path d="M6.5 9h11l-1 9.5h-9L6.5 9z" {...STROKE_PROPS} />
            <path d="M9.5 13l5 4M14.5 13l-5 4" {...STROKE_PROPS} />
          </>
        );
      case 'key_pickup':
        return (
          <>
            <circle cx="8" cy="12" r="3.5" {...STROKE_PROPS} />
            <path d="M11.5 12H20M17 12v3M19.5 12v2.2" {...STROKE_PROPS} />
          </>
        );
      case 'car_door':
        return (
          <>
            <path d="M4.5 14l1.8-5.2A2 2 0 0 1 8.2 7.5h7.6a2 2 0 0 1 1.9 1.3L19.5 14" {...STROKE_PROPS} />
            <rect x="3.5" y="14" width="17" height="4.5" rx="1.2" {...STROKE_PROPS} />
            <circle cx="7.2" cy="18.5" r="1.4" {...STROKE_PROPS} />
            <circle cx="16.8" cy="18.5" r="1.4" {...STROKE_PROPS} />
          </>
        );
      case 'engine':
        return (
          <>
            <path d="M12 4.5v7" {...STROKE_PROPS} />
            <path d="M7.5 6.8a7 7 0 1 0 9 0" {...STROKE_PROPS} />
          </>
        );
      case 'horn':
        return (
          <>
            <path d="M4 10v4h3.5l4.5 4V6L7.5 10H4z" {...STROKE_PROPS} />
            <path d="M15.5 9a4.5 4.5 0 0 1 0 6" {...STROKE_PROPS} />
            <path d="M18.2 6.8a7.8 7.8 0 0 1 0 10.4" {...STROKE_PROPS} />
          </>
        );
      case 'drive_fwd':
        return (
          <>
            <path d="M12 19V5" {...STROKE_PROPS} />
            <polyline points="6.5 10.5 12 5 17.5 10.5" {...STROKE_PROPS} />
          </>
        );
      case 'drive_rev':
        return (
          <>
            <path d="M12 5v14" {...STROKE_PROPS} />
            <polyline points="6.5 13.5 12 19 17.5 13.5" {...STROKE_PROPS} />
          </>
        );
      case 'exit_vehicle':
        return (
          <>
            <path d="M10 4.5H6a1.5 1.5 0 0 0-1.5 1.5v12A1.5 1.5 0 0 0 6 19.5h4" {...STROKE_PROPS} />
            <path d="M10.5 12h9" {...STROKE_PROPS} />
            <polyline points="16 8.5 19.5 12 16 15.5" {...STROKE_PROPS} />
          </>
        );
      case 'scooter_unlock':
        return (
          <>
            <rect x="6" y="10.5" width="12" height="9" rx="2" {...STROKE_PROPS} />
            <path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 6.7-1.4" {...STROKE_PROPS} />
          </>
        );
      case 'scooter_mount':
        return (
          <>
            <circle cx="6.5" cy="17" r="2.5" {...STROKE_PROPS} />
            <circle cx="17.5" cy="17" r="2.5" {...STROKE_PROPS} />
            <path d="M9 17h4.5l2.5-7h2.5" {...STROKE_PROPS} />
            <path d="M7.5 12h5.5" {...STROKE_PROPS} />
          </>
        );
      case 'scooter_gas':
        return (
          <>
            <rect x="4" y="10" width="12.5" height="5.5" rx="2.2" {...STROKE_PROPS} />
            <line x1="7.5" y1="10" x2="7.5" y2="15.5" {...STROKE_PROPS} />
            <line x1="10.5" y1="10" x2="10.5" y2="15.5" {...STROKE_PROPS} />
            <line x1="13.5" y1="10" x2="13.5" y2="15.5" {...STROKE_PROPS} />
            <path d="M16.5 12.8h3.5M18 7.5a5 5 0 0 0-8-1.5" {...STROKE_PROPS} />
          </>
        );
      case 'money':
        return (
          <>
            <rect x="3.5" y="6.5" width="17" height="11" rx="2" {...STROKE_PROPS} />
            <circle cx="12" cy="12" r="2.4" {...STROKE_PROPS} />
            <path d="M6.5 10v4M17.5 10v4" {...STROKE_PROPS} />
          </>
        );
      case 'elevator_call':
        return (
          <>
            <rect x="4.5" y="3.5" width="15" height="17" rx="2" {...STROKE_PROPS} />
            <polyline points="9 10 12 7 15 10" {...STROKE_PROPS} />
            <polyline points="9 14 12 17 15 14" {...STROKE_PROPS} />
          </>
        );
      case 'elevator_up':
        return (
          <>
            <rect x="4.5" y="3.5" width="15" height="17" rx="2" {...STROKE_PROPS} />
            <path d="M12 16V8m0 0l-3.5 3.5M12 8l3.5 3.5" {...STROKE_PROPS} />
          </>
        );
      case 'elevator_down':
        return (
          <>
            <rect x="4.5" y="3.5" width="15" height="17" rx="2" {...STROKE_PROPS} />
            <path d="M12 8v8m0 0l-3.5-3.5M12 16l3.5-3.5" {...STROKE_PROPS} />
          </>
        );
      case 'elevator_door':
        return (
          <>
            <rect x="4" y="4" width="16" height="16" rx="2" {...STROKE_PROPS} />
            <line x1="12" y1="4" x2="12" y2="20" {...STROKE_PROPS} />
            <polyline points="9 10 7 12 9 14" {...STROKE_PROPS} />
            <polyline points="15 10 17 12 15 14" {...STROKE_PROPS} />
          </>
        );
      case 'return_item':
        return (
          <>
            <path d="M9 14L4.5 9.5 9 5" {...STROKE_PROPS} />
            <path d="M4.5 9.5h10a4.5 4.5 0 0 1 0 9H11" {...STROKE_PROPS} />
          </>
        );
      case 'rob_item':
        return (
          <>
            <path d="M13 3L4.5 14h6.5l-1 7L19.5 10H13l0-7z" {...STROKE_PROPS} />
          </>
        );
      case 'grill':
        return (
          <>
            <path d="M12 3.5c1.6 2 2.5 3.6 2.5 5.2a2.5 2.5 0 0 1-5 0c0-1.1.5-2.1 1.3-3.2.2 1 .8 1.5 1.2 1.5 0-1.4-.3-2.5 0-3.5z" {...STROKE_PROPS} />
            <ellipse cx="12" cy="14.5" rx="7.5" ry="3.5" {...STROKE_PROPS} />
            <line x1="8" y1="12.5" x2="8" y2="16.5" {...STROKE_PROPS} />
            <line x1="12" y1="11.5" x2="12" y2="17.5" {...STROKE_PROPS} />
            <line x1="16" y1="12.5" x2="16" y2="16.5" {...STROKE_PROPS} />
            <path d="M7.5 18l-1 3M16.5 18l1 3" {...STROKE_PROPS} />
          </>
        );
      case 'utensils':
        return (
          <>
            <line x1="4.5" y1="5" x2="18.5" y2="13.5" {...STROKE_PROPS} />
            <line x1="4.5" y1="9" x2="18.5" y2="14.8" {...STROKE_PROPS} />
            <path d="M5.5 15.5h13a6.5 6.5 0 0 1-13 0z" {...STROKE_PROPS} />
          </>
        );
      case 'steal_food':
        return (
          <>
            <path d="M4 16.5h16" {...STROKE_PROPS} />
            <path d="M6.5 16.5a5.5 5.5 0 0 1 11 0" {...STROKE_PROPS} />
            <path d="M12 10.5V4.5m0 0L9.2 7.3M12 4.5l2.8 2.8" {...STROKE_PROPS} />
          </>
        );
      case 'menu':
        return (
          <>
            <rect x="5" y="3.5" width="14" height="17" rx="2" {...STROKE_PROPS} />
            <line x1="8.5" y1="8" x2="15.5" y2="8" {...STROKE_PROPS} />
            <line x1="8.5" y1="12" x2="15.5" y2="12" {...STROKE_PROPS} />
            <line x1="8.5" y1="16" x2="13" y2="16" {...STROKE_PROPS} />
          </>
        );
      case 'wash_hands':
        return (
          <>
            <path d="M5 7.5h7a3 3 0 0 1 3 3V12" {...STROKE_PROPS} />
            <path d="M8.5 4.5v3M6.5 4.5h4" {...STROKE_PROPS} />
            <path d="M15 15c0 1.4-1.2 2.4-1.2 2.4S12.6 16.4 12.6 15a1.2 1.2 0 1 1 2.4 0z" {...STROKE_PROPS} />
            <path d="M4.5 18.5c2 1.5 5 1.8 7.5 1.2l4.8-1.1a1.4 1.4 0 0 0 .8-2.4" {...STROKE_PROPS} />
          </>
        );
      case 'toilet':
        return (
          <>
            <rect x="5.5" y="3.5" width="4.5" height="8.5" rx="1" {...STROKE_PROPS} />
            <path d="M10 12h8.5v1.5a4.8 4.8 0 0 1-4.8 4.8H11a3 3 0 0 1-3-3V12" {...STROKE_PROPS} />
            <path d="M9.5 18.3L8.5 21h7l-1-2.7" {...STROKE_PROPS} />
          </>
        );
      case 'check_done':
        return (
          <>
            <circle cx="12" cy="12" r="8.5" {...STROKE_PROPS} />
            <polyline points="8.2 12.4 10.9 15.1 16.2 9.4" {...STROKE_PROPS} />
          </>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
    >
      {renderPaths()}
    </svg>
  );
}
