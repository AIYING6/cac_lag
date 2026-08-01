import { useEffect, useMemo, useRef } from 'react';
import type { Aircraft, BattlefieldEvent, Missile } from '@/types/battlefield';
import {
  OVERLAY_PANEL_BODY,
  OVERLAY_PANEL_HEADER,
  OVERLAY_PANEL_SHELL,
  OVERLAY_PANEL_TITLE,
} from './overlayPanelStyles';

interface BattlefieldSituationPanelProps {
  aircrafts: Aircraft[];
  missiles: Missile[];
  events: BattlefieldEvent[];
  simTime: number;
  isOpen: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onClose: () => void;
  onEventClick?: (event: BattlefieldEvent) => void;
}

function isSituationEvent(event: BattlefieldEvent): boolean {
  switch (event.type) {
    case 'missile_launch':
    case 'missile_hit':
    case 'missile_miss':
    case 'aircraft_damaged':
    case 'aircraft_destroyed':
    case 'radar_lock':
    case 'radar_lost':
    case 'radar_track_count_change':
    case 'rwr_alert':
    case 'maws_alert':
    case 'radar_detected_target_ids':
    case 'irst_detected_target_ids':
    case 'eo_locked_target':
    case 'fusion_track_added':
    case 'countermeasure_deploy':
      return true;
    case 'communication':
      return event.data?.subsystem === 'sensor_system';
    default:
      return false;
  }
}

function formatSituationLine(event: BattlefieldEvent): string {
  return String(event.message || '').trim() || event.type;
}

export default function BattlefieldSituationPanel({
  aircrafts,
  missiles,
  events,
  simTime,
  isOpen,
  isExpanded,
  onToggleExpand,
  onClose,
  onEventClick,
}: BattlefieldSituationPanelProps) {
  void aircrafts;
  void missiles;
  void simTime;
  void onToggleExpand;
  void onClose;

  const scrollRef = useRef<HTMLDivElement>(null);

  const situationEvents = useMemo(
    () => events.filter((event) => isSituationEvent(event)).sort((a, b) => b.timestamp - a.timestamp),
    [events],
  );

  const visibleEvents = useMemo(
    () => situationEvents.slice(0, isExpanded ? 160 : 64),
    [isExpanded, situationEvents],
  );

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [isOpen, visibleEvents.length]);

  if (!isOpen) return null;

  return (
    <div className="absolute right-4 top-4 z-30 w-[22rem] max-w-[calc(100vw-2rem)]">
      <div className={OVERLAY_PANEL_SHELL}>
        <div className={OVERLAY_PANEL_HEADER}>
          <div className={OVERLAY_PANEL_TITLE}>战况</div>
        </div>

        <div className={`${OVERLAY_PANEL_BODY} ${isExpanded ? 'max-h-[72vh]' : 'max-h-[30rem]'}`}>
          {visibleEvents.length === 0 ? (
            <div className="px-1 py-6 text-center text-[11px] text-slate-500">暂无战况事件</div>
          ) : (
            <div ref={scrollRef} className={`overflow-y-auto ${isExpanded ? 'max-h-[64vh]' : 'max-h-[26rem]'}`}>
              {visibleEvents.map((event) => (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => onEventClick?.(event)}
                  className="block w-full border-b border-slate-100 px-1 py-1 text-left text-[12px] leading-4 text-slate-500 transition-colors hover:bg-slate-50 last:border-b-0"
                >
                  {formatSituationLine(event)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
