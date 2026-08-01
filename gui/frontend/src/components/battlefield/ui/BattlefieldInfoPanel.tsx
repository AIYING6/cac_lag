import { X } from 'lucide-react';
import type {
  Aircraft,
  BattlefieldEvent,
  CommMessage,
  CommunicationLink,
  Missile,
  ViewMode,
} from '@/types/battlefield';
import { getAircraftDisplayName } from '../utils/entityDisplay';
import {
  OVERLAY_PANEL_ACTION_BUTTON,
  OVERLAY_PANEL_BODY,
  OVERLAY_PANEL_HEADER,
  OVERLAY_PANEL_TITLE,
} from './overlayPanelStyles';

interface BattlefieldInfoPanelProps {
  selectedEntity: string | null;
  viewMode: ViewMode;
  aircrafts: Aircraft[];
  missiles?: Missile[];
  events?: BattlefieldEvent[];
  commLinks?: CommunicationLink[];
  commMessages?: CommMessage[];
  onEntitySelect?: (id: string | null) => void;
  onClose?: () => void;
}

function formatNumber(value: number | undefined, digits = 0): string {
  if (!Number.isFinite(value)) return '-';
  return (value as number).toFixed(digits);
}

function SelectionList({ aircrafts }: { aircrafts: Aircraft[] }) {
  const rows = aircrafts
    .slice()
    .sort((a, b) => getAircraftDisplayName(a).localeCompare(getAircraftDisplayName(b)))
    .map((aircraft) => {
      const displayName = getAircraftDisplayName(aircraft);

      return {
        id: displayName,
        coalition: aircraft.coalition === 'blue' ? '蓝方' : '红方',
        status: aircraft.status === 'active' ? '在空' : aircraft.status === 'returning' ? '返航' : '失效',
        lon: formatNumber(aircraft.position.lon, 5),
        lat: formatNumber(aircraft.position.lat, 5),
        altitude: formatNumber(aircraft.position.alt, 0),
        speed: formatNumber(aircraft.velocity.speed, 0),
        heading: formatNumber(aircraft.attitude.heading, 0),
      };
    });

  if (rows.length === 0) {
    return <div className="px-1 py-3 text-center text-[11px] text-slate-400">暂无飞机可展示</div>;
  }

  const cellClass = 'px-0.5 py-0.5';

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[28rem] border-collapse text-[10px] leading-3 text-gray-300">
        <thead>
          <tr className="border-b border-slate-700 text-gray-300">
            <th className={`${cellClass} text-left font-semibold`}>飞机</th>
            <th className={`${cellClass} text-left font-semibold`}>经度</th>
            <th className={`${cellClass} text-left font-semibold`}>纬度</th>
            <th className={`${cellClass} text-left font-semibold`}>高度</th>
            <th className={`${cellClass} text-left font-semibold`}>速度</th>
            <th className={`${cellClass} text-left font-semibold`}>航向</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-slate-700 align-top last:border-b-0">
              <td className={cellClass}>
                <div className="font-semibold text-gray-200">{row.id}</div>
                <div className="text-[9px] leading-3 text-slate-400">{row.coalition}/{row.status}</div>
              </td>
              <td className={cellClass}>{row.lon}</td>
              <td className={cellClass}>{row.lat}</td>
              <td className={cellClass}>{row.altitude}</td>
              <td className={cellClass}>{row.speed}</td>
              <td className={cellClass}>{row.heading}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function BattlefieldInfoPanel({
  selectedEntity,
  viewMode,
  aircrafts,
  missiles = [],
  events = [],
  commLinks = [],
  commMessages = [],
  onEntitySelect,
  onClose,
}: BattlefieldInfoPanelProps) {
  void selectedEntity;
  void viewMode;
  void missiles;
  void events;
  void commLinks;
  void commMessages;
  void onEntitySelect;

  return (
    <div className="flex h-full flex-col bg-slate-900 text-gray-100">
      <div className={OVERLAY_PANEL_HEADER}>
        <div className="flex items-center gap-2">
          <div className={OVERLAY_PANEL_TITLE}>飞机</div>
          <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300">共 {aircrafts.length} 架</span>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} className={OVERLAY_PANEL_ACTION_BUTTON}>
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className={`flex-1 ${OVERLAY_PANEL_BODY} max-h-[72vh] px-1 py-1`}>
        <SelectionList aircrafts={aircrafts} />
      </div>
    </div>
  );
}
