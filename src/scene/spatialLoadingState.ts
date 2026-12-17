/**
 * Lightweight pub/sub bus for the subtle translucent spatial loading indicator
 * shown briefly when approaching newly mounted mall zones or during a directional frame hitch.
 */

type Listener = (active: boolean) => void;

let isLoadingActive = false;
let hideTimerId: number | null = null;
const listeners = new Set<Listener>();

function emit(next: boolean): void {
  if (isLoadingActive === next) return;
  isLoadingActive = next;
  listeners.forEach((cb) => cb(next));
}

export function notifySpatialLoading(minDurationMs = 560): void {
  emit(true);
  if (hideTimerId !== null) {
    window.clearTimeout(hideTimerId);
  }
  hideTimerId = window.setTimeout(() => {
    hideTimerId = null;
    emit(false);
  }, Math.max(280, minDurationMs));
}

export function subscribeSpatialLoading(cb: Listener): () => void {
  listeners.add(cb);
  cb(isLoadingActive);
  return () => {
    listeners.delete(cb);
  };
}
