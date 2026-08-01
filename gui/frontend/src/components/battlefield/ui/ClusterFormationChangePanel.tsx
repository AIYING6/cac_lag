import {
  AlignHorizontalJustifyCenter,
  AlignVerticalJustifyCenter,
  Shuffle,
  Triangle,
} from 'lucide-react';

import {
  CLUSTER_FORMATION_TYPE_OPTIONS,
  FORMATION_TYPE_LABELS,
} from '@/components/battlefield/utils/clusterControlConstants';
import { clusterSidebarUi as ui } from '@/components/battlefield/utils/clusterSidebarStyles';
import {
  FormationCommandSection,
  FormationCommandSheet,
  FormationOptionChip,
  FormationOptionRow,
} from '@/components/battlefield/ui/ClusterFormationCommandSheet';
import type { SubFormationInfo } from '@/types/clusterControl';

const FORMATION_TYPE_BUTTONS = [
  { value: 'line', label: '线形', icon: AlignHorizontalJustifyCenter },
  { value: 'wedge', label: '楔形', icon: Triangle },
  { value: 'column', label: '纵队', icon: AlignVerticalJustifyCenter },
] as const;

export type ClusterFormationChangePanelProps = {
  subFormations: SubFormationInfo[];
  formationType: string;
  targetFormationId: string | null;
  onTargetFormationIdChange: (id: string | null) => void;
  commandBusy: boolean;
  onClose: () => void;
  onApply: (type: string, formationId: string | null) => void;
};

export function ClusterFormationChangePanel({
  subFormations,
  formationType,
  targetFormationId,
  onTargetFormationIdChange,
  commandBusy,
  onClose,
  onApply,
}: ClusterFormationChangePanelProps) {
  return (
    <FormationCommandSheet title="编队变换" icon={Shuffle} onClose={onClose}>
      <FormationCommandSection label="目标编队">
        <FormationOptionRow>
          {subFormations.length > 1 && (
            <FormationOptionChip
              active={targetFormationId === null}
              onClick={() => onTargetFormationIdChange(null)}
            >
              全部编队
            </FormationOptionChip>
          )}
          {subFormations.map((sub) => (
            <FormationOptionChip
              key={sub.sub_id}
              active={targetFormationId === sub.sub_id}
              onClick={() => onTargetFormationIdChange(sub.sub_id)}
            >
              {sub.sub_id}
              <span className="ml-1 opacity-45">{sub.member_ids.length}架</span>
            </FormationOptionChip>
          ))}
        </FormationOptionRow>
      </FormationCommandSection>

      <FormationCommandSection label="队形">
        <div className={ui.tileGrid}>
          {FORMATION_TYPE_BUTTONS.map(({ value, label, icon: Icon }) => {
            const selected = formationType === value;
            return (
              <button
                key={value}
                type="button"
                title={CLUSTER_FORMATION_TYPE_OPTIONS.find((o) => o.value === value)?.hint}
                disabled={commandBusy}
                onClick={() => onApply(value, targetFormationId)}
                className={`${ui.tile} ${selected ? ui.tileSelected : ui.tileIdle}`}
              >
                <Icon className={ui.tileIcon} strokeWidth={1.75} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
        <p className="text-center text-[9px] text-slate-600">
          当前 · {FORMATION_TYPE_LABELS[formationType] ?? formationType}
        </p>
      </FormationCommandSection>
    </FormationCommandSheet>
  );
}
