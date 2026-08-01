import type { BattlefieldEvent } from '@/types/battlefield';

const DAMAGE_KEYS = ['damage', 'hit_damage', 'actual_damage', 'damage_value'] as const;
const CURRENT_HP_KEYS = ['target_health', 'remaining_health', 'current_health', 'health'] as const;
const MAX_HP_KEYS = ['target_max_health', 'max_health', 'health_max'] as const;
const HP_PCT_KEYS = ['target_health_pct', 'remaining_health_pct', 'current_health_pct', 'health_pct'] as const;

function toFiniteNumber(value: unknown): number | null {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function pickNumber(data: Record<string, unknown>, keys: readonly string[]): number | null {
  for (const key of keys) {
    const value = toFiniteNumber(data[key]);
    if (value !== null) return value;
  }
  return null;
}

function normalizePct(value: number | null): number | null {
  if (value === null) return null;
  if (value <= 1) return Math.max(0, Math.min(1, value)) * 100;
  return Math.max(0, Math.min(100, value));
}

function isCombatDamageEvent(event: BattlefieldEvent): boolean {
  return event.type === 'missile_hit' || event.type === 'aircraft_damaged';
}

export interface EventCombatDetails {
  damage: number | null;
  currentHp: number | null;
  maxHp: number | null;
  hpPct: number | null;
  hasDetails: boolean;
}

export function getEventCombatDetails(event: BattlefieldEvent): EventCombatDetails {
  if (!isCombatDamageEvent(event) || !event.data) {
    return { damage: null, currentHp: null, maxHp: null, hpPct: null, hasDetails: false };
  }

  const data = event.data as Record<string, unknown>;
  const damage = pickNumber(data, DAMAGE_KEYS);
  const currentHp = pickNumber(data, CURRENT_HP_KEYS);
  const maxHp = pickNumber(data, MAX_HP_KEYS);
  const hpPct = normalizePct(pickNumber(data, HP_PCT_KEYS));
  const hasDetails = damage !== null || currentHp !== null || hpPct !== null;

  return { damage, currentHp, maxHp, hpPct, hasDetails };
}

export function formatEventMessageWithCombatDetails(event: BattlefieldEvent): string {
  const raw = (event.message || '').trim();
  if (!isCombatDamageEvent(event)) return raw;
  if (!raw) return '';

  const lower = raw.toLowerCase();
  if (lower.includes('damage') || lower.includes(' hp') || raw.includes('损伤') || raw.includes('生命')) {
    return raw;
  }

  const details = getEventCombatDetails(event);
  if (!details.hasDetails) return raw;

  const parts: string[] = [];
  if (details.damage !== null) {
    parts.push(`损伤 ${details.damage.toFixed(1)}`);
  }
  if (details.currentHp !== null && details.maxHp !== null && details.maxHp > 0) {
    parts.push(`当前生命 ${details.currentHp.toFixed(1)}/${details.maxHp.toFixed(1)}`);
  } else if (details.hpPct !== null) {
    parts.push(`当前生命 ${details.hpPct.toFixed(0)}%`);
  }

  return parts.length > 0 ? `${raw}（${parts.join('，')}）` : raw;
}
