import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import type { Aircraft, BattlefieldEvent, CommMessage, CommunicationLink } from '@/types/battlefield';
import {
  OVERLAY_PANEL_ACTION_BUTTON,
  OVERLAY_PANEL_BODY,
  OVERLAY_PANEL_HEADER,
  OVERLAY_PANEL_SHELL,
  OVERLAY_PANEL_SUBTITLE,
  OVERLAY_PANEL_TAB_BAR,
  OVERLAY_PANEL_TITLE,
  overlayPanelTabClass,
} from './overlayPanelStyles';

interface CommunicationPanelProps {
  aircrafts: Aircraft[];
  events: BattlefieldEvent[];
  commLinks: CommunicationLink[];
  commMessages: CommMessage[];
  simTime: number;
  isOpen: boolean;
  isExpanded: boolean;
  companionPanelOpen?: boolean;
  onToggleExpand: () => void;
  onClose: () => void;
  onEntitySelect?: (id: string | null) => void;
}

type CommunicationFeedItem = {
  id: string;
  timestamp: number;
  line: string;
  sourceId: string | null;
  type: string;
  group: 'command' | 'track' | 'warning' | 'link';
};

type FeedFilter = 'all' | 'command' | 'track' | 'warning' | 'link';

function formatTime(timestamp: number): string {
  return Number.isFinite(timestamp) ? timestamp.toFixed(1) : '0.0';
}

function formatEntityId(raw: string): string {
  const text = String(raw || '').trim();
  const match = text.match(/^([A-Za-z])(\d+)$/);
  if (!match) return text;
  const side = match[1].toUpperCase();
  const numeric = match[2];
  return `${side}${numeric.slice(-3).padStart(3, '0')}`;
}

function pickLabel(entityId: string | undefined, aircraftMap: Map<string, Aircraft>): string {
  if (!entityId) return 'broadcast';
  const normalized = entityId.trim().toLowerCase();
  if (!normalized || normalized === 'broadcast' || normalized === 'all' || normalized === '*' || normalized === '广播') {
    return 'broadcast';
  }
  const aircraft = aircraftMap.get(entityId);
  const aircraftId = aircraft?.id?.trim();
  if (aircraftId) return formatEntityId(aircraftId);
  return formatEntityId(entityId);
}

function extractString(content: string, key: string): string | null {
  const singleQuoted = content.match(new RegExp(`'${key}'\\s*:\\s*'([^']*)'`));
  if (singleQuoted) return singleQuoted[1];
  const doubleQuoted = content.match(new RegExp(`"${key}"\\s*:\\s*"([^"]*)"`));
  if (doubleQuoted) return doubleQuoted[1];
  return null;
}

function extractNumber(content: string, key: string): string | null {
  const match = content.match(new RegExp(`['"]${key}['"]\\s*:\\s*(-?\\d+(?:\\.\\d+)?)`));
  return match ? match[1] : null;
}

function extractTrackTarget(content: string): string | null {
  return extractString(content, 'target_id');
}

function extractTrackCount(content: string): number {
  const matches = content.match(/target_id/g);
  return matches ? matches.length : 0;
}

function formatFormationType(raw: string | null): string | null {
  if (!raw) return null;
  const text = String(raw).trim();
  if (!text) return null;
  return text.replace(/^FormationType\./i, '').toUpperCase();
}

function isCommunicationEvent(event: BattlefieldEvent): boolean {
  if (event.type === 'communication') return true;
  if (event.type === 'mission_assigned') return true;
  if (event.type === 'formation_change') return true;
  return false;
}

function messageGroup(type: string): CommunicationFeedItem['group'] {
  const upper = String(type || '').toUpperCase();
  if (upper === 'TRACK_SHARE') return 'track';
  if (upper === 'THREAT_WARNING') return 'warning';
  if (
    upper === 'ATTACK_ASSIGN'
    || upper === 'FORMATION_COMMAND'
    || upper === 'BREAK_COMMAND'
    || upper === 'REJOIN_COMMAND'
    || upper === 'RTB_COMMAND'
    || upper === 'MISSION_ASSIGNED'
  ) return 'command';
  if (
    upper === 'COMMUNICATION'
    || upper === 'ACKNOWLEDGE'
    || upper === 'STATUS_REPORT'
    || upper === 'SITUATION_UPDATE'
  ) return 'link';
  return 'link';
}

function eventGroup(type: string): CommunicationFeedItem['group'] {
  if (type === 'mission_assigned' || type === 'formation_change') return 'command';
  return 'link';
}

function formatEventDetail(event: BattlefieldEvent, aircraftMap: Map<string, Aircraft>): string {
  const source = pickLabel(event.source_id, aircraftMap);
  if (event.type === 'communication') {
    return `${formatTime(event.timestamp)} ${source} 数据链状态 ${event.message}`;
  }
  if (event.type === 'mission_assigned') {
    return `${formatTime(event.timestamp)} ${source} 任务下发 ${event.target_id || ''}`.trim();
  }
  if (event.type === 'formation_change') {
    return `${formatTime(event.timestamp)} ${source} 编队调整`;
  }
  return `${formatTime(event.timestamp)} ${source} ${event.message}`;
}

function formatMessageDetail(message: CommMessage, aircraftMap: Map<string, Aircraft>): string {
  const from = pickLabel(message.from_aircraft, aircraftMap);
  const to = pickLabel(message.to_aircraft, aircraftMap);
  const content = String(message.content || '');

  switch (message.type) {
    case 'TRACK_SHARE': {
      const target = extractTrackTarget(content);
      const trackCount = extractTrackCount(content);
      if (target) {
        return `${formatTime(message.timestamp)} ${from} 航迹共享 ${target}`;
      }
      if (trackCount > 0) {
        return `${formatTime(message.timestamp)} ${from} 航迹共享 x${trackCount}`;
      }
      return `${formatTime(message.timestamp)} ${from} 航迹共享`;
    }
    case 'THREAT_WARNING': {
      const bearing = extractNumber(content, 'bearing');
      const distance = extractNumber(content, 'distance');
      const threatType = extractString(content, 'type');
      const details = [
        bearing ? `bearing=${bearing}` : null,
        distance ? `distance=${distance}` : null,
        threatType ? `type=${threatType}` : null,
      ].filter(Boolean).join(' ');
      return `${formatTime(message.timestamp)} ${from} 威胁告警${details ? ` ${details}` : ''}`;
    }
    case 'ATTACK_ASSIGN': {
      const target = extractString(content, 'target_id');
      return `${formatTime(message.timestamp)} ${from} 下发攻击指令 ${to}${target ? ` -> ${target}` : ''}`;
    }
    case 'FORMATION_COMMAND': {
      const action = extractString(content, 'action') || extractString(content, 'command');
      const oldType = formatFormationType(extractString(content, 'old_type'));
      const newType = formatFormationType(extractString(content, 'new_type'));
      const spacing = extractNumber(content, 'spacing');
      const oldLeaderRaw = extractString(content, 'old_leader');
      const newLeaderRaw = extractString(content, 'new_leader');
      const oldLeader = oldLeaderRaw ? formatEntityId(oldLeaderRaw) : null;
      const newLeader = newLeaderRaw ? formatEntityId(newLeaderRaw) : null;

      const details: string[] = [];
      if (action === 'leader_change') {
        if (oldLeader || newLeader) {
          details.push(`队长变更 ${oldLeader || 'unknown'} -> ${newLeader || 'unknown'}`);
        }
      } else {
        if (oldType && newType) {
          details.push(`队形 ${oldType} -> ${newType}`);
        } else if (newType) {
          details.push(`改为 ${newType}`);
        }
      }
      if (spacing) {
        details.push(`间距 ${Math.round(Number(spacing))}m`);
      }
      if (action && action !== 'change_formation' && action !== 'formation_change' && action !== 'leader_change') {
        details.push(`action=${action}`);
      }
      return `${formatTime(message.timestamp)} ${from} 编队指令${details.length ? `：${details.join('，')}` : ''}`;
    }
    case 'BREAK_COMMAND':
    case 'REJOIN_COMMAND':
    case 'RTB_COMMAND': {
      const direction = extractString(content, 'direction');
      const labels: Record<string, string> = {
        FORMATION_COMMAND: '编队指令',
        BREAK_COMMAND: '脱离指令',
        REJOIN_COMMAND: '重组指令',
        RTB_COMMAND: '返航指令',
      };
      return `${formatTime(message.timestamp)} ${from} ${labels[message.type] || message.type}${direction ? ` direction=${direction}` : ''}`;
    }
    case 'LAUNCH_NOTIFY': {
      const target = extractString(content, 'target_id');
      const missileType = extractString(content, 'missile_type');
      return `${formatTime(message.timestamp)} ${from} 发射通报${target ? ` ${target}` : ''}${missileType ? ` ${missileType}` : ''}`;
    }
    case 'WEAPON_STATUS': {
      const missiles = extractNumber(content, 'missiles');
      const cannon = extractNumber(content, 'cannon');
      const chaff = extractNumber(content, 'chaff');
      const flare = extractNumber(content, 'flare');
      const details = [
        missiles ? `missiles=${missiles}` : null,
        cannon ? `cannon=${cannon}` : null,
        chaff ? `chaff=${chaff}` : null,
        flare ? `flare=${flare}` : null,
      ].filter(Boolean).join(' ');
      return `${formatTime(message.timestamp)} ${from} 武器状态${details ? ` ${details}` : ''}`;
    }
    case 'STATUS_REPORT':
      return `${formatTime(message.timestamp)} ${from} 状态回报 ${to}`;
    case 'SITUATION_UPDATE':
      return `${formatTime(message.timestamp)} ${from} 态势同步`;
    case 'ACKNOWLEDGE': {
      const originalType = extractString(content, 'original_msg_type');
      return `${formatTime(message.timestamp)} ${from} 确认回执${originalType ? ` ${originalType}` : ''}`;
    }
    default:
      return `${formatTime(message.timestamp)} ${from} ${message.type || 'UNKNOWN'}`;
  }
}

function statusRank(status: CommMessage['status']): number {
  switch (status) {
    case 'success':
      return 4;
    case 'processing':
      return 3;
    case 'pending':
      return 2;
    case 'failed':
      return 1;
    default:
      return 0;
  }
}

export default function CommunicationPanel({
  aircrafts,
  events,
  commMessages,
  simTime,
  isOpen,
  isExpanded,
  companionPanelOpen,
  onToggleExpand,
  onClose,
  onEntitySelect,
}: CommunicationPanelProps) {
  void companionPanelOpen;

  const scrollRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<FeedFilter>('all');

  const aircraftMap = useMemo(
    () => new Map(aircrafts.map((aircraft) => [aircraft.id, aircraft])),
    [aircrafts],
  );

  const messageItems = useMemo<CommunicationFeedItem[]>(() => {
    const messageMap = new Map<string, CommMessage>();
    for (const message of commMessages) {
      const id = `${message.id}:${message.direction || 'out'}:${message.from_aircraft}:${message.to_aircraft}:${message.type}`;
      const existing = messageMap.get(id);
      if (!existing) {
        messageMap.set(id, message);
        continue;
      }

      const shouldReplace = statusRank(message.status) > statusRank(existing.status)
        || (
          statusRank(message.status) === statusRank(existing.status)
          && message.timestamp > existing.timestamp
        );
      if (shouldReplace) {
        messageMap.set(id, message);
      }
    }

    return Array.from(messageMap.entries())
      .map(([id, message]) => ({
        id,
        timestamp: message.timestamp,
        line: formatMessageDetail(message, aircraftMap),
        sourceId: message.from_aircraft || null,
        type: String(message.type || 'UNKNOWN'),
        group: messageGroup(String(message.type || 'UNKNOWN')),
      }))
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [aircraftMap, commMessages]);

  const eventItems = useMemo<CommunicationFeedItem[]>(() => {
    return events
      .filter((event) => isCommunicationEvent(event))
      .map((event) => ({
        id: `event:${event.id}`,
        timestamp: event.timestamp,
        line: formatEventDetail(event, aircraftMap),
        sourceId: event.source_id || null,
        type: event.type,
        group: eventGroup(event.type),
      }));
  }, [aircraftMap, events]);

  const mergedFeed = useMemo(() => {
    return [...messageItems, ...eventItems].sort((a, b) => b.timestamp - a.timestamp);
  }, [eventItems, messageItems]);

  const visibleMessages = mergedFeed;

  const hasContent = visibleMessages.length > 0;

  const emptyHint = useMemo(() => (hasContent ? '' : '暂无通信消息'), [hasContent]);

  const panelWidthClass = 'w-[22rem] max-w-[calc(100vw-2rem)]';

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [isOpen, visibleMessages.length]);

  if (!isOpen) return null;

  return (
    <div className={`absolute right-4 top-4 z-30 ${panelWidthClass}`}>
      <div className={OVERLAY_PANEL_SHELL}>
        <div className={OVERLAY_PANEL_HEADER}>
          <div>
            <div className={OVERLAY_PANEL_TITLE}>通信</div>
            <div className={`${OVERLAY_PANEL_SUBTITLE} hidden`}>T+{simTime.toFixed(1)}s</div>
          </div>
          <div className="hidden items-center gap-1">
            <button type="button" onClick={onToggleExpand} className={OVERLAY_PANEL_ACTION_BUTTON}>
              {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
            <button type="button" onClick={onClose} className={OVERLAY_PANEL_ACTION_BUTTON}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className={`${OVERLAY_PANEL_BODY} ${isExpanded ? 'max-h-[72vh]' : 'max-h-[30rem]'}`}>
          <div className={`${OVERLAY_PANEL_TAB_BAR} mb-1 hidden`}>
            <button type="button" onClick={() => setFilter('all')} className={overlayPanelTabClass(filter === 'all')}>全部</button>
            <button type="button" onClick={() => setFilter('command')} className={overlayPanelTabClass(filter === 'command')}>指挥</button>
            <button type="button" onClick={() => setFilter('track')} className={overlayPanelTabClass(filter === 'track')}>航迹</button>
            <button type="button" onClick={() => setFilter('warning')} className={overlayPanelTabClass(filter === 'warning')}>告警</button>
            <button type="button" onClick={() => setFilter('link')} className={overlayPanelTabClass(filter === 'link')}>链路</button>
          </div>
          {!hasContent ? (
            <div className="px-1 py-6 text-center text-[11px] text-slate-500">{emptyHint}</div>
          ) : (
            <div ref={scrollRef} className={`overflow-y-auto ${isExpanded ? 'max-h-[58vh]' : 'max-h-[22rem]'}`}>
              {visibleMessages.map((message) => (
                <button
                  key={message.id}
                  type="button"
                  onClick={() => onEntitySelect?.(message.sourceId)}
                  className="block w-full border-b border-slate-100 px-1 py-1 text-left text-[12px] leading-4 text-slate-600 transition-colors hover:bg-slate-50 last:border-b-0"
                  title={message.line}
                >
                  {message.line}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
