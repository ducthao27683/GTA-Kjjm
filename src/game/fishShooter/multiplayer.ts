import type { SeatIndex, SeatState } from './types';
import type { SeatedFishCustomerNpcDef } from '../../scene/gameCenterState';

/**
 * 4-Corner Arcade Table Configuration:
 * - Seat 0 = Human player (Kjjm)
 * - Seats 1..3 = Populated directly by the 2 actual Mall Customer NPCs sitting at that Fish Table
 *   (the 4th open stool remains empty/off unless toggled on!).
 */
export function createInitialArcadeSeats(
  playerName: string,
  initialCoins: number,
  seatedTableNpcs: readonly SeatedFishCustomerNpcDef[] = []
): SeatState[] {
  const npcA = seatedTableNpcs[0];
  const npcB = seatedTableNpcs[1];
  return [
    {
      seatIndex: 0,
      name: playerName || 'Kjjm',
      isHuman: true,
      enabled: true,
      ledColor: '#38bdf8',
      coins: initialCoins,
      score: 0,
      cannonLevel: 2,
      posX: -4.2,
      posZ: 6.2,
      aimSign: 1
    },
    {
      seatIndex: 1,
      name: npcA ? npcA.name : 'Quốc Bảo',
      isHuman: false,
      enabled: true,
      ledColor: '#f472b6',
      coins: 1200,
      score: 0,
      cannonLevel: 2,
      posX: 4.2,
      posZ: 6.2,
      aimSign: 1
    },
    {
      seatIndex: 2,
      name: npcB ? npcB.name : 'Thảo Vy',
      isHuman: false,
      enabled: true,
      ledColor: '#facc15',
      coins: 1400,
      score: 0,
      cannonLevel: 3,
      posX: -4.2,
      posZ: -6.2,
      aimSign: -1
    },
    {
      seatIndex: 3,
      name: 'Ghế trống',
      isHuman: false,
      enabled: false,
      ledColor: '#34d399',
      coins: 1000,
      score: 0,
      cannonLevel: 2,
      posX: 4.2,
      posZ: -6.2,
      aimSign: -1
    }
  ];
}

export interface RemoteFirePacket {
  type: 'fire';
  seatIndex: SeatIndex;
  angle: number;
  level: number;
  ts: number;
}

export class FishMultiplayerClient {
  private ws: WebSocket | null = null;
  public mode: 'offline_bots' | 'online_ws' = 'offline_bots';
  public pingMs = 12;
  private onRemoteFireCb: ((pkt: RemoteFirePacket) => void) | null = null;

  public connect(wsUrl: string, onRemoteFire: (pkt: RemoteFirePacket) => void): void {
    this.onRemoteFireCb = onRemoteFire;
    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;
      ws.onopen = () => {
        this.mode = 'online_ws';
        this.pingMs = 24;
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as RemoteFirePacket | { type: 'pong'; ts: number };
          if (msg.type === 'pong') {
            this.pingMs = Math.max(4, Math.round(performance.now() - msg.ts));
          } else if (msg.type === 'fire' && this.onRemoteFireCb) {
            this.onRemoteFireCb(msg);
          }
        } catch {
          // Ignore malformed packets
        }
      };
      ws.onclose = () => {
        this.mode = 'offline_bots';
        this.ws = null;
      };
      ws.onerror = () => {
        this.mode = 'offline_bots';
      };
    } catch {
      this.mode = 'offline_bots';
    }
  }

  public sendFire(seatIndex: SeatIndex, angle: number, level: number): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const pkt: RemoteFirePacket = {
      type: 'fire',
      seatIndex,
      angle,
      level,
      ts: Date.now()
    };
    this.ws.send(JSON.stringify(pkt));
  }

  public disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.mode = 'offline_bots';
  }
}
