import type { Aircraft } from '@/types/battlefield';

/** Keep last-known positions when WS drops an aircraft for a short grace period. */
export function mergeClusterAircraftSnapshots(
  previous: Aircraft[],
  incoming: Aircraft[],
  lastSeenAtMs: Map<string, number>,
  nowMs = Date.now(),
  staleGraceMs = 5000,
): Aircraft[] {
  const merged: Aircraft[] = [...incoming];
  const mergedIds = new Set(incoming.map((aircraft) => aircraft.id));

  for (const aircraft of incoming) {
    lastSeenAtMs.set(aircraft.id, nowMs);
  }

  for (const prev of previous) {
    if (mergedIds.has(prev.id)) continue;
    if (prev.status === 'destroyed') continue;
    const lastSeen = lastSeenAtMs.get(prev.id) ?? nowMs;
    if (nowMs - lastSeen > staleGraceMs) continue;
    merged.push(prev);
    mergedIds.add(prev.id);
  }

  for (const aircraft of incoming) {
    if (aircraft.status === 'destroyed') {
      lastSeenAtMs.delete(aircraft.id);
    }
  }

  return merged;
}
